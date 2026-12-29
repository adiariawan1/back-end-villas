import { mock } from 'node:test';
import { pool } from '../src/config/connect.mjs';
import { app } from '../app.mjs';

export function blockRealDb() {
  mock.method(console, 'error', () => {});
  const queryMock = mock.method(pool, 'query', async () => {
    throw new Error('Unexpected unmocked pool.query() call during test');
  });
  const connectMock = mock.method(pool, 'connect', async () => {
    throw new Error('Unexpected unmocked pool.connect() call during test');
  });
  return { queryMock, connectMock };
}

export async function startTestServer() {
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  async function request(method, path, { body, rawBody, headers = {} } = {}) {
    const reqHeaders = { ...headers };
    let payload;
    if (rawBody !== undefined) {
      payload = rawBody;
    } else if (body !== undefined) {
      payload = JSON.stringify(body);
      if (!Object.keys(reqHeaders).some((k) => k.toLowerCase() === 'content-type')) {
        reqHeaders['content-type'] = 'application/json';
      }
    }

    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers: reqHeaders,
      body: payload,
    });

    const text = await res.text();
    let json = null;
    if (text.length > 0) {
      try {
        json = JSON.parse(text);
      } catch {
        json = null;
      }
    }

    return {
      status: res.status,
      headers: res.headers,
      text,
      json,
    };
  }

  async function close() {
    await new Promise((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }

  return { server, baseUrl, request, close };
}

export function createMockClient(queryImpl) {
  const queries = [];
  const client = {
    queries,
    query: mock.fn(async (sql, params = []) => {
      queries.push({ sql: String(sql).trim(), params });
      return queryImpl(String(sql), params, queries.length - 1);
    }),
    release: mock.fn(() => {}),
  };
  return client;
}

export function makePgError(code, message = 'mock db error') {
  const err = new Error(message);
  err.code = code;
  return err;
}
