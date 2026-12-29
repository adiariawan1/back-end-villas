import { describe, it, before, after, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import { pool, connection } from '../src/config/connect.mjs';
import {
  sendSuccess,
  sendError,
  handleDbError,
  parsePositiveInt,
  parseNonNegativeInt,
  parseFiniteNumber,
  parseBoolean,
  isValidEmail,
  isValidDateString,
  isValidTimestampString,
  parsePagination,
} from '../src/utils/helpers.mjs';
import { errorHandler } from '../src/middlewares/errorHandler.mjs';
import { blockRealDb, startTestServer, makePgError } from './testUtils.mjs';

function createMockRes() {
  return {
    statusCode: null,
    body: null,
    headersSent: false,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

describe('helpers & connect unit tests', () => {
  beforeEach(() => {
    blockRealDb();
  });

  afterEach(() => {
    mock.restoreAll();
  });

  it('sendSuccess includes meta only when defined', () => {
    const res1 = createMockRes();
    sendSuccess(res1, 200, 'ok', { a: 1 });
    assert.equal(res1.statusCode, 200);
    assert.deepEqual(res1.body, { success: true, message: 'ok', data: { a: 1 } });
    assert.equal('meta' in res1.body, false);

    const res2 = createMockRes();
    sendSuccess(res2, 200, 'ok', [], { total: 0, limit: 10, offset: 0 });
    assert.deepEqual(res2.body.meta, { total: 0, limit: 10, offset: 0 });
  });

  it('sendError includes details only when defined', () => {
    const res1 = createMockRes();
    sendError(res1, 400, 'bad');
    assert.equal(res1.statusCode, 400);
    assert.deepEqual(res1.body, { success: false, message: 'bad' });
    assert.equal('details' in res1.body, false);

    const res2 = createMockRes();
    sendError(res2, 400, 'bad', ['x']);
    assert.deepEqual(res2.body.details, ['x']);
  });

  it('handleDbError maps all 8 PostgreSQL codes and defaults to 500', () => {
    const expected = [
      ['22P02', 400, 'Format input atau ID tidak valid'],
      ['23505', 409, 'Data duplikat: nilai unik sudah digunakan'],
      ['23503', 409, 'Operasi ditolak karena keterkaitan referensi data'],
      ['23502', 400, 'Field wajib tidak boleh kosong'],
      ['23514', 400, 'Nilai input tidak memenuhi aturan validasi database'],
      ['22001', 400, 'Panjang teks melebihi batas maksimal'],
      ['22003', 400, 'Nilai angka di luar batas yang diizinkan'],
      ['22007', 400, 'Format tanggal atau waktu tidak valid'],
      ['22008', 400, 'Format tanggal atau waktu tidak valid'],
      ['99999', 500, 'Internal server error'],
      [undefined, 500, 'Internal server error'],
    ];

    for (const [code, status, message] of expected) {
      const res = createMockRes();
      handleDbError(res, code ? makePgError(code) : new Error('boom'), 'ctx');
      assert.equal(res.statusCode, status);
      assert.equal(res.body.success, false);
      assert.equal(res.body.message, message);
    }
  });

  it('numeric and boolean parsers enforce strict types and bounds', () => {
    assert.equal(parsePositiveInt(1), 1);
    assert.equal(parsePositiveInt(' 42 '), 42);
    assert.equal(parsePositiveInt(2147483647), 2147483647);
    assert.equal(parsePositiveInt(0), null);
    assert.equal(parsePositiveInt(-1), null);
    assert.equal(parsePositiveInt(1.5), null);
    assert.equal(parsePositiveInt(2147483648), null);
    assert.equal(parsePositiveInt(''), null);
    assert.equal(parsePositiveInt(true), null);
    assert.equal(parsePositiveInt(null), null);

    assert.equal(parseNonNegativeInt(0), 0);
    assert.equal(Object.is(parseNonNegativeInt(-0), 0), true);
    assert.equal(parseNonNegativeInt('0'), 0);
    assert.equal(parseNonNegativeInt(-1), null);
    assert.equal(parseNonNegativeInt(2147483648), null);

    assert.equal(parseFiniteNumber(0), 0);
    assert.equal(Object.is(parseFiniteNumber(-0), 0), true);
    assert.equal(parseFiniteNumber(' 12.5 '), 12.5);
    assert.equal(parseFiniteNumber(''), null);
    assert.equal(parseFiniteNumber('   '), null);
    assert.equal(parseFiniteNumber(null), null);
    assert.equal(parseFiniteNumber(undefined), null);
    assert.equal(parseFiniteNumber(true), null);
    assert.equal(parseFiniteNumber([]), null);
    assert.equal(parseFiniteNumber({}), null);
    assert.equal(parseFiniteNumber(NaN), null);
    assert.equal(parseFiniteNumber(Infinity), null);

    assert.equal(parseBoolean(true), true);
    assert.equal(parseBoolean(false), false);
    assert.equal(parseBoolean(' TRUE '), true);
    assert.equal(parseBoolean('False'), false);
    assert.equal(parseBoolean('1'), null);
    assert.equal(parseBoolean(1), null);
    assert.equal(parseBoolean(null), null);
  });

  it('email, date, timestamp, and pagination validators work on edge cases', () => {
    assert.equal(isValidEmail(' user@example.com '), true);
    assert.equal(isValidEmail('invalid@'), false);
    assert.equal(isValidEmail(123), false);

    assert.equal(isValidDateString('2024-02-29'), true);
    assert.equal(isValidDateString('2025-02-29'), false);
    assert.equal(isValidDateString('0000-01-01'), false);
    assert.equal(isValidDateString('2026-13-01'), false);
    assert.equal(isValidDateString('2026-1-01'), false);
    assert.equal(isValidDateString(null), false);

    assert.equal(isValidTimestampString('2026-05-01T10:00:00Z'), true);
    assert.equal(isValidTimestampString('2026-05-01 10:00:00+07'), true);
    assert.equal(isValidTimestampString('   '), false);
    assert.equal(isValidTimestampString('not-a-date'), false);
    assert.equal(isValidTimestampString('12345'), false);
    assert.equal(isValidTimestampString('2026-02-30T10:00:00Z'), false);
    assert.equal(isValidTimestampString('0000-01-01T00:00:00Z'), false);
    assert.equal(isValidTimestampString(12345), false);

    // PostgreSQL DATE (OID 1082) stays raw YYYY-MM-DD string without local-TZ shift
    const dateParser = pg.types.getTypeParser(pg.types.builtins.DATE);
    assert.equal(dateParser('2026-05-01'), '2026-05-01');

    assert.deepEqual(parsePagination({}), { limit: null, offset: 0, error: null });
    assert.deepEqual(parsePagination({ offset: '5' }), { limit: null, offset: 5, error: null });
    assert.deepEqual(parsePagination({ limit: '10', offset: '20' }), {
      limit: 10,
      offset: 20,
      error: null,
    });
    assert.equal(parsePagination({ limit: '0' }).limit, null);
    assert.ok(parsePagination({ limit: '0' }).error);
    assert.ok(parsePagination({ limit: '101' }).error);
    assert.ok(parsePagination({ limit: ['5', '10'] }).error);
    assert.ok(parsePagination({ offset: '-1' }).error);
    assert.ok(parsePagination({ offset: 'abc' }).error);
  });

  it('errorHandler delegates when headersSent is true and returns 500 otherwise', () => {
    const res1 = createMockRes();
    res1.headersSent = true;
    const next = mock.fn();
    const err = new Error('late');
    errorHandler(err, {}, res1, next);
    assert.equal(next.mock.callCount(), 1);

    const res2 = createMockRes();
    errorHandler(new Error('unexpected'), {}, res2, next);
    assert.equal(res2.statusCode, 500);
    assert.equal(res2.body.message, 'Internal server error');
  });

  it('connection() throws when DATABASE_URL is missing and queries version when present', async () => {
    const prev = process.env.DATABASE_URL;
    try {
      delete process.env.DATABASE_URL;
      await assert.rejects(() => connection(), /DATABASE_URL/);

      process.env.DATABASE_URL = 'postgresql://mock';
      mock.method(console, 'log', () => {});
      let callCount = 0;
      mock.method(pool, 'query', async (sql) => {
        callCount += 1;
        if (callCount === 1) {
          assert.match(sql, /SELECT version\(\)/i);
          return { rows: [{ version: 'PostgreSQL 18.7' }] };
        }
        assert.match(sql, /ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash/i);
        return { rows: [] };
      });
      const row = await connection();
      assert.deepEqual(row, { version: 'PostgreSQL 18.7' });
      assert.equal(callCount, 2);
    } finally {
      if (prev === undefined) {
        delete process.env.DATABASE_URL;
      } else {
        process.env.DATABASE_URL = prev;
      }
    }
  });
});

describe('Core HTTP endpoints & middleware', () => {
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

  it('GET / returns 200 status message', async () => {
    const res = await srv.request('GET', '/');
    assert.equal(res.status, 200);
    assert.deepEqual(res.json, { success: true, message: 'Villas Backend API berjalan' });
  });

  it('OPTIONS returns 204 with CORS headers', async () => {
    const res = await srv.request('OPTIONS', '/api/users');
    assert.equal(res.status, 204);
    assert.equal(res.headers.get('access-control-allow-origin'), '*');
    assert.match(res.headers.get('access-control-allow-methods'), /PATCH/);
    assert.match(res.headers.get('access-control-allow-headers'), /Authorization/);
  });

  it('GET /api/health returns 200 when DB responds', async () => {
    mock.method(pool, 'query', async (sql) => {
      assert.equal(sql, 'SELECT 1');
      return { rows: [{ '?column?': 1 }] };
    });
    const res = await srv.request('GET', '/api/health');
    assert.equal(res.status, 200);
    assert.deepEqual(res.json, {
      success: true,
      message: 'Server dan database sehat',
      data: { status: 'ok', database: 'connected' },
    });
  });

  it('GET /api/health returns 503 when DB fails', async () => {
    mock.method(pool, 'query', async () => {
      throw new Error('conn refused');
    });
    const res = await srv.request('GET', '/api/health');
    assert.equal(res.status, 503);
    assert.equal(res.json.success, false);
    assert.equal(res.json.details.database, 'disconnected');
  });

  it('returns 404 for unknown route', async () => {
    const res = await srv.request('GET', '/api/unknown-route');
    assert.equal(res.status, 404);
    assert.equal(res.json.success, false);
    assert.match(res.json.message, /GET \/api\/unknown-route/);
  });

  it('returns 400 on malformed JSON body', async () => {
    const res = await srv.request('POST', '/api/users', {
      rawBody: '{"broken": ',
      headers: { 'content-type': 'application/json' },
    });
    assert.equal(res.status, 400);
    assert.equal(res.json.success, false);
    assert.equal(res.json.message, 'Format JSON tidak valid');
  });

  it('returns 400 on malformed URL percent-encoding', async () => {
    const res = await srv.request('GET', '/api/pesanan/kode/%E0%A4%A');
    assert.equal(res.status, 400);
    assert.equal(res.json.success, false);
    assert.equal(res.json.message, 'Format URL tidak valid');
  });
});
