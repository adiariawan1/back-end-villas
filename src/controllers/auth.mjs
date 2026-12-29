import crypto from 'node:crypto';
import { pool } from '../config/connect.mjs';
import { handleDbError, isValidEmail, sendError, sendSuccess } from '../utils/helpers.mjs';
import {
  hashPassword,
  sanitizeUser,
  validatePassword,
  verifyPassword,
} from '../utils/password.mjs';

export const SPECIAL_ADMIN_EMAIL = (
  process.env.ADMIN_EMAIL || 'admin@marsalane.com'
)
  .trim()
  .toLowerCase();

const SPECIAL_ADMIN_PASSWORD =
  process.env.ADMIN_PASSWORD || 'MarsalaneAdmin2026!';

const ADMIN_TOKEN_SECRET =
  process.env.ADMIN_TOKEN_SECRET ||
  `${SPECIAL_ADMIN_EMAIL}:${SPECIAL_ADMIN_PASSWORD}:marsalane-admin-secret`;

const ADMIN_TOKEN_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

function sha256(value) {
  return crypto.createHash('sha256').update(String(value)).digest();
}

function safeEquals(a, b) {
  return crypto.timingSafeEqual(sha256(a), sha256(b));
}

export function createAdminToken(email) {
  const payload = Buffer.from(
    JSON.stringify({
      email: String(email).toLowerCase(),
      role: 'admin',
      exp: Date.now() + ADMIN_TOKEN_TTL_MS,
    }),
    'utf8',
  ).toString('base64url');

  const sig = crypto
    .createHmac('sha256', ADMIN_TOKEN_SECRET)
    .update(payload)
    .digest('base64url');

  return `${payload}.${sig}`;
}

