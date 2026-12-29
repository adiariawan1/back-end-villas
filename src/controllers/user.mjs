import { pool } from '../config/connect.mjs';
import {
  sendSuccess,
  sendError,
  handleDbError,
  parsePositiveInt,
  isValidEmail,
  parsePagination,
} from '../utils/helpers.mjs';
import { hashPassword, sanitizeUser, validatePassword } from '../utils/password.mjs';

const DEFAULT_ROLE = 'customer';
const SAFE_USER_COLUMNS = 'id, full_name, email, phone_number, role, created_at';
const MAX_NAME_LENGTH = 255;
const MAX_EMAIL_LENGTH = 255;
const MAX_PHONE_LENGTH = 50;
const MAX_ROLE_LENGTH = 50;

function hasField(obj, key) {
  return Object.hasOwn(obj, key) && obj[key] !== undefined;
}

function escapeLikePattern(value) {
  return value.replaceAll('\\', '\\\\').replaceAll('%', '\\%').replaceAll('_', '\\_');
}

function validateFullName(value) {
  if (typeof value !== 'string') {
    return { error: 'full_name harus berupa teks dan tidak boleh kosong' };
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return { error: 'full_name harus berupa teks dan tidak boleh kosong' };
  }
  if (trimmed.length > MAX_NAME_LENGTH) {
    return { error: `full_name maksimal ${MAX_NAME_LENGTH} karakter` };
  }
  return { value: trimmed };
}

function validateEmail(value) {
  if (!isValidEmail(value)) {
    return { error: 'Format email tidak valid' };
  }
  const normalized = value.trim().toLowerCase();
  if (normalized.length > MAX_EMAIL_LENGTH) {
    return { error: `email maksimal ${MAX_EMAIL_LENGTH} karakter` };
  }
  return { value: normalized };
}

function validatePhoneNumber(value) {
  if (value === null) {
    return { value: null };
  }
  if (typeof value !== 'string') {
    return { error: 'phone_number harus berupa teks' };
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return { value: null };
  }
  if (trimmed.length > MAX_PHONE_LENGTH) {
    return { error: `phone_number maksimal ${MAX_PHONE_LENGTH} karakter` };
  }
  return { value: trimmed };
}

function validateRole(value) {
  if (typeof value !== 'string') {
    return { error: 'role harus berupa teks dan tidak boleh kosong' };
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return { error: 'role harus berupa teks dan tidak boleh kosong' };
  }
  if (trimmed.length > MAX_ROLE_LENGTH) {
    return { error: `role maksimal ${MAX_ROLE_LENGTH} karakter` };
  }
  return { value: trimmed };
}

