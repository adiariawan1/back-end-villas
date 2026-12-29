import 'dotenv/config';
import { pool } from '../config/connect.mjs';

const SEED_SERVICES = [
  {
    nama_service: 'MARSALANE BY BUKIT VISTA',
    kategori: 'villa',
    deskripsi:
      'A private villa made for unhurried days. Find space to relax, reconnect and enjoy a stay shaped around you.',
    spesialisasi_fasilitas:
      'Private pool, Tropical garden, 2 Bedrooms, High-speed Wi-Fi, Daily housekeeping',
    lokasi: 'Jl. Babadan, Pererenan, Kec. Mengwi, Kabupaten Badung, Bali, Indonesia.',
    harga_dasar: 2500000,
    kapasitas_maks_tamu: 6,
    fotos: [
      { url_foto: '/assets/figma/3f3d8e60d039138d.png', caption: 'Villa Pool & Lounge', urutan: 1 },
      { url_foto: '/assets/figma/952c532d518d1f51.png', caption: 'Villa Exterior', urutan: 2 },
      { url_foto: '/assets/figma/5ab3568d1f5abc57.png', caption: 'Villa Aerial View', urutan: 3 },
    ],
  },
  {
    nama_service: 'Shelter Restaurant',
    kategori: 'restaurant',
    deskripsi:
      'Contemporary wood-fired dining featuring Middle Eastern and Mediterranean flavors.',
    spesialisasi_fasilitas:
      'Internasional | Wood-fired Middle Eastern & Mediterranean | Open-air tropical dining | Wood-fired flatbread, grilled seafood & mezze',
    lokasi: 'Jl. Pantai Pererenan, Pererenan, Badung, Bali',
    harga_dasar: 250000,
    kapasitas_maks_tamu: 8,
    fotos: [
      { url_foto: '/assets/figma/146451639d894b9e.png', caption: 'Main dining area', urutan: 1 },
      { url_foto: '/assets/figma/3fce92bc881eb968.png', caption: 'Signature dishes', urutan: 2 },
    ],
  },
  {
    nama_service: 'RiZE Pererenan',
    kategori: 'restaurant',
    deskripsi:
      'Enjoy contemporary Indian cuisine, flavorful spices, and delicious brunch favorites.',
    spesialisasi_fasilitas:
      'Internasional | Contemporary Indian & Brunch | Warm tropical café setting | Masala dosa, curries & specialty coffee',
    lokasi: 'Pererenan, Mengwi, Badung, Bali',
    harga_dasar: 180000,
    kapasitas_maks_tamu: 6,
    fotos: [
      { url_foto: '/assets/figma/3fce92bc881eb968.png', caption: 'Indian brunch platter', urutan: 1 },
      { url_foto: '/assets/figma/146451639d894b9e.png', caption: 'Dining hall', urutan: 2 },
    ],
  },
  {
    nama_service: 'WOODS Pererenan',
    kategori: 'restaurant',
    deskripsi:
      'Discover Mediterranean-inspired dishes in a beautiful, nature-inspired setting.',
    spesialisasi_fasilitas:
      'Internasional | Mediterranean & Artisanal Grill | Timber-crafted garden dining | Handmade pasta, burrata & grilled meats',
    lokasi: 'Jl. Dalem Lingsir, Pererenan, Bali',
    harga_dasar: 275000,
    kapasitas_maks_tamu: 8,
    fotos: [
      { url_foto: '/assets/figma/146451639d894b9e.png', caption: 'Timber garden dining', urutan: 1 },
      { url_foto: '/assets/figma/3fce92bc881eb968.png', caption: 'Mediterranean table', urutan: 2 },
    ],
  },
  {
    nama_service: 'Paparempa',
    kategori: 'restaurant',
    deskripsi:
      'Discover Indonesian culinary flavors through a selection of local dishes.',
    spesialisasi_fasilitas:
      'Indonesia | Nusantara & Balinese Classics | Cozy warm dining room | Village fried rice, chicken satay & sambal platters',
    lokasi: 'Pererenan, Mengwi, Badung, Bali',
    harga_dasar: 135000,
    kapasitas_maks_tamu: 6,
    fotos: [
      { url_foto: '/assets/figma/3fce92bc881eb968.png', caption: 'Indonesian signature dishes', urutan: 1 },
      { url_foto: '/assets/figma/2e971fd58e5afdd1.png', caption: 'Village Fried Rice', urutan: 2 },
    ],
  },
  {
    nama_service: 'Puella Day Spa',
    kategori: 'spa',
    deskripsi:
      'Enjoy relaxing Balinese massages, rejuvenating body treatments, and refreshing beauty services.',
    spesialisasi_fasilitas:
      'Massage & Beauty | Serene tropical treatment suites | Balinese massage, flower bath & facial',
    lokasi: 'Pererenan, Badung, Bali',
    harga_dasar: 350000,
    kapasitas_maks_tamu: 4,
    fotos: [
      { url_foto: '/assets/figma/9dd1cae69f5975cb.png', caption: 'Treatment suite', urutan: 1 },
      { url_foto: '/assets/figma/f16df4adede59d6f.png', caption: 'Botanical ritual', urutan: 2 },
    ],
  },
  {
    nama_service: 'SANDE SPA',
    kategori: 'spa',
    deskripsi:
      'Relax and unwind with professional massage treatments and refreshing spa experiences.',
    spesialisasi_fasilitas:
      'Massage & Beauty | Tranquil botanical spa rooms | Aromatherapy massage & herbal body scrub',
    lokasi: 'Pererenan, Badung, Bali',
    harga_dasar: 320000,
    kapasitas_maks_tamu: 4,
    fotos: [
      { url_foto: '/assets/figma/f16df4adede59d6f.png', caption: 'Herbal spa ritual', urutan: 1 },
      { url_foto: '/assets/figma/9dd1cae69f5975cb.png', caption: 'Massage room', urutan: 2 },
    ],
  },
  {
    nama_service: 'Tunas Sekar Spa',
    kategori: 'spa',
    deskripsi:
      'Enjoy traditional Balinese and Thai-inspired massages designed to relieve tension and restore relaxation.',
    spesialisasi_fasilitas:
      'Therapeutic Massage | Experienced holistic therapists | Deep tissue, Thai stretch & warm oil therapy',
    lokasi: 'Pererenan, Badung, Bali',
    harga_dasar: 360000,
    kapasitas_maks_tamu: 4,
    fotos: [
      { url_foto: '/assets/figma/9dd1cae69f5975cb.png', caption: 'Therapeutic suite', urutan: 1 },
      { url_foto: '/assets/figma/f16df4adede59d6f.png', caption: 'Warm herbal bowls', urutan: 2 },
    ],
  },
  {
    nama_service: 'Rahayu Rental',
    kategori: 'rental',
    deskripsi:
      'A local scooter and motorbike rental service offering convenient rides around Pererenan and nearby areas.',
    spesialisasi_fasilitas:
      'Scooter & Motorbike | Scoopy, NMAX, Vario, Vespa | Direct villa delivery, 2 helmets & phone holder included',
    lokasi: 'Pererenan, Mengwi, Badung, Bali',
    harga_dasar: 120000,
    kapasitas_maks_tamu: 2,
    fotos: [
      { url_foto: '/assets/figma/ff9c23f870cf6cfa.png', caption: 'Scooter fleet', urutan: 1 },
      { url_foto: '/assets/figma/8998dc8249fee4dd.png', caption: 'Car & SUV option', urutan: 2 },
    ],
  },
  {
    nama_service: 'Lusiana Rental Scooter',
    kategori: 'rental',
    deskripsi:
      'Explore Bali with convenient scooter rentals and friendly customer service.',
    spesialisasi_fasilitas:
      'Scooter & Motorbike | Automatic scooters & compact cars | Daily or weekly rates with villa drop-off',
    lokasi: 'Pererenan, Badung, Bali',
    harga_dasar: 135000,
    kapasitas_maks_tamu: 4,
    fotos: [
      { url_foto: '/assets/figma/8998dc8249fee4dd.png', caption: 'Rental vehicle', urutan: 1 },
      { url_foto: '/assets/figma/ff9c23f870cf6cfa.png', caption: 'Pererenan scooter', urutan: 2 },
    ],
  },
  {
    nama_service: 'Brother Motorbike Rental',
    kategori: 'rental',
    deskripsi:
      'Discover reliable motorbike rentals with convenient service for exploring Bali.',
    spesialisasi_fasilitas:
      'Motorbike Rental | PCX, ADV, NMAX | Well-maintained fleet with roadside support',
    lokasi: 'Pererenan, Badung, Bali',
    harga_dasar: 150000,
    kapasitas_maks_tamu: 2,
    fotos: [
      { url_foto: '/assets/figma/ff9c23f870cf6cfa.png', caption: 'Touring motorbike', urutan: 1 },
      { url_foto: '/assets/figma/8998dc8249fee4dd.png', caption: 'Vehicle fleet', urutan: 2 },
    ],
  },
];

