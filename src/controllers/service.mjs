import { pool } from '../config/connect.mjs';
import {
  sendSuccess,
  sendError,
  handleDbError,
  parsePositiveInt,
  parseFiniteNumber,
  parseBoolean,
  parsePagination,
} from '../utils/helpers.mjs';

const MAX_HARGA_DASAR = 9999999999.99;

const SERVICE_WITH_FOTOS_SELECT = `
  SELECT
    s.*,
    COALESCE(
      (
        SELECT json_agg(f ORDER BY f.urutan ASC, f.id ASC)
        FROM fotos f
        WHERE f.service_id = s.id
      ),
      '[]'::json
    ) AS fotos
  FROM services s
`;

function hasField(obj, key) {
  return (
    typeof obj === 'object' &&
    obj !== null &&
    !Array.isArray(obj) &&
    Object.hasOwn(obj, key) &&
    obj[key] !== undefined
  );
}

function escapeLikePattern(value) {
  return value.replaceAll('\\', '\\\\').replaceAll('%', '\\%').replaceAll('_', '\\_');
}

function validateServiceFields(body, { isPartial }) {
  const data = {};
  const errors = [];

  if (!isPartial || hasField(body, 'nama_service')) {
    if (typeof body.nama_service !== 'string' || body.nama_service.trim().length === 0) {
      errors.push('nama_service wajib diisi berupa teks yang tidak kosong');
    } else {
      const trimmed = body.nama_service.trim();
      if (trimmed.length > 255) {
        errors.push('nama_service maksimal 255 karakter');
      } else {
        data.nama_service = trimmed;
      }
    }
  }

  if (!isPartial || hasField(body, 'kategori')) {
    if (typeof body.kategori !== 'string' || body.kategori.trim().length === 0) {
      errors.push('kategori wajib diisi berupa teks yang tidak kosong');
    } else {
      const trimmed = body.kategori.trim();
      if (trimmed.length > 100) {
        errors.push('kategori maksimal 100 karakter');
      } else {
        data.kategori = trimmed;
      }
    }
  }

  if (!isPartial || hasField(body, 'harga_dasar')) {
    const parsed = parseFiniteNumber(body.harga_dasar);
    if (parsed === null || parsed < 0) {
      errors.push('harga_dasar wajib berupa angka >= 0');
    } else {
      const rounded = Number(parsed.toFixed(2));
      if (!Number.isFinite(rounded) || rounded > MAX_HARGA_DASAR) {
        errors.push(`harga_dasar maksimal ${MAX_HARGA_DASAR}`);
      } else {
        data.harga_dasar = rounded === 0 ? 0 : rounded;
      }
    }
  }

  if (!isPartial || hasField(body, 'kapasitas_maks_tamu')) {
    const parsed = parsePositiveInt(body.kapasitas_maks_tamu);
    if (parsed === null) {
      errors.push('kapasitas_maks_tamu wajib berupa bilangan bulat >= 1');
    } else {
      data.kapasitas_maks_tamu = parsed;
    }
  }

  if (hasField(body, 'deskripsi')) {
    if (body.deskripsi === null) {
      data.deskripsi = null;
    } else if (typeof body.deskripsi === 'string') {
      data.deskripsi = body.deskripsi.trim();
    } else {
      errors.push('deskripsi harus berupa teks atau null');
    }
  } else if (!isPartial) {
    data.deskripsi = null;
  }

  if (hasField(body, 'spesialisasi_fasilitas')) {
    if (body.spesialisasi_fasilitas === null) {
      data.spesialisasi_fasilitas = null;
    } else if (typeof body.spesialisasi_fasilitas === 'string') {
      data.spesialisasi_fasilitas = body.spesialisasi_fasilitas.trim();
    } else {
      errors.push('spesialisasi_fasilitas harus berupa teks atau null');
    }
  } else if (!isPartial) {
    data.spesialisasi_fasilitas = null;
  }

  if (hasField(body, 'lokasi')) {
    if (body.lokasi === null) {
      data.lokasi = null;
    } else if (typeof body.lokasi === 'string') {
      const trimmed = body.lokasi.trim();
      if (trimmed.length > 255) {
        errors.push('lokasi maksimal 255 karakter');
      } else {
        data.lokasi = trimmed;
      }
    } else {
      errors.push('lokasi harus berupa teks atau null');
    }
  } else if (!isPartial) {
    data.lokasi = null;
  }

  if (hasField(body, 'is_active')) {
    const parsed = parseBoolean(body.is_active);
    if (parsed === null) {
      errors.push('is_active harus berupa boolean (true atau false)');
    } else {
      data.is_active = parsed;
    }
  } else if (!isPartial) {
    data.is_active = true;
  }

  return { data, errors };
}

