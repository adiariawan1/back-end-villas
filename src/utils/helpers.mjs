const MAX_PG_INT = 2147483647;
const DIGITS_REGEX = /^\d+$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function sendSuccess(res, statusCode, message, data = null, meta = undefined) {
  const payload = { success: true, message, data };
  if (meta !== undefined) {
    payload.meta = meta;
  }
  return res.status(statusCode).json(payload);
}

export function sendError(res, statusCode, message, details = undefined) {
  const payload = { success: false, message };
  if (details !== undefined) {
    payload.details = details;
  }
  return res.status(statusCode).json(payload);
}

export function handleDbError(res, error, context = 'database operation') {
  switch (error?.code) {
    case '22P02':
      return sendError(res, 400, 'Format input atau ID tidak valid');
    case '23505':
      return sendError(res, 409, 'Data duplikat: nilai unik sudah digunakan');
    case '23503':
      return sendError(res, 409, 'Operasi ditolak karena keterkaitan referensi data');
    case '23502':
      return sendError(res, 400, 'Field wajib tidak boleh kosong');
    case '23514':
      return sendError(res, 400, 'Nilai input tidak memenuhi aturan validasi database');
    case '22001':
      return sendError(res, 400, 'Panjang teks melebihi batas maksimal');
    case '22003':
      return sendError(res, 400, 'Nilai angka di luar batas yang diizinkan');
    case '22007':
    case '22008':
      return sendError(res, 400, 'Format tanggal atau waktu tidak valid');
    default:
      console.error(`[${context}]`, error);
      return sendError(res, 500, 'Internal server error');
  }
}

export function parsePositiveInt(value) {
  if (typeof value === 'number') {
    return Number.isInteger(value) && value >= 1 && value <= MAX_PG_INT ? value : null;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!DIGITS_REGEX.test(trimmed)) {
      return null;
    }
    const parsed = Number(trimmed);
    return Number.isInteger(parsed) && parsed >= 1 && parsed <= MAX_PG_INT ? parsed : null;
  }
  return null;
}

export function parseNonNegativeInt(value) {
  if (typeof value === 'number') {
    if (Number.isInteger(value) && value >= 0 && value <= MAX_PG_INT) {
      return value === 0 ? 0 : value;
    }
    return null;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!DIGITS_REGEX.test(trimmed)) {
      return null;
    }
    const parsed = Number(trimmed);
    return Number.isInteger(parsed) && parsed >= 0 && parsed <= MAX_PG_INT ? parsed : null;
  }
  return null;
}

export function parseFiniteNumber(value) {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      return null;
    }
    return value === 0 ? 0 : value;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed === '') {
      return null;
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) {
      return null;
    }
    return parsed === 0 ? 0 : parsed;
  }
  return null;
}

export function parseBoolean(value) {
  if (typeof value === 'boolean') {
    return value;
  }
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (normalized === 'true') {
      return true;
    }
    if (normalized === 'false') {
      return false;
    }
  }
  return null;
}

export function isValidEmail(value) {
  return typeof value === 'string' && EMAIL_REGEX.test(value.trim());
}

export function isValidDateString(value) {
  if (typeof value !== 'string' || !DATE_REGEX.test(value)) {
    return false;
  }
  const [year, month, day] = value.split('-').map(Number);
  if (year < 1) {
    return false;
  }
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCFullYear(year, month - 1, day);
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function isValidTimestampString(value) {
  if (typeof value !== 'string') {
    return false;
  }
  const trimmed = value.trim();
  if (trimmed === '' || DIGITS_REGEX.test(trimmed)) {
    return false;
  }
  const isoDatePrefix = trimmed.match(/^(\d{4}-\d{2}-\d{2})(?:$|[T\s])/);
  if (isoDatePrefix && !isValidDateString(isoDatePrefix[1])) {
    return false;
  }
  return !Number.isNaN(Date.parse(trimmed));
}

export function parsePagination(query = {}) {
  const safeQuery = query && typeof query === 'object' ? query : {};

  let limit = null;
  if (safeQuery.limit !== undefined && safeQuery.limit !== '') {
    const parsedLimit = parsePositiveInt(safeQuery.limit);
    if (parsedLimit === null || parsedLimit > 100) {
      return {
        limit: null,
        offset: 0,
        error: 'Parameter limit harus berupa bilangan bulat antara 1 dan 100',
      };
    }
    limit = parsedLimit;
  }

  let offset = 0;
  if (safeQuery.offset !== undefined && safeQuery.offset !== '') {
    const parsedOffset = parseNonNegativeInt(safeQuery.offset);
    if (parsedOffset === null) {
      return {
        limit: null,
        offset: 0,
        error: 'Parameter offset harus berupa bilangan bulat >= 0',
      };
    }
    offset = parsedOffset;
  }

  return { limit, offset, error: null };
}
