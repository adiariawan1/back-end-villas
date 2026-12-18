import 'dotenv/config';
import pg from 'pg';

const { Client } = pg;

export async function connection() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL belum terbaca dari berkas .env');
  }

  const client = new Client({
    connectionString: process.env.DATABASE_URL,
  });

  try {
    await client.connect();
    const result = await client.query('SELECT version();');
    console.log('connection success', result.rows[0]);
  } catch (error) {
    console.log('connection error', error);
  } finally {
    await client.end();
  }
}