export async function getAllUsers(req, res) {
  try {
    const query = req.query ?? {};
    const { limit, offset, error: paginationError } = parsePagination(query);
    if (paginationError) {
      return sendError(res, 400, paginationError);
    }

    if (query.role !== undefined && typeof query.role !== 'string') {
      return sendError(res, 400, 'Parameter role harus berupa teks');
    }
    if (query.search !== undefined && typeof query.search !== 'string') {
      return sendError(res, 400, 'Parameter search harus berupa teks');
    }

    const conditions = [];
    const params = [];

    const role = query.role?.trim();
    if (role) {
      params.push(role);
      conditions.push(`role = $${params.length}`);
    }

    const search = query.search?.trim();
    if (search) {
      params.push(`%${escapeLikePattern(search)}%`);
      const idx = params.length;
      conditions.push(`(full_name ILIKE $${idx} ESCAPE '\\' OR email ILIKE $${idx} ESCAPE '\\')`);
    }

    const whereClause = conditions.length > 0 ? ` WHERE ${conditions.join(' AND ')}` : '';

    if (limit !== null) {
      const countResult = await pool.query(
        `SELECT COUNT(*) AS total FROM users${whereClause}`,
        params,
      );
      const total = Number.parseInt(
        countResult.rows[0]?.total ?? countResult.rows[0]?.count ?? 0,
        10,
      );

      const dataParams = [...params, limit, offset];
      const dataResult = await pool.query(
        `SELECT ${SAFE_USER_COLUMNS} FROM users${whereClause} ORDER BY created_at DESC, id DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        dataParams,
      );

      return sendSuccess(
        res,
        200,
        'Daftar user berhasil diambil',
        dataResult.rows.map(sanitizeUser),
        {
          total,
          limit,
          offset,
        },
      );
    }

    const dataParams = [...params];
    let sql = `SELECT ${SAFE_USER_COLUMNS} FROM users${whereClause} ORDER BY created_at DESC, id DESC`;
    if (offset > 0) {
      dataParams.push(offset);
      sql += ` OFFSET $${dataParams.length}`;
    }

    const result = await pool.query(sql, dataParams);

    return sendSuccess(
      res,
      200,
      'Daftar user berhasil diambil',
      result.rows.map(sanitizeUser),
    );
  } catch (error) {
    return handleDbError(res, error, 'getAllUsers');
  }
}

export async function getUserById(req, res) {
  try {
    const id = parsePositiveInt(req.params?.id);
    if (id === null) {
      return sendError(res, 400, 'ID user tidak valid');
    }

    const result = await pool.query(`SELECT ${SAFE_USER_COLUMNS} FROM users WHERE id = $1`, [id]);
    if (result.rows.length === 0) {
      return sendError(res, 404, 'User tidak ditemukan');
    }

    return sendSuccess(res, 200, 'Detail user berhasil diambil', sanitizeUser(result.rows[0]));
  } catch (error) {
    return handleDbError(res, error, 'getUserById');
  }
}

export async function createUser(req, res) {
  try {
    const body = req.body ?? {};
    if (typeof body !== 'object' || Array.isArray(body)) {
      return sendError(res, 400, 'Body request harus berupa objek JSON');
    }

    const errors = [];
    let fullName;
    let email;
    let phoneNumber = null;
    let role = DEFAULT_ROLE;
    let passwordHash = null;

    if (!hasField(body, 'full_name')) {
      errors.push('full_name wajib diisi');
    } else {
      const check = validateFullName(body.full_name);
      if (check.error) {
        errors.push(check.error);
      } else {
        fullName = check.value;
      }
    }

    if (!hasField(body, 'email')) {
      errors.push('email wajib diisi');
    } else {
      const check = validateEmail(body.email);
      if (check.error) {
        errors.push(check.error);
      } else {
        email = check.value;
      }
    }

    if (hasField(body, 'phone_number')) {
      const check = validatePhoneNumber(body.phone_number);
      if (check.error) {
        errors.push(check.error);
      } else {
        phoneNumber = check.value;
      }
    }

    if (hasField(body, 'role')) {
      const check = validateRole(body.role);
      if (check.error) {
        errors.push(check.error);
      } else {
        role = check.value;
      }
    }

    if (hasField(body, 'password') && body.password !== null) {
      const check = validatePassword(body.password);
      if (check.error) {
        errors.push(check.error);
      } else {
        passwordHash = hashPassword(check.value);
      }
    }

    if (errors.length > 0) {
      return sendError(res, 400, errors[0], errors);
    }

    const result =
      passwordHash !== null
        ? await pool.query(
            `INSERT INTO users (full_name, email, phone_number, role, password_hash)
             VALUES ($1, $2, $3, $4, $5)
             RETURNING ${SAFE_USER_COLUMNS}`,
            [fullName, email, phoneNumber, role, passwordHash],
          )
        : await pool.query(
            `INSERT INTO users (full_name, email, phone_number, role)
             VALUES ($1, $2, $3, $4)
             RETURNING ${SAFE_USER_COLUMNS}`,
            [fullName, email, phoneNumber, role],
          );

    return sendSuccess(res, 201, 'User berhasil dibuat', sanitizeUser(result.rows[0]));
  } catch (error) {
    if (error?.code === '23505') {
      return sendError(res, 409, 'Email sudah terdaftar');
    }
    return handleDbError(res, error, 'createUser');
  }
}

export async function updateUser(req, res) {
  try {
    const id = parsePositiveInt(req.params?.id);
    if (id === null) {
      return sendError(res, 400, 'ID user tidak valid');
    }

    const body = req.body ?? {};
    if (typeof body !== 'object' || Array.isArray(body)) {
      return sendError(res, 400, 'Body request harus berupa objek JSON');
    }

    const updates = [];
    const params = [];
    const errors = [];

    if (hasField(body, 'full_name')) {
      const check = validateFullName(body.full_name);
      if (check.error) {
        errors.push(check.error);
      } else {
        params.push(check.value);
        updates.push(`full_name = $${params.length}`);
      }
    }

    if (hasField(body, 'email')) {
      const check = validateEmail(body.email);
      if (check.error) {
        errors.push(check.error);
      } else {
        params.push(check.value);
        updates.push(`email = $${params.length}`);
      }
    }

    if (hasField(body, 'phone_number')) {
      const check = validatePhoneNumber(body.phone_number);
      if (check.error) {
        errors.push(check.error);
      } else {
        params.push(check.value);
        updates.push(`phone_number = $${params.length}`);
      }
    }

    if (hasField(body, 'role')) {
      const check = validateRole(body.role);
      if (check.error) {
        errors.push(check.error);
      } else {
        params.push(check.value);
        updates.push(`role = $${params.length}`);
      }
    }

    if (hasField(body, 'password') && body.password !== null) {
      const check = validatePassword(body.password);
      if (check.error) {
        errors.push(check.error);
      } else {
        params.push(hashPassword(check.value));
        updates.push(`password_hash = $${params.length}`);
      }
    }

    if (errors.length > 0) {
      return sendError(res, 400, errors[0], errors);
    }

    if (updates.length === 0) {
      return sendError(res, 400, 'Tidak ada data yang diperbarui');
    }

    params.push(id);
    const result = await pool.query(
      `UPDATE users SET ${updates.join(', ')} WHERE id = $${params.length} RETURNING ${SAFE_USER_COLUMNS}`,
      params,
    );

    if (result.rows.length === 0) {
      return sendError(res, 404, 'User tidak ditemukan');
    }

    return sendSuccess(res, 200, 'User berhasil diperbarui', sanitizeUser(result.rows[0]));
  } catch (error) {
    if (error?.code === '23505') {
      return sendError(res, 409, 'Email sudah terdaftar');
    }
    return handleDbError(res, error, 'updateUser');
  }
}

export async function deleteUser(req, res) {
  try {
    const id = parsePositiveInt(req.params?.id);
    if (id === null) {
      return sendError(res, 400, 'ID user tidak valid');
    }

    const result = await pool.query(
      `DELETE FROM users WHERE id = $1 RETURNING ${SAFE_USER_COLUMNS}`,
      [id],
    );
    if (result.rows.length === 0) {
      return sendError(res, 404, 'User tidak ditemukan');
    }

    return sendSuccess(res, 200, 'User berhasil dihapus', sanitizeUser(result.rows[0]));
  } catch (error) {
    if (error?.code === '23503') {
      return sendError(
        res,
        409,
        'User tidak dapat dihapus karena masih memiliki pesanan atau pembayaran',
      );
    }
    return handleDbError(res, error, 'deleteUser');
  }
}
