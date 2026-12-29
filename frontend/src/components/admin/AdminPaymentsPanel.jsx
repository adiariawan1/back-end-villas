import { useEffect, useMemo, useState } from 'react';
import { BaseCard } from '../cards';
import SelectField from '../SelectField';
import { api, formatIDR } from '../../services/api';

const PAYMENT_STATUSES = [
  'pending',
  'paid',
  'failed',
  'expired',
  'refunded',
  'cancelled',
];

const PAYMENT_METHODS = [
  'Transfer Bank (BCA / Mandiri)',
  'QRIS',
  'Kartu Kredit / Debit',
  'E-Wallet (GoPay / OVO)',
  'Tunai / Cash di Villa',
];

const MAX_JUMLAH_BAYAR = 9999999999.99;

const EMPTY_PAYMENT_FORM = {
  pesanan_id: '',
  user_id: '',
  metode_pembayaran: PAYMENT_METHODS[0],
  gateway_reference_id: '',
  jumlah_bayar: '',
  status_pembayaran: 'paid',
};

function toAmountInputString(value) {
  if (value === null || value === undefined || value === '') return '';
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? String(num) : '';
}

function getPaymentBadgeClass(status) {
  const s = String(status || 'pending').toLowerCase();
  if (s === 'paid') return 'status-badge--paid';
  if (s === 'failed' || s === 'expired' || s === 'cancelled') {
    return 'status-badge--failed';
  }
  return 'status-badge--pending';
}