export function verifyAdminTokenString(token) {
  if (typeof token !== 'string' || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sig] = parts;
  if (!payloadB64 || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', ADMIN_TOKEN_SECRET)
    .update(payloadB64)
    .digest('base64url');

  if (!safeEquals(sig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      parsed.role !== 'admin' ||
      typeof parsed.email !== 'string' ||
      parsed.email.toLowerCase() !== SPECIAL_ADMIN_EMAIL ||
      typeof parsed.exp !== 'number' ||
      !Number.isFinite(parsed.exp) ||
      parsed.exp <= Date.now()
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function extractAdminToken(req) {
  const rawAdminHeader = req.headers['x-admin-token'];
  if (typeof rawAdminHeader === 'string' && rawAdminHeader.trim()) {
    return rawAdminHeader.trim();
  }

  const rawAuthHeader = req.headers.authorization;
  if (typeof rawAuthHeader === 'string') {
    const match = rawAuthHeader.trim().match(/^bearer\s+(.+)$/i);
    if (match && match[1].trim()) {
      return match[1].trim();
    }
  }

  return '';
}

export async function register(req, res) {
  try {
    const body =
      req.body && typeof req.body === 'object' && !Array.isArray(req.body)
        ? req.body
        : {};

    const errors = [];
    const rawName = typeof body.full_name === 'string' ? body.full_name.trim() : '';
    const rawEmail = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const rawPhone =
      body.phone_number === undefined || body.phone_number === null
        ? null
        : typeof body.phone_number === 'string'
          ? body.phone_number.trim() || null
          : null;

    if (!rawName) {
      errors.push('full_name wajib diisi');
    } else if (rawName.length > 255) {
      errors.push('full_name maksimal 255 karakter');
    }

    if (!isValidEmail(rawEmail) || rawEmail.length > 255) {
      errors.push('Format email tidak valid');
    }

    if (
      body.phone_number !== undefined &&
      body.phone_number !== null &&
      typeof body.phone_number !== 'string'
    ) {
      errors.push('phone_number harus berupa teks');
    } else if (rawPhone && rawPhone.length > 50) {
      errors.push('phone_number maksimal 50 karakter');
    }

    const pwCheck = validatePassword(body.password);
    if (pwCheck.error) {
      errors.push(pwCheck.error);
    }

    if (errors.length > 0) {
      return sendError(res, 400, errors[0], errors);
    }

    if (rawEmail === SPECIAL_ADMIN_EMAIL) {
      return sendError(res, 409, 'Email sudah terdaftar');
    }

    const passwordHash = hashPassword(pwCheck.value);

    const existing = await pool.query(
      'SELECT * FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1',
      [rawEmail],
    );

    if (existing.rows.length > 0) {
      const existingUser = existing.rows[0];
      if (existingUser.password_hash) {
        return sendError(res, 409, 'Email sudah terdaftar');
      }

      // Upgrade a guest profile that was auto-created during booking without a password
      const upgraded = await pool.query(
        `UPDATE users
         SET full_name = $1,
             phone_number = COALESCE($2, phone_number),
             password_hash = $3,
             role = CASE
               WHEN LOWER(COALESCE(role, '')) = 'admin' THEN 'customer'
               ELSE COALESCE(role, 'customer')
             END
         WHERE id = $4 AND password_hash IS NULL
         RETURNING id, full_name, email, phone_number, role, created_at`,
        [rawName, rawPhone, passwordHash, existingUser.id],
      );

      if (upgraded.rows.length === 0) {
        return sendError(res, 409, 'Email sudah terdaftar');
      }

      return sendSuccess(
        res,
        201,
        'Akun berhasil dibuat',
        sanitizeUser(upgraded.rows[0]),
      );
    }

    const inserted = await pool.query(
      `INSERT INTO users (full_name, email, phone_number, role, password_hash)
       VALUES ($1, $2, $3, 'customer', $4)
       RETURNING id, full_name, email, phone_number, role, created_at`,
      [rawName, rawEmail, rawPhone, passwordHash],
    );

    return sendSuccess(
      res,
      201,
      'Akun berhasil dibuat',
      sanitizeUser(inserted.rows[0]),
    );
  } catch (error) {
    if (error?.code === '23505') {
      return sendError(res, 409, 'Email sudah terdaftar');
    }
    return handleDbError(res, error, 'auth.register');
  }
}

export async function login(req, res) {
  try {
    const body =
      req.body && typeof req.body === 'object' && !Array.isArray(req.body)
        ? req.body
        : {};

    const rawEmail = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const rawPassword = typeof body.password === 'string' ? body.password : '';

    if (!isValidEmail(rawEmail) || rawEmail.length > 255) {
      return sendError(res, 400, 'Format email tidak valid');
    }

    if (!rawPassword) {
      return sendError(res, 400, 'Password wajib diisi');
    }

    // Special admin account login
    if (rawEmail === SPECIAL_ADMIN_EMAIL) {
      if (!safeEquals(rawPassword, SPECIAL_ADMIN_PASSWORD)) {
        return sendError(res, 401, 'Email atau password akun khusus admin salah');
      }

      const existing = await pool.query(
        'SELECT * FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1',
        [SPECIAL_ADMIN_EMAIL],
      );

      let adminUser;
      const adminPasswordHash = hashPassword(SPECIAL_ADMIN_PASSWORD);

      if (existing.rows.length === 0) {
        try {
          const inserted = await pool.query(
            `INSERT INTO users (full_name, email, phone_number, role, password_hash)
             VALUES ($1, $2, $3, 'admin', $4)
             RETURNING id, full_name, email, phone_number, role, created_at`,
            ['Admin Marsalane', SPECIAL_ADMIN_EMAIL, '+6285337582425', adminPasswordHash],
          );
          adminUser = inserted.rows[0];
        } catch (insertError) {
          if (insertError?.code !== '23505') {
            throw insertError;
          }
          const refetched = await pool.query(
            'SELECT * FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1',
            [SPECIAL_ADMIN_EMAIL],
          );
          if (refetched.rows.length === 0) {
            throw insertError;
          }
          if (
            String(refetched.rows[0].role || '').toLowerCase() !== 'admin' ||
            !refetched.rows[0].password_hash
          ) {
            const updated = await pool.query(
              `UPDATE users
               SET role = 'admin', password_hash = COALESCE(password_hash, $2)
               WHERE id = $1
               RETURNING id, full_name, email, phone_number, role, created_at`,
              [refetched.rows[0].id, adminPasswordHash],
            );
            adminUser = updated.rows[0];
          } else {
            adminUser = refetched.rows[0];
          }
        }
      } else if (
        String(existing.rows[0].role || '').toLowerCase() !== 'admin' ||
        !existing.rows[0].password_hash
      ) {
        const updated = await pool.query(
          `UPDATE users
           SET role = 'admin', password_hash = COALESCE(password_hash, $2)
           WHERE id = $1
           RETURNING id, full_name, email, phone_number, role, created_at`,
          [existing.rows[0].id, adminPasswordHash],
        );
        adminUser = updated.rows[0];
      } else {
        adminUser = existing.rows[0];
      }

      const adminToken = createAdminToken(SPECIAL_ADMIN_EMAIL);
      return sendSuccess(res, 200, 'Login admin berhasil', {
        user: sanitizeUser(adminUser),
        isAdmin: true,
        adminToken,
      });
    }

    // Regular user login (strictly verified against stored password_hash and treated as non-admin)
    const found = await pool.query(
      'SELECT * FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1',
      [rawEmail],
    );

    if (found.rows.length === 0) {
      return sendError(
        res,
        404,
        'Akun dengan email tersebut belum terdaftar. Silakan buat akun terlebih dahulu di halaman Register.',
      );
    }

    const row = found.rows[0];
    if (!row.password_hash) {
      return sendError(
        res,
        401,
        'Akun ini belum memiliki password. Silakan buat password di halaman Register menggunakan email yang sama.',
      );
    }

    if (!verifyPassword(rawPassword, row.password_hash)) {
      return sendError(res, 401, 'Email atau password salah');
    }

    const cleanRow = sanitizeUser(row);
    const safeUser = {
      ...cleanRow,
      role:
        String(cleanRow.role || '').toLowerCase() === 'admin'
          ? 'customer'
          : cleanRow.role || 'customer',
    };

    return sendSuccess(res, 200, 'Login berhasil', {
      user: safeUser,
      isAdmin: false,
      adminToken: null,
    });
  } catch (error) {
    return handleDbError(res, error, 'auth.login');
  }
}

export function verifyAdminSession(req, res) {
  const headerToken = extractAdminToken(req);

  const verified = verifyAdminTokenString(headerToken);
  if (!verified) {
    return sendError(
      res,
      403,
      'Akses ditolak: hanya akun khusus admin yang diizinkan mengakses halaman ini',
    );
  }

  return sendSuccess(res, 200, 'Sesi akun khusus admin valid', {
    isAdmin: true,
    email: verified.email,
  });
}
