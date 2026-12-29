import { describe, it, before, after, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { pool } from '../src/config/connect.mjs';
import { blockRealDb, startTestServer, makePgError } from './testUtils.mjs';

const sampleUser = {
  id: 1,
  full_name: 'Adi Ariawan',
  email: 'adi@example.com',
  phone_number: '08123456789',
  role: 'customer',
  created_at: '2026-01-01T00:00:00.000Z',
};

describe('Users API (/api/users)', () => {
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

  it('GET /api/users returns list without meta when limit is omitted', async () => {
    let captured;
    mock.method(pool, 'query', async (sql, params) => {
      captured = { sql, params };
      return { rows: [sampleUser] };
    });

    const res = await srv.request('GET', '/api/users');
    assert.equal(res.status, 200);
    assert.equal(res.json.success, true);
    assert.deepEqual(res.json.data, [sampleUser]);
    assert.equal('meta' in res.json, false);
    assert.match(captured.sql, /ORDER BY created_at DESC, id DESC/i);
    assert.deepEqual(captured.params, []);
  });

  it('GET /api/users applies role, escaped search, and pagination meta', async () => {
    const calls = [];
    mock.method(pool, 'query', async (sql, params) => {
      calls.push({ sql, params });
      if (/COUNT\(\*\)/i.test(sql)) {
        return { rows: [{ total: '12' }] };
      }
      return { rows: [sampleUser] };
    });

    const res = await srv.request(
      'GET',
      '/api/users?role=%20admin%20&search=50%25_off%5Cx&limit=5&offset=10'
    );
    assert.equal(res.status, 200);
    assert.deepEqual(res.json.meta, { total: 12, limit: 5, offset: 10 });
    assert.equal(calls.length, 2);
    assert.deepEqual(calls[0].params, ['admin', '%50\\%\\_off\\\\x%']);
    assert.match(calls[0].sql, /ESCAPE '\\'/i);
    assert.deepEqual(calls[1].params, ['admin', '%50\\%\\_off\\\\x%', 5, 10]);
  });

  it('GET /api/users applies offset even when limit is omitted', async () => {
    let captured;
    mock.method(pool, 'query', async (sql, params) => {
      captured = { sql, params };
      return { rows: [] };
    });

    const res = await srv.request('GET', '/api/users?offset=7');
    assert.equal(res.status, 200);
    assert.equal('meta' in res.json, false);
    assert.match(captured.sql, /OFFSET \$1/i);
    assert.deepEqual(captured.params, [7]);
  });

  it('GET /api/users returns 400 on invalid pagination or repeated role param', async () => {
    const r1 = await srv.request('GET', '/api/users?limit=200');
    assert.equal(r1.status, 400);
    const r2 = await srv.request('GET', '/api/users?offset=-1');
    assert.equal(r2.status, 400);
    const r3 = await srv.request('GET', '/api/users?role=a&role=b');
    assert.equal(r3.status, 400);
  });

  it('GET /api/users/:id handles 200, 400, and 404', async () => {
    const bad = await srv.request('GET', '/api/users/abc');
    assert.equal(bad.status, 400);

    const zero = await srv.request('GET', '/api/users/0');
    assert.equal(zero.status, 400);

    mock.method(pool, 'query', async () => ({ rows: [] }));
    const missing = await srv.request('GET', '/api/users/999');
    assert.equal(missing.status, 404);

    mock.method(pool, 'query', async () => ({ rows: [sampleUser] }));
    const ok = await srv.request('GET', '/api/users/1');
    assert.equal(ok.status, 200);
    assert.equal(ok.json.data.id, 1);
  });

  it('POST /api/users creates user with normalized email and defaults', async () => {
    let capturedParams;
    mock.method(pool, 'query', async (sql, params) => {
      capturedParams = params;
      return { rows: [{ ...sampleUser, email: params[1], phone_number: params[2], role: params[3] }] };
    });

    const res = await srv.request('POST', '/api/users', {
      body: { full_name: '  Adi Ariawan  ', email: '  ADI@Example.COM ', phone_number: '   ' },
    });
    assert.equal(res.status, 201);
    assert.deepEqual(capturedParams, ['Adi Ariawan', 'adi@example.com', null, 'customer']);
  });

  it('POST /api/users rejects empty body, array body, and invalid fields with 400', async () => {
    assert.equal((await srv.request('POST', '/api/users')).status, 400);
    assert.equal((await srv.request('POST', '/api/users', { body: [] })).status, 400);
    assert.equal(
      (await srv.request('POST', '/api/users', { body: { full_name: 'A', email: 'bad' } })).status,
      400
    );
    assert.equal(
      (
        await srv.request('POST', '/api/users', {
          body: { full_name: 'A', email: 'a@b.com', phone_number: 12345 },
        })
      ).status,
      400
    );
    assert.equal(
      (
        await srv.request('POST', '/api/users', {
          body: { full_name: 'A', email: 'a@b.com', role: '   ' },
        })
      ).status,
      400
    );
  });

  it('POST /api/users maps 23505 duplicate email to 409', async () => {
    mock.method(pool, 'query', async () => {
      throw makePgError('23505');
    });
    const res = await srv.request('POST', '/api/users', {
      body: { full_name: 'Adi', email: 'adi@example.com' },
    });
    assert.equal(res.status, 409);
    assert.equal(res.json.message, 'Email sudah terdaftar');
  });

  it('PUT and PATCH /api/users/:id support partial update, clearing phone_number, 400, 404, 409', async () => {
    assert.equal((await srv.request('PATCH', '/api/users/bad', { body: { role: 'admin' } })).status, 400);
    assert.equal((await srv.request('PATCH', '/api/users/1')).status, 400);
    assert.equal((await srv.request('PUT', '/api/users/1', { body: { unknown: 'x' } })).status, 400);
    assert.equal((await srv.request('PATCH', '/api/users/1', { body: { email: 'nope' } })).status, 400);

    mock.method(pool, 'query', async () => ({ rows: [] }));
    assert.equal((await srv.request('PATCH', '/api/users/99', { body: { role: 'admin' } })).status, 404);

    mock.method(pool, 'query', async () => {
      throw makePgError('23505');
    });
    const dup = await srv.request('PUT', '/api/users/1', { body: { email: 'taken@example.com' } });
    assert.equal(dup.status, 409);
    assert.equal(dup.json.message, 'Email sudah terdaftar');

    let captured;
    mock.method(pool, 'query', async (sql, params) => {
      captured = { sql, params };
      return { rows: [{ ...sampleUser, phone_number: null }] };
    });
    const ok = await srv.request('PATCH', '/api/users/1', { body: { phone_number: null } });
    assert.equal(ok.status, 200);
    assert.equal(ok.json.data.phone_number, null);
    assert.deepEqual(captured.params, [null, 1]);
  });

  it('DELETE /api/users/:id handles 200, 400, 404, and 409 FK conflict', async () => {
    assert.equal((await srv.request('DELETE', '/api/users/0')).status, 400);

    mock.method(pool, 'query', async () => ({ rows: [] }));
    assert.equal((await srv.request('DELETE', '/api/users/999')).status, 404);

    mock.method(pool, 'query', async () => {
      throw makePgError('23503');
    });
    const fk = await srv.request('DELETE', '/api/users/1');
    assert.equal(fk.status, 409);
    assert.match(fk.json.message, /pesanan atau pembayaran/i);

    mock.method(pool, 'query', async () => ({ rows: [sampleUser] }));
    const ok = await srv.request('DELETE', '/api/users/1');
    assert.equal(ok.status, 200);
    assert.equal(ok.json.data.id, 1);
  });

  it('POST and PATCH /api/users hash optional password and never leak password_hash', async () => {
    const badPw = await srv.request('POST', '/api/users', {
      body: { full_name: 'Adi', email: 'adi@example.com', password: '123' },
    });
    assert.equal(badPw.status, 400);

    let insertedHash = '';
    mock.method(pool, 'query', async (sql, params) => {
      insertedHash = params[4];
      return {
        rows: [{ ...sampleUser, password_hash: insertedHash }],
      };
    });
    const created = await srv.request('POST', '/api/users', {
      body: {
        full_name: 'Adi',
        email: 'adi@example.com',
        password: 'ValidPassword123',
      },
    });
    assert.equal(created.status, 201);
    assert.ok(insertedHash.startsWith('scrypt$'));
    assert.equal('password_hash' in created.json.data, false);
  });
});
