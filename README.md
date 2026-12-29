# Back-End Sistem Villa

REST API berbasis Express 5 dan PostgreSQL (`pg`) untuk pengelolaan pengguna (`users`), layanan/villa (`services`), galeri foto (`fotos`), pemesanan (`pesanan`), dan pembayaran (`payments`).

> **Catatan:** Modul/tabel `vector_db` sengaja dilewati (*skipped*) dan tidak termasuk dalam layanan API ini.

## Prasyarat

- Node.js v22+
- Database PostgreSQL yang sudah memiliki tabel `users`, `services`, `fotos`, `pesanan`, dan `payments`

## Instalasi & Konfigurasi

1. Pasang dependensi:

   ```bash
   npm install
   ```

2. Buat berkas `.env` di root proyek dan isi variabel lingkungan berikut:

   ```env
   PORT=3000
   DATABASE_URL=postgresql://<user>:<password>@<host>:<port>/<database>?sslmode=require
   ```

| Variabel | Wajib | Default | Deskripsi |
| --- | --- | --- | --- |
| `PORT` | Tidak | `3000` | Port HTTP server |
| `DATABASE_URL` | Ya | - | Connection string PostgreSQL |
| `ADMIN_EMAIL` | Tidak | `admin@marsalane.com` | Email akun khusus Admin Dashboard |
| `ADMIN_PASSWORD` | Tidak | `MarsalaneAdmin2026!` | Password akun khusus Admin Dashboard |

## Skrip

| Perintah | Deskripsi |
| --- | --- |
| `npm run dev` | Menjalankan server dalam mode pengembangan dengan `nodemon app.mjs` |
| `npm start` | Menjalankan server produksi dengan `node app.mjs` |
| `npm test` | Menjalankan unit test menggunakan `node --test` |
| `npm run seed` | *(Opsional)* Mengisi contoh data `services` & `fotos` MARSALANE (idempoten) |
| `npm run frontend:dev` | Menjalankan aplikasi React frontend (Vite, port `5173`, proxy `/api` → `3000`) |
| `npm run frontend:build` | Build produksi aplikasi React frontend ke `frontend/dist` |

## Frontend React (`frontend/`)

Aplikasi React + Vite di folder `frontend/` mengimplementasikan desain Figma **MARSALANE BY BUKIT VISTA** (Home, Restaurant/Spa/Rental Listings & Details, Menu & Track Order modals, Booking → Review → Confirmation + Payment, Contact/Assistance, serta Login/Register/My Account) yang terhubung ke seluruh endpoint `/api/*`.

Jalankan backend dan frontend secara bersamaan di dua terminal:

```bash
# Terminal 1: Backend API (port 3000)
npm run dev

# Terminal 2: Frontend React (port 5173)
npm run frontend:dev
```

*(Opsional)* Jalankan `npm run seed` sekali jika tabel `services` di PostgreSQL masih kosong agar daftar villa, restoran, spa, dan rental live langsung muncul dari database.

## Format Respons

### Sukses

```json
{
  "success": true,
  "message": "Pesan keberhasilan",
  "data": {}
}
```

Jika query `limit` digunakan pada endpoint daftar, objek `meta` akan disertakan:

```json
{
  "success": true,
  "message": "Pesan keberhasilan",
  "data": [],
  "meta": {
    "total": 25,
    "limit": 10,
    "offset": 0
  }
}
```

> **Paginasi:** `limit` berupa bilangan bulat `1`–`100` (opsional), `offset` berupa bilangan bulat `>= 0` (opsional, default `0`).

### Error

```json
{
  "success": false,
  "message": "Pesan kesalahan"
}
```

Field `details` disertakan hanya apabila terdapat informasi tambahan.

## Daftar Endpoint

### Umum & Health

| Method | Endpoint | Deskripsi |
| --- | --- | --- |
| `GET` | `/` | Status ringkas bahwa API berjalan |
| `GET` | `/api/health` | Pemeriksaan kesehatan server dan koneksi database (`SELECT 1`) |
| `POST` | `/api/uploads` | Unggah gambar base64 (PNG/JPG/WebP/GIF, maks 5 MB) ke `public/uploads/` dan dilayani di `/uploads/*` |
| `POST` | `/api/auth/login` | Login akun khusus admin (`ADMIN_EMAIL` + `ADMIN_PASSWORD` → `adminToken`) atau user biasa |
| `GET` | `/api/auth/verify-admin` | Verifikasi header `X-Admin-Token` khusus akun admin (`200` / `403`) |

### Users (`/api/users`)