export async function getAllServices(req, res) {
  try {
    const query = req.query ?? {};
    const conditions = [];
    const params = [];

    if (query.kategori !== undefined) {
      if (typeof query.kategori !== 'string') {
        return sendError(res, 400, 'Parameter kategori harus berupa teks');
      }
      const kategori = query.kategori.trim();
      if (kategori !== '') {
        params.push(kategori);
        conditions.push(`LOWER(s.kategori) = LOWER($${params.length})`);
      }
    }

    if (query.lokasi !== undefined) {
      if (typeof query.lokasi !== 'string') {
        return sendError(res, 400, 'Parameter lokasi harus berupa teks');
      }
      const lokasi = query.lokasi.trim();
      if (lokasi !== '') {
        params.push(`%${escapeLikePattern(lokasi)}%`);
        conditions.push(`s.lokasi ILIKE $${params.length} ESCAPE '\\'`);
      }
    }

    if (query.search !== undefined) {
      if (typeof query.search !== 'string') {
        return sendError(res, 400, 'Parameter search harus berupa teks');
      }
      const search = query.search.trim();
      if (search !== '') {
        params.push(`%${escapeLikePattern(search)}%`);
        const idx = params.length;
        conditions.push(
          `(s.nama_service ILIKE $${idx} ESCAPE '\\' OR s.deskripsi ILIKE $${idx} ESCAPE '\\' OR s.lokasi ILIKE $${idx} ESCAPE '\\' OR s.spesialisasi_fasilitas ILIKE $${idx} ESCAPE '\\')`
        );
      }
    }

    if (query.is_active !== undefined && query.is_active !== '') {
      const isActive = parseBoolean(query.is_active);
      if (isActive === null) {
        return sendError(res, 400, 'Parameter is_active harus berupa boolean (true atau false)');
      }
      params.push(isActive);
      conditions.push(`s.is_active = $${params.length}`);
    }

    let minHarga = null;
    if (query.min_harga !== undefined && query.min_harga !== '') {
      const parsed = parseFiniteNumber(query.min_harga);
      if (parsed === null || parsed < 0) {
        return sendError(res, 400, 'Parameter min_harga harus berupa angka >= 0');
      }
      minHarga = parsed === 0 ? 0 : parsed;
    }

    let maxHarga = null;
    if (query.max_harga !== undefined && query.max_harga !== '') {
      const parsed = parseFiniteNumber(query.max_harga);
      if (parsed === null || parsed < 0) {
        return sendError(res, 400, 'Parameter max_harga harus berupa angka >= 0');
      }
      maxHarga = parsed === 0 ? 0 : parsed;
    }

    if (minHarga !== null && maxHarga !== null && minHarga > maxHarga) {
      return sendError(res, 400, 'Parameter min_harga tidak boleh lebih besar dari max_harga');
    }

    if (minHarga !== null) {
      params.push(minHarga);
      conditions.push(`s.harga_dasar >= $${params.length}`);
    }

    if (maxHarga !== null) {
      params.push(maxHarga);
      conditions.push(`s.harga_dasar <= $${params.length}`);
    }

    if (query.min_tamu !== undefined && query.min_tamu !== '') {
      const minTamu = parsePositiveInt(query.min_tamu);
      if (minTamu === null) {
        return sendError(res, 400, 'Parameter min_tamu harus berupa bilangan bulat positif');
      }
      params.push(minTamu);
      conditions.push(`s.kapasitas_maks_tamu >= $${params.length}`);
    }

    const { limit, offset, error: paginationError } = parsePagination(query);
    if (paginationError) {
      return sendError(res, 400, paginationError);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const queryParams = [...params];
    let paginationClause = '';
    let meta;

    if (limit !== null) {
      const countResult = await pool.query(
        `SELECT COUNT(*)::int AS total FROM services s ${whereClause}`,
        params
      );
      const total = Number(countResult.rows[0]?.total ?? 0);
      meta = { total, limit, offset };

      queryParams.push(limit);
      paginationClause += ` LIMIT $${queryParams.length}`;
      queryParams.push(offset);
      paginationClause += ` OFFSET $${queryParams.length}`;
    } else if (offset > 0) {
      queryParams.push(offset);
      paginationClause += ` OFFSET $${queryParams.length}`;
    }

    const result = await pool.query(
      `${SERVICE_WITH_FOTOS_SELECT} ${whereClause} ORDER BY s.created_at DESC, s.id DESC${paginationClause}`,
      queryParams
    );

    return sendSuccess(res, 200, 'Data service berhasil diambil', result.rows, meta);
  } catch (error) {
    return handleDbError(res, error, 'getAllServices');
  }
}

export async function getServiceById(req, res) {
  try {
    const id = parsePositiveInt(req.params?.id);
    if (id === null) {
      return sendError(res, 400, 'ID service tidak valid');
    }

    const result = await pool.query(`${SERVICE_WITH_FOTOS_SELECT} WHERE s.id = $1`, [id]);
    if (result.rows.length === 0) {
      return sendError(res, 404, 'Service tidak ditemukan');
    }

    return sendSuccess(res, 200, 'Data service berhasil diambil', result.rows[0]);
  } catch (error) {
    return handleDbError(res, error, 'getServiceById');
  }
}

export async function createService(req, res) {
  try {
    const body = req.body ?? {};
    const { data, errors } = validateServiceFields(body, { isPartial: false });

    if (errors.length > 0) {
      return sendError(res, 400, errors.join('; '), errors);
    }

    const result = await pool.query(
      `INSERT INTO services (
        nama_service,
        kategori,
        deskripsi,
        spesialisasi_fasilitas,
        lokasi,
        harga_dasar,
        kapasitas_maks_tamu,
        is_active
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING *`,
      [
        data.nama_service,
        data.kategori,
        data.deskripsi,
        data.spesialisasi_fasilitas,
        data.lokasi,
        data.harga_dasar,
        data.kapasitas_maks_tamu,
        data.is_active,
      ]
    );

    return sendSuccess(res, 201, 'Service berhasil dibuat', result.rows[0]);
  } catch (error) {
    return handleDbError(res, error, 'createService');
  }
}

export async function updateService(req, res) {
  try {
    const id = parsePositiveInt(req.params?.id);
    if (id === null) {
      return sendError(res, 400, 'ID service tidak valid');
    }

    const body = req.body ?? {};
    const { data, errors } = validateServiceFields(body, { isPartial: true });

    if (errors.length > 0) {
      return sendError(res, 400, errors.join('; '), errors);
    }

    const entries = Object.entries(data);
    if (entries.length === 0) {
      return sendError(res, 400, 'Minimal satu field harus diberikan untuk diperbarui');
    }

    const setClauses = [];
    const values = [];
    for (const [column, value] of entries) {
      values.push(value);
      setClauses.push(`${column} = $${values.length}`);
    }
    values.push(id);

    const result = await pool.query(
      `UPDATE services SET ${setClauses.join(', ')} WHERE id = $${values.length} RETURNING *`,
      values
    );

    if (result.rows.length === 0) {
      return sendError(res, 404, 'Service tidak ditemukan');
    }

    return sendSuccess(res, 200, 'Service berhasil diperbarui', result.rows[0]);
  } catch (error) {
    return handleDbError(res, error, 'updateService');
  }
}

export async function deleteService(req, res) {
  try {
    const id = parsePositiveInt(req.params?.id);
    if (id === null) {
      return sendError(res, 400, 'ID service tidak valid');
    }

    const result = await pool.query('DELETE FROM services WHERE id = $1 RETURNING *', [id]);
    if (result.rows.length === 0) {
      return sendError(res, 404, 'Service tidak ditemukan');
    }

    return sendSuccess(res, 200, 'Service berhasil dihapus', result.rows[0]);
  } catch (error) {
    if (error?.code === '23503') {
      return sendError(res, 409, 'Service tidak dapat dihapus karena masih memiliki pesanan');
    }
    return handleDbError(res, error, 'deleteService');
  }
}
