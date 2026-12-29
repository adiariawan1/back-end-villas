import { useMemo, useRef, useState } from 'react';
import { BaseCard } from '../cards';
import SelectField from '../SelectField';
import { ASSETS } from '../../data/catalogFallback';
import { api, formatDateOnly, formatIDR } from '../../services/api';

const BOOKING_STATUSES = [
  'pending',
  'confirmed',
  'paid',
  'checked_in',
  'completed',
  'cancelled',
];

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_MONEY = 9999999999.99;

const EMPTY_BOOKING_FORM = {
  user_id: '',
  service_id: '',
  check_in_date: '',
  check_out_date: '',
  jumlah_tamu: '2',
  guest_name: '',
  guest_email: '',
  guest_phone: '',
  pajak_dan_biaya: '0',
  catatan_khusus: '',
};

function getBookingBadgeClass(status) {
  const s = String(status || 'pending').toLowerCase();
  if (s === 'paid' || s === 'confirmed' || s === 'completed' || s === 'checked_in') {
    return 'status-badge--confirmed';
  }
  if (s === 'cancelled' || s === 'failed') {
    return 'status-badge--cancelled';
  }
  return 'status-badge--pending';
}

export default function AdminBookingsPanel({
  bookings = [],
  services = [],
  users = [],
  onRefresh,
  onOpenPaymentForBooking,
}) {
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [form, setForm] = useState(EMPTY_BOOKING_FORM);
  const [saving, setSaving] = useState(false);

  const lastPickedUserRef = useRef({
    full_name: '',
    email: '',
    phone_number: '',
  });

  const activeServices = useMemo(
    () => services.filter((s) => s.is_active),
    [services],
  );

  const selectedService = useMemo(
    () => activeServices.find((s) => String(s.id) === String(form.service_id)) || null,
    [activeServices, form.service_id],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bookings.filter((b) => {
      const statusOk =
        statusFilter === 'all' || b.status_pesanan === statusFilter;
      const textOk =
        !q ||
        [b.kode_booking, b.guest_name, b.guest_email, b.guest_phone, b.nama_service]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(q);
      return statusOk && textOk;
    });
  }, [bookings, statusFilter, search]);

  function handleUserPick(userId) {
    const u = users.find((x) => String(x.id) === String(userId));
    const prevAuto = lastPickedUserRef.current;

    setForm((prev) => ({
      ...prev,
      user_id: userId,
      guest_name:
        !prev.guest_name || prev.guest_name === prevAuto.full_name
          ? u?.full_name || ''
          : prev.guest_name,
      guest_email:
        !prev.guest_email || prev.guest_email === prevAuto.email
          ? u?.email || ''
          : prev.guest_email,
      guest_phone:
        !prev.guest_phone || prev.guest_phone === prevAuto.phone_number
          ? u?.phone_number || ''
          : prev.guest_phone,
    }));

    lastPickedUserRef.current = {
      full_name: u?.full_name || '',
      email: u?.email || '',
      phone_number: u?.phone_number || '',
    };
  }

  async function handleCreateBooking(e) {
    e.preventDefault();
    setErrorMsg('');
    setFeedback('');

    const userId = Number(form.user_id);
    const serviceId = Number(form.service_id);
    if (!Number.isInteger(userId) || userId < 1) {
      setErrorMsg('Pilih user terlebih dahulu.');
      return;
    }
    if (!Number.isInteger(serviceId) || serviceId < 1) {
      setErrorMsg('Pilih layanan aktif terlebih dahulu.');
      return;
    }
    if (!form.check_in_date || !form.check_out_date) {
      setErrorMsg('Tanggal check-in dan check-out wajib diisi.');
      return;
    }
    if (form.check_out_date <= form.check_in_date) {
      setErrorMsg('Tanggal check-out harus lebih besar dari tanggal check-in.');
      return;
    }

    const jumlahTamu = Number(String(form.jumlah_tamu ?? '').trim());
    if (!Number.isInteger(jumlahTamu) || jumlahTamu < 1) {
      setErrorMsg('Jumlah tamu harus berupa bilangan bulat >= 1.');
      return;
    }
    if (
      selectedService &&
      Number.isFinite(Number(selectedService.kapasitas_maks_tamu)) &&
      jumlahTamu > Number(selectedService.kapasitas_maks_tamu)
    ) {
      setErrorMsg(
        `Jumlah tamu melebihi kapasitas maksimal ${selectedService.nama_service} (${selectedService.kapasitas_maks_tamu} orang).`,
      );
      return;
    }

    const rawPajak = String(form.pajak_dan_biaya ?? '').trim();
    const pajak = rawPajak === '' ? 0 : Number(rawPajak);
    if (!Number.isFinite(pajak) || pajak < 0 || pajak > MAX_MONEY) {
      setErrorMsg('Pajak & biaya harus berupa angka >= 0.');
      return;
    }

    const guestName = form.guest_name.trim();
    const guestEmail = form.guest_email.trim();
    const guestPhone = form.guest_phone.trim();

    if (!guestName || guestName.length > 255) {
      setErrorMsg('Nama tamu wajib diisi (maksimal 255 karakter).');
      return;
    }
    if (!EMAIL_REGEX.test(guestEmail) || guestEmail.length > 255) {
      setErrorMsg('Format email tamu tidak valid.');
      return;
    }
    if (!guestPhone || guestPhone.length > 50) {
      setErrorMsg('Nomor telepon tamu wajib diisi (maksimal 50 karakter).');
      return;
    }

    setSaving(true);
    try {
      await api.createPesanan({
        user_id: userId,
        service_id: serviceId,
        check_in_date: form.check_in_date,
        check_out_date: form.check_out_date,
        jumlah_tamu: jumlahTamu,
        guest_name: guestName,
        guest_email: guestEmail,
        guest_phone: guestPhone,
        pajak_dan_biaya: Number(pajak.toFixed(2)),
        catatan_khusus: form.catatan_khusus.trim() || null,
      });
      setCreateOpen(false);
      setForm(EMPTY_BOOKING_FORM);
      lastPickedUserRef.current = { full_name: '', email: '', phone_number: '' };
      setFeedback('Pesanan baru berhasil dibuat.');
      await onRefresh();
    } catch (err) {
      setErrorMsg(err.message || 'Gagal membuat pesanan.');
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusChange(booking, nextStatus) {
    if (nextStatus === booking.status_pesanan || busyId === booking.id) return;
    setBusyId(booking.id);
    setErrorMsg('');
    setFeedback('');
    try {
      await api.updatePesananStatus(booking.id, nextStatus);
      setFeedback(
        `Status pesanan ${booking.kode_booking} diperbarui menjadi "${nextStatus}".`,
      );
      await onRefresh();
    } catch (err) {
      setErrorMsg(err.message || 'Gagal memperbarui status pesanan.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(booking) {
    if (busyId === booking.id) return;
    if (!window.confirm(`Hapus pesanan ${booking.kode_booking}?`)) return;
    setBusyId(booking.id);
    setErrorMsg('');
    setFeedback('');
    try {
      await api.deletePesanan(booking.id);
      setFeedback(`Pesanan ${booking.kode_booking} dihapus.`);
      await onRefresh();
    } catch (err) {
      setErrorMsg(err.message || 'Gagal menghapus pesanan.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <div className="admin-panel-header">
        <div>
          <h2 className="heading-sub">Bookings / Pesanan Manager</h2>
          <p className="body-sm">
            Pantau seluruh reservasi tamu, ubah status pesanan secara real-time, atau buat
            pesanan manual.
          </p>
        </div>
        <button
          type="button"
          className="btn btn--primary btn--sm"
          onClick={() => {
            setCreateOpen((v) => {
              if (v) setErrorMsg('');
              return !v;
            });
          }}
        >
          {createOpen ? 'Tutup Form' : '+ Tambah Pesanan'}
        </button>
      </div>

      {errorMsg && (
        <div className="status-banner status-banner--error" role="alert">
          {errorMsg}
        </div>
      )}
      {feedback && (
        <div className="status-banner status-banner--success">{feedback}</div>
      )}

      {createOpen && (
        <BaseCard variant="aqua" padding="lg" elevated className="admin-form-card">
          <h3 className="heading-card">Buat Pesanan Baru</h3>
          {users.length === 0 || activeServices.length === 0 ? (
            <p className="body-sm">
              Minimal 1 user dan 1 service aktif diperlukan sebelum membuat pesanan.
            </p>
          ) : (
            <form
              onSubmit={handleCreateBooking}
              style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
            >
              <div className="form-row-2">
                <SelectField
                  label="User *"
                  value={form.user_id}
                  placeholder="Pilih user"
                  onChange={handleUserPick}
                  options={users.map((u) => ({
                    value: u.id,
                    label: `${u.full_name} (${u.email})`,
                  }))}
                />
                <SelectField
                  label="Service *"
                  value={form.service_id}
                  placeholder="Pilih service"
                  onChange={(val) =>
                    setForm((prev) => ({ ...prev, service_id: val }))
                  }
                  options={activeServices.map((s) => ({
                    value: s.id,
                    label: `${s.nama_service} (${s.kategori}) — ${formatIDR(s.harga_dasar)}`,
                  }))}
                />
              </div>

              <div className="form-row-2">
                <label className="form-field">
                  <span className="label-text">Check-in Date *</span>
                  <span className="input-control">
                    <input
                      type="date"
                      value={form.check_in_date}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          check_in_date: e.target.value,
                        }))
                      }
                      required
                    />
                    <img src={ASSETS.iconCalendar} alt="" width="18" height="18" />
                  </span>
                </label>
                <label className="form-field">
                  <span className="label-text">Check-out Date *</span>
                  <span className="input-control">
                    <input
                      type="date"
                      min={form.check_in_date || undefined}
                      value={form.check_out_date}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          check_out_date: e.target.value,
                        }))
                      }
                      required
                    />
                    <img src={ASSETS.iconCalendar} alt="" width="18" height="18" />
                  </span>
                </label>
              </div>

              <div className="form-row-2">
                <label className="form-field">
                  <span className="label-text">
                    Jumlah Tamu *
                    {selectedService?.kapasitas_maks_tamu
                      ? ` (Maks. ${selectedService.kapasitas_maks_tamu})`
                      : ''}
                  </span>
                  <span className="input-control">
                    <input
                      type="number"
                      min="1"
                      max={selectedService?.kapasitas_maks_tamu || undefined}
                      step="1"
                      value={form.jumlah_tamu}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, jumlah_tamu: e.target.value }))
                      }
                      required
                    />
                  </span>
                </label>
                <label className="form-field">
                  <span className="label-text">Pajak &amp; Biaya (IDR)</span>
                  <span className="input-control">
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={form.pajak_dan_biaya}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          pajak_dan_biaya: e.target.value,
                        }))
                      }
                    />
                  </span>
                </label>
              </div>

              <div className="form-row-2">
                <label className="form-field">
                  <span className="label-text">Guest Name *</span>
                  <span className="input-control">
                    <input
                      type="text"
                      maxLength={255}
                      value={form.guest_name}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, guest_name: e.target.value }))
                      }
                      required
                    />
                  </span>
                </label>
                <label className="form-field">
                  <span className="label-text">Guest Email *</span>
                  <span className="input-control">
                    <input
                      type="email"
                      maxLength={255}
                      value={form.guest_email}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, guest_email: e.target.value }))
                      }
                      required
                    />
                  </span>
                </label>
              </div>

              <div className="form-row-2">
                <label className="form-field">
                  <span className="label-text">Guest Phone *</span>
                  <span className="input-control">
                    <input
                      type="tel"
                      maxLength={50}
                      value={form.guest_phone}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, guest_phone: e.target.value }))
                      }
                      required
                    />
                  </span>
                </label>
                <label className="form-field">
                  <span className="label-text">Catatan Khusus</span>
                  <span className="input-control">
                    <input
                      type="text"
                      value={form.catatan_khusus}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          catatan_khusus: e.target.value,
                        }))
                      }
                    />
                  </span>
                </label>
              </div>

              <div>
                <button
                  type="submit"
                  className="btn btn--primary"
                  disabled={saving}
                >
                  {saving ? 'Menyimpan...' : 'Simpan Pesanan'}
                </button>
              </div>
            </form>
          )}
        </BaseCard>
      )}

      <div className="directory-controls">
        <label className="search-box">
          <img src={ASSETS.iconSearch} alt="" width="20" height="20" />
          <input
            type="search"
            placeholder="Cari kode booking, nama tamu, atau layanan..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>

        <div className="filter-pills">
          <button
            type="button"
            className={`btn btn--sm ${statusFilter === 'all' ? 'btn--primary' : 'btn--outline'}`}
            onClick={() => setStatusFilter('all')}
          >
            All ({bookings.length})
          </button>
          {BOOKING_STATUSES.map((st) => (
            <button
              key={st}
              type="button"
              className={`btn btn--sm ${statusFilter === st ? 'btn--primary' : 'btn--outline'}`}
              onClick={() => setStatusFilter(st)}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <BaseCard variant="white" padding="lg" elevated={false}>
          <p className="body-text">Belum ada data pesanan yang cocok.</p>
        </BaseCard>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {filtered.map((b) => (
            <BaseCard
              key={b.id}
              variant="white"
              padding="md"
              elevated={false}
              className="booking-history-item"
            >
              <div className="booking-history-item__top">
                <div>
                  <p className="label-text" style={{ fontSize: 16 }}>
                    {b.kode_booking || `#${b.id}`} ·{' '}
                    {b.nama_service || `Service #${b.service_id}`}
                  </p>
                  <p className="caption-text">
                    Tamu: {b.guest_name || '-'} ({b.guest_email || '-'} ·{' '}
                    {b.guest_phone || '-'})
                  </p>
                </div>
                <span
                  className={`status-badge ${getBookingBadgeClass(b.status_pesanan)}`}
                >
                  {b.status_pesanan || 'pending'}
                </span>
              </div>

              <div className="booking-history-item__meta">
                <div>
                  <p className="caption-text">Check-in / Check-out</p>
                  <p className="body-sm">
                    {formatDateOnly(b.check_in_date)} →{' '}
                    {formatDateOnly(b.check_out_date)}
                  </p>
                </div>
                <div>
                  <p className="caption-text">Guests</p>
                  <p className="body-sm">{b.jumlah_tamu ?? '-'} orang</p>
                </div>
                <div>
                  <p className="caption-text">Total Harga</p>
                  <p className="body-sm">
                    <strong>{formatIDR(b.total_harga)}</strong>
                  </p>
                </div>
              </div>

              {b.catatan_khusus && (
                <p className="caption-text">Catatan: {b.catatan_khusus}</p>
              )}

              <div className="admin-row-controls">
                <div style={{ flex: '1 1 200px', maxWidth: 260, minWidth: 0 }}>
                  <SelectField
                    label="Ubah Status"
                    value={b.status_pesanan || 'pending'}
                    onChange={(nextStatus) => handleStatusChange(b, nextStatus)}
                    options={BOOKING_STATUSES.map((s) => ({ value: s, label: s }))}
                  />
                </div>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
                  {b.status_pesanan !== 'paid' && b.status_pesanan !== 'cancelled' && (
                    <button
                      type="button"
                      className="btn btn--lime btn--sm"
                      disabled={busyId === b.id}
                      onClick={() => onOpenPaymentForBooking?.(b)}
                    >
                      + Catat Pembayaran
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn--danger-outline btn--sm"
                    disabled={busyId === b.id}
                    onClick={() => handleDelete(b)}
                  >
                    {busyId === b.id ? 'Memproses...' : 'Hapus'}
                  </button>
                </div>
              </div>
            </BaseCard>
          ))}
        </div>
      )}
    </div>
  );
}
