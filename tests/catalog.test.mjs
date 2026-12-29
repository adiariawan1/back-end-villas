import { describe, it, before, after, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { pool } from '../src/config/connect.mjs';
import { blockRealDb, startTestServer, makePgError } from './testUtils.mjs';

const sampleService = {
  id: 1,
  nama_service: 'Villa Ubud Serenity',
  kategori: 'villa',
  deskripsi: 'Villa tenang dengan kolam renang',
  spesialisasi_fasilitas: 'Private Pool, WiFi',
  lokasi: 'Ubud, Bali',
  harga_dasar: '1500000.00',
  kapasitas_maks_tamu: 4,
  is_active: true,
  created_at: '2026-01-01T00:00:00.000Z',
};

const sampleFoto = {
  id: 10,
  service_id: 1,
  url_foto: 'https://example.com/villa-1.jpg',
  caption: 'Tampak depan',
  urutan: 0,
  created_at: '2026-01-01T00:00:00.000Z',
};

describe('Catalog API (/api/services & /api/fotos)', () => {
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

  it('GET /api/services applies all filters, escapes LIKE wildcards, and returns pagination meta', async () => {
    const calls = [];
    mock.method(pool, 'query', async (sql, params) => {
      calls.push({ sql, params });
      if (/COUNT\(\*\)/i.test(sql)) {
        return { rows: [{ total: 3 }] };
      }
      return { rows: [{ ...sampleService, fotos: [sampleFoto] }] };
    });

    const res = await srv.request(
      'GET',
      '/api/services?kategori=Villa&lokasi=100%25_bali%5Cx&search=pool_1%25&is_active=true&min_harga=500000&max_harga=2000000&min_tamu=2&limit=2&offset=1'
    );
    assert.equal(res.status, 200);
    assert.deepEqual(res.json.meta, { total: 3, limit: 2, offset: 1 });
    assert.equal(res.json.data[0].fotos.length, 1);
    assert.equal(calls.length, 2);
    assert.deepEqual(calls[0].params, [
      'Villa',
      '%100\\%\\_bali\\\\x%',
      '%pool\\_1\\%%',
      true,
      500000,
      2000000,
      2,
    ]);
    assert.match(calls[0].sql, /ESCAPE '\\'/i);
    assert.deepEqual(calls[1].params, [...calls[0].params, 2, 1]);
  });

  it('GET /api/services honors offset without limit and validates filter params', async () => {
    let captured;
    mock.method(pool, 'query', async (sql, params) => {
      captured = { sql, params };
      return { rows: [] };
    });
    const res = await srv.request('GET', '/api/services?offset=4');
    assert.equal(res.status, 200);
    assert.equal('meta' in res.json, false);
    assert.match(captured.sql, /OFFSET \$1/i);
    assert.deepEqual(captured.params, [4]);

    assert.equal((await srv.request('GET', '/api/services?is_active=yes')).status, 400);
    assert.equal((await srv.request('GET', '/api/services?min_harga=-1')).status, 400);
    assert.equal((await srv.request('GET', '/api/services?max_harga=abc')).status, 400);
    assert.equal((await srv.request('GET', '/api/services?min_harga=500&max_harga=100')).status, 400);
    assert.equal((await srv.request('GET', '/api/services?min_tamu=0')).status, 400);
    assert.equal((await srv.request('GET', '/api/services?limit=101')).status, 400);
  });

  it('GET /api/services/:id handles 200, 400, 404', async () => {
    assert.equal((await srv.request('GET', '/api/services/abc')).status, 400);

    mock.method(pool, 'query', async () => ({ rows: [] }));
    assert.equal((await srv.request('GET', '/api/services/99')).status, 404);

    mock.method(pool, 'query', async () => ({ rows: [{ ...sampleService, fotos: [] }] }));
    const ok = await srv.request('GET', '/api/services/1');
    assert.equal(ok.status, 200);
    assert.deepEqual(ok.json.data.fotos, []);
  });

  it('POST /api/services creates service and rejects invalid or overflowing harga_dasar', async () => {
    assert.equal((await srv.request('POST', '/api/services')).status, 400);
    assert.equal((await srv.request('POST', '/api/services', { body: [] })).status, 400);
    assert.equal(
      (
        await srv.request('POST', '/api/services', {
          body: { nama_service: 'V', kategori: 'villa', harga_dasar: -10, kapasitas_maks_tamu: 2 },
        })
      ).status,
      400
    );
    assert.equal(
      (
        await srv.request('POST', '/api/services', {
          body: {
            nama_service: 'V',
            kategori: 'villa',
            harga_dasar: 10000000000,
            kapasitas_maks_tamu: 2,
          },
        })
      ).status,
      400
    );
    assert.equal(
      (
        await srv.request('POST', '/api/services', {
          body: {
            nama_service: 'V',
            kategori: 'villa',
            harga_dasar: 9999999999.999,
            kapasitas_maks_tamu: 2,
          },
        })
      ).status,
      400
    );
    assert.equal(
      (
        await srv.request('POST', '/api/services', {
          body: {
            nama_service: 'V',
            kategori: 'villa',
            harga_dasar: 100000,
            kapasitas_maks_tamu: 0,
          },
        })
      ).status,
      400
    );
    assert.equal(
      (
        await srv.request('POST', '/api/services', {
          body: {
            nama_service: 'V',
            kategori: 'villa',
            harga_dasar: 100000,
            kapasitas_maks_tamu: 2,
            is_active: 'maybe',
          },
        })
      ).status,
      400
    );

    let capturedParams;
    mock.method(pool, 'query', async (sql, params) => {
      capturedParams = params;
      return { rows: [sampleService] };
    });
    const ok = await srv.request('POST', '/api/services', {
      body: {
        nama_service: ' Villa Baru ',
        kategori: ' villa ',
        harga_dasar: 0,
        kapasitas_maks_tamu: '4',
        is_active: 'false',
      },
    });
    assert.equal(ok.status, 201);
    assert.deepEqual(capturedParams, ['Villa Baru', 'villa', null, null, null, 0, 4, false]);
  });

  it('PUT and PATCH /api/services/:id support partial update, 400, and 404', async () => {
    assert.equal((await srv.request('PATCH', '/api/services/0', { body: { lokasi: 'X' } })).status, 400);
    assert.equal((await srv.request('PATCH', '/api/services/1')).status, 400);
    assert.equal((await srv.request('PUT', '/api/services/1', { body: {} })).status, 400);
    assert.equal(
      (await srv.request('PATCH', '/api/services/1', { body: { harga_dasar: 1e12 } })).status,
      400
    );

    mock.method(pool, 'query', async () => ({ rows: [] }));
    assert.equal((await srv.request('PATCH', '/api/services/99', { body: { is_active: false } })).status, 404);

    let captured;
    mock.method(pool, 'query', async (sql, params) => {
      captured = { sql, params };
      return { rows: [{ ...sampleService, lokasi: null, is_active: false }] };
    });
    const ok = await srv.request('PUT', '/api/services/1', {
      body: { lokasi: null, is_active: false },
    });
    assert.equal(ok.status, 200);
    assert.deepEqual(captured.params, [null, false, 1]);
  });

  it('DELETE /api/services/:id handles 200, 400, 404, 409 FK conflict', async () => {
    assert.equal((await srv.request('DELETE', '/api/services/abc')).status, 400);

    mock.method(pool, 'query', async () => ({ rows: [] }));
    assert.equal((await srv.request('DELETE', '/api/services/99')).status, 404);

    mock.method(pool, 'query', async () => {
      throw makePgError('23503');
    });
    const fk = await srv.request('DELETE', '/api/services/1');
    assert.equal(fk.status, 409);
    assert.match(fk.json.message, /masih memiliki pesanan/i);

    mock.method(pool, 'query', async () => ({ rows: [sampleService] }));
    assert.equal((await srv.request('DELETE', '/api/services/1')).status, 200);
  });

  it('GET /api/services/:serviceId/fotos and /api/fotos/service/:serviceId handle precedence, 200, 400, 404', async () => {
    for (const url of ['/api/services/abc/fotos', '/api/fotos/service/abc']) {
      assert.equal((await srv.request('GET', url)).status, 400);
    }

    mock.method(pool, 'query', async () => ({ rows: [] }));
    for (const url of ['/api/services/99/fotos', '/api/fotos/service/99']) {
      const res = await srv.request('GET', url);
      assert.equal(res.status, 404);
      assert.equal(res.json.message, 'Service tidak ditemukan');
    }

    mock.method(pool, 'query', async (sql) => {
      if (/FROM services/i.test(sql)) {
        return { rows: [{ id: 1 }] };
      }
      return { rows: [sampleFoto] };
    });
    for (const url of ['/api/services/1/fotos', '/api/fotos/service/1']) {
      const res = await srv.request('GET', url);
      assert.equal(res.status, 200);
      assert.deepEqual(res.json.data, [sampleFoto]);
    }
  });

  it('GET /api/fotos supports service_id filter, pagination meta, offset without limit, and 400', async () => {
    assert.equal((await srv.request('GET', '/api/fotos?service_id=0')).status, 400);

    const calls = [];
    mock.method(pool, 'query', async (sql, params) => {
      calls.push({ sql, params });
      if (/COUNT\(\*\)/i.test(sql)) {
        return { rows: [{ total: 4 }] };
      }
      return { rows: [sampleFoto] };
    });
    const res = await srv.request('GET', '/api/fotos?service_id=1&limit=2&offset=2');
    assert.equal(res.status, 200);
    assert.deepEqual(res.json.meta, { total: 4, limit: 2, offset: 2 });
    assert.match(calls[1].sql, /ORDER BY urutan ASC, id ASC/i);

    let captured;
    mock.method(pool, 'query', async (sql, params) => {
      captured = { sql, params };
      return { rows: [] };
    });
    const all = await srv.request('GET', '/api/fotos?offset=3');
    assert.equal(all.status, 200);
    assert.match(captured.sql, /ORDER BY service_id ASC, urutan ASC, id ASC OFFSET \$1/i);
    assert.deepEqual(captured.params, [3]);
  });

  it('GET/POST/PUT/PATCH/DELETE /api/fotos CRUD flows', async () => {
    assert.equal((await srv.request('GET', '/api/fotos/bad')).status, 400);
    mock.method(pool, 'query', async () => ({ rows: [] }));
    assert.equal((await srv.request('GET', '/api/fotos/99')).status, 404);

    mock.method(pool, 'query', async () => ({ rows: [sampleFoto] }));
    assert.equal((await srv.request('GET', '/api/fotos/10')).status, 200);

    assert.equal((await srv.request('POST', '/api/fotos')).status, 400);
    assert.equal(
      (
        await srv.request('POST', '/api/fotos', {
          body: { service_id: 1, url_foto: 'javascript:alert(1)' },
        })
      ).status,
      400
    );
    assert.equal(
      (
        await srv.request('POST', '/api/fotos', {
          body: { service_id: 1, url_foto: '//evil.example/x.png' },
        })
      ).status,
      400
    );
    assert.equal(
      (
        await srv.request('POST', '/api/fotos', {
          body: { service_id: 1, url_foto: 'https://x', urutan: -1 },
        })
      ).status,
      400
    );

    mock.method(pool, 'query', async () => ({ rows: [] }));
    assert.equal(
      (
        await srv.request('POST', '/api/fotos', {
          body: { service_id: 99, url_foto: 'https://x' },
        })
      ).status,
      404
    );

    let insertParams;
    mock.method(pool, 'query', async (sql, params) => {
      if (/FROM services/i.test(sql)) return { rows: [{ id: 1 }] };
      insertParams = params;
      return { rows: [sampleFoto] };
    });
    const created = await srv.request('POST', '/api/fotos', {
      body: { service_id: 1, url_foto: ' https://example.com/a.jpg ' },
    });
    assert.equal(created.status, 201);
    assert.deepEqual(insertParams, [1, 'https://example.com/a.jpg', null, 0]);

    assert.equal((await srv.request('PATCH', '/api/fotos/10')).status, 400);
    assert.equal((await srv.request('PUT', '/api/fotos/10', { body: {} })).status, 400);

    mock.method(pool, 'query', async (sql) => {
      if (/FROM services/i.test(sql)) return { rows: [] };
      return { rows: [] };
    });
    assert.equal(
      (await srv.request('PATCH', '/api/fotos/10', { body: { service_id: 999 } })).status,
      404
    );

    mock.method(pool, 'query', async (sql) => {
      if (/FROM services/i.test(sql)) return { rows: [{ id: 2 }] };
      return { rows: [] };
    });
    assert.equal(
      (await srv.request('PATCH', '/api/fotos/999', { body: { service_id: 2 } })).status,
      404
    );

    mock.method(pool, 'query', async () => ({ rows: [{ ...sampleFoto, caption: 'Baru', urutan: 2 }] }));
    const updated = await srv.request('PATCH', '/api/fotos/10', {
      body: { caption: 'Baru', urutan: 2 },
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.json.data.urutan, 2);

    assert.equal((await srv.request('DELETE', '/api/fotos/0')).status, 400);
    mock.method(pool, 'query', async () => ({ rows: [] }));
    assert.equal((await srv.request('DELETE', '/api/fotos/99')).status, 404);
    mock.method(pool, 'query', async () => ({ rows: [sampleFoto] }));
    assert.equal((await srv.request('DELETE', '/api/fotos/10')).status, 200);
  });
});
