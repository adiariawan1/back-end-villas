import { useCallback, useEffect, useMemo, useState } from 'react';
import { BaseCard } from '../cards';
import SelectField from '../SelectField';
import { ASSETS, VILLA_CONTACT } from '../../data/catalogFallback';
import { api, formatIDR, resolveMediaUrl } from '../../services/api';
import {
  extractWhatsAppFromService,
  mergeWhatsAppIntoSpecs,
  normalizeWhatsAppNumber,
  stripWhatsAppFromSpecs,
} from '../../utils/whatsapp';

const CATEGORY_OPTIONS = [
  { value: 'restaurant', label: 'Restaurant' },
  { value: 'spa', label: 'Spa' },
  { value: 'rental', label: 'Rental' },
  { value: 'villa', label: 'Villa' },
];

const FILTER_TABS = [
  { value: 'all', label: 'All' },
  { value: 'restaurant', label: 'Restaurant' },
  { value: 'spa', label: 'Spa' },
  { value: 'rental', label: 'Rental' },
  { value: 'villa', label: 'Villa' },
];

const ALLOWED_IMAGE_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const MAX_HARGA_DASAR = 9999999999.99;
const MAX_PG_INT = 2147483647;
const WA_ALLOWED_CHARS_REGEX = /^[+\d\s().-]+$/;

const EMPTY_FORM = {
  nama_service: '',
  kategori: 'restaurant',
  spesialisasi_fasilitas: '',
  whatsapp_number: '',
  lokasi: 'Pererenan, Mengwi, Badung, Bali',
  harga_dasar: '',
  kapasitas_maks_tamu: '4',
  deskripsi: '',
  is_active: true,
};

function normalizeCategoryValue(raw) {
  const text = String(raw || '').trim();
  if (!text) return 'restaurant';
  if (/villa/i.test(text)) return 'villa';
  if (/restaur|restoran|dining|cafe|food/i.test(text)) return 'restaurant';
  if (/spa|wellness|massage/i.test(text)) return 'spa';
  if (/rental|vehicle|scooter|motorbike|transport/i.test(text)) return 'rental';
  return text;
}

function isSafePhotoUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function getNextPhotoOrder(fotos) {
  if (!Array.isArray(fotos) || fotos.length === 0) return 1;
  const maxOrder = fotos.reduce((max, f) => {
    const order = Number(f?.urutan);
    return Number.isFinite(order) && order > max ? order : max;
  }, 0);
  return maxOrder + 1;
}

function toPriceInputString(value) {
  if (value === null || value === undefined || value === '') return '';
  const num = Number(value);
  return Number.isFinite(num) ? String(num) : '';
}

function validateWhatsAppInput(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return { valid: true, digits: '', error: '' };
  if (!WA_ALLOWED_CHARS_REGEX.test(trimmed)) {
    return {
      valid: false,
      digits: '',
      error:
        'Nomor WhatsApp hanya boleh berisi angka, +, spasi, tanda kurung, atau tanda hubung.',
    };
  }
  const digits = normalizeWhatsAppNumber(trimmed);
  if (digits.length < 8 || digits.length > 15) {
    return {
      valid: false,
      digits,
      error:
        'Nomor WhatsApp tidak valid. Masukkan 8–15 digit angka (contoh: 081234567890 atau +6281234567890).',
    };
  }
  return { valid: true, digits, error: '' };
}

