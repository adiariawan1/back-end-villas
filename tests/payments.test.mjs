import { describe, it, before, after, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { pool } from '../src/config/connect.mjs';
import { blockRealDb, startTestServer, createMockClient } from './testUtils.mjs';

const samplePayment = {
  id: 20,
  pesanan_id: 5,
  user_id: 1,
  metode_pembayaran: 'bank_transfer',
  gateway_reference_id: 'REF-001',
  jumlah_bayar: '1000000.00',
  mata_uang: 'IDR',
  status_pembayaran: 'pending',
  paid_at: null,
  created_at: '2026-04-01T00:00:00.000Z',
};

describe('Payments API (/api/payments)', () => {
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

  it('GET /api/payments supports all filters, escaped metode_pembayaran, pagination meta, and offset without limit', async () => {
    const calls = [];
    mock.method(pool, 'query', async (sql, params) => {
      calls.push({ sql, params });
      if (/COUNT\(\*\)/i.test(sql)) {
        return { rows: [{ total: '3' }] };
      }
      return { rows: [{ ...samplePayment, kode_booking: 'BK-1', user_name: 'Adi' }] };
    });

    const res = await srv.request(
      'GET',
      '/api/payments?pesanan_id=5&user_id=1&status_pembayaran=paid&metode_pembayaran=bank_50%25&gateway_reference_id=REF-1&limit=2&offset=1'
    );
    assert.equal(res.status, 200);
    assert.deepEqual(res.json.meta, { total: 3, limit: 2, offset: 1 });
    assert.deepEqual(calls[0].params, [5, 1, 'paid', 'bank\\_50\\%', 'REF-1']);
    assert.match(calls[0].sql, /ESCAPE '\\'/i);

    let captured;
    mock.method(pool, 'query', async (sql, params) => {
      captured = { sql, params };
      return { rows: [] };
    });
    const offsetOnly = await srv.request('GET', '/api/payments?offset=5');
    assert.equal(offsetOnly.status, 200);
    assert.match(captured.sql, /OFFSET \$1/i);
    assert.deepEqual(captured.params, [5]);

    assert.equal((await srv.request('GET', '/api/payments?pesanan_id=abc')).status, 400);
    assert.equal((await srv.request('GET', '/api/payments?user_id=0')).status, 400);
    assert.equal((await srv.request('GET', '/api/payments?status_pembayaran=unknown')).status, 400);
    assert.equal((await srv.request('GET', '/api/payments?metode_pembayaran=%20')).status, 400);
    assert.equal((await srv.request('GET', '/api/payments?gateway_reference_id=%20')).status, 400);
  });

  it('GET /api/payments/pesanan/:pesananId takes precedence over /:id and handles 200/400/404', async () => {
    assert.equal((await srv.request('GET', '/api/payments/pesanan/bad')).status, 400);

    mock.method(pool, 'query', async () => ({ rows: [] }));
    assert.equal((await srv.request('GET', '/api/payments/pesanan/99')).status, 404);

    mock.method(pool, 'query', async (sql) => {
      if (/FROM pesanan/i.test(sql)) return { rows: [{ id: 5 }] };
      return { rows: [samplePayment] };
    });
    const ok = await srv.request('GET', '/api/payments/pesanan/5');
    assert.equal(ok.status, 200);
    assert.deepEqual(ok.json.data, [samplePayment]);
  });

  it('GET /api/payments/:id handles 200, 400, 404', async () => {
    assert.equal((await srv.request('GET', '/api/payments/abc')).status, 400);

    mock.method(pool, 'query', async () => ({ rows: [] }));
    assert.equal((await srv.request('GET', '/api/payments/99')).status, 404);

    mock.method(pool, 'query', async () => ({ rows: [samplePayment] }));
    assert.equal((await srv.request('GET', '/api/payments/20')).status, 200);
  });

  it('POST /api/payments validates inputs BEFORE calling pool.connect()', async () => {
    const connectSpy = mock.method(pool, 'connect', async () => {
      throw new Error('pool.connect should not be called');
    });
    const base = { pesanan_id: 5, user_id: 1, metode_pembayaran: 'qris', jumlah_bayar: 100000 };

    const invalidBodies = [
      undefined,
      [],
      { ...base, pesanan_id: 0 },
      { ...base, user_id: -1 },
      { ...base, metode_pembayaran: '   ' },
      { ...base, jumlah_bayar: 0 },
      { ...base, jumlah_bayar: 0.001 },
      { ...base, jumlah_bayar: 10000000000 },
      { ...base, mata_uang: 'ID' },
      { ...base, mata_uang: '123' },
      { ...base, status_pembayaran: 'invalid' },
      { ...base, paid_at: 'not-a-timestamp' },
      { ...base, paid_at: '12345' },
      { ...base, paid_at: '2026-02-30T10:00:00Z' },
    ];

    for (const body of invalidBodies) {
      const res = await srv.request('POST', '/api/payments', body === undefined ? {} : { body });
      assert.equal(res.status, 400, `expected 400 for body=${JSON.stringify(body)}`);
    }
    assert.equal(connectSpy.mock.callCount(), 0);
  });

  it('POST /api/payments rolls back and releases on missing pesanan, cancelled pesanan, missing user, or DB error', async () => {
    const body = { pesanan_id: 5, user_id: 1, metode_pembayaran: 'qris', jumlah_bayar: 100000 };

    const runCase = async (impl) => {
      const client = createMockClient(impl);
      mock.method(pool, 'connect', async () => client);
      const res = await srv.request('POST', '/api/payments', { body });
      assert.ok(client.queries.some((q) => q.sql === 'BEGIN'));
      assert.ok(client.queries.some((q) => q.sql === 'ROLLBACK'));
      assert.equal(client.queries.some((q) => q.sql === 'COMMIT'), false);
      assert.equal(client.release.mock.callCount(), 1);
      return res;
    };

    const noPesanan = await runCase(async (sql) => {
      if (sql === 'BEGIN' || sql === 'ROLLBACK') return { rows: [] };
      return { rows: [] };
    });
    assert.equal(noPesanan.status, 404);

    const cancelled = await runCase(async (sql) => {
      if (/FROM pesanan/i.test(sql)) return { rows: [{ id: 5, total_harga: '100000.00', status_pesanan: 'cancelled' }] };
      return { rows: [] };
    });
    assert.equal(cancelled.status, 400);

    const noUser = await runCase(async (sql) => {
      if (/FROM pesanan/i.test(sql)) return { rows: [{ id: 5, total_harga: '100000.00', status_pesanan: 'pending' }] };
      if (/FROM users/i.test(sql)) return { rows: [] };
      return { rows: [] };
    });
    assert.equal(noUser.status, 404);

    const dbErr = await runCase(async (sql) => {
      if (/FROM pesanan/i.test(sql)) return { rows: [{ id: 5, total_harga: '100000.00', status_pesanan: 'pending' }] };
      if (/FROM users/i.test(sql)) return { rows: [{ id: 1 }] };
      if (/INSERT INTO payments/i.test(sql)) throw new Error('disk full');
      return { rows: [] };
    });
    assert.equal(dbErr.status, 500);
  });

  it('POST /api/payments commits, auto-sets paid_at, normalizes mata_uang, and syncs pesanan to paid when fully paid', async () => {
    let insertParams;
    const client = createMockClient(async (sql, params) => {
      if (/FROM pesanan/i.test(sql)) return { rows: [{ id: 5, total_harga: '1000000.00', status_pesanan: 'confirmed' }] };
      if (/FROM users/i.test(sql)) return { rows: [{ id: 1 }] };
      if (/INSERT INTO payments/i.test(sql)) {
        insertParams = params;
        return { rows: [{ ...samplePayment, status_pembayaran: 'paid', mata_uang: 'USD', paid_at: params[7] }] };
      }
      if (/SUM\(jumlah_bayar\)/i.test(sql)) return { rows: [{ total_paid: '1000000.00' }] };
      return { rows: [] };
    });
    mock.method(pool, 'connect', async () => client);

    const res = await srv.request('POST', '/api/payments', {
      body: {
        pesanan_id: 5,
        user_id: 1,
        metode_pembayaran: 'card',
        jumlah_bayar: 1000000,
        mata_uang: ' usd ',
        status_pembayaran: 'paid',
      },
    });
    assert.equal(res.status, 201);
    assert.equal(insertParams[5], 'USD');
    assert.equal(typeof insertParams[7], 'string');
    assert.ok(client.queries.some((q) => /UPDATE pesanan SET status_pesanan = 'paid'/i.test(q.sql)));
    assert.ok(client.queries.some((q) => q.sql === 'COMMIT'));
    assert.equal(client.release.mock.callCount(), 1);
  });

  it('POST /api/payments does not update pesanan on pending, partial paid, or checked_in pesanan', async () => {
    const runPaid = async (statusPesanan, totalPaid) => {
      const client = createMockClient(async (sql) => {
        if (/FROM pesanan/i.test(sql)) return { rows: [{ id: 5, total_harga: '1000000.00', status_pesanan: statusPesanan }] };
        if (/FROM users/i.test(sql)) return { rows: [{ id: 1 }] };
        if (/INSERT INTO payments/i.test(sql)) return { rows: [{ ...samplePayment, status_pembayaran: 'paid' }] };
        if (/SUM\(jumlah_bayar\)/i.test(sql)) return { rows: [{ total_paid: totalPaid }] };
        return { rows: [] };
      });
      mock.method(pool, 'connect', async () => client);
      const res = await srv.request('POST', '/api/payments', {
        body: {
          pesanan_id: 5,
          user_id: 1,
          metode_pembayaran: 'card',
          jumlah_bayar: 500000,
          status_pembayaran: 'paid',
        },
      });
      assert.equal(res.status, 201);
      assert.equal(client.queries.some((q) => /UPDATE pesanan/i.test(q.sql)), false);
      assert.equal(client.release.mock.callCount(), 1);
    };

    await runPaid('pending', '500000.00');
    await runPaid('checked_in', '1000000.00');

    const pendingClient = createMockClient(async (sql) => {
      if (/FROM pesanan/i.test(sql)) return { rows: [{ id: 5, total_harga: '1000000.00', status_pesanan: 'pending' }] };
      if (/FROM users/i.test(sql)) return { rows: [{ id: 1 }] };
      if (/INSERT INTO payments/i.test(sql)) return { rows: [samplePayment] };
      return { rows: [] };
    });
    mock.method(pool, 'connect', async () => pendingClient);
    const pendingRes = await srv.request('POST', '/api/payments', {
      body: { pesanan_id: 5, user_id: 1, metode_pembayaran: 'qris', jumlah_bayar: 1000000 },
    });
    assert.equal(pendingRes.status, 201);
    assert.equal(pendingClient.queries.some((q) => /SUM\(jumlah_bayar\)/i.test(q.sql)), false);
    assert.equal(pendingClient.queries.some((q) => /UPDATE pesanan/i.test(q.sql)), false);
    assert.ok(pendingClient.queries.some((q) => q.sql === 'COMMIT'));
    assert.equal(pendingClient.release.mock.callCount(), 1);
  });

  it('PUT/PATCH /api/payments/:id validates before connect, handles 404 rollback, auto-sets paid_at, and syncs pesanan', async () => {
    const connectSpy = mock.method(pool, 'connect', async () => {
      throw new Error('should not connect');
    });
    assert.equal((await srv.request('PATCH', '/api/payments/bad', { body: { mata_uang: 'IDR' } })).status, 400);
    assert.equal((await srv.request('PATCH', '/api/payments/20')).status, 400);
    assert.equal((await srv.request('PUT', '/api/payments/20', { body: { jumlah_bayar: -5 } })).status, 400);
    assert.equal(connectSpy.mock.callCount(), 0);

    const missingClient = createMockClient(async () => ({ rows: [] }));
    mock.method(pool, 'connect', async () => missingClient);
    assert.equal((await srv.request('PATCH', '/api/payments/99', { body: { status_pembayaran: 'paid' } })).status, 404);
    assert.ok(missingClient.queries.some((q) => q.sql === 'ROLLBACK'));
    assert.equal(missingClient.release.mock.callCount(), 1);

    const okClient = createMockClient(async (sql, params) => {
      if (/FROM payments WHERE id = \$1 FOR UPDATE/i.test(sql)) return { rows: [samplePayment] };
      if (/UPDATE payments/i.test(sql)) return { rows: [{ ...samplePayment, status_pembayaran: 'paid', paid_at: params[1] }] };
      if (/FROM pesanan WHERE id = \$1 FOR UPDATE/i.test(sql)) return { rows: [{ id: 5, total_harga: '1000000.00', status_pesanan: 'pending' }] };
      if (/SUM\(jumlah_bayar\)/i.test(sql)) return { rows: [{ total_paid: '1000000.00' }] };
      return { rows: [] };
    });
    mock.method(pool, 'connect', async () => okClient);
    const ok = await srv.request('PATCH', '/api/payments/20', { body: { status_pembayaran: 'paid' } });
    assert.equal(ok.status, 200);
    assert.ok(ok.json.data.paid_at);
    assert.ok(okClient.queries.some((q) => /UPDATE pesanan SET status_pesanan = 'paid'/i.test(q.sql)));
    assert.ok(okClient.queries.some((q) => q.sql === 'COMMIT'));
    assert.equal(okClient.release.mock.callCount(), 1);
  });

  it('PATCH /api/payments/:id/status handles validation before connect, 404 rollback, 200 sync, and error rollback', async () => {
    const connectSpy = mock.method(pool, 'connect', async () => {
      throw new Error('should not connect');
    });
    assert.equal((await srv.request('PATCH', '/api/payments/0/status', { body: { status_pembayaran: 'paid' } })).status, 400);
    assert.equal((await srv.request('PATCH', '/api/payments/20/status')).status, 400);
    assert.equal((await srv.request('PATCH', '/api/payments/20/status', { body: { status_pembayaran: 'nope' } })).status, 400);
    assert.equal(connectSpy.mock.callCount(), 0);

    const missingClient = createMockClient(async () => ({ rows: [] }));
    mock.method(pool, 'connect', async () => missingClient);
    assert.equal((await srv.request('PATCH', '/api/payments/99/status', { body: { status_pembayaran: 'paid' } })).status, 404);
    assert.ok(missingClient.queries.some((q) => q.sql === 'ROLLBACK'));
    assert.equal(missingClient.release.mock.callCount(), 1);

    const errClient = createMockClient(async (sql) => {
      if (/FROM payments WHERE id = \$1 FOR UPDATE/i.test(sql)) return { rows: [samplePayment] };
      if (/UPDATE payments/i.test(sql)) throw new Error('db fail');
      return { rows: [] };
    });
    mock.method(pool, 'connect', async () => errClient);
    assert.equal((await srv.request('PATCH', '/api/payments/20/status', { body: { status_pembayaran: 'paid' } })).status, 500);
    assert.ok(errClient.queries.some((q) => q.sql === 'ROLLBACK'));
    assert.equal(errClient.release.mock.callCount(), 1);

    const okClient = createMockClient(async (sql) => {
      if (/FROM payments WHERE id = \$1 FOR UPDATE/i.test(sql)) {
        return { rows: [{ ...samplePayment, paid_at: '2026-04-02T00:00:00.000Z' }] };
      }
      if (/UPDATE payments/i.test(sql)) {
        return { rows: [{ ...samplePayment, status_pembayaran: 'paid', paid_at: '2026-04-02T00:00:00.000Z' }] };
      }
      if (/FROM pesanan WHERE id = \$1 FOR UPDATE/i.test(sql)) {
        return { rows: [{ id: 5, total_harga: '500000.00', status_pesanan: 'pending' }] };
      }
      if (/SUM\(jumlah_bayar\)/i.test(sql)) return { rows: [{ total_paid: '1000000.00' }] };
      return { rows: [] };
    });
    mock.method(pool, 'connect', async () => okClient);
    const ok = await srv.request('PATCH', '/api/payments/20/status', {
      body: { status_pembayaran: 'paid', gateway_reference_id: 'GW-99' },
    });
    assert.equal(ok.status, 200);
    assert.equal(ok.json.data.paid_at, '2026-04-02T00:00:00.000Z');
    assert.ok(okClient.queries.some((q) => /UPDATE pesanan SET status_pesanan = 'paid'/i.test(q.sql)));
    assert.ok(okClient.queries.some((q) => q.sql === 'COMMIT'));
    assert.equal(okClient.release.mock.callCount(), 1);
  });

  it('DELETE /api/payments/:id handles 200, 400, 404', async () => {
    assert.equal((await srv.request('DELETE', '/api/payments/abc')).status, 400);

    mock.method(pool, 'query', async () => ({ rows: [] }));
    assert.equal((await srv.request('DELETE', '/api/payments/99')).status, 404);

    mock.method(pool, 'query', async () => ({ rows: [samplePayment] }));
    assert.equal((await srv.request('DELETE', '/api/payments/20')).status, 200);
  });

  it('destroys pg client via client.release(true) when ROLLBACK throws in payment transactions', async () => {
    const createClient = createMockClient(async (sql) => {
      if (sql === 'BEGIN') return { rows: [] };
      if (/FROM pesanan/i.test(sql)) return { rows: [] };
      if (sql === 'ROLLBACK') throw new Error('connection lost');
      return { rows: [] };
    });
    mock.method(pool, 'connect', async () => createClient);
    const r1 = await srv.request('POST', '/api/payments', {
      body: { pesanan_id: 5, user_id: 1, metode_pembayaran: 'qris', jumlah_bayar: 100000 },
    });
    assert.equal(r1.status, 404);
    assert.equal(createClient.release.mock.callCount(), 1);
    assert.deepEqual(createClient.release.mock.calls[0].arguments, [true]);

    const statusClient = createMockClient(async (sql) => {
      if (sql === 'BEGIN') return { rows: [] };
      if (/FROM payments WHERE id = \$1 FOR UPDATE/i.test(sql)) return { rows: [samplePayment] };
      if (/UPDATE payments/i.test(sql)) throw new Error('write failed');
      if (sql === 'ROLLBACK') throw new Error('connection reset');
      return { rows: [] };
    });
    mock.method(pool, 'connect', async () => statusClient);
    const r2 = await srv.request('PATCH', '/api/payments/20/status', {
      body: { status_pembayaran: 'paid' },
    });
    assert.equal(r2.status, 500);
    assert.equal(statusClient.release.mock.callCount(), 1);
    assert.deepEqual(statusClient.release.mock.calls[0].arguments, [true]);
  });
});
