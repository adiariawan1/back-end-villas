import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sendError, sendSuccess } from '../utils/helpers.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const UPLOAD_DIR = path.resolve(__dirname, '../../public/uploads');
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

const MIME_TO_EXT = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

function hasValidMagicBytes(buffer, mimeType) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return false;
  switch (mimeType) {
    case 'image/png':
      return (
        buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4e &&
        buffer[3] === 0x47 &&
        buffer[4] === 0x0d &&
        buffer[5] === 0x0a &&
        buffer[6] === 0x1a &&
        buffer[7] === 0x0a
      );
    case 'image/jpeg':
      return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    case 'image/gif':
      return (
        buffer[0] === 0x47 &&
        buffer[1] === 0x49 &&
        buffer[2] === 0x46 &&
        buffer[3] === 0x38 &&
        (buffer[4] === 0x37 || buffer[4] === 0x39) &&
        buffer[5] === 0x61
      );
    case 'image/webp':
      return (
        buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buffer.subarray(8, 12).toString('ascii') === 'WEBP'
      );
    default:
      return false;
  }
}

function sanitizePrefix(filename) {
  if (typeof filename !== 'string') return 'img';
  const lastSegment = filename.split(/[\\/]/).pop() || '';
  const base = path
    .parse(lastSegment)
    .name.toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base.slice(0, 32).replace(/-+$/, '') || 'img';
}

export async function uploadImage(req, res) {
  try {
    const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body)
      ? req.body
      : {};

    const { dataUrl, filename } = body;
    if (typeof dataUrl !== 'string' || !dataUrl.trim()) {
      return sendError(res, 400, 'Field dataUrl wajib diisi dengan format base64 image');
    }

    const match = dataUrl.trim().match(
      /^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=\s]+)$/i,
    );
    if (!match) {
      return sendError(
        res,
        400,
        'Format gambar tidak didukung. Gunakan PNG, JPG/JPEG, WebP, atau GIF.',
      );
    }

    const rawMime = match[1].toLowerCase();
    const mimeType = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
    const cleanBase64 = match[2].replace(/\s+/g, '');

    if (
      !cleanBase64 ||
      cleanBase64.length % 4 === 1 ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(cleanBase64) ||
      (cleanBase64.includes('=') && cleanBase64.length % 4 !== 0)
    ) {
      return sendError(res, 400, 'Data base64 gambar tidak valid');
    }

    const ext = MIME_TO_EXT[mimeType];
    const buffer = Buffer.from(cleanBase64, 'base64');

    if (buffer.length === 0) {
      return sendError(res, 400, 'File gambar kosong');
    }
    if (buffer.length > MAX_UPLOAD_BYTES) {
      return sendError(res, 413, 'Ukuran gambar melebihi batas maksimal 5 MB');
    }
    if (!hasValidMagicBytes(buffer, mimeType)) {
      return sendError(res, 400, 'Isi file gambar tidak valid atau rusak');
    }

    await fs.mkdir(UPLOAD_DIR, { recursive: true });
    const storedName = `${sanitizePrefix(filename)}-${crypto.randomUUID()}${ext}`;
    const destPath = path.resolve(UPLOAD_DIR, storedName);
    if (!destPath.startsWith(`${UPLOAD_DIR}${path.sep}`)) {
      return sendError(res, 400, 'Nama file tidak valid');
    }
    await fs.writeFile(destPath, buffer);

    return sendSuccess(res, 201, 'Gambar berhasil diunggah', {
      url: `/uploads/${storedName}`,
      filename: storedName,
      mimeType,
      size: buffer.length,
    });
  } catch (error) {
    console.error('[uploadImage]', error);
    return sendError(res, 500, 'Internal server error');
  }
}
