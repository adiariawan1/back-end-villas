import { pool } from '../config/connect.mjs';
import {
  sendSuccess,
  sendError,
  handleDbError,
  parsePositiveInt,
  parseFiniteNumber,
  isValidTimestampString,
  parsePagination,
} from '../utils/helpers.mjs';

export const ALLOWED_STATUS_PEMBAYARAN = [
  'pending',
  'paid',
  'failed',
  'expired',
  'refunded',
  'cancelled',
];

const MAX_JUMLAH_BAYAR = 9999999999.99;

const PAYMENT_BASE_FROM = `
  FROM payments pay
  JOIN pesanan p ON p.id = pay.pesanan_id
  JOIN users u ON u.id = pay.user_id
`;

const PAYMENT_DETAIL_SELECT = `
  SELECT
    pay.*,
    p.kode_booking,
    p.total_harga AS pesanan_total_harga,
    p.status_pesanan,
    u.full_name AS user_name,
    u.email AS user_email
  ${PAYMENT_BASE_FROM}
`;

function escapeLike(value) {
  return value.replace(/[\\%_]/g, '\\$&');
}

function validateMetodePembayaran(value) {
  if (typeof value !== 'string') {
    return { error: 'metode_pembayaran harus berupa teks' };
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return { error: 'metode_pembayaran wajib diisi' };
  }
  if (trimmed.length > 100) {
    return { error: 'metode_pembayaran maksimal 100 karakter' };
  }
  return { value: trimmed };
}

function validateGatewayReferenceId(value) {
  if (value === null) {
    return { value: null };
  }
  if (typeof value !== 'string') {
    return { error: 'gateway_reference_id harus berupa teks atau null' };
  }
  const trimmed = value.trim();
  if (trimmed.length > 255) {
    return { error: 'gateway_reference_id maksimal 255 karakter' };
  }
  return { value: trimmed === '' ? null : trimmed };
}

function validateJumlahBayar(value) {
  const parsed = parseFiniteNumber(value);
  if (parsed === null || parsed <= 0) {
    return { error: 'jumlah_bayar harus berupa angka lebih besar dari 0' };
  }
  const rounded = Number(parsed.toFixed(2));
  if (!Number.isFinite(rounded) || rounded <= 0) {
    return { error: 'jumlah_bayar harus berupa angka lebih besar dari 0' };
  }
  if (rounded > MAX_JUMLAH_BAYAR) {
    return { error: 'jumlah_bayar melebihi batas maksimal' };
  }
  return { value: rounded };
}

async function rollbackTransaction(client, context) {
  try {
    await client.query('ROLLBACK');
    return false;
  } catch (rollbackError) {
    console.error(`[${context}:rollback]`, rollbackError);
    return true;
  }
}

function validateMataUang(value) {
  if (typeof value !== 'string') {
    return { error: 'mata_uang harus berupa 3 huruf kapital (contoh: IDR)' };
  }
  const normalized = value.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(normalized)) {
    return { error: 'mata_uang harus berupa 3 huruf kapital (contoh: IDR)' };
  }
  return { value: normalized };
}

function validateStatusPembayaran(value) {
  if (typeof value !== 'string') {
    return {
      error: `status_pembayaran tidak valid. Nilai yang diizinkan: ${ALLOWED_STATUS_PEMBAYARAN.join(', ')}`,
    };
  }
  const trimmed = value.trim();
  if (!ALLOWED_STATUS_PEMBAYARAN.includes(trimmed)) {
    return {
      error: `status_pembayaran tidak valid. Nilai yang diizinkan: ${ALLOWED_STATUS_PEMBAYARAN.join(', ')}`,
    };
  }
  return { value: trimmed };
}

function validatePaidAt(value) {
  if (value === null) {
    return { value: null };
  }
  if (!isValidTimestampString(value)) {
    return { error: 'Format paid_at tidak valid' };
  }
  return { value: value.trim() };
}

export async function syncPesananPaidStatus(
  client,
  pesananId,
  pesananTotalHarga,
  currentStatusPesanan
) {
  const sumResult = await client.query(
    `SELECT COALESCE(SUM(jumlah_bayar), 0) AS total_paid
     FROM payments
     WHERE pesanan_id = $1 AND status_pembayaran = 'paid'`,
    [pesananId]
  );

  const totalPaid = Number(sumResult.rows[0]?.total_paid ?? 0);
  if (
    totalPaid >= Number(pesananTotalHarga) &&
    ['pending', 'confirmed'].includes(currentStatusPesanan)
  ) {
    await client.query(
      `UPDATE pesanan SET status_pesanan = 'paid' WHERE id = $1`,
      [pesananId]
    );
    return true;
  }

  return false;
}

