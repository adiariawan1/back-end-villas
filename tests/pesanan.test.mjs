import { describe, it, before, after, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { pool } from '../src/config/connect.mjs';
import { blockRealDb, startTestServer, makePgError } from './testUtils.mjs';

const sampleService = {
  id: 2,
  nama_service: 'Villa Ubud',
  harga_dasar: '1000000.00',
  kapasitas_maks_tamu: 4,
  is_active: true,
};

const samplePesanan = {
  id: 5,
  kode_booking: 'BK-20260501-ABC123',
  user_id: 1,
  service_id: 2,
  check_in_date: '2026-05-01',
  check_out_date: '2026-05-04',
  jumlah_tamu: 2,
  guest_name: 'Budi Santoso',
  guest_email: 'budi@example.com',
  guest_phone: '08123456789',
  catatan_khusus: null,
  subtotal: '3000000.00',
  pajak_dan_biaya: '300000.00',
  total_harga: '3300000.00',
  status_pesanan: 'pending',
  created_at: '2026-04-01T00:00:00.000Z',
};

const validCreateBody = {
  user_id: 1,
  service_id: 2,
  check_in_date: '2026-05-01',
  check_out_date: '2026-05-04',
  jumlah_tamu: 2,
  guest_name: 'Budi Santoso',
  guest_email: 'budi@example.com',
  guest_phone: '08123456789',
};

describe('Pesanan API (/api/pesanan)', () => {
  let srv;

  before(async () => {
    srv = await startTestServer();
  });

  after(async () => {
    await srv.close();
  });

  beforeEach(() => {
    blockRealDb();
  });

  afterEach(() => {
    mock.restoreAll();
  });

  it('GET /api/pesanan supports all filters, pagination meta, and offset without limit', async () => {
    const calls = [];
    mock.method(pool, 'query', async (sql, params) => {
      calls.push({ sql, params });
      if (/COUNT\(\*\)/i.test(sql)) {
        return { rows: [{ total: 2 }] };
      }
      return { rows: [{ ...samplePesanan, user_name: 'Adi', nama_service: 'Villa Ubud' }] };
    });

    const res = await srv.request(
      'GET',
      '/api/pesanan?user_id=1&service_id=2&status_pesanan=pending&kode_booking=BK-1&check_in_from=2026-05-01&check_in_to=2026-05-31&limit=10&offset=0'
    );
    assert.equal(res.status, 200);
    assert.deepEqual(res.json.meta, { total: 2, limit: 10, offset: 0 });
    assert.deepEqual(calls[0].params, [1, 2, 'pending', 'BK-1', '2026-05-01', '2026-05-31']);

    let captured;
    mock.method(pool, 'query', async (sql, params) => {
      captured = { sql, params };
      return { rows: [] };
    });
    const offsetOnly = await srv.request('GET', '/api/pesanan?offset=3');
    assert.equal(offsetOnly.status, 200);
    assert.match(captured.sql, /OFFSET \$1/i);
    assert.deepEqual(captured.params, [3]);

    assert.equal((await srv.request('GET', '/api/pesanan?user_id=abc')).status, 400);
    assert.equal((await srv.request('GET', '/api/pesanan?service_id=0')).status, 400);
    assert.equal((await srv.request('GET', '/api/pesanan?status_pesanan=invalid')).status, 400);
    assert.equal((await srv.request('GET', '/api/pesanan?check_in_from=2026-02-30')).status, 400);
    assert.equal((await srv.request('GET', '/api/pesanan?check_in_to=bad')).status, 400);
    assert.equal(
      (await srv.request('GET', '/api/pesanan?check_in_from=2026-05-10&check_in_to=2026-05-01'))
        .status,
      400
    );
    assert.equal((await srv.request('GET', '/api/pesanan?kode_booking=%20%20')).status, 400);
  });

  it('GET /api/pesanan/kode/:kodeBooking takes precedence over /:id and handles 200/400/404', async () => {
    assert.equal((await srv.request('GET', '/api/pesanan/kode/%20%20')).status, 400);

    mock.method(pool, 'query', async () => ({ rows: [] }));
    assert.equal((await srv.request('GET', '/api/pesanan/kode/NONE')).status, 404);

    let captured;
    mock.method(pool, 'query', async (sql, params) => {
      captured = { sql, params };
      return { rows: [samplePesanan] };
    });
    const ok = await srv.request('GET', '/api/pesanan/kode/BK-20260501-ABC123');
    assert.equal(ok.status, 200);
    assert.deepEqual(captured.params, ['BK-20260501-ABC123']);
  });

  it('GET /api/pesanan/:id returns joined details with payments array, 400, 404', async () => {
    assert.equal((await srv.request('GET', '/api/pesanan/abc')).status, 400);

    mock.method(pool, 'query', async () => ({ rows: [] }));
    assert.equal((await srv.request('GET', '/api/pesanan/99')).status, 404);

    mock.method(pool, 'query', async () => ({ rows: [{ ...samplePesanan, payments: [] }] }));
    const ok = await srv.request('GET', '/api/pesanan/5');
    assert.equal(ok.status, 200);
    assert.deepEqual(ok.json.data.payments, []);
  });

  it('POST /api/pesanan generates kode_booking and computes nights * harga_dasar + pajak', async () => {
    let insertParams;
    mock.method(pool, 'query', async (sql, params) => {
      if (/FROM users/i.test(sql)) return { rows: [{ id: 1 }] };
      if (/FROM services/i.test(sql)) return { rows: [sampleService] };
      if (/check_in_date </i.test(sql)) return { rows: [] };
      if (/INSERT INTO pesanan/i.test(sql)) {
        insertParams = params;
        return { rows: [{ ...samplePesanan, kode_booking: params[0] }] };
      }
      throw new Error(`Unexpected SQL: ${sql}`);
    });

    const res = await srv.request('POST', '/api/pesanan', {
      body: { ...validCreateBody, pajak_dan_biaya: 300000 },
    });
    assert.equal(res.status, 201);
    assert.match(insertParams[0], /^BK-\d{8}-[0-9A-F]{6}$/);
    assert.equal(insertParams[10], 3000000);
    assert.equal(insertParams[11], 300000);
    assert.equal(insertParams[12], 3300000);
    assert.equal(insertParams[13], 'pending');
  });

  it('POST /api/pesanan skips overlap check when status is cancelled and enforces explicit subtotal', async () => {
    let overlapChecked = false;
    let insertParams;
    mock.method(pool, 'query', async (sql, params) => {
      if (/FROM users/i.test(sql)) return { rows: [{ id: 1 }] };
      if (/FROM services/i.test(sql)) return { rows: [sampleService] };
      if (/check_in_date </i.test(sql)) {
        overlapChecked = true;
        return { rows: [{ id: 99 }] };
      }
      if (/INSERT INTO pesanan/i.test(sql)) {
        insertParams = params;
        return { rows: [{ ...samplePesanan, status_pesanan: 'cancelled' }] };
      }
      throw new Error(`Unexpected SQL: ${sql}`);
    });

    const res = await srv.request('POST', '/api/pesanan', {
      body: {
        ...validCreateBody,
        kode_booking: 'CUSTOM-1',
        subtotal: 500000,
        pajak_dan_biaya: 50000,
        status_pesanan: 'cancelled',
      },
    });
    assert.equal(res.status, 201);
    assert.equal(overlapChecked, false);
    assert.equal(insertParams[0], 'CUSTOM-1');
    assert.equal(insertParams[10], 500000);
    assert.equal(insertParams[12], 550000);
  });

  it('POST /api/pesanan validates inputs, NUMERIC(12,2) bounds, 404s, capacity, inactive service, and 409 conflicts', async () => {
    assert.equal((await srv.request('POST', '/api/pesanan')).status, 400);
    assert.equal((await srv.request('POST', '/api/pesanan', { body: [] })).status, 400);
    assert.equal(
      (
        await srv.request('POST', '/api/pesanan', {
          body: { ...validCreateBody, check_out_date: '2026-05-01' },
        })
      ).status,
      400
    );
    assert.equal(
      (
        await srv.request('POST', '/api/pesanan', {
          body: { ...validCreateBody, status_pesanan: 'bogus' },
        })
      ).status,
      400
    );
    assert.equal(
      (
        await srv.request('POST', '/api/pesanan', {
          body: { ...validCreateBody, subtotal: 10000000000 },
        })
      ).status,
      400
    );
    assert.equal(
      (
        await srv.request('POST', '/api/pesanan', {
          body: { ...validCreateBody, pajak_dan_biaya: 10000000000 },
        })
      ).status,
      400
    );

    mock.method(pool, 'query', async () => ({ rows: [] }));
    assert.equal((await srv.request('POST', '/api/pesanan', { body: validCreateBody })).status, 404);

    mock.method(pool, 'query', async (sql) => {
      if (/FROM users/i.test(sql)) return { rows: [{ id: 1 }] };
      return { rows: [] };
    });
    assert.equal((await srv.request('POST', '/api/pesanan', { body: validCreateBody })).status, 404);

    mock.method(pool, 'query', async (sql) => {
      if (/FROM users/i.test(sql)) return { rows: [{ id: 1 }] };
      return { rows: [{ ...sampleService, is_active: false }] };
    });
    const inactive = await srv.request('POST', '/api/pesanan', { body: validCreateBody });
    assert.equal(inactive.status, 400);
    assert.match(inactive.json.message, /tidak aktif/i);

    mock.method(pool, 'query', async (sql) => {
      if (/FROM users/i.test(sql)) return { rows: [{ id: 1 }] };
      if (/FROM services/i.test(sql)) return { rows: [sampleService] };
      return { rows: [] };
    });
    const overCap = await srv.request('POST', '/api/pesanan', {
      body: { ...validCreateBody, jumlah_tamu: 9 },
    });
    assert.equal(overCap.status, 400);
    assert.match(overCap.json.message, /kapasitas/i);

    mock.method(pool, 'query', async (sql) => {
      if (/FROM users/i.test(sql)) return { rows: [{ id: 1 }] };
      if (/FROM services/i.test(sql)) return { rows: [sampleService] };
      if (/check_in_date </i.test(sql)) return { rows: [{ id: 88 }] };
      throw new Error('should not insert');
    });
    const conflict = await srv.request('POST', '/api/pesanan', { body: validCreateBody });
    assert.equal(conflict.status, 409);

    mock.method(pool, 'query', async (sql) => {
      if (/FROM users/i.test(sql)) return { rows: [{ id: 1 }] };
      if (/FROM services/i.test(sql)) return { rows: [sampleService] };
      if (/check_in_date </i.test(sql)) return { rows: [] };
      throw makePgError('23505');
    });
    const dup = await srv.request('POST', '/api/pesanan', { body: validCreateBody });
    assert.equal(dup.status, 409);
    assert.equal(dup.json.message, 'Kode booking sudah digunakan');

    // Computed total_harga overflow (subtotal + pajak > 9999999999.99)
    let inserted = false;
    mock.method(pool, 'query', async (sql) => {
      if (/FROM users/i.test(sql)) return { rows: [{ id: 1 }] };
      if (/FROM services/i.test(sql)) return { rows: [sampleService] };
      if (/check_in_date </i.test(sql)) return { rows: [] };
      inserted = true;
      return { rows: [] };
    });
    const overflowTotal = await srv.request('POST', '/api/pesanan', {
      body: { ...validCreateBody, subtotal: 9999999999.99, pajak_dan_biaya: 1 },
    });
    assert.equal(overflowTotal.status, 400);
    assert.equal(inserted, false);

    // Computed nights * harga_dasar overflow
    const overflowNights = await srv.request('POST', '/api/pesanan', {
      body: {
        ...validCreateBody,
        check_in_date: '2026-01-01',
        check_out_date: '2054-01-01', // > 10,000 nights * 1,000,000 > 1e10
      },
    });
    assert.equal(overflowNights.status, 400);
    assert.equal(inserted, false);
  });

  it('PUT/PATCH /api/pesanan/:id recalculates subtotal on date change with pg Date object and checks overlap excluding self', async () => {
    const existingWithDate = {
      ...samplePesanan,
      check_in_date: new Date(2026, 4, 1),
      check_out_date: new Date(2026, 4, 4),
    };
    let overlapParams;
    let updateParams;
    mock.method(pool, 'query', async (sql, params) => {
      if (/SELECT \* FROM pesanan/i.test(sql)) return { rows: [existingWithDate] };
      if (/FROM services/i.test(sql)) return { rows: [sampleService] };
      if (/AND id <> \$4/i.test(sql)) {
        overlapParams = params;
        return { rows: [] };
      }
      if (/UPDATE pesanan/i.test(sql)) {
        updateParams = params;
        return { rows: [{ ...samplePesanan, check_out_date: '2026-05-06', subtotal: '5000000.00', total_harga: '5300000.00' }] };
      }
      throw new Error(`Unexpected SQL: ${sql}`);
    });

    const res = await srv.request('PATCH', '/api/pesanan/5', {
      body: { check_out_date: '2026-05-06' },
    });
    assert.equal(res.status, 200);
    assert.deepEqual(overlapParams, [2, '2026-05-01', '2026-05-06', 5]);
    assert.deepEqual(updateParams, ['2026-05-06', 5000000, 5300000, 5]);
  });

  it('PUT/PATCH /api/pesanan/:id handles empty body, 404, invalid range, capacity, overflow, and overlap 409', async () => {
    assert.equal((await srv.request('PATCH', '/api/pesanan/bad', { body: { guest_name: 'A' } })).status, 400);
    assert.equal((await srv.request('PATCH', '/api/pesanan/5')).status, 400);
    assert.equal((await srv.request('PUT', '/api/pesanan/5', { body: {} })).status, 400);
    assert.equal((await srv.request('PATCH', '/api/pesanan/5', { body: { subtotal: 1e12 } })).status, 400);

    mock.method(pool, 'query', async () => ({ rows: [] }));
    assert.equal((await srv.request('PATCH', '/api/pesanan/99', { body: { guest_name: 'X' } })).status, 404);

    mock.method(pool, 'query', async () => ({ rows: [samplePesanan] }));
    assert.equal(
      (await srv.request('PATCH', '/api/pesanan/5', { body: { check_out_date: '2026-04-30' } })).status,
      400
    );

    mock.method(pool, 'query', async (sql) => {
      if (/SELECT \* FROM pesanan/i.test(sql)) return { rows: [{ ...samplePesanan, subtotal: '9999999999.99' }] };
      throw new Error('should not update');
    });
    assert.equal(
      (await srv.request('PATCH', '/api/pesanan/5', { body: { pajak_dan_biaya: 1 } })).status,
      400
    );

    mock.method(pool, 'query', async (sql) => {
      if (/SELECT \* FROM pesanan/i.test(sql)) return { rows: [samplePesanan] };
      if (/FROM services/i.test(sql)) return { rows: [sampleService] };
      if (/AND id <> \$4/i.test(sql)) return { rows: [{ id: 12 }] };
      throw new Error('should not update');
    });
    assert.equal(
      (await srv.request('PATCH', '/api/pesanan/5', { body: { check_out_date: '2026-05-07' } })).status,
      409
    );
  });

  it('PATCH /api/pesanan/:id/status handles 400, 404, 409 on cancelled reactivation, and 200', async () => {
    assert.equal((await srv.request('PATCH', '/api/pesanan/0/status', { body: { status_pesanan: 'confirmed' } })).status, 400);
    assert.equal((await srv.request('PATCH', '/api/pesanan/5/status')).status, 400);
    assert.equal((await srv.request('PATCH', '/api/pesanan/5/status', { body: { status_pesanan: 'bad' } })).status, 400);

    mock.method(pool, 'query', async () => ({ rows: [] }));
    assert.equal((await srv.request('PATCH', '/api/pesanan/99/status', { body: { status_pesanan: 'confirmed' } })).status, 404);

    mock.method(pool, 'query', async (sql) => {
      if (/SELECT \* FROM pesanan/i.test(sql)) return { rows: [{ ...samplePesanan, status_pesanan: 'cancelled' }] };
      if (/AND id <> \$4/i.test(sql)) return { rows: [{ id: 77 }] };
      throw new Error('should not update');
    });
    assert.equal((await srv.request('PATCH', '/api/pesanan/5/status', { body: { status_pesanan: 'confirmed' } })).status, 409);

    mock.method(pool, 'query', async (sql) => {
      if (/SELECT \* FROM pesanan/i.test(sql)) return { rows: [{ ...samplePesanan, status_pesanan: 'cancelled' }] };
      if (/AND id <> \$4/i.test(sql)) return { rows: [] };
      return { rows: [{ ...samplePesanan, status_pesanan: 'confirmed' }] };
    });
    const ok = await srv.request('PATCH', '/api/pesanan/5/status', { body: { status_pesanan: 'confirmed' } });
    assert.equal(ok.status, 200);
    assert.equal(ok.json.data.status_pesanan, 'confirmed');
  });

  it('DELETE /api/pesanan/:id handles 200, 400, 404, 409 FK conflict', async () => {
    assert.equal((await srv.request('DELETE', '/api/pesanan/abc')).status, 400);

    mock.method(pool, 'query', async () => ({ rows: [] }));
    assert.equal((await srv.request('DELETE', '/api/pesanan/99')).status, 404);

    mock.method(pool, 'query', async () => {
      throw makePgError('23503');
    });
    const fk = await srv.request('DELETE', '/api/pesanan/5');
    assert.equal(fk.status, 409);
    assert.match(fk.json.message, /pembayaran/i);

    mock.method(pool, 'query', async () => ({ rows: [samplePesanan] }));
    assert.equal((await srv.request('DELETE', '/api/pesanan/5')).status, 200);
  });

  it('normalizes Date objects to YYYY-MM-DD, uses IS DISTINCT FROM in overlap check, and guards concurrent delete 404', async () => {
    let conflictSql = '';
    mock.method(pool, 'query', async (sql) => {
      if (/FROM users/i.test(sql)) return { rows: [{ id: 1 }] };
      if (/FROM services/i.test(sql)) return { rows: [sampleService] };
      if (/check_in_date </i.test(sql)) {
        conflictSql = sql;
        return { rows: [] };
      }
      if (/INSERT INTO pesanan/i.test(sql)) {
        return {
          rows: [
            {
              ...samplePesanan,
              check_in_date: new Date(2026, 4, 1),
              check_out_date: new Date(2026, 4, 4),
            },
          ],
        };
      }
      throw new Error(`Unexpected SQL: ${sql}`);
    });

    const created = await srv.request('POST', '/api/pesanan', { body: validCreateBody });
    assert.equal(created.status, 201);
    assert.match(conflictSql, /status_pesanan IS DISTINCT FROM 'cancelled'/i);
    assert.equal(created.json.data.check_in_date, '2026-05-01');
    assert.equal(created.json.data.check_out_date, '2026-05-04');

    // Concurrent delete between SELECT and UPDATE in updatePesanan & updatePesananStatus
    mock.method(pool, 'query', async (sql) => {
      if (/SELECT \* FROM pesanan/i.test(sql)) return { rows: [samplePesanan] };
      if (/UPDATE pesanan/i.test(sql)) return { rows: [] };
      return { rows: [] };
    });
    assert.equal(
      (await srv.request('PATCH', '/api/pesanan/5', { body: { guest_name: 'Baru' } })).status,
      404
    );
    assert.equal(
      (await srv.request('PATCH', '/api/pesanan/5/status', { body: { status_pesanan: 'confirmed' } }))
        .status,
      404
    );
    assert.equal((await srv.request('PATCH', '/api/pesanan/5', { body: [] })).status, 400);
    assert.equal((await srv.request('PATCH', '/api/pesanan/5/status', { body: [] })).status, 400);
  });
});
