import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { pool, connection } from './src/config/connect.mjs';
import apiRoutes from './src/routes/index.mjs';
import uploadRoutes from './src/routes/upload.mjs';
import { UPLOAD_DIR } from './src/controllers/upload.mjs';
import { notFoundHandler, errorHandler } from './src/middlewares/errorHandler.mjs';
import { sendSuccess, sendError } from './src/utils/helpers.mjs';

const app = express();

app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Admin-Token');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  return next();
});

app.use(
  '/uploads',
  express.static(UPLOAD_DIR, {
    dotfiles: 'ignore',
    index: false,
    setHeaders(res) {
      res.setHeader('X-Content-Type-Options', 'nosniff');
    },
  }),
);
app.use('/api/uploads', express.json({ limit: '8mb' }), uploadRoutes);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get('/', (req, res) => {
  return res.status(200).json({
    success: true,
    message: 'Villas Backend API berjalan',
  });
});

app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    return sendSuccess(res, 200, 'Server dan database sehat', {
      status: 'ok',
      database: 'connected',
    });
  } catch (error) {
    console.error('[health]', error);
    return sendError(res, 503, 'Koneksi database tidak tersedia', {
      status: 'error',
      database: 'disconnected',
    });
  }
});

app.use('/api', apiRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export { app };
export default app;

const isMainModule =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainModule) {
  const port = process.env.PORT || 3000;
  app.listen(port, async () => {
    console.log(`Server berjalan di port ${port}`);
    try {
      await connection();
    } catch (error) {
      console.error('Gagal terhubung ke database PostgreSQL:', error.message);
    }
  });
}