export async function getAllPayments(req, res) {
  try {
    const query = req.query ?? {};
    const conditions = [];
    const params = [];

    if (query.pesanan_id !== undefined && query.pesanan_id !== '') {
      const pesananId = parsePositiveInt(query.pesanan_id);
      if (pesananId === null) {
        return sendError(res, 400, 'Filter pesanan_id tidak valid');
      }
      params.push(pesananId);
      conditions.push(`pay.pesanan_id = $${params.length}`);
    }

    if (query.user_id !== undefined && query.user_id !== '') {
      const userId = parsePositiveInt(query.user_id);
      if (userId === null) {
        return sendError(res, 400, 'Filter user_id tidak valid');
      }
      params.push(userId);
      conditions.push(`pay.user_id = $${params.length}`);
    }

    if (query.status_pembayaran !== undefined && query.status_pembayaran !== '') {
      const statusCheck = validateStatusPembayaran(query.status_pembayaran);
      if (statusCheck.error) {
        return sendError(res, 400, statusCheck.error);
      }
      params.push(statusCheck.value);
      conditions.push(`pay.status_pembayaran = $${params.length}`);
    }

    if (query.metode_pembayaran !== undefined && query.metode_pembayaran !== '') {
      if (typeof query.metode_pembayaran !== 'string' || query.metode_pembayaran.trim() === '') {
        return sendError(res, 400, 'Filter metode_pembayaran tidak valid');
      }
      params.push(escapeLike(query.metode_pembayaran.trim()));
      conditions.push(`pay.metode_pembayaran ILIKE $${params.length} ESCAPE '\\'`);
    }

    if (query.gateway_reference_id !== undefined && query.gateway_reference_id !== '') {
      if (
        typeof query.gateway_reference_id !== 'string' ||
        query.gateway_reference_id.trim() === ''
      ) {
        return sendError(res, 400, 'Filter gateway_reference_id tidak valid');
      }
      params.push(query.gateway_reference_id.trim());
      conditions.push(`pay.gateway_reference_id = $${params.length}`);
    }

    const { limit, offset, error: paginationError } = parsePagination(query);
    if (paginationError) {
      return sendError(res, 400, paginationError);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const orderClause = 'ORDER BY pay.created_at DESC, pay.id DESC';

    if (limit !== null) {
      const countResult = await pool.query(
        `SELECT COUNT(*) AS total ${PAYMENT_BASE_FROM} ${whereClause}`,
        params
      );
      const total = Number(countResult.rows[0]?.total ?? 0);

      const dataParams = [...params, limit, offset];
      const dataResult = await pool.query(
        `${PAYMENT_DETAIL_SELECT} ${whereClause} ${orderClause} LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        dataParams
      );

      return sendSuccess(res, 200, 'Data pembayaran berhasil diambil', dataResult.rows, {
        total,
        limit,
        offset,
      });
    }

    const dataParams = [...params];
    let offsetClause = '';
    if (offset > 0) {
      dataParams.push(offset);
      offsetClause = `OFFSET $${dataParams.length}`;
    }

    const result = await pool.query(
      `${PAYMENT_DETAIL_SELECT} ${whereClause} ${orderClause} ${offsetClause}`,
      dataParams
    );

    return sendSuccess(res, 200, 'Data pembayaran berhasil diambil', result.rows);
  } catch (error) {
    return handleDbError(res, error, 'getAllPayments');
  }
}

export async function getPaymentsByPesananId(req, res) {
  try {
    const pesananId = parsePositiveInt(req.params?.pesananId);
    if (pesananId === null) {
      return sendError(res, 400, 'ID pesanan tidak valid');
    }

    const pesananResult = await pool.query('SELECT id FROM pesanan WHERE id = $1', [pesananId]);
    if (pesananResult.rows.length === 0) {
      return sendError(res, 404, 'Pesanan tidak ditemukan');
    }

    const result = await pool.query(
      'SELECT * FROM payments WHERE pesanan_id = $1 ORDER BY created_at DESC, id DESC',
      [pesananId]
    );

    return sendSuccess(res, 200, 'Data pembayaran pesanan berhasil diambil', result.rows);
  } catch (error) {
    return handleDbError(res, error, 'getPaymentsByPesananId');
  }
}

export async function getPaymentById(req, res) {
  try {
    const id = parsePositiveInt(req.params?.id);
    if (id === null) {
      return sendError(res, 400, 'ID pembayaran tidak valid');
    }

    const result = await pool.query(`${PAYMENT_DETAIL_SELECT} WHERE pay.id = $1`, [id]);
    if (result.rows.length === 0) {
      return sendError(res, 404, 'Pembayaran tidak ditemukan');
    }

    return sendSuccess(res, 200, 'Detail pembayaran berhasil diambil', result.rows[0]);
  } catch (error) {
    return handleDbError(res, error, 'getPaymentById');
  }
}

export async function createPayment(req, res) {
  const body = req.body ?? {};
  if (typeof body !== 'object' || Array.isArray(body)) {
    return sendError(res, 400, 'Body request harus berupa objek JSON');
  }

  const pesananId = parsePositiveInt(body.pesanan_id);
  if (pesananId === null) {
    return sendError(res, 400, 'pesanan_id wajib berupa bilangan bulat positif');
  }

  const userId = parsePositiveInt(body.user_id);
  if (userId === null) {
    return sendError(res, 400, 'user_id wajib berupa bilangan bulat positif');
  }

  if (body.metode_pembayaran === undefined || body.metode_pembayaran === null) {
    return sendError(res, 400, 'metode_pembayaran wajib diisi');
  }
  const metodeCheck = validateMetodePembayaran(body.metode_pembayaran);
  if (metodeCheck.error) {
    return sendError(res, 400, metodeCheck.error);
  }

  if (body.jumlah_bayar === undefined || body.jumlah_bayar === null) {
    return sendError(res, 400, 'jumlah_bayar wajib diisi');
  }
  const jumlahCheck = validateJumlahBayar(body.jumlah_bayar);
  if (jumlahCheck.error) {
    return sendError(res, 400, jumlahCheck.error);
  }

  let gatewayReferenceId = null;
  if (body.gateway_reference_id !== undefined) {
    const gatewayCheck = validateGatewayReferenceId(body.gateway_reference_id);
    if (gatewayCheck.error) {
      return sendError(res, 400, gatewayCheck.error);
    }
    gatewayReferenceId = gatewayCheck.value;
  }

  let mataUang = 'IDR';
  if (body.mata_uang !== undefined) {
    const mataUangCheck = validateMataUang(body.mata_uang);
    if (mataUangCheck.error) {
      return sendError(res, 400, mataUangCheck.error);
    }
    mataUang = mataUangCheck.value;
  }

  let statusPembayaran = 'pending';
  if (body.status_pembayaran !== undefined) {
    const statusCheck = validateStatusPembayaran(body.status_pembayaran);
    if (statusCheck.error) {
      return sendError(res, 400, statusCheck.error);
    }
    statusPembayaran = statusCheck.value;
  }

  let paidAt = null;
  if (body.paid_at !== undefined) {
    const paidAtCheck = validatePaidAt(body.paid_at);
    if (paidAtCheck.error) {
      return sendError(res, 400, paidAtCheck.error);
    }
    paidAt = paidAtCheck.value;
  }

  if (statusPembayaran === 'paid' && paidAt === null) {
    paidAt = new Date().toISOString();
  }

  let client;
  let inTransaction = false;
  let rollbackFailed = false;

  try {
    client = await pool.connect();
    await client.query('BEGIN');
    inTransaction = true;

    const pesananResult = await client.query(
      'SELECT id, total_harga, status_pesanan FROM pesanan WHERE id = $1 FOR UPDATE',
      [pesananId]
    );
    if (pesananResult.rows.length === 0) {
      inTransaction = false;
      rollbackFailed = await rollbackTransaction(client, 'createPayment');
      return sendError(res, 404, 'Pesanan tidak ditemukan');
    }

    const pesanan = pesananResult.rows[0];
    if (pesanan.status_pesanan === 'cancelled') {
      inTransaction = false;
      rollbackFailed = await rollbackTransaction(client, 'createPayment');
      return sendError(res, 400, 'Tidak dapat membuat pembayaran untuk pesanan yang dibatalkan');
    }

    const userResult = await client.query('SELECT id FROM users WHERE id = $1', [userId]);
    if (userResult.rows.length === 0) {
      inTransaction = false;
      rollbackFailed = await rollbackTransaction(client, 'createPayment');
      return sendError(res, 404, 'User tidak ditemukan');
    }

    const insertResult = await client.query(
      `INSERT INTO payments (
        pesanan_id,
        user_id,
        metode_pembayaran,
        gateway_reference_id,
        jumlah_bayar,
        mata_uang,
        status_pembayaran,
        paid_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING *`,
      [
        pesananId,
        userId,
        metodeCheck.value,
        gatewayReferenceId,
        jumlahCheck.value,
        mataUang,
        statusPembayaran,
        paidAt,
      ]
    );

    if (statusPembayaran === 'paid') {
      await syncPesananPaidStatus(
        client,
        pesanan.id,
        pesanan.total_harga,
        pesanan.status_pesanan
      );
    }

    await client.query('COMMIT');
    inTransaction = false;

    return sendSuccess(res, 201, 'Pembayaran berhasil dibuat', insertResult.rows[0]);
  } catch (error) {
    if (inTransaction) {
      inTransaction = false;
      rollbackFailed = await rollbackTransaction(client, 'createPayment');
    }
    return handleDbError(res, error, 'createPayment');
  } finally {
    if (client) {
      if (rollbackFailed) {
        client.release(true);
      } else {
        client.release();
      }
    }
  }
}

export async function updatePayment(req, res) {
  const id = parsePositiveInt(req.params?.id);
  if (id === null) {
    return sendError(res, 400, 'ID pembayaran tidak valid');
  }

  const body = req.body ?? {};
  if (typeof body !== 'object' || Array.isArray(body)) {
    return sendError(res, 400, 'Body request harus berupa objek JSON');
  }

  const updates = {};

  if (body.metode_pembayaran !== undefined) {
    const check = validateMetodePembayaran(body.metode_pembayaran);
    if (check.error) {
      return sendError(res, 400, check.error);
    }
    updates.metode_pembayaran = check.value;
  }

  if (body.gateway_reference_id !== undefined) {
    const check = validateGatewayReferenceId(body.gateway_reference_id);
    if (check.error) {
      return sendError(res, 400, check.error);
    }
    updates.gateway_reference_id = check.value;
  }

  if (body.jumlah_bayar !== undefined) {
    const check = validateJumlahBayar(body.jumlah_bayar);
    if (check.error) {
      return sendError(res, 400, check.error);
    }
    updates.jumlah_bayar = check.value;
  }

  if (body.mata_uang !== undefined) {
    const check = validateMataUang(body.mata_uang);
    if (check.error) {
      return sendError(res, 400, check.error);
    }
    updates.mata_uang = check.value;
  }

  if (body.status_pembayaran !== undefined) {
    const check = validateStatusPembayaran(body.status_pembayaran);
    if (check.error) {
      return sendError(res, 400, check.error);
    }
    updates.status_pembayaran = check.value;
  }

  if (body.paid_at !== undefined) {
    const check = validatePaidAt(body.paid_at);
    if (check.error) {
      return sendError(res, 400, check.error);
    }
    updates.paid_at = check.value;
  }

  if (Object.keys(updates).length === 0) {
    return sendError(res, 400, 'Tidak ada field yang diperbarui');
  }

  let client;
  let inTransaction = false;
  let rollbackFailed = false;

  try {
    client = await pool.connect();
    await client.query('BEGIN');
    inTransaction = true;

    const existingResult = await client.query(
      'SELECT * FROM payments WHERE id = $1 FOR UPDATE',
      [id]
    );
    if (existingResult.rows.length === 0) {
      inTransaction = false;
      rollbackFailed = await rollbackTransaction(client, 'updatePayment');
      return sendError(res, 404, 'Pembayaran tidak ditemukan');
    }

    const existing = existingResult.rows[0];
    const hasProvidedPaidAt = updates.paid_at !== undefined && updates.paid_at !== null;
    if (updates.status_pembayaran === 'paid' && !hasProvidedPaidAt && !existing.paid_at) {
      updates.paid_at = new Date().toISOString();
    }

    const entries = Object.entries(updates);
    const setClauses = entries.map(([column], index) => `${column} = $${index + 1}`);
    const values = entries.map(([, value]) => value);
    values.push(id);

    const updateResult = await client.query(
      `UPDATE payments SET ${setClauses.join(', ')} WHERE id = $${values.length} RETURNING *`,
      values
    );
    const updated = updateResult.rows[0];
    const effectiveStatus =
      updates.status_pembayaran !== undefined
        ? updates.status_pembayaran
        : existing.status_pembayaran;

    if (effectiveStatus === 'paid') {
      const pesananResult = await client.query(
        'SELECT id, total_harga, status_pesanan FROM pesanan WHERE id = $1 FOR UPDATE',
        [updated.pesanan_id ?? existing.pesanan_id]
      );
      if (pesananResult.rows.length > 0) {
        const pesanan = pesananResult.rows[0];
        await syncPesananPaidStatus(
          client,
          pesanan.id,
          pesanan.total_harga,
          pesanan.status_pesanan
        );
      }
    }

    await client.query('COMMIT');
    inTransaction = false;

    return sendSuccess(res, 200, 'Pembayaran berhasil diperbarui', updated);
  } catch (error) {
    if (inTransaction) {
      inTransaction = false;
      rollbackFailed = await rollbackTransaction(client, 'updatePayment');
    }
    return handleDbError(res, error, 'updatePayment');
  } finally {
    if (client) {
      if (rollbackFailed) {
        client.release(true);
      } else {
        client.release();
      }
    }
  }
}

export async function updatePaymentStatus(req, res) {
  const id = parsePositiveInt(req.params?.id);
  if (id === null) {
    return sendError(res, 400, 'ID pembayaran tidak valid');
  }

  const body = req.body ?? {};
  if (typeof body !== 'object' || Array.isArray(body)) {
    return sendError(res, 400, 'Body request harus berupa objek JSON');
  }

  if (body.status_pembayaran === undefined || body.status_pembayaran === null) {
    return sendError(res, 400, 'status_pembayaran wajib diisi');
  }
  const statusCheck = validateStatusPembayaran(body.status_pembayaran);
  if (statusCheck.error) {
    return sendError(res, 400, statusCheck.error);
  }

  const updates = {
    status_pembayaran: statusCheck.value,
  };

  if (body.gateway_reference_id !== undefined) {
    const check = validateGatewayReferenceId(body.gateway_reference_id);
    if (check.error) {
      return sendError(res, 400, check.error);
    }
    updates.gateway_reference_id = check.value;
  }

  if (body.paid_at !== undefined) {
    const check = validatePaidAt(body.paid_at);
    if (check.error) {
      return sendError(res, 400, check.error);
    }
    updates.paid_at = check.value;
  }

  let client;
  let inTransaction = false;
  let rollbackFailed = false;

  try {
    client = await pool.connect();
    await client.query('BEGIN');
    inTransaction = true;

    const existingResult = await client.query(
      'SELECT * FROM payments WHERE id = $1 FOR UPDATE',
      [id]
    );
    if (existingResult.rows.length === 0) {
      inTransaction = false;
      rollbackFailed = await rollbackTransaction(client, 'updatePaymentStatus');
      return sendError(res, 404, 'Pembayaran tidak ditemukan');
    }

    const existing = existingResult.rows[0];
    const hasProvidedPaidAt = updates.paid_at !== undefined && updates.paid_at !== null;
    if (updates.status_pembayaran === 'paid' && !hasProvidedPaidAt && !existing.paid_at) {
      updates.paid_at = new Date().toISOString();
    }

    const entries = Object.entries(updates);
    const setClauses = entries.map(([column], index) => `${column} = $${index + 1}`);
    const values = entries.map(([, value]) => value);
    values.push(id);

    const updateResult = await client.query(
      `UPDATE payments SET ${setClauses.join(', ')} WHERE id = $${values.length} RETURNING *`,
      values
    );
    const updated = updateResult.rows[0];

    if (updates.status_pembayaran === 'paid') {
      const pesananResult = await client.query(
        'SELECT id, total_harga, status_pesanan FROM pesanan WHERE id = $1 FOR UPDATE',
        [updated.pesanan_id ?? existing.pesanan_id]
      );
      if (pesananResult.rows.length > 0) {
        const pesanan = pesananResult.rows[0];
        await syncPesananPaidStatus(
          client,
          pesanan.id,
          pesanan.total_harga,
          pesanan.status_pesanan
        );
      }
    }

    await client.query('COMMIT');
    inTransaction = false;

    return sendSuccess(res, 200, 'Status pembayaran berhasil diperbarui', updated);
  } catch (error) {
    if (inTransaction) {
      inTransaction = false;
      rollbackFailed = await rollbackTransaction(client, 'updatePaymentStatus');
    }
    return handleDbError(res, error, 'updatePaymentStatus');
  } finally {
    if (client) {
      if (rollbackFailed) {
        client.release(true);
      } else {
        client.release();
      }
    }
  }
}

export async function deletePayment(req, res) {
  try {
    const id = parsePositiveInt(req.params?.id);
    if (id === null) {
      return sendError(res, 400, 'ID pembayaran tidak valid');
    }

    const result = await pool.query('DELETE FROM payments WHERE id = $1 RETURNING *', [id]);
    if (result.rows.length === 0) {
      return sendError(res, 404, 'Pembayaran tidak ditemukan');
    }

    return sendSuccess(res, 200, 'Pembayaran berhasil dihapus', result.rows[0]);
  } catch (error) {
    return handleDbError(res, error, 'deletePayment');
  }
}
