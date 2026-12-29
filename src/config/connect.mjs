import 'dotenv/config';
import pg from 'pg';

// Return PostgreSQL DATE (OID 1082) as raw 'YYYY-MM-DD' strings to avoid
// local-timezone midnight -> UTC ISO serialization shifting dates by 1 day.
pg.types.setTypeParser(pg.types.builtins.DATE, (val) => val);

export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
});

pool.on('error', (err) => {
  console.error('Unexpected PostgreSQL pool error:', err);
});

export async function ensureAuthSchema() {
  await pool.query(
    'ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT;',
  );
}

export async function connection() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL belum terbaca dari berkas .env');
  }

  const result = await pool.query('SELECT version();');
  await ensureAuthSchema();
  console.log('Koneksi database PostgreSQL berhasil:', result.rows[0]);
  return result.rows[0];
}

export default pool;
