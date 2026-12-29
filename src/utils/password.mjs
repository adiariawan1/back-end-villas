import crypto from 'node:crypto';

export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 128;

const SCRYPT_PREFIX = 'scrypt';
const SCRYPT_KEYLEN = 64;
const SCRYPT_OPTIONS = { N: 16384, r: 8, p: 1 };

export function validatePassword(value) {
  if (typeof value !== 'string' || value.length === 0) {
    return { error: 'Password wajib diisi' };
  }
  if (value.trim().length === 0) {
    return { error: 'Password tidak boleh hanya berisi spasi' };
  }
  if (value.length < MIN_PASSWORD_LENGTH) {
    return { error: `Password minimal ${MIN_PASSWORD_LENGTH} karakter` };
  }
  if (value.length > MAX_PASSWORD_LENGTH) {
    return { error: `Password maksimal ${MAX_PASSWORD_LENGTH} karakter` };
  }
  return { value };
}

export function hashPassword(plainPassword) {
  const checked = validatePassword(plainPassword);
  if (checked.error) {
    throw new Error(checked.error);
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto
    .scryptSync(checked.value, salt, SCRYPT_KEYLEN, SCRYPT_OPTIONS)
    .toString('hex');
  return `${SCRYPT_PREFIX}$${salt}$${derived}`;
}

export function verifyPassword(plainPassword, storedHash) {
  if (typeof plainPassword !== 'string' || plainPassword.length === 0) {
    return false;
  }
  if (typeof storedHash !== 'string' || !storedHash) {
    return false;
  }

  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== SCRYPT_PREFIX) {
    return false;
  }
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex || !/^[0-9a-f]+$/i.test(expectedHex)) {
    return false;
  }

  try {
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    if (expectedBuf.length === 0) return false;
    const derivedBuf = crypto.scryptSync(
      plainPassword,
      salt,
      expectedBuf.length,
      SCRYPT_OPTIONS,
    );
    if (derivedBuf.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(derivedBuf, expectedBuf);
  } catch {
    return false;
  }
}

export function sanitizeUser(row) {
  if (!row || typeof row !== 'object') return row;
  const { password_hash: _ignored, ...safe } = row;
  return safe;
}
