import { pool } from '../config/connect.mjs';
import {
  sendSuccess,
  sendError,
  handleDbError,
  parsePositiveInt,
  parseNonNegativeInt,
  parsePagination,
} from '../utils/helpers.mjs';

function hasField(obj, key) {
  return (
    typeof obj === 'object' &&
    obj !== null &&
    !Array.isArray(obj) &&
    Object.hasOwn(obj, key) &&
    obj[key] !== undefined
  );
}

function validateFotoFields(body, { isPartial }) {
  const data = {};
  const errors = [];

  if (!isPartial || hasField(body, 'service_id')) {
    const parsed = parsePositiveInt(body.service_id);
    if (parsed === null) {
      errors.push('service_id wajib berupa bilangan bulat positif');
    } else {
      data.service_id = parsed;
    }
  }

  if (!isPartial || hasField(body, 'url_foto')) {
    if (typeof body.url_foto !== 'string' || body.url_foto.trim().length === 0) {
      errors.push('url_foto wajib diisi berupa teks yang tidak kosong');
    } else {
      const trimmedUrl = body.url_foto.trim();
      if (!/^(?:https?:\/\/|\/(?!\/))/i.test(trimmedUrl)) {
        errors.push('url_foto harus berupa URL http(s):// atau path relatif yang diawali /');
      } else {
        data.url_foto = trimmedUrl;
      }
    }
  }

  if (hasField(body, 'caption')) {
    if (body.caption === null) {
      data.caption = null;
    } else if (typeof body.caption === 'string') {
      const trimmed = body.caption.trim();
      if (trimmed.length > 255) {
        errors.push('caption maksimal 255 karakter');
      } else {
        data.caption = trimmed;
      }
    } else {
      errors.push('caption harus berupa teks atau null');
    }
  } else if (!isPartial) {
    data.caption = null;
  }

  if (hasField(body, 'urutan')) {
    const parsed = parseNonNegativeInt(body.urutan);
    if (parsed === null) {
      errors.push('urutan harus berupa bilangan bulat >= 0');
    } else {
      data.urutan = parsed;
    }
  } else if (!isPartial) {
    data.urutan = 0;
  }

  return { data, errors };
}