| Method | Endpoint | Deskripsi |
| --- | --- | --- |
| `GET` | `/api/users` | Daftar user (filter: `role`, `search`, `limit`, `offset`) |
| `GET` | `/api/users/:id` | Detail user berdasarkan ID |
| `POST` | `/api/users` | Membuat user baru |
| `PUT` | `/api/users/:id` | Memperbarui data user (parsial) |
| `PATCH` | `/api/users/:id` | Memperbarui data user (parsial) |
| `DELETE` | `/api/users/:id` | Menghapus user (409 jika masih memiliki pesanan/pembayaran) |

### Services (`/api/services`)

| Method | Endpoint | Deskripsi |
| --- | --- | --- |
| `GET` | `/api/services` | Daftar layanan beserta array `fotos` (filter: `kategori`, `lokasi`, `search`, `is_active`, `min_harga`, `max_harga`, `min_tamu`, `limit`, `offset`) |
| `GET` | `/api/services/:serviceId/fotos` | Daftar foto milik suatu layanan |
| `GET` | `/api/services/:id` | Detail layanan berdasarkan ID beserta array `fotos` |
| `POST` | `/api/services` | Membuat layanan baru |
| `PUT` | `/api/services/:id` | Memperbarui layanan (parsial) |
| `PATCH` | `/api/services/:id` | Memperbarui layanan (parsial) |
| `DELETE` | `/api/services/:id` | Menghapus layanan (409 jika masih memiliki pesanan) |

### Fotos (`/api/fotos`)

| Method | Endpoint | Deskripsi |
| --- | --- | --- |
| `GET` | `/api/fotos` | Daftar foto (filter: `service_id`, `limit`, `offset`) |
| `GET` | `/api/fotos/service/:serviceId` | Daftar foto berdasarkan ID layanan |
| `GET` | `/api/fotos/:id` | Detail foto berdasarkan ID |
| `POST` | `/api/fotos` | Menambahkan foto baru |
| `PUT` | `/api/fotos/:id` | Memperbarui foto (parsial) |
| `PATCH` | `/api/fotos/:id` | Memperbarui foto (parsial) |
| `DELETE` | `/api/fotos/:id` | Menghapus foto |

### Pesanan (`/api/pesanan`)

Nilai `status_pesanan` yang valid: `pending`, `confirmed`, `paid`, `checked_in`, `completed`, `cancelled`.

| Method | Endpoint | Deskripsi |
| --- | --- | --- |
| `GET` | `/api/pesanan` | Daftar pesanan beserta ringkasan user & layanan (filter: `user_id`, `service_id`, `status_pesanan`, `kode_booking`, `check_in_from`, `check_in_to`, `limit`, `offset`) |
| `GET` | `/api/pesanan/kode/:kodeBooking` | Detail pesanan berdasarkan kode booking |
| `GET` | `/api/pesanan/:id` | Detail pesanan berdasarkan ID beserta array `payments` |
| `POST` | `/api/pesanan` | Membuat pesanan baru (validasi tanggal, kapasitas, bentrok jadwal, serta kalkulasi total) |
| `PUT` | `/api/pesanan/:id` | Memperbarui pesanan (parsial) |
| `PATCH` | `/api/pesanan/:id` | Memperbarui pesanan (parsial) |
| `PATCH` | `/api/pesanan/:id/status` | Memperbarui `status_pesanan` |
| `DELETE` | `/api/pesanan/:id` | Menghapus pesanan (409 jika masih memiliki data pembayaran) |

### Payments (`/api/payments`)

Nilai `status_pembayaran` yang valid: `pending`, `paid`, `failed`, `expired`, `refunded`, `cancelled`.

| Method | Endpoint | Deskripsi |
| --- | --- | --- |
| `GET` | `/api/payments` | Daftar pembayaran beserta ringkasan pesanan & user (filter: `pesanan_id`, `user_id`, `status_pembayaran`, `metode_pembayaran`, `gateway_reference_id`, `limit`, `offset`) |
| `GET` | `/api/payments/pesanan/:pesananId` | Daftar pembayaran berdasarkan ID pesanan |
| `GET` | `/api/payments/:id` | Detail pembayaran berdasarkan ID |
| `POST` | `/api/payments` | Membuat pembayaran baru (transaksional; menyinkronkan status pesanan ke `paid` jika lunas) |
| `PUT` | `/api/payments/:id` | Memperbarui pembayaran (parsial, transaksional) |
| `PATCH` | `/api/payments/:id` | Memperbarui pembayaran (parsial, transaksional) |
| `PATCH` | `/api/payments/:id/status` | Memperbarui `status_pembayaran` (transaksional) |
| `DELETE` | `/api/payments/:id` | Menghapus pembayaran |
