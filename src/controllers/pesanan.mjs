import crypto from 'node:crypto';
import { pool } from '../config/connect.mjs';
import {
    sendSuccess,
    sendError,
    handleDbError,
    parsePositiveInt,
    parseFiniteNumber,
    isValidEmail,
    isValidDateString,
    parsePagination,
} from '../utils/helpers.mjs';

export const ALLOWED_STATUS_PESANAN = [
    'pending',
    'confirmed',
    'paid',
    'checked_in',
    'completed',
    'cancelled',
];

const MAX_DECIMAL_12_2 = 9999999999.99;

const PESANAN_BASE_SELECT = `SELECT p.*, u.full_name AS user_name, u.email AS user_email, s.nama_service, s.kategori AS kategori_service, s.lokasi AS lokasi_service
FROM pesanan p
JOIN users u ON u.id = p.user_id
JOIN services s ON s.id = p.service_id`;

function roundMoney(value) {
    if (!Number.isFinite(value)) {
        return value;
    }
    const rounded = Number(value.toFixed(2));
    return rounded === 0 ? 0 : rounded;
}

function parseMoneyField(value, fieldName) {
    const parsed = parseFiniteNumber(value);
    if (parsed === null || parsed < 0) {
        return { value: null, error: `${fieldName} harus berupa angka >= 0` };
    }
    const rounded = roundMoney(parsed);
    if (!Number.isFinite(rounded) || rounded > MAX_DECIMAL_12_2) {
        return { value: null, error: `${fieldName} melebihi batas maksimal ${MAX_DECIMAL_12_2}` };
    }
    return { value: rounded, error: null };
}

