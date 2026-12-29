import { describe, it, before, after, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { pool } from '../src/config/connect.mjs';
import {
  createAdminToken,
  verifyAdminTokenString,
  SPECIAL_ADMIN_EMAIL,
} from '../src/controllers/auth.mjs';
import { hashPassword, verifyPassword } from '../src/utils/password.mjs';
import { blockRealDb, startTestServer, makePgError } from './testUtils.mjs';

describe('Auth API (/api/auth)', () => {
  let ctx;

  before(async () => {
    ctx = await startTestServer();
  });

  beforeEach(() => {
    blockRealDb();
  });

  afterEach(() => {
    mock.restoreAll();
  });

  after(async () => {
    await ctx.close();
  });

  it('POST /api/auth/login rejects wrong password for special admin account with 401', async () => {
    const res = await ctx.request('POST', '/api/auth/login', {
      body: {
        email: 'admin@marsalane.com',
        password: 'wrong-password',
      },
    });

    assert.equal(res.status, 401);
    assert.equal(res.json.success, false);
  });

  it('POST /api/auth/login grants adminToken for special admin account and verifies via GET /api/auth/verify-admin', async () => {
    const adminHash = hashPassword(process.env.ADMIN_PASSWORD || 'MarsalaneAdmin2026!');
    mock.method(pool, 'query', async (sql) => {
      if (String(sql).includes('SELECT * FROM users')) {
        return {
          rows: [
            {
              id: 1,
              full_name: 'Admin Marsalane',
              email: 'admin@marsalane.com',
              phone_number: '+6285337582425',
              role: 'admin',
              password_hash: adminHash,
            },
          ],
        };
      }
      return { rows: [] };
    });

    const loginRes = await ctx.request('POST', '/api/auth/login', {
      body: {
        email: 'admin@marsalane.com',
        password: process.env.ADMIN_PASSWORD || 'MarsalaneAdmin2026!',
      },
    });

    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.json.data.isAdmin, true);
    assert.ok(loginRes.json.data.adminToken);
    assert.equal('password_hash' in loginRes.json.data.user, false);

    const verifyOk = await ctx.request('GET', '/api/auth/verify-admin', {
      headers: { 'X-Admin-Token': loginRes.json.data.adminToken },
    });
    assert.equal(verifyOk.status, 200);
    assert.equal(verifyOk.json.data.isAdmin, true);

    const verifyBad = await ctx.request('GET', '/api/auth/verify-admin', {
      headers: { 'X-Admin-Token': 'forged.token' },
    });
    assert.equal(verifyBad.status, 403);
  });

  it('POST /api/auth/register saves hashed password, rejects duplicates/weak passwords, and upgrades passwordless guest rows', async () => {
    const badShort = await ctx.request('POST', '/api/auth/register', {
      body: {
        full_name: 'Guest',
        email: 'guest@example.com',
        password: 'short',
      },
    });
    assert.equal(badShort.status, 400);

    const badAdminEmail = await ctx.request('POST', '/api/auth/register', {
      body: {
        full_name: 'Fake Admin',
        email: SPECIAL_ADMIN_EMAIL,
        password: 'StrongPassword123',
      },
    });
    assert.equal(badAdminEmail.status, 409);

    let savedHash = '';
    mock.method(pool, 'query', async (sql, params) => {
      if (String(sql).includes('SELECT * FROM users')) {
        return { rows: [] };
      }
      if (String(sql).includes('INSERT INTO users')) {
        savedHash = params[3];
        return {
          rows: [
            {
              id: 21,
              full_name: params[0],
              email: params[1],
              phone_number: params[2],
              role: 'customer',
              password_hash: savedHash,
            },
          ],
        };
      }
      return { rows: [] };
    });

    const created = await ctx.request('POST', '/api/auth/register', {
      body: {
        full_name: 'Alex Morgan',
        email: 'ALEX@Example.com',
        phone_number: '+628123456789',
        password: 'MySecretPassword1!',
      },
    });
    assert.equal(created.status, 201);
    assert.equal(created.json.data.email, 'alex@example.com');
    assert.equal('password_hash' in created.json.data, false);
    assert.ok(savedHash.startsWith('scrypt$'));
    assert.equal(verifyPassword('MySecretPassword1!', savedHash), true);
    assert.equal(verifyPassword('WrongPassword', savedHash), false);

    // Existing user with password_hash already set -> 409
    mock.restoreAll();
    mock.method(pool, 'query', async () => ({
      rows: [{ id: 21, email: 'alex@example.com', password_hash: savedHash }],
    }));
    const dup = await ctx.request('POST', '/api/auth/register', {
      body: {
        full_name: 'Alex',
        email: 'alex@example.com',
        password: 'AnotherPassword1!',
      },
    });
    assert.equal(dup.status, 409);

    // Existing guest row with password_hash === null -> upgraded cleanly
    mock.restoreAll();
    let updatedHash = '';
    mock.method(pool, 'query', async (sql, params) => {
      if (String(sql).includes('SELECT * FROM users')) {
        return {
          rows: [
            {
              id: 22,
              full_name: 'Booking Guest',
              email: 'guestbook@example.com',
              phone_number: '+62811111111',
              role: 'customer',
              password_hash: null,
            },
          ],
        };
      }
      if (String(sql).includes('UPDATE users')) {
        updatedHash = params[2];
        return {
          rows: [
            {
              id: 22,
              full_name: params[0],
              email: 'guestbook@example.com',
              phone_number: '+62811111111',
              role: 'customer',
            },
          ],
        };
      }
      return { rows: [] };
    });
    const upgraded = await ctx.request('POST', '/api/auth/register', {
      body: {
        full_name: 'Booking Guest',
        email: 'guestbook@example.com',
        password: 'GuestPassword123',
      },
    });
    assert.equal(upgraded.status, 201);
    assert.equal(verifyPassword('GuestPassword123', updatedHash), true);
  });

  it('POST /api/auth/login verifies stored password hash for regular users and treats them strictly as non-admin', async () => {
    const storedHash = hashPassword('CorrectPass123');
    mock.method(pool, 'query', async () => ({
      rows: [
        {
          id: 9,
          full_name: 'Regular Guest',
          email: 'guest@example.com',
          phone_number: '+62811111111',
          role: 'admin', // non-special account is always demoted/treated as regular user
          password_hash: storedHash,
        },
      ],
    }));

    const emptyPw = await ctx.request('POST', '/api/auth/login', {
      body: { email: 'guest@example.com', password: '' },
    });
    assert.equal(emptyPw.status, 400);

    const wrongPw = await ctx.request('POST', '/api/auth/login', {
      body: { email: 'guest@example.com', password: 'WrongPassword123' },
    });
    assert.equal(wrongPw.status, 401);

    const res = await ctx.request('POST', '/api/auth/login', {
      body: {
        email: 'guest@example.com',
        password: 'CorrectPass123',
      },
    });

    assert.equal(res.status, 200);
    assert.equal(res.json.data.isAdmin, false);
    assert.equal(res.json.data.adminToken, null);
    assert.equal(res.json.data.user.role, 'customer');
    assert.equal('password_hash' in res.json.data.user, false);

    // Account with no password_hash yet -> 401 guidance
    mock.restoreAll();
    mock.method(pool, 'query', async () => ({
      rows: [
        {
          id: 10,
          full_name: 'Guest Without Password',
          email: 'nopass@example.com',
          role: 'customer',
          password_hash: null,
        },
      ],
    }));
    const noPwAccount = await ctx.request('POST', '/api/auth/login', {
      body: { email: 'nopass@example.com', password: 'SomePassword123' },
    });
    assert.equal(noPwAccount.status, 401);
  });

  it('GET /api/auth/verify-admin rejects requests without token with 403', async () => {
    const res = await ctx.request('GET', '/api/auth/verify-admin');
    assert.equal(res.status, 403);
  });

  it('GET /api/auth/verify-admin supports trimmed X-Admin-Token and case-insensitive Bearer fallback', async () => {
    const token = createAdminToken(SPECIAL_ADMIN_EMAIL);

    const r1 = await ctx.request('GET', '/api/auth/verify-admin', {
      headers: { 'X-Admin-Token': `  ${token}  ` },
    });
    assert.equal(r1.status, 200);
    assert.equal(r1.json.data.isAdmin, true);

    const r2 = await ctx.request('GET', '/api/auth/verify-admin', {
      headers: { Authorization: `bearer ${token}` },
    });
    assert.equal(r2.status, 200);
    assert.equal(r2.json.data.isAdmin, true);

    const r3 = await ctx.request('GET', '/api/auth/verify-admin', {
      headers: { 'X-Admin-Token': '   ', Authorization: `Bearer ${token}` },
    });
    assert.equal(r3.status, 200);
    assert.equal(r3.json.data.isAdmin, true);
  });

  it('verifyAdminTokenString rejects expired tokens and non-admin emails', () => {
    const nonAdminToken = createAdminToken('other@example.com');
    assert.equal(verifyAdminTokenString(nonAdminToken), null);

    const realNow = Date.now;
    try {
      const issuedAt = realNow();
      Date.now = () => issuedAt - 25 * 60 * 60 * 1000;
      const expiredToken = createAdminToken(SPECIAL_ADMIN_EMAIL);
      Date.now = () => issuedAt;
      assert.equal(verifyAdminTokenString(expiredToken), null);
    } finally {
      Date.now = realNow;
    }
  });

  it('POST /api/auth/login handles concurrent admin bootstrap 23505 race and >255 char emails', async () => {
    const longEmail = `${'a'.repeat(250)}@example.com`;
    const tooLong = await ctx.request('POST', '/api/auth/login', {
      body: { email: longEmail, password: 'x' },
    });
    assert.equal(tooLong.status, 400);

    const adminHash = hashPassword(process.env.ADMIN_PASSWORD || 'MarsalaneAdmin2026!');
    let selectCount = 0;
    mock.method(pool, 'query', async (sql) => {
      if (String(sql).includes('SELECT * FROM users')) {
        selectCount += 1;
        if (selectCount === 1) return { rows: [] };
        return {
          rows: [
            {
              id: 1,
              full_name: 'Admin Marsalane',
              email: SPECIAL_ADMIN_EMAIL,
              phone_number: '+6285337582425',
              role: 'admin',
              password_hash: adminHash,
            },
          ],
        };
      }
      if (String(sql).includes('INSERT INTO users')) {
        throw makePgError('23505');
      }
      return { rows: [] };
    });

    const raceRes = await ctx.request('POST', '/api/auth/login', {
      body: {
        email: SPECIAL_ADMIN_EMAIL,
        password: process.env.ADMIN_PASSWORD || 'MarsalaneAdmin2026!',
      },
    });
    assert.equal(raceRes.status, 200);
    assert.equal(raceRes.json.data.isAdmin, true);
    assert.ok(raceRes.json.data.adminToken);
  });
});