export async function getAllFotos(req, res) {
  try {
    const query = req.query ?? {};
    const conditions = [];
    const params = [];
    let isFilteredByService = false;

    if (query.service_id !== undefined && query.service_id !== '') {
      const serviceId = parsePositiveInt(query.service_id);
      if (serviceId === null) {
        return sendError(res, 400, 'Parameter service_id tidak valid');
      }
      params.push(serviceId);
      conditions.push(`service_id = $${params.length}`);
      isFilteredByService = true;
    }

    const { limit, offset, error: paginationError } = parsePagination(query);
    if (paginationError) {
      return sendError(res, 400, paginationError);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const orderBy = isFilteredByService ? 'urutan ASC, id ASC' : 'service_id ASC, urutan ASC, id ASC';
    const queryParams = [...params];
    let paginationClause = '';
    let meta;

    if (limit !== null) {
      const countResult = await pool.query(
        `SELECT COUNT(*)::int AS total FROM fotos ${whereClause}`,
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
      `SELECT * FROM fotos ${whereClause} ORDER BY ${orderBy}${paginationClause}`,
      queryParams
    );

    return sendSuccess(res, 200, 'Data foto berhasil diambil', result.rows, meta);
  } catch (error) {
    return handleDbError(res, error, 'getAllFotos');
  }
}

export async function getFotosByServiceId(req, res) {
  try {
    const serviceId = parsePositiveInt(req.params?.serviceId);
    if (serviceId === null) {
      return sendError(res, 400, 'ID service tidak valid');
    }

    const serviceResult = await pool.query('SELECT id FROM services WHERE id = $1', [serviceId]);
    if (serviceResult.rows.length === 0) {
      return sendError(res, 404, 'Service tidak ditemukan');
    }

    const result = await pool.query(
      'SELECT * FROM fotos WHERE service_id = $1 ORDER BY urutan ASC, id ASC',
      [serviceId]
    );

    return sendSuccess(res, 200, 'Data foto service berhasil diambil', result.rows);
  } catch (error) {
    return handleDbError(res, error, 'getFotosByServiceId');
  }
}

export async function getFotoById(req, res) {
  try {
    const id = parsePositiveInt(req.params?.id);
    if (id === null) {
      return sendError(res, 400, 'ID foto tidak valid');
    }

    const result = await pool.query('SELECT * FROM fotos WHERE id = $1', [id]);
    if (result.rows.length === 0) {
      return sendError(res, 404, 'Foto tidak ditemukan');
    }

    return sendSuccess(res, 200, 'Data foto berhasil diambil', result.rows[0]);
  } catch (error) {
    return handleDbError(res, error, 'getFotoById');
  }
}

export async function createFoto(req, res) {
  try {
    const body = req.body ?? {};
    const { data, errors } = validateFotoFields(body, { isPartial: false });

    if (errors.length > 0) {
      return sendError(res, 400, errors.join('; '), errors);
    }

    const serviceResult = await pool.query('SELECT id FROM services WHERE id = $1', [
      data.service_id,
    ]);
    if (serviceResult.rows.length === 0) {
      return sendError(res, 404, 'Service tidak ditemukan');
    }

    const result = await pool.query(
      `INSERT INTO fotos (service_id, url_foto, caption, urutan)
      VALUES ($1, $2, $3, $4)
      RETURNING *`,
      [data.service_id, data.url_foto, data.caption, data.urutan]
    );

    return sendSuccess(res, 201, 'Foto berhasil dibuat', result.rows[0]);
  } catch (error) {
    return handleDbError(res, error, 'createFoto');
  }
}

export async function updateFoto(req, res) {
  try {
    const id = parsePositiveInt(req.params?.id);
    if (id === null) {
      return sendError(res, 400, 'ID foto tidak valid');
    }

    const body = req.body ?? {};
    const { data, errors } = validateFotoFields(body, { isPartial: true });

    if (errors.length > 0) {
      return sendError(res, 400, errors.join('; '), errors);
    }

    const entries = Object.entries(data);
    if (entries.length === 0) {
      return sendError(res, 400, 'Minimal satu field harus diberikan untuk diperbarui');
    }

    if (Object.hasOwn(data, 'service_id')) {
      const serviceResult = await pool.query('SELECT id FROM services WHERE id = $1', [
        data.service_id,
      ]);
      if (serviceResult.rows.length === 0) {
        return sendError(res, 404, 'Service tidak ditemukan');
      }
    }

    const setClauses = [];
    const values = [];
    for (const [column, value] of entries) {
      values.push(value);
      setClauses.push(`${column} = $${values.length}`);
    }
    values.push(id);

    const result = await pool.query(
      `UPDATE fotos SET ${setClauses.join(', ')} WHERE id = $${values.length} RETURNING *`,
      values
    );

    if (result.rows.length === 0) {
      return sendError(res, 404, 'Foto tidak ditemukan');
    }

    return sendSuccess(res, 200, 'Foto berhasil diperbarui', result.rows[0]);
  } catch (error) {
    return handleDbError(res, error, 'updateFoto');
  }
}

export async function deleteFoto(req, res) {
  try {
    const id = parsePositiveInt(req.params?.id);
    if (id === null) {
      return sendError(res, 400, 'ID foto tidak valid');
    }

    const result = await pool.query('DELETE FROM fotos WHERE id = $1 RETURNING *', [id]);
    if (result.rows.length === 0) {
      return sendError(res, 404, 'Foto tidak ditemukan');
    }

    return sendSuccess(res, 200, 'Foto berhasil dihapus', result.rows[0]);
  } catch (error) {
    return handleDbError(res, error, 'deleteFoto');
  }
}