export default function AdminPaymentsPanel({
  payments = [],
  bookings = [],
  preselectedBooking = null,
  onClearPreselectedBooking,
  onRefresh,
}) {
  const [statusFilter, setStatusFilter] = useState('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [form, setForm] = useState(EMPTY_PAYMENT_FORM);

  const payableBookings = useMemo(
    () => bookings.filter((b) => b.status_pesanan !== 'cancelled'),
    [bookings],
  );

  useEffect(() => {
    if (!preselectedBooking) return;
    setForm({
      pesanan_id: String(preselectedBooking.id),
      user_id: String(preselectedBooking.user_id || ''),
      metode_pembayaran: PAYMENT_METHODS[0],
      gateway_reference_id: `ADM-${Date.now().toString(36).toUpperCase()}`,
      jumlah_bayar: toAmountInputString(preselectedBooking.total_harga),
      status_pembayaran: 'paid',
    });
    setErrorMsg('');
    setFeedback('');
    setCreateOpen(true);
    onClearPreselectedBooking?.();
  }, [preselectedBooking, onClearPreselectedBooking]);

  const filtered = useMemo(() => {
    if (statusFilter === 'all') return payments;
    return payments.filter((p) => p.status_pembayaran === statusFilter);
  }, [payments, statusFilter]);

  function handleBookingPick(pesananId) {
    const b = payableBookings.find((x) => String(x.id) === String(pesananId));
    setForm((prev) => ({
      ...prev,
      pesanan_id: pesananId,
      user_id: b ? String(b.user_id || '') : '',
      jumlah_bayar: b ? toAmountInputString(b.total_harga) : '',
      gateway_reference_id:
        prev.gateway_reference_id || `ADM-${Date.now().toString(36).toUpperCase()}`,
    }));
  }

  async function handleCreatePayment(e) {
    e.preventDefault();
    setErrorMsg('');
    setFeedback('');

    const pesananId = Number(form.pesanan_id);
    const matchedBooking = payableBookings.find(
      (b) => Number(b.id) === pesananId,
    );
    const userId = Number(form.user_id || matchedBooking?.user_id);

    if (!Number.isInteger(pesananId) || pesananId < 1) {
      setErrorMsg('Pilih pesanan yang akan dibayarkan terlebih dahulu.');
      return;
    }
    if (!Number.isInteger(userId) || userId < 1) {
      setErrorMsg('Data user untuk pesanan ini tidak valid.');
      return;
    }
    if (!String(form.metode_pembayaran || '').trim()) {
      setErrorMsg('Metode pembayaran wajib dipilih.');
      return;
    }

    const rawAmount = String(form.jumlah_bayar ?? '').trim();
    const amount = Number(rawAmount);
    if (
      rawAmount === '' ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      amount > MAX_JUMLAH_BAYAR
    ) {
      setErrorMsg('Jumlah bayar harus berupa angka lebih besar dari 0.');
      return;
    }

    const refId = form.gateway_reference_id.trim();
    if (refId.length > 255) {
      setErrorMsg('Reference ID maksimal 255 karakter.');
      return;
    }

    setSaving(true);
    try {
      await api.createPayment({
        pesanan_id: pesananId,
        user_id: userId,
        metode_pembayaran: form.metode_pembayaran,
        gateway_reference_id: refId || null,
        jumlah_bayar: Number(amount.toFixed(2)),
        mata_uang: 'IDR',
        status_pembayaran: form.status_pembayaran || 'paid',
      });
      setCreateOpen(false);
      setForm(EMPTY_PAYMENT_FORM);
      setFeedback(
        'Pembayaran berhasil dicatat (status pesanan ikut disinkronkan jika lunas).',
      );
      await onRefresh();
    } catch (err) {
      setErrorMsg(err.message || 'Gagal mencatat pembayaran.');
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusChange(payment, nextStatus) {
    if (nextStatus === payment.status_pembayaran || busyId === payment.id) return;
    setBusyId(payment.id);
    setErrorMsg('');
    setFeedback('');
    try {
      await api.updatePaymentStatus(payment.id, {
        status_pembayaran: nextStatus,
      });
      setFeedback(`Status pembayaran #${payment.id} diubah menjadi "${nextStatus}".`);
      await onRefresh();
    } catch (err) {
      setErrorMsg(err.message || 'Gagal mengubah status pembayaran.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(payment) {
    if (busyId === payment.id) return;
    if (!window.confirm(`Hapus catatan pembayaran #${payment.id}?`)) return;
    if (typeof api.deletePayment !== 'function') {
      setErrorMsg('Endpoint hapus pembayaran belum tersedia di client API.');
      return;
    }
    setBusyId(payment.id);
    setErrorMsg('');
    setFeedback('');
    try {
      await api.deletePayment(payment.id);
      setFeedback(`Pembayaran #${payment.id} dihapus.`);
      await onRefresh();
    } catch (err) {
      setErrorMsg(err.message || 'Gagal menghapus pembayaran.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <div className="admin-panel-header">
        <div>
          <h2 className="heading-sub">Payments Manager</h2>
          <p className="body-sm">
            Catat transaksi pembayaran dan verifikasi status bayar (otomatis menyinkronkan
            status pesanan menjadi <code>paid</code>).
          </p>
        </div>
        <button
          type="button"
          className="btn btn--primary btn--sm"
          onClick={() => {
            setCreateOpen((v) => {
              if (v) {
                setErrorMsg('');
                setForm(EMPTY_PAYMENT_FORM);
              }
              return !v;
            });
          }}
        >
          {createOpen ? 'Tutup Form' : '+ Catat Pembayaran'}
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
          <h3 className="heading-card">Catat Pembayaran Baru</h3>
          {payableBookings.length === 0 ? (
            <p className="body-sm">
              Belum ada pesanan aktif di database yang dapat dibayarkan.
            </p>
          ) : (
            <form
              onSubmit={handleCreatePayment}
              style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
            >
              <div className="form-row-2">
                <SelectField
                  label="Pilih Pesanan *"
                  value={form.pesanan_id}
                  placeholder="Pilih kode booking"
                  onChange={handleBookingPick}
                  options={payableBookings.map((b) => ({
                    value: b.id,
                    label: `${b.kode_booking || `#${b.id}`} · ${b.guest_name || '-'} (${formatIDR(b.total_harga)})`,
                  }))}
                />
                <SelectField
                  label="Metode Pembayaran *"
                  value={form.metode_pembayaran}
                  onChange={(val) =>
                    setForm((prev) => ({ ...prev, metode_pembayaran: val }))
                  }
                  options={PAYMENT_METHODS.map((m) => ({ value: m, label: m }))}
                />
              </div>

              <div className="form-row-2">
                <label className="form-field">
                  <span className="label-text">Jumlah Bayar (IDR) *</span>
                  <span className="input-control">
                    <input
                      type="number"
                      min="1"
                      step="any"
                      value={form.jumlah_bayar}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, jumlah_bayar: e.target.value }))
                      }
                      required
                    />
                  </span>
                </label>

                <SelectField
                  label="Status Pembayaran"
                  value={form.status_pembayaran}
                  onChange={(val) =>
                    setForm((prev) => ({ ...prev, status_pembayaran: val }))
                  }
                  options={PAYMENT_STATUSES.map((s) => ({ value: s, label: s }))}
                />
              </div>

              <label className="form-field">
                <span className="label-text">Reference ID / Nomor Bukti</span>
                <span className="input-control">
                  <input
                    type="text"
                    maxLength={255}
                    placeholder="Contoh: PAY-20261229-001"
                    value={form.gateway_reference_id}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        gateway_reference_id: e.target.value,
                      }))
                    }
                  />
                </span>
              </label>

              <div>
                <button type="submit" className="btn btn--primary" disabled={saving}>
                  {saving ? 'Menyimpan...' : 'Simpan Pembayaran'}
                </button>
              </div>
            </form>
          )}
        </BaseCard>
      )}

      <div className="filter-pills">
        <button
          type="button"
          className={`btn btn--sm ${statusFilter === 'all' ? 'btn--primary' : 'btn--outline'}`}
          onClick={() => setStatusFilter('all')}
        >
          All ({payments.length})
        </button>
        {PAYMENT_STATUSES.map((st) => (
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

      {filtered.length === 0 ? (
        <BaseCard variant="white" padding="lg" elevated={false}>
          <p className="body-text">Belum ada catatan pembayaran.</p>
        </BaseCard>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {filtered.map((pay) => (
            <BaseCard
              key={pay.id}
              variant="white"
              padding="md"
              elevated={false}
              className="booking-history-item"
            >
              <div className="booking-history-item__top">
                <div>
                  <p className="label-text" style={{ fontSize: 16 }}>
                    {pay.kode_booking || `Pesanan #${pay.pesanan_id}`} ·{' '}
                    {pay.metode_pembayaran || '-'}
                  </p>
                  <p className="caption-text">
                    User: {pay.user_name || `User #${pay.user_id}`} · Ref:{' '}
                    {pay.gateway_reference_id || '-'}
                  </p>
                </div>
                <span
                  className={`status-badge ${getPaymentBadgeClass(pay.status_pembayaran)}`}
                >
                  {pay.status_pembayaran || 'pending'}
                </span>
              </div>

              <div className="booking-history-item__meta">
                <div>
                  <p className="caption-text">Jumlah Bayar</p>
                  <p className="body-sm">
                    <strong>{formatIDR(pay.jumlah_bayar)}</strong> ({pay.mata_uang || 'IDR'})
                  </p>
                </div>
                <div>
                  <p className="caption-text">Status Pesanan</p>
                  <p className="body-sm">{pay.status_pesanan || '-'}</p>
                </div>
                <div>
                  <p className="caption-text">Paid At</p>
                  <p className="body-sm">
                    {pay.paid_at ? String(pay.paid_at).slice(0, 19).replace('T', ' ') : '-'}
                  </p>
                </div>
              </div>

              <div className="admin-row-controls">
                <div style={{ flex: '1 1 200px', maxWidth: 260, minWidth: 0 }}>
                  <SelectField
                    label="Status Pembayaran"
                    value={pay.status_pembayaran || 'pending'}
                    onChange={(nextStatus) => handleStatusChange(pay, nextStatus)}
                    options={PAYMENT_STATUSES.map((s) => ({ value: s, label: s }))}
                  />
                </div>
                <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                  <button
                    type="button"
                    className="btn btn--danger-outline btn--sm"
                    disabled={busyId === pay.id}
                    onClick={() => handleDelete(pay)}
                  >
                    {busyId === pay.id ? 'Memproses...' : 'Hapus'}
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
