import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { startTestServer } from './testUtils.mjs';
import { UPLOAD_DIR } from '../src/controllers/upload.mjs';

// Valid 1x1 transparent PNG
const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

describe('Uploads API (/api/uploads & /uploads)', () => {
  let ctx;

  before(async () => {
    ctx = await startTestServer();
  });

  after(async () => {
    await ctx.close();
  });

  it('POST /api/uploads saves a valid PNG image and serves it at /uploads/*', async () => {
    const res = await fetch(`${ctx.baseUrl}/api/uploads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filename: 'villa-test.png',
        dataUrl: `data:image/png;base64,${TINY_PNG_BASE64}`,
      }),
    });

    assert.equal(res.status, 201);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.match(body.data.url, /^\/uploads\/villa-test-[a-f0-9-]+\.png$/);
    assert.equal(body.data.mimeType, 'image/png');

    const storedPath = path.join(UPLOAD_DIR, body.data.filename);
    try {
      const staticRes = await fetch(`${ctx.baseUrl}${body.data.url}`);
      assert.equal(staticRes.status, 200);
      assert.equal(staticRes.headers.get('x-content-type-options'), 'nosniff');
      const buf = Buffer.from(await staticRes.arrayBuffer());
      assert.equal(buf.toString('base64'), TINY_PNG_BASE64);
    } finally {
      await fs.rm(storedPath, { force: true });
    }
  });

  it('POST /api/uploads accepts case-insensitive image/jpg and sanitizes path traversal filenames', async () => {
    const validJpegBuf = Buffer.from([
      0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
    ]);
    const res = await fetch(`${ctx.baseUrl}/api/uploads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filename: '..\\..\\etc/passwd_photo.JPG',
        dataUrl: `DATA:IMAGE/JPG;BASE64,${validJpegBuf.toString('base64')}`,
      }),
    });

    assert.equal(res.status, 201);
    const body = await res.json();
    assert.equal(body.data.mimeType, 'image/jpeg');
    assert.match(body.data.filename, /^passwd-photo-[a-f0-9-]+\.jpg$/);
    assert.equal(body.data.filename.includes('..'), false);

    await fs.rm(path.join(UPLOAD_DIR, body.data.filename), { force: true });
  });

  it('POST /api/uploads rejects missing, unsupported MIME, invalid base64, partial magic bytes, or >5MB payloads', async () => {
    const r1 = await fetch(`${ctx.baseUrl}/api/uploads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(r1.status, 400);

    const r2 = await fetch(`${ctx.baseUrl}/api/uploads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dataUrl: 'data:text/plain;base64,aGVsbG8=' }),
    });
    assert.equal(r2.status, 400);

    const r3 = await fetch(`${ctx.baseUrl}/api/uploads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        dataUrl: 'data:image/png;base64,bm90LWEtcmVhbC1wbmctZmlsZQ==',
      }),
    });
    assert.equal(r3.status, 400);

    // Partial 4-byte PNG header missing bytes 4..7 (0D 0A 1A 0A)
    const fakePng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0x00, 0x00, 0x00, 1, 2, 3, 4]);
    const r4 = await fetch(`${ctx.baseUrl}/api/uploads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dataUrl: `data:image/png;base64,${fakePng.toString('base64')}` }),
    });
    assert.equal(r4.status, 400);

    // Forged GIF header (GIF8xx instead of GIF87a/GIF89a)
    const fakeGif = Buffer.from('GIF8XX123456', 'ascii');
    const r5 = await fetch(`${ctx.baseUrl}/api/uploads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dataUrl: `data:image/gif;base64,${fakeGif.toString('base64')}` }),
    });
    assert.equal(r5.status, 400);

    // Malformed base64 with mid-string padding
    const r6 = await fetch(`${ctx.baseUrl}/api/uploads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dataUrl: `data:image/png;base64,${TINY_PNG_BASE64}AAAA` }),
    });
    assert.equal(r6.status, 400);

    // > 5 MB binary payload rejected with 413
    const oversizeBuf = Buffer.alloc(5 * 1024 * 1024 + 32);
    oversizeBuf.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
    const r7 = await fetch(`${ctx.baseUrl}/api/uploads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        dataUrl: `data:image/png;base64,${oversizeBuf.toString('base64')}`,
      }),
    });
    assert.equal(r7.status, 413);
  });
});