export default function AdminServicesPanel({
  services = [],
  initialCategoryToCreate = null,
  onClearInitialCreate,
  onRefresh,
}) {
  const [filterCat, setFilterCat] = useState('all');
  const [search, setSearch] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editingService, setEditingService] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);

  // Pending photos in Create/Edit form
  const [pendingPhotos, setPendingPhotos] = useState([]);
  const [manualPhotoUrl, setManualPhotoUrl] = useState('');

  // Standalone photo manager inputs (kept separate from form state)
  const [managingPhotosServiceId, setManagingPhotosServiceId] = useState(null);
  const [galleryPhotoUrl, setGalleryPhotoUrl] = useState('');
  const [galleryPhotoCaption, setGalleryPhotoCaption] = useState('');

  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [deletingFotoId, setDeletingFotoId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const openCreateForm = useCallback((kategori = 'restaurant') => {
    const normalizedCat = normalizeCategoryValue(kategori);
    setManagingPhotosServiceId(null);
    setEditingService(null);
    setForm({
      ...EMPTY_FORM,
      kategori: normalizedCat,
      harga_dasar:
        normalizedCat === 'villa'
          ? '2500000'
          : normalizedCat === 'spa'
            ? '350000'
            : normalizedCat === 'rental'
              ? '135000'
              : '200000',
      kapasitas_maks_tamu:
        normalizedCat === 'villa' ? '6' : normalizedCat === 'rental' ? '2' : '4',
    });
    setPendingPhotos([]);
    setManualPhotoUrl('');
    setErrorMsg('');
    setFeedback('');
    setFormOpen(true);
  }, []);

  useEffect(() => {
    if (!initialCategoryToCreate) return;
    openCreateForm(initialCategoryToCreate);
    onClearInitialCreate?.();
  }, [initialCategoryToCreate, onClearInitialCreate, openCreateForm]);

  const managingPhotosService = useMemo(
    () => services.find((s) => s.id === managingPhotosServiceId) || null,
    [services, managingPhotosServiceId],
  );

  const categoryOptions = useMemo(() => {
    const current = String(form.kategori || '').trim();
    if (!current || CATEGORY_OPTIONS.some((opt) => opt.value === current)) {
      return CATEGORY_OPTIONS;
    }
    return [...CATEGORY_OPTIONS, { value: current, label: current }];
  }, [form.kategori]);

  const filteredServices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return services.filter((svc) => {
      const cat = String(svc.kategori || '').toLowerCase();
      const catMatch =
        filterCat === 'all' ||
        (filterCat === 'restaurant' && /restaur|restoran|dining|cafe|food/i.test(cat)) ||
        (filterCat === 'spa' && /spa|wellness|massage/i.test(cat)) ||
        (filterCat === 'rental' &&
          /rental|vehicle|scooter|motorbike|transport/i.test(cat)) ||
        (filterCat === 'villa' && /villa/i.test(cat)) ||
        cat === filterCat;
      const textMatch =
        !q ||
        [
          svc.nama_service,
          svc.kategori,
          svc.lokasi,
          svc.spesialisasi_fasilitas,
          svc.deskripsi,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(q);
      return catMatch && textMatch;
    });
  }, [services, filterCat, search]);

  function closeForm() {
    setFormOpen(false);
    setEditingService(null);
    setPendingPhotos([]);
    setManualPhotoUrl('');
    setErrorMsg('');
  }

  function openEditForm(svc) {
    const waInfo = extractWhatsAppFromService(svc);
    setManagingPhotosServiceId(null);
    setEditingService(svc);
    setForm({
      nama_service: svc.nama_service || '',
      kategori: normalizeCategoryValue(svc.kategori),
      spesialisasi_fasilitas: stripWhatsAppFromSpecs(svc.spesialisasi_fasilitas || ''),
      whatsapp_number: waInfo.isCustom ? waInfo.digits : '',
      lokasi: svc.lokasi || '',
      harga_dasar: toPriceInputString(svc.harga_dasar),
      kapasitas_maks_tamu: String(svc.kapasitas_maks_tamu ?? '4'),
      deskripsi: svc.deskripsi || '',
      is_active: svc.is_active !== false,
    });
    setPendingPhotos([]);
    setManualPhotoUrl('');
    setErrorMsg('');
    setFeedback('');
    setFormOpen(true);
  }

  function openPhotoManager(svcId) {
    setFormOpen(false);
    setEditingService(null);
    setPendingPhotos([]);
    setManagingPhotosServiceId(svcId);
    setGalleryPhotoUrl('');
    setGalleryPhotoCaption('');
    setErrorMsg('');
    setFeedback('');
  }

  async function handleFileSelect(e, directServiceId = null) {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    setErrorMsg('');
    setFeedback('');
    setUploadingPhoto(true);

    const uploadedList = [];
    const errors = [];

    try {
      for (let i = 0; i < files.length; i += 1) {
        const file = files[i];
        if (file.type && !ALLOWED_IMAGE_TYPES.has(file.type)) {
          errors.push(`"${file.name}": format harus PNG, JPG/JPEG, WebP, atau GIF.`);
          continue;
        }
        if (file.size > MAX_UPLOAD_BYTES) {
          errors.push(`"${file.name}": ukuran melebihi batas maksimal 5 MB.`);
          continue;
        }
        try {
          const uploadRes = await api.uploadImageFile(file);
          const url = uploadRes?.data?.url;
          if (!url) {
            throw new Error('Server tidak mengembalikan URL gambar.');
          }
          uploadedList.push({
            url_foto: url,
            caption: file.name.replace(/\.[^.]+$/, '').slice(0, 255),
          });
        } catch (err) {
          errors.push(`"${file.name}": ${err.message || 'gagal diunggah'}`);
        }
      }

      if (uploadedList.length > 0) {
        if (directServiceId) {
          const target = services.find((s) => s.id === directServiceId);
          let nextOrder = getNextPhotoOrder(target?.fotos);
          let attachedCount = 0;

          for (let i = 0; i < uploadedList.length; i += 1) {
            try {
              await api.createFoto({
                service_id: directServiceId,
                url_foto: uploadedList[i].url_foto,
                caption: uploadedList[i].caption || null,
                urutan: nextOrder,
              });
              nextOrder += 1;
              attachedCount += 1;
            } catch (err) {
              errors.push(
                `Lampiran "${uploadedList[i].caption || 'foto'}": ${
                  err.message || 'gagal disimpan ke database'
                }`,
              );
            }
          }

          if (attachedCount > 0) {
            setFeedback(`${attachedCount} foto berhasil diunggah dan disimpan.`);
            await onRefresh();
          }
        } else {
          setPendingPhotos((prev) => [...prev, ...uploadedList]);
          setFeedback(
            `${uploadedList.length} foto berhasil diunggah. Klik Simpan untuk menyimpannya bersama layanan.`,
          );
        }
      }

      if (errors.length > 0) {
        setErrorMsg(`Sebagian/seluruh upload gagal: ${errors.join(' · ')}`);
      }
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function handleAddManualUrl(directServiceId = null) {
    const rawUrl = directServiceId ? galleryPhotoUrl : manualPhotoUrl;
    const rawCaption = directServiceId ? galleryPhotoCaption : '';
    const url = rawUrl.trim();
    const caption = rawCaption.trim();

    if (!url) return;
    setErrorMsg('');

    if (!isSafePhotoUrl(url)) {
      setErrorMsg(
        'URL foto tidak valid. Gunakan path lokal (/uploads/... atau /assets/...) atau URL http(s)://.',
      );
      return;
    }
    if (caption.length > 255) {
      setErrorMsg('Caption foto maksimal 255 karakter.');
      return;
    }

    if (directServiceId) {
      setUploadingPhoto(true);
      try {
        const target = services.find((s) => s.id === directServiceId);
        await api.createFoto({
          service_id: directServiceId,
          url_foto: url,
          caption: caption || null,
          urutan: getNextPhotoOrder(target?.fotos),
        });
        setGalleryPhotoUrl('');
        setGalleryPhotoCaption('');
        setFeedback('Foto URL berhasil ditambahkan.');
        await onRefresh();
      } catch (err) {
        setErrorMsg(err.message || 'Gagal menambahkan foto.');
      } finally {
        setUploadingPhoto(false);
      }
    } else {
      setPendingPhotos((prev) => [...prev, { url_foto: url, caption: '' }]);
      setManualPhotoUrl('');
    }
  }

  async function handleSaveService(e) {
    e.preventDefault();
    setErrorMsg('');
    setFeedback('');

    const trimmedName = form.nama_service.trim();
    const trimmedCategory = String(form.kategori || '').trim();
    const trimmedLokasi = form.lokasi.trim();
    const rawHarga = String(form.harga_dasar ?? '').trim();
    const rawKapasitas = String(form.kapasitas_maks_tamu ?? '').trim();

    if (!trimmedName) {
      setErrorMsg('Nama layanan wajib diisi.');
      return;
    }
    if (trimmedName.length > 255) {
      setErrorMsg('Nama layanan maksimal 255 karakter.');
      return;
    }
    if (!trimmedCategory || trimmedCategory.length > 100) {
      setErrorMsg('Kategori layanan wajib dipilih (maksimal 100 karakter).');
      return;
    }
    if (trimmedLokasi.length > 255) {
      setErrorMsg('Lokasi maksimal 255 karakter.');
      return;
    }
    if (rawHarga === '') {
      setErrorMsg('Harga dasar wajib diisi.');
      return;
    }

    const harga = Number(rawHarga);
    if (!Number.isFinite(harga) || harga < 0 || harga > MAX_HARGA_DASAR) {
      setErrorMsg(`Harga dasar harus berupa angka antara 0 dan ${MAX_HARGA_DASAR}.`);
      return;
    }

    if (rawKapasitas === '') {
      setErrorMsg('Kapasitas maksimal tamu wajib diisi.');
      return;
    }
    const kapasitas = Number(rawKapasitas);
    if (!Number.isInteger(kapasitas) || kapasitas < 1 || kapasitas > MAX_PG_INT) {
      setErrorMsg('Kapasitas maksimal tamu harus bilangan bulat >= 1.');
      return;
    }

    const waCheck = validateWhatsAppInput(form.whatsapp_number);
    if (!waCheck.valid) {
      setErrorMsg(waCheck.error);
      return;
    }

    setSaving(true);
    try {
      const payload = {
        nama_service: trimmedName,
        kategori: trimmedCategory,
        spesialisasi_fasilitas: mergeWhatsAppIntoSpecs(
          form.spesialisasi_fasilitas,
          waCheck.digits,
        ),
        lokasi: trimmedLokasi || null,
        harga_dasar: Number(harga.toFixed(2)),
        kapasitas_maks_tamu: kapasitas,
        deskripsi: form.deskripsi.trim() || null,
        is_active: Boolean(form.is_active),
      };

      const wasEditing = Boolean(editingService);
      let savedService;
      if (editingService) {
        const res = await api.updateService(editingService.id, payload);
        savedService = res?.data || { ...editingService, ...payload };
      } else {
        const res = await api.createService(payload);
        savedService = res?.data;
      }

      const savedId = savedService?.id || editingService?.id;
      const latestExisting = services.find((s) => s.id === savedId);
      let nextOrder = getNextPhotoOrder(
        latestExisting?.fotos ?? editingService?.fotos ?? [],
      );

      const failedPhotos = [];
      const photoErrors = [];
      let attachedCount = 0;

      if (pendingPhotos.length > 0 && savedId) {
        for (let i = 0; i < pendingPhotos.length; i += 1) {
          const photo = pendingPhotos[i];
          try {
            await api.createFoto({
              service_id: savedId,
              url_foto: photo.url_foto,
              caption: photo.caption ? String(photo.caption).slice(0, 255) : null,
              urutan: nextOrder,
            });
            nextOrder += 1;
            attachedCount += 1;
          } catch (photoErr) {
            failedPhotos.push(photo);
            photoErrors.push(photoErr.message || 'Gagal menyimpan foto');
          }
        }
      }

      if (failedPhotos.length > 0) {
        // Keep service in edit mode with ONLY failed photos so retrying never creates a duplicate service
        setEditingService(savedService || editingService);
        setPendingPhotos(failedPhotos);
        setErrorMsg(
          `Layanan "${payload.nama_service}" berhasil disimpan (${attachedCount}/${
            attachedCount + failedPhotos.length
          } foto terpasang), namun ${failedPhotos.length} foto gagal disimpan: ${photoErrors[0]}. Hapus foto bermasalah atau klik Simpan Perubahan untuk mencoba lagi.`,
        );
        await onRefresh();
        return;
      }

      setFormOpen(false);
      setEditingService(null);
      setPendingPhotos([]);
      setManualPhotoUrl('');
      setFeedback(
        wasEditing
          ? `Layanan "${payload.nama_service}" berhasil diperbarui.`
          : `Layanan "${payload.nama_service}" (${payload.kategori}) berhasil ditambahkan!`,
      );
      await onRefresh();
    } catch (err) {
      setErrorMsg(err.message || 'Gagal menyimpan layanan.');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(svc) {
    if (busyId === svc.id) return;
    setBusyId(svc.id);
    setErrorMsg('');
    try {
      await api.updateService(svc.id, { is_active: !svc.is_active });
      setFeedback(
        `Status "${svc.nama_service}" diubah menjadi ${!svc.is_active ? 'Aktif' : 'Nonaktif'}.`,
      );
      await onRefresh();
    } catch (err) {
      setErrorMsg(err.message || 'Gagal mengubah status layanan.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeleteService(svc) {
    if (busyId === svc.id) return;
    if (!window.confirm(`Hapus layanan "${svc.nama_service}" beserta semua fotonya?`)) {
      return;
    }
    setBusyId(svc.id);
    setErrorMsg('');
    setFeedback('');
    try {
      await api.deleteService(svc.id);
      if (managingPhotosServiceId === svc.id) setManagingPhotosServiceId(null);
      if (editingService?.id === svc.id) {
        setFormOpen(false);
        setEditingService(null);
        setPendingPhotos([]);
      }
      setFeedback(`Layanan "${svc.nama_service}" berhasil dihapus.`);
      await onRefresh();
    } catch (err) {
      setErrorMsg(err.message || 'Gagal menghapus layanan.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeleteFoto(fotoId) {
    if (deletingFotoId === fotoId) return;
    if (!window.confirm('Hapus foto ini dari layanan?')) return;
    setErrorMsg('');
    setFeedback('');
    setDeletingFotoId(fotoId);
    try {
      await api.deleteFoto(fotoId);
      setFeedback('Foto berhasil dihapus.');
      await onRefresh();
    } catch (err) {
      setErrorMsg(err.message || 'Gagal menghapus foto.');
    } finally {
      setDeletingFotoId(null);
    }
  }

  const waPreview = validateWhatsAppInput(form.whatsapp_number);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {/* Top toolbar */}
      <div className="admin-panel-header">
        <div>
          <h2 className="heading-sub">Services &amp; Photos Manager</h2>
          <p className="body-sm">
            Upload dan kelola katalog Villa, Restaurant, Spa, dan Rental beserta galeri
            fotonya secara langsung ke PostgreSQL.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn--primary btn--sm"
            onClick={() => openCreateForm('restaurant')}
          >
            + Upload Restaurant
          </button>
          <button
            type="button"
            className="btn btn--lime btn--sm"
            onClick={() => openCreateForm('spa')}
          >
            + Upload Spa
          </button>
          <button
            type="button"
            className="btn btn--outline btn--sm"
            onClick={() => openCreateForm('rental')}
          >
            + Upload Rental
          </button>
          <button
            type="button"
            className="btn btn--outline btn--sm"
            onClick={() => openCreateForm('villa')}
          >
            + Upload Villa
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="status-banner status-banner--error" role="alert">
          {errorMsg}
        </div>
      )}
      {feedback && (
        <div className="status-banner status-banner--success">{feedback}</div>
      )}

      {/* Create / Edit Service Form */}
      {formOpen && (
        <BaseCard variant="aqua" padding="lg" elevated className="admin-form-card">
          <div className="admin-panel-header">
            <h3 className="heading-card">
              {editingService
                ? `Edit Service: ${editingService.nama_service}`
                : `Tambah Layanan Baru (${form.kategori})`}
            </h3>
            <button
              type="button"
              className="btn btn--outline btn--sm"
              onClick={closeForm}
            >
              Tutup Form
            </button>
          </div>

          <form
            onSubmit={handleSaveService}
            style={{ display: 'flex', flexDirection: 'column', gap: 20 }}
          >
            <div className="form-row-2">
              <label className="form-field">
                <span className="label-text">Nama Layanan *</span>
                <span className="input-control">
                  <input
                    type="text"
                    maxLength={255}
                    placeholder="Contoh: Shelter Restaurant / Puella Day Spa / Rahayu Rental"
                    value={form.nama_service}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, nama_service: e.target.value }))
                    }
                    required
                  />
                </span>
              </label>

              <SelectField
                label="Kategori *"
                value={form.kategori}
                onChange={(val) => setForm((prev) => ({ ...prev, kategori: val }))}
                options={categoryOptions}
              />
            </div>

            <div className="form-row-2">
              <label className="form-field">
                <span className="label-text">Harga Dasar (IDR) *</span>
                <span className="input-control">
                  <input
                    type="number"
                    min="0"
                    step="any"
                    placeholder="250000"
                    value={form.harga_dasar}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, harga_dasar: e.target.value }))
                    }
                    required
                  />
                </span>
              </label>

              <label className="form-field">
                <span className="label-text">Kapasitas Maks. Tamu *</span>
                <span className="input-control">
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={form.kapasitas_maks_tamu}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        kapasitas_maks_tamu: e.target.value,
                      }))
                    }
                    required
                  />
                </span>
              </label>
            </div>

            <div className="form-row-2">
              <label className="form-field">
                <span className="label-text">Lokasi / Alamat</span>
                <span className="input-control">
                  <input
                    type="text"
                    maxLength={255}
                    placeholder="Pererenan, Mengwi, Badung, Bali"
                    value={form.lokasi}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, lokasi: e.target.value }))
                    }
                  />
                </span>
              </label>

              <label className="form-field">
                <span className="label-text">Sub-Kategori &amp; Spesialisasi Fasilitas</span>
                <span className="input-control">
                  <input
                    type="text"
                    placeholder="Contoh: Indonesia | Nusantara | Cozy dining | Sate & Nasi Goreng"
                    value={form.spesialisasi_fasilitas}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        spesialisasi_fasilitas: e.target.value,
                      }))
                    }
                  />
                </span>
              </label>
            </div>

            <label className="form-field">
              <span className="label-text">Nomor WhatsApp Partner (Custom · Opsional)</span>
              <span className="input-control">
                <input
                  type="tel"
                  placeholder={`Contoh: 081234567890 atau +6281234567890 (kosongkan = default ${VILLA_CONTACT.phoneDisplay})`}
                  value={form.whatsapp_number}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      whatsapp_number: e.target.value,
                    }))
                  }
                />
              </span>
              <span className="caption-text">
                {!form.whatsapp_number.trim()
                  ? `Jika kosong, otomatis menggunakan WA Villa (${VILLA_CONTACT.phoneDisplay}).`
                  : waPreview.valid
                    ? `Direct WA produk ini → https://api.whatsapp.com/send/?phone=${waPreview.digits}`
                    : waPreview.error}
              </span>
            </label>

            <label className="form-field">
              <span className="label-text">Deskripsi</span>
              <span className="input-control input-control--textarea">
                <textarea
                  placeholder="Jelaskan pengalaman, keunggulan, atau detail layanan..."
                  value={form.deskripsi}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, deskripsi: e.target.value }))
                  }
                />
              </span>
            </label>

            {/* Upload Photos Section */}
            <div className="admin-upload-box">
              <p className="label-text">Upload Foto Layanan (PNG, JPG, WebP, GIF · maks 5 MB)</p>
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
                <label className="btn btn--outline btn--sm" style={{ cursor: 'pointer' }}>
                  <span>{uploadingPhoto ? 'Mengunggah...' : 'Pilih File Foto dari Komputer'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    multiple
                    disabled={uploadingPhoto}
                    onChange={(e) => handleFileSelect(e, null)}
                    style={{ display: 'none' }}
                  />
                </label>

                <div
                  style={{
                    display: 'flex',
                    gap: 8,
                    flex: '1 1 240px',
                    minWidth: 0,
                    flexWrap: 'wrap',
                  }}
                >
                  <span className="input-control" style={{ height: 44, flex: '1 1 180px', minWidth: 0 }}>
                    <input
                      type="text"
                      placeholder="Atau tempel URL foto (/assets/figma/... atau https://...)"
                      value={manualPhotoUrl}
                      onChange={(e) => setManualPhotoUrl(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddManualUrl(null);
                        }
                      }}
                    />
                  </span>
                  <button
                    type="button"
                    className="btn btn--outline btn--sm"
                    onClick={() => handleAddManualUrl(null)}
                  >
                    + Tambah URL
                  </button>
                </div>
              </div>

              {pendingPhotos.length > 0 && (
                <div className="admin-photo-strip">
                  {pendingPhotos.map((p, idx) => (
                    <div key={`${p.url_foto}-${idx}`} className="admin-photo-chip">
                      <img src={resolveMediaUrl(p.url_foto)} alt={p.caption || 'Preview'} />
                      <button
                        type="button"
                        className="admin-photo-chip__remove"
                        aria-label="Hapus foto dari antrian"
                        onClick={() =>
                          setPendingPhotos((prev) => prev.filter((_, i) => i !== idx))
                        }
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, is_active: e.target.checked }))
                }
              />
              <span>Layanan aktif (tampil di halaman publik &amp; bisa dipesan)</span>
            </label>

            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              <button
                type="submit"
                className="btn btn--primary"
                disabled={saving || uploadingPhoto}
              >
                {saving
                  ? 'Menyimpan...'
                  : editingService
                    ? 'Simpan Perubahan'
                    : 'Simpan & Publikasikan'}
              </button>
              <button
                type="button"
                className="btn btn--outline"
                onClick={closeForm}
              >
                Batal
              </button>
            </div>
          </form>
        </BaseCard>
      )}

      {/* Dedicated Photo Gallery Manager for an existing service */}
      {managingPhotosService && (
        <BaseCard variant="sage" padding="lg" elevated className="admin-form-card">
          <div className="admin-panel-header">
            <div>
              <h3 className="heading-card">
                Kelola Foto: {managingPhotosService.nama_service}
              </h3>
              <p className="body-sm">
                {(Array.isArray(managingPhotosService.fotos)
                  ? managingPhotosService.fotos
                  : []
                ).length}{' '}
                foto tersimpan di tabel <code>fotos</code>.
              </p>
            </div>
            <button
              type="button"
              className="btn btn--outline btn--sm"
              onClick={() => {
                setManagingPhotosServiceId(null);
                setGalleryPhotoUrl('');
                setGalleryPhotoCaption('');
                setErrorMsg('');
              }}
            >
              Selesai
            </button>
          </div>

          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
            <label className="btn btn--primary btn--sm" style={{ cursor: 'pointer' }}>
              <span>{uploadingPhoto ? 'Mengunggah...' : '+ Upload Foto Baru'}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                multiple
                disabled={uploadingPhoto}
                onChange={(e) => handleFileSelect(e, managingPhotosService.id)}
                style={{ display: 'none' }}
              />
            </label>
            <span className="input-control" style={{ height: 44, flex: '1 1 200px', minWidth: 0 }}>
              <input
                type="text"
                placeholder="URL foto eksternal / lokal"
                value={galleryPhotoUrl}
                onChange={(e) => setGalleryPhotoUrl(e.target.value)}
              />
            </span>
            <span className="input-control" style={{ height: 44, flex: '0 1 180px', minWidth: 0 }}>
              <input
                type="text"
                maxLength={255}
                placeholder="Caption (opsional)"
                value={galleryPhotoCaption}
                onChange={(e) => setGalleryPhotoCaption(e.target.value)}
              />
            </span>
            <button
              type="button"
              className="btn btn--outline btn--sm"
              disabled={uploadingPhoto}
              onClick={() => handleAddManualUrl(managingPhotosService.id)}
            >
              Tambah URL
            </button>
          </div>

          {!Array.isArray(managingPhotosService.fotos) ||
          managingPhotosService.fotos.length === 0 ? (
            <p className="body-sm">Belum ada foto untuk layanan ini.</p>
          ) : (
            <div className="admin-photo-strip">
              {managingPhotosService.fotos.map((f) => (
                <div key={f.id} className="admin-photo-chip admin-photo-chip--lg">
                  <img
                    src={resolveMediaUrl(f.url_foto)}
                    alt={f.caption || managingPhotosService.nama_service}
                  />
                  <span className="admin-photo-chip__caption">
                    #{f.urutan} {f.caption || 'Foto'}
                  </span>
                  <button
                    type="button"
                    className="admin-photo-chip__remove"
                    aria-label="Hapus foto"
                    disabled={deletingFotoId === f.id || uploadingPhoto}
                    onClick={() => handleDeleteFoto(f.id)}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}
        </BaseCard>
      )}

      {/* Filters */}
      <div className="directory-controls">
        <label className="search-box">
          <img src={ASSETS.iconSearch} alt="" width="20" height="20" />
          <input
            type="search"
            placeholder="Cari layanan berdasarkan nama, lokasi, atau fasilitas..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>

        <div className="filter-pills">
          {FILTER_TABS.map((t) => (
            <button
              key={t.value}
              type="button"
              className={`btn btn--sm ${filterCat === t.value ? 'btn--primary' : 'btn--outline'}`}
              onClick={() => setFilterCat(t.value)}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Services List */}
      {filteredServices.length === 0 ? (
        <BaseCard variant="white" padding="lg" elevated={false}>
          <p className="body-text">
            Belum ada layanan di kategori ini. Klik tombol{' '}
            <strong>+ Upload Restaurant / Spa / Rental / Villa</strong> di atas untuk mulai
            menambahkan data.
          </p>
        </BaseCard>
      ) : (
        <div className="cards-grid-3">
          {filteredServices.map((svc, idx) => {
            const fotos = Array.isArray(svc.fotos) ? svc.fotos : [];
            const thumb = resolveMediaUrl(fotos[0]?.url_foto);
            const waInfo = extractWhatsAppFromService(svc);
            return (
              <BaseCard
                key={svc.id}
                variant={idx % 2 === 0 ? 'sage' : 'aqua'}
                padding="none"
                elevated
              >
                <div className="surface-card__media" style={{ height: 180 }}>
                  {thumb ? (
                    <img
                      src={thumb}
                      alt={svc.nama_service}
                      className="surface-card__photo"
                    />
                  ) : (
                    <img src={ASSETS.iconPlaceholder} alt="" width="32" height="32" />
                  )}
                </div>
                <div className="surface-card__body" style={{ gap: 14 }}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                      width: '100%',
                    }}
                  >
                    <span className="status-badge status-badge--pending">
                      {svc.kategori}
                    </span>
                    <span
                      className={`status-badge ${
                        svc.is_active ? 'status-badge--paid' : 'status-badge--cancelled'
                      }`}
                    >
                      {svc.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </div>

                  <div className="surface-card__identity">
                    <h3 className="heading-card">{svc.nama_service}</h3>
                    <p className="surface-card__price">
                      {formatIDR(svc.harga_dasar)} · Maks. {svc.kapasitas_maks_tamu} tamu
                    </p>
                    <p className="caption-text">
                      {svc.lokasi || 'Lokasi belum diisi'} · {fotos.length} foto
                    </p>
                    <p className="caption-text">
                      WA: <strong>{waInfo.display}</strong>
                      {waInfo.isCustom ? ' (Custom)' : ' (Default Villa)'}
                    </p>
                  </div>

                  {svc.deskripsi && (
                    <p className="body-sm" style={{ flex: '1 1 auto' }}>
                      {svc.deskripsi.length > 110
                        ? `${svc.deskripsi.slice(0, 110)}...`
                        : svc.deskripsi}
                    </p>
                  )}

                  <div className="admin-card-actions">
                    <button
                      type="button"
                      className="btn btn--primary btn--sm"
                      onClick={() => openEditForm(svc)}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="btn btn--outline btn--sm"
                      onClick={() => openPhotoManager(svc.id)}
                    >
                      Fotos ({fotos.length})
                    </button>
                    <button
                      type="button"
                      className="btn btn--lime btn--sm"
                      disabled={busyId === svc.id}
                      onClick={() => handleToggleActive(svc)}
                    >
                      {svc.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                    </button>
                    <button
                      type="button"
                      className="btn btn--danger-outline btn--sm"
                      disabled={busyId === svc.id}
                      onClick={() => handleDeleteService(svc)}
                    >
                      Hapus
                    </button>
                  </div>
                </div>
              </BaseCard>
            );
          })}
        </div>
      )}
    </div>
  );
}