async function seed() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL belum terbaca dari berkas .env');
  }

  let insertedServices = 0;
  let insertedFotos = 0;

  for (const item of SEED_SERVICES) {
    const existing = await pool.query(
      'SELECT id FROM services WHERE LOWER(nama_service) = LOWER($1) AND LOWER(kategori) = LOWER($2) LIMIT 1',
      [item.nama_service, item.kategori],
    );

    let serviceId;
    if (existing.rows.length > 0) {
      serviceId = existing.rows[0].id;
    } else {
      const res = await pool.query(
        `INSERT INTO services
          (nama_service, kategori, deskripsi, spesialisasi_fasilitas, lokasi, harga_dasar, kapasitas_maks_tamu, is_active)
         VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE)
         RETURNING id`,
        [
          item.nama_service,
          item.kategori,
          item.deskripsi,
          item.spesialisasi_fasilitas,
          item.lokasi,
          item.harga_dasar,
          item.kapasitas_maks_tamu,
        ],
      );
      serviceId = res.rows[0].id;
      insertedServices += 1;
    }

    const fotoCount = await pool.query(
      'SELECT COUNT(*)::int AS total FROM fotos WHERE service_id = $1',
      [serviceId],
    );
    if (fotoCount.rows[0].total === 0) {
      for (const foto of item.fotos) {
        await pool.query(
          'INSERT INTO fotos (service_id, url_foto, caption, urutan) VALUES ($1, $2, $3, $4)',
          [serviceId, foto.url_foto, foto.caption, foto.urutan],
        );
        insertedFotos += 1;
      }
    }
  }

  console.log(
    `Seed selesai: ${insertedServices} service baru, ${insertedFotos} foto baru ditambahkan.`,
  );
}

seed()
  .catch((err) => {
    console.error('Seed gagal:', err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
