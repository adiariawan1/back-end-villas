import { sendError } from '../utils/helpers.mjs';

export function notFoundHandler(req, res) {
  return sendError(res, 404, `Endpoint tidak ditemukan: ${req.method} ${req.originalUrl}`);
}

export function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return sendError(res, 400, 'Format JSON tidak valid');
  }

  if (err instanceof URIError && (err.status === 400 || err.statusCode === 400)) {
    return sendError(res, 400, 'Format URL tidak valid');
  }

  if (err?.type === 'entity.too.large' || err?.status === 413) {
    return sendError(res, 413, 'Ukuran data melebihi batas yang diizinkan');
  }

  console.error('[errorHandler]', err);
  return sendError(res, 500, 'Internal server error');
}