function toDateString(value) {
    if (value instanceof Date) {
        const year = value.getFullYear();
        const month = String(value.getMonth() + 1).padStart(2, '0');
        const day = String(value.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    }
    return String(value).slice(0, 10);
}

function normalizePesananRow(row) {
    if (!row || typeof row !== 'object') {
        return row;
    }
    if (!(row.check_in_date instanceof Date) && !(row.check_out_date instanceof Date)) {
        return row;
    }
    return {
        ...row,
        check_in_date:
            row.check_in_date instanceof Date
                ? toDateString(row.check_in_date)
                : row.check_in_date,
        check_out_date:
            row.check_out_date instanceof Date
                ? toDateString(row.check_out_date)
                : row.check_out_date,
    };
}

function calculateNights(checkInDate, checkOutDate) {
    const [inYear, inMonth, inDay] = checkInDate.split('-').map(Number);
    const [outYear, outMonth, outDay] = checkOutDate.split('-').map(Number);
    const inMs = Date.UTC(inYear, inMonth - 1, inDay);
    const outMs = Date.UTC(outYear, outMonth - 1, outDay);
    return Math.round((outMs - inMs) / 86400000);
}

function generateKodeBooking() {
    const now = new Date();
    const year = now.getUTCFullYear();
    const month = String(now.getUTCMonth() + 1).padStart(2, '0');
    const day = String(now.getUTCDate()).padStart(2, '0');
    const randomHex = crypto.randomBytes(3).toString('hex').toUpperCase();
    return `BK-${year}${month}${day}-${randomHex}`;
}

async function hasDateConflict(serviceId, checkInDate, checkOutDate, excludeId = null) {
    const params = [serviceId, checkInDate, checkOutDate];
    let sql = `SELECT id FROM pesanan
        WHERE service_id = $1
          AND status_pesanan IS DISTINCT FROM 'cancelled'
          AND check_in_date < $3
          AND check_out_date > $2`;

    if (excludeId !== null) {
        params.push(excludeId);
        sql += ' AND id <> $4';
    }

    sql += ' LIMIT 1';
    const result = await pool.query(sql, params);
    return result.rows.length > 0;
}

export async function getAllPesanan(req, res) {
    try {
        const query = req.query ?? {};
        const { limit, offset, error: paginationError } = parsePagination(query);
        if (paginationError) {
            return sendError(res, 400, paginationError);
        }

        const conditions = [];
        const params = [];

        if (query.user_id !== undefined && query.user_id !== '') {
            const userId = parsePositiveInt(query.user_id);
            if (userId === null) {
                return sendError(res, 400, 'Filter user_id harus berupa bilangan bulat positif');
            }
            params.push(userId);
            conditions.push(`p.user_id = $${params.length}`);
        }

        if (query.service_id !== undefined && query.service_id !== '') {
            const serviceId = parsePositiveInt(query.service_id);
            if (serviceId === null) {
                return sendError(res, 400, 'Filter service_id harus berupa bilangan bulat positif');
            }
            params.push(serviceId);
            conditions.push(`p.service_id = $${params.length}`);
        }

        if (query.status_pesanan !== undefined && query.status_pesanan !== '') {
            if (
                typeof query.status_pesanan !== 'string' ||
                !ALLOWED_STATUS_PESANAN.includes(query.status_pesanan)
            ) {
                return sendError(
                    res,
                    400,
                    `Filter status_pesanan harus salah satu dari: ${ALLOWED_STATUS_PESANAN.join(', ')}`
                );
            }
            params.push(query.status_pesanan);
            conditions.push(`p.status_pesanan = $${params.length}`);
        }

        if (query.kode_booking !== undefined && query.kode_booking !== '') {
            if (typeof query.kode_booking !== 'string' || query.kode_booking.trim() === '') {
                return sendError(res, 400, 'Filter kode_booking tidak valid');
            }
            params.push(query.kode_booking.trim());
            conditions.push(`p.kode_booking = $${params.length}`);
        }

        let checkInFrom = null;
        if (query.check_in_from !== undefined && query.check_in_from !== '') {
            if (!isValidDateString(query.check_in_from)) {
                return sendError(res, 400, 'Filter check_in_from harus berformat YYYY-MM-DD yang valid');
            }
            checkInFrom = query.check_in_from;
        }

        let checkInTo = null;
        if (query.check_in_to !== undefined && query.check_in_to !== '') {
            if (!isValidDateString(query.check_in_to)) {
                return sendError(res, 400, 'Filter check_in_to harus berformat YYYY-MM-DD yang valid');
            }
            checkInTo = query.check_in_to;
        }

        if (checkInFrom !== null && checkInTo !== null && checkInFrom > checkInTo) {
            return sendError(res, 400, 'Filter check_in_from tidak boleh lebih besar dari check_in_to');
        }

        if (checkInFrom !== null) {
            params.push(checkInFrom);
            conditions.push(`p.check_in_date >= $${params.length}`);
        }

        if (checkInTo !== null) {
            params.push(checkInTo);
            conditions.push(`p.check_in_date <= $${params.length}`);
        }

        const whereClause = conditions.length > 0 ? ` WHERE ${conditions.join(' AND ')}` : '';

        if (limit !== null) {
            const countResult = await pool.query(
                `SELECT COUNT(*)::int AS total FROM pesanan p${whereClause}`,
                params
            );
            const total = Number(countResult.rows[0]?.total ?? 0);

            const dataParams = [...params, limit, offset];
            const limitParam = params.length + 1;
            const offsetParam = params.length + 2;

            const result = await pool.query(
                `${PESANAN_BASE_SELECT}${whereClause} ORDER BY p.created_at DESC, p.id DESC LIMIT $${limitParam} OFFSET $${offsetParam}`,
                dataParams
            );

            return sendSuccess(
                res,
                200,
                'Daftar pesanan berhasil diambil',
                result.rows.map(normalizePesananRow),
                {
                    total,
                    limit,
                    offset,
                }
            );
        }

        const dataParams = [...params];
        let offsetClause = '';
        if (offset > 0) {
            dataParams.push(offset);
            offsetClause = ` OFFSET $${dataParams.length}`;
        }

        const result = await pool.query(
            `${PESANAN_BASE_SELECT}${whereClause} ORDER BY p.created_at DESC, p.id DESC${offsetClause}`,
            dataParams
        );

        return sendSuccess(
            res,
            200,
            'Daftar pesanan berhasil diambil',
            result.rows.map(normalizePesananRow)
        );
    } catch (error) {
        return handleDbError(res, error, 'getAllPesanan');
    }
}

export async function getPesananByKode(req, res) {
    try {
        const rawKode = req.params?.kodeBooking;
        const kodeBooking = typeof rawKode === 'string' ? rawKode.trim() : '';
        if (!kodeBooking) {
            return sendError(res, 400, 'Kode booking tidak valid');
        }

        const result = await pool.query(
            `${PESANAN_BASE_SELECT} WHERE p.kode_booking = $1`,
            [kodeBooking]
        );

        if (result.rows.length === 0) {
            return sendError(res, 404, 'Pesanan tidak ditemukan');
        }

        return sendSuccess(
            res,
            200,
            'Detail pesanan berhasil diambil',
            normalizePesananRow(result.rows[0])
        );
    } catch (error) {
        return handleDbError(res, error, 'getPesananByKode');
    }
}

export async function getPesananById(req, res) {
    try {
        const id = parsePositiveInt(req.params?.id);
        if (id === null) {
            return sendError(res, 400, 'ID pesanan tidak valid');
        }

        const result = await pool.query(
            `SELECT
                p.*,
                u.full_name AS user_name,
                u.email AS user_email,
                s.nama_service,
                s.kategori AS kategori_service,
                s.lokasi AS lokasi_service,
                COALESCE(
                    (
                        SELECT json_agg(pay.* ORDER BY pay.created_at DESC, pay.id DESC)
                        FROM payments pay
                        WHERE pay.pesanan_id = p.id
                    ),
                    '[]'::json
                ) AS payments
            FROM pesanan p
            JOIN users u ON u.id = p.user_id
            JOIN services s ON s.id = p.service_id
            WHERE p.id = $1`,
            [id]
        );

        if (result.rows.length === 0) {
            return sendError(res, 404, 'Pesanan tidak ditemukan');
        }

        return sendSuccess(
            res,
            200,
            'Detail pesanan berhasil diambil',
            normalizePesananRow(result.rows[0])
        );
    } catch (error) {
        return handleDbError(res, error, 'getPesananById');
    }
}

export async function createPesanan(req, res) {
    try {
        const body = req.body ?? {};
        if (typeof body !== 'object' || Array.isArray(body)) {
            return sendError(res, 400, 'Body request harus berupa objek JSON');
        }

        const userId = parsePositiveInt(body.user_id);
        if (userId === null) {
            return sendError(res, 400, 'user_id wajib diisi dengan bilangan bulat positif');
        }

        const serviceId = parsePositiveInt(body.service_id);
        if (serviceId === null) {
            return sendError(res, 400, 'service_id wajib diisi dengan bilangan bulat positif');
        }

        if (!isValidDateString(body.check_in_date)) {
            return sendError(res, 400, 'check_in_date wajib diisi dengan format YYYY-MM-DD yang valid');
        }
        const checkInDate = body.check_in_date;

        if (!isValidDateString(body.check_out_date)) {
            return sendError(res, 400, 'check_out_date wajib diisi dengan format YYYY-MM-DD yang valid');
        }
        const checkOutDate = body.check_out_date;

        const nights = calculateNights(checkInDate, checkOutDate);
        if (nights < 1) {
            return sendError(res, 400, 'check_out_date harus lebih besar dari check_in_date');
        }

        const jumlahTamu = parsePositiveInt(body.jumlah_tamu);
        if (jumlahTamu === null) {
            return sendError(res, 400, 'jumlah_tamu wajib diisi dengan bilangan bulat positif');
        }

        if (typeof body.guest_name !== 'string' || body.guest_name.trim() === '') {
            return sendError(res, 400, 'guest_name wajib diisi');
        }
        const guestName = body.guest_name.trim();
        if (guestName.length > 255) {
            return sendError(res, 400, 'guest_name maksimal 255 karakter');
        }

        if (!isValidEmail(body.guest_email)) {
            return sendError(res, 400, 'guest_email wajib diisi dengan format email yang valid');
        }
        const guestEmail = body.guest_email.trim();
        if (guestEmail.length > 255) {
            return sendError(res, 400, 'guest_email maksimal 255 karakter');
        }

        if (typeof body.guest_phone !== 'string' || body.guest_phone.trim() === '') {
            return sendError(res, 400, 'guest_phone wajib diisi');
        }
        const guestPhone = body.guest_phone.trim();
        if (guestPhone.length > 50) {
            return sendError(res, 400, 'guest_phone maksimal 50 karakter');
        }

        let kodeBooking;
        if (body.kode_booking !== undefined) {
            if (typeof body.kode_booking !== 'string' || body.kode_booking.trim() === '') {
                return sendError(res, 400, 'kode_booking harus berupa teks yang tidak kosong');
            }
            kodeBooking = body.kode_booking.trim();
            if (kodeBooking.length > 100) {
                return sendError(res, 400, 'kode_booking maksimal 100 karakter');
            }
        } else {
            kodeBooking = generateKodeBooking();
        }

        let catatanKhusus = null;
        if (body.catatan_khusus !== undefined && body.catatan_khusus !== null) {
            if (typeof body.catatan_khusus !== 'string') {
                return sendError(res, 400, 'catatan_khusus harus berupa teks atau null');
            }
            catatanKhusus = body.catatan_khusus;
        }

        let subtotalParsed = null;
        if (body.subtotal !== undefined) {
            const { value, error } = parseMoneyField(body.subtotal, 'subtotal');
            if (error) {
                return sendError(res, 400, error);
            }
            subtotalParsed = value;
        }

        let pajakParsed = 0;
        if (body.pajak_dan_biaya !== undefined) {
            const { value, error } = parseMoneyField(body.pajak_dan_biaya, 'pajak_dan_biaya');
            if (error) {
                return sendError(res, 400, error);
            }
            pajakParsed = value;
        }

        if (subtotalParsed !== null) {
            const previewTotal = roundMoney(subtotalParsed + pajakParsed);
            if (!Number.isFinite(previewTotal) || previewTotal > MAX_DECIMAL_12_2) {
                return sendError(res, 400, `total_harga melebihi batas maksimal ${MAX_DECIMAL_12_2}`);
            }
        }

        let statusPesanan = 'pending';
        if (body.status_pesanan !== undefined) {
            if (
                typeof body.status_pesanan !== 'string' ||
                !ALLOWED_STATUS_PESANAN.includes(body.status_pesanan)
            ) {
                return sendError(
                    res,
                    400,
                    `status_pesanan harus salah satu dari: ${ALLOWED_STATUS_PESANAN.join(', ')}`
                );
            }
            statusPesanan = body.status_pesanan;
        }

        const userResult = await pool.query('SELECT id FROM users WHERE id = $1', [userId]);
        if (userResult.rows.length === 0) {
            return sendError(res, 404, 'User tidak ditemukan');
        }

        const serviceResult = await pool.query(
            'SELECT id, nama_service, harga_dasar, kapasitas_maks_tamu, is_active FROM services WHERE id = $1',
            [serviceId]
        );
        if (serviceResult.rows.length === 0) {
            return sendError(res, 404, 'Service tidak ditemukan');
        }

        const service = serviceResult.rows[0];
        if (!service.is_active) {
            return sendError(res, 400, 'Service sedang tidak aktif');
        }

        if (jumlahTamu > Number(service.kapasitas_maks_tamu)) {
            return sendError(res, 400, 'Jumlah tamu melebihi kapasitas maksimal layanan');
        }

        if (statusPesanan !== 'cancelled') {
            const conflict = await hasDateConflict(serviceId, checkInDate, checkOutDate);
            if (conflict) {
                return sendError(res, 409, 'Tanggal yang dipilih sudah dipesan untuk layanan ini');
            }
        }

        const subtotal =
            subtotalParsed !== null
                ? subtotalParsed
                : roundMoney(nights * Number(service.harga_dasar));
        if (!Number.isFinite(subtotal) || subtotal < 0 || subtotal > MAX_DECIMAL_12_2) {
            return sendError(res, 400, `subtotal melebihi batas maksimal ${MAX_DECIMAL_12_2}`);
        }
        const pajakDanBiaya = pajakParsed;
        const totalHarga = roundMoney(subtotal + pajakDanBiaya);
        if (!Number.isFinite(totalHarga) || totalHarga < 0 || totalHarga > MAX_DECIMAL_12_2) {
            return sendError(res, 400, `total_harga melebihi batas maksimal ${MAX_DECIMAL_12_2}`);
        }

        const insertResult = await pool.query(
            `INSERT INTO pesanan (
                kode_booking,
                user_id,
                service_id,
                check_in_date,
                check_out_date,
                jumlah_tamu,
                guest_name,
                guest_email,
                guest_phone,
                catatan_khusus,
                subtotal,
                pajak_dan_biaya,
                total_harga,
                status_pesanan
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
            RETURNING *`,
            [
                kodeBooking,
                userId,
                serviceId,
                checkInDate,
                checkOutDate,
                jumlahTamu,
                guestName,
                guestEmail,
                guestPhone,
                catatanKhusus,
                subtotal,
                pajakDanBiaya,
                totalHarga,
                statusPesanan,
            ]
        );

        return sendSuccess(
            res,
            201,
            'Pesanan berhasil dibuat',
            normalizePesananRow(insertResult.rows[0])
        );
    } catch (error) {
        if (error?.code === '23505') {
            return sendError(res, 409, 'Kode booking sudah digunakan');
        }
        return handleDbError(res, error, 'createPesanan');
    }
}

export async function updatePesanan(req, res) {
    try {
        const id = parsePositiveInt(req.params?.id);
        if (id === null) {
            return sendError(res, 400, 'ID pesanan tidak valid');
        }

        const body = req.body ?? {};
        if (typeof body !== 'object' || Array.isArray(body)) {
            return sendError(res, 400, 'Body request harus berupa objek JSON');
        }
        const updates = {};

        if (body.check_in_date !== undefined) {
            if (!isValidDateString(body.check_in_date)) {
                return sendError(res, 400, 'check_in_date harus berformat YYYY-MM-DD yang valid');
            }
            updates.check_in_date = body.check_in_date;
        }

        if (body.check_out_date !== undefined) {
            if (!isValidDateString(body.check_out_date)) {
                return sendError(res, 400, 'check_out_date harus berformat YYYY-MM-DD yang valid');
            }
            updates.check_out_date = body.check_out_date;
        }

        let jumlahTamuParsed = null;
        if (body.jumlah_tamu !== undefined) {
            jumlahTamuParsed = parsePositiveInt(body.jumlah_tamu);
            if (jumlahTamuParsed === null) {
                return sendError(res, 400, 'jumlah_tamu harus berupa bilangan bulat positif');
            }
            updates.jumlah_tamu = jumlahTamuParsed;
        }

        if (body.guest_name !== undefined) {
            if (typeof body.guest_name !== 'string' || body.guest_name.trim() === '') {
                return sendError(res, 400, 'guest_name harus berupa teks yang tidak kosong');
            }
            const guestName = body.guest_name.trim();
            if (guestName.length > 255) {
                return sendError(res, 400, 'guest_name maksimal 255 karakter');
            }
            updates.guest_name = guestName;
        }

        if (body.guest_email !== undefined) {
            if (!isValidEmail(body.guest_email)) {
                return sendError(res, 400, 'guest_email harus berformat email yang valid');
            }
            const guestEmail = body.guest_email.trim();
            if (guestEmail.length > 255) {
                return sendError(res, 400, 'guest_email maksimal 255 karakter');
            }
            updates.guest_email = guestEmail;
        }

        if (body.guest_phone !== undefined) {
            if (typeof body.guest_phone !== 'string' || body.guest_phone.trim() === '') {
                return sendError(res, 400, 'guest_phone harus berupa teks yang tidak kosong');
            }
            const guestPhone = body.guest_phone.trim();
            if (guestPhone.length > 50) {
                return sendError(res, 400, 'guest_phone maksimal 50 karakter');
            }
            updates.guest_phone = guestPhone;
        }

        if (body.catatan_khusus !== undefined) {
            if (body.catatan_khusus !== null && typeof body.catatan_khusus !== 'string') {
                return sendError(res, 400, 'catatan_khusus harus berupa teks atau null');
            }
            updates.catatan_khusus = body.catatan_khusus;
        }

        let subtotalParsed = null;
        if (body.subtotal !== undefined) {
            const { value, error } = parseMoneyField(body.subtotal, 'subtotal');
            if (error) {
                return sendError(res, 400, error);
            }
            subtotalParsed = value;
        }

        let pajakParsed = null;
        if (body.pajak_dan_biaya !== undefined) {
            const { value, error } = parseMoneyField(body.pajak_dan_biaya, 'pajak_dan_biaya');
            if (error) {
                return sendError(res, 400, error);
            }
            pajakParsed = value;
        }

        if (subtotalParsed !== null && pajakParsed !== null) {
            const previewTotal = roundMoney(subtotalParsed + pajakParsed);
            if (!Number.isFinite(previewTotal) || previewTotal > MAX_DECIMAL_12_2) {
                return sendError(res, 400, `total_harga melebihi batas maksimal ${MAX_DECIMAL_12_2}`);
            }
        }

        if (body.status_pesanan !== undefined) {
            if (
                typeof body.status_pesanan !== 'string' ||
                !ALLOWED_STATUS_PESANAN.includes(body.status_pesanan)
            ) {
                return sendError(
                    res,
                    400,
                    `status_pesanan harus salah satu dari: ${ALLOWED_STATUS_PESANAN.join(', ')}`
                );
            }
            updates.status_pesanan = body.status_pesanan;
        }

        const hasProvidedFields =
            Object.keys(updates).length > 0 ||
            body.subtotal !== undefined ||
            body.pajak_dan_biaya !== undefined;

        if (!hasProvidedFields) {
            return sendError(res, 400, 'Minimal satu field harus dikirim untuk diperbarui');
        }

        const existingResult = await pool.query('SELECT * FROM pesanan WHERE id = $1', [id]);
        if (existingResult.rows.length === 0) {
            return sendError(res, 404, 'Pesanan tidak ditemukan');
        }

        const existing = existingResult.rows[0];
        const existingCheckIn = toDateString(existing.check_in_date);
        const existingCheckOut = toDateString(existing.check_out_date);
        const effectiveCheckIn = updates.check_in_date ?? existingCheckIn;
        const effectiveCheckOut = updates.check_out_date ?? existingCheckOut;
        const datesChanged =
            effectiveCheckIn !== existingCheckIn || effectiveCheckOut !== existingCheckOut;

        const nights = calculateNights(effectiveCheckIn, effectiveCheckOut);
        if (nights < 1) {
            return sendError(res, 400, 'check_out_date harus lebih besar dari check_in_date');
        }

        const effectiveJumlahTamu =
            jumlahTamuParsed !== null ? jumlahTamuParsed : Number(existing.jumlah_tamu);
        const jumlahTamuChanged =
            jumlahTamuParsed !== null && effectiveJumlahTamu !== Number(existing.jumlah_tamu);

        let service = null;
        if (jumlahTamuChanged || (datesChanged && body.subtotal === undefined)) {
            const serviceResult = await pool.query(
                'SELECT id, nama_service, harga_dasar, kapasitas_maks_tamu, is_active FROM services WHERE id = $1',
                [existing.service_id]
            );
            if (serviceResult.rows.length === 0) {
                return sendError(res, 404, 'Service tidak ditemukan');
            }
            service = serviceResult.rows[0];

            if (effectiveJumlahTamu > Number(service.kapasitas_maks_tamu)) {
                return sendError(res, 400, 'Jumlah tamu melebihi kapasitas maksimal layanan');
            }
        }

        const effectiveStatus = updates.status_pesanan ?? existing.status_pesanan;
        const reactivatingFromCancelled =
            existing.status_pesanan === 'cancelled' && effectiveStatus !== 'cancelled';

        if (effectiveStatus !== 'cancelled' && (datesChanged || reactivatingFromCancelled)) {
            const conflict = await hasDateConflict(
                existing.service_id,
                effectiveCheckIn,
                effectiveCheckOut,
                id
            );
            if (conflict) {
                return sendError(res, 409, 'Tanggal yang dipilih sudah dipesan untuk layanan ini');
            }
        }

        let effectiveSubtotal = Number(existing.subtotal);
        if (subtotalParsed !== null) {
            effectiveSubtotal = subtotalParsed;
            updates.subtotal = effectiveSubtotal;
        } else if (datesChanged) {
            effectiveSubtotal = roundMoney(nights * Number(service.harga_dasar));
            if (
                !Number.isFinite(effectiveSubtotal) ||
                effectiveSubtotal < 0 ||
                effectiveSubtotal > MAX_DECIMAL_12_2
            ) {
                return sendError(res, 400, `subtotal melebihi batas maksimal ${MAX_DECIMAL_12_2}`);
            }
            updates.subtotal = effectiveSubtotal;
        }

        let effectivePajak = Number(existing.pajak_dan_biaya ?? 0);
        if (pajakParsed !== null) {
            effectivePajak = pajakParsed;
            updates.pajak_dan_biaya = effectivePajak;
        }

        if (subtotalParsed !== null || pajakParsed !== null || datesChanged) {
            const totalHarga = roundMoney(effectiveSubtotal + effectivePajak);
            if (!Number.isFinite(totalHarga) || totalHarga < 0 || totalHarga > MAX_DECIMAL_12_2) {
                return sendError(res, 400, `total_harga melebihi batas maksimal ${MAX_DECIMAL_12_2}`);
            }
            updates.total_harga = totalHarga;
        }

        const columns = Object.keys(updates);
        const setClauses = columns.map((col, index) => `${col} = $${index + 1}`);
        const values = columns.map((col) => updates[col]);
        values.push(id);

        const result = await pool.query(
            `UPDATE pesanan SET ${setClauses.join(', ')} WHERE id = $${values.length} RETURNING *`,
            values
        );

        if (result.rows.length === 0) {
            return sendError(res, 404, 'Pesanan tidak ditemukan');
        }

        return sendSuccess(
            res,
            200,
            'Pesanan berhasil diperbarui',
            normalizePesananRow(result.rows[0])
        );
    } catch (error) {
        return handleDbError(res, error, 'updatePesanan');
    }
}

export async function updatePesananStatus(req, res) {
    try {
        const id = parsePositiveInt(req.params?.id);
        if (id === null) {
            return sendError(res, 400, 'ID pesanan tidak valid');
        }

        const body = req.body ?? {};
        if (typeof body !== 'object' || Array.isArray(body)) {
            return sendError(res, 400, 'Body request harus berupa objek JSON');
        }
        if (
            typeof body.status_pesanan !== 'string' ||
            !ALLOWED_STATUS_PESANAN.includes(body.status_pesanan)
        ) {
            return sendError(
                res,
                400,
                `status_pesanan wajib diisi dan harus salah satu dari: ${ALLOWED_STATUS_PESANAN.join(', ')}`
            );
        }
        const statusPesanan = body.status_pesanan;

        const existingResult = await pool.query('SELECT * FROM pesanan WHERE id = $1', [id]);
        if (existingResult.rows.length === 0) {
            return sendError(res, 404, 'Pesanan tidak ditemukan');
        }

        const existing = existingResult.rows[0];
        if (existing.status_pesanan === 'cancelled' && statusPesanan !== 'cancelled') {
            const checkInDate = toDateString(existing.check_in_date);
            const checkOutDate = toDateString(existing.check_out_date);
            const conflict = await hasDateConflict(
                existing.service_id,
                checkInDate,
                checkOutDate,
                id
            );
            if (conflict) {
                return sendError(res, 409, 'Tanggal yang dipilih sudah dipesan untuk layanan ini');
            }
        }

        const result = await pool.query(
            'UPDATE pesanan SET status_pesanan = $1 WHERE id = $2 RETURNING *',
            [statusPesanan, id]
        );

        if (result.rows.length === 0) {
            return sendError(res, 404, 'Pesanan tidak ditemukan');
        }

        return sendSuccess(
            res,
            200,
            'Status pesanan berhasil diperbarui',
            normalizePesananRow(result.rows[0])
        );
    } catch (error) {
        return handleDbError(res, error, 'updatePesananStatus');
    }
}

export async function deletePesanan(req, res) {
    try {
        const id = parsePositiveInt(req.params?.id);
        if (id === null) {
            return sendError(res, 400, 'ID pesanan tidak valid');
        }

        const result = await pool.query('DELETE FROM pesanan WHERE id = $1 RETURNING *', [id]);
        if (result.rows.length === 0) {
            return sendError(res, 404, 'Pesanan tidak ditemukan');
        }

        return sendSuccess(
            res,
            200,
            'Pesanan berhasil dihapus',
            normalizePesananRow(result.rows[0])
        );
    } catch (error) {
        if (error?.code === '23503') {
            return sendError(
                res,
                409,
                'Pesanan tidak dapat dihapus karena masih memiliki data pembayaran'
            );
        }
        return handleDbError(res, error, 'deletePesanan');
    }
}
