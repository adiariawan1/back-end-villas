import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ASSETS } from '../data/catalogFallback';
import SelectField from '../components/SelectField';
import { BaseCard, BookingSummaryCard } from '../components/cards';
import { useBooking } from '../context/BookingContext';
import { api, formatDateOnly, formatIDR } from '../services/api';

const PAYMENT_METHODS = [
  'Transfer Bank (BCA / Mandiri)',
  'QRIS',
  'Kartu Kredit / Debit',
  'E-Wallet (GoPay / OVO)',
];

export default function BookingConfirmationPage() {
  const { submittedBooking, setSubmittedBooking } = useBooking();
  const [metode, setMetode] = useState(PAYMENT_METHODS[0]);
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState('');
  const [paySuccess, setPaySuccess] = useState('');

  const bookingId = submittedBooking?.id;

  useEffect(() => {
    if (!bookingId) return undefined;
    const controller = new AbortController();
    let active = true;
    api
      .getPesananById(bookingId, { signal: controller.signal })
      .then((res) => {
        if (active && res?.data) {
          setSubmittedBooking(res.data);
        }
      })
      .catch(() => {
        // Keep session-cached booking summary if backend is unreachable
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [bookingId, setSubmittedBooking]);

  if (!submittedBooking) {
    return (
      <section className="section-band section-band--green">
        <div className="container confirmation-body">
          <div className="summary-card summary-card--wide">
            <h1 className="heading-section">No submitted booking found</h1>
            <p className="body-text">
              Start a new reservation to receive your MARSALANE booking summary and
              reference code.
            </p>
            <div>
              <Link to="/book" className="btn btn--primary">
                Book Your Stay
              </Link>
            </div>
          </div>
        </div>
      </section>
    );
  }

  const isPaid = ['paid', 'checked_in', 'completed'].includes(
    submittedBooking.status_pesanan,
  );
  const isCancelled = submittedBooking.status_pesanan === 'cancelled';
  const totalAmount = Number(submittedBooking.total_harga);
  const hasPayableAmount = Number.isFinite(totalAmount) && totalAmount > 0;

  async function handleCompletePayment(e) {
    e.preventDefault();
    setPayError('');
    setPaySuccess('');

    if (!hasPayableAmount) {
      setPayError('Total pembayaran tidak valid.');
      return;
    }

    setPaying(true);

    try {
      const refId = `PAY-${Date.now().toString(36).toUpperCase()}`;
      await api.createPayment({
        pesanan_id: submittedBooking.id,
        user_id: submittedBooking.user_id,
        metode_pembayaran: metode,
        gateway_reference_id: refId,
        jumlah_bayar: totalAmount,
        mata_uang: 'IDR',
        status_pembayaran: 'paid',
      });

      const refreshed = await api.getPesananById(submittedBooking.id);
      if (refreshed?.data) {
        setSubmittedBooking(refreshed.data);
      } else {
        setSubmittedBooking({ ...submittedBooking, status_pesanan: 'paid' });
      }
      setPaySuccess(
        `Pembayaran via ${metode} berhasil dicatat (Ref: ${refId}). Status pesanan otomatis diperbarui menjadi paid.`,
      );
    } catch (err) {
      setPayError(err.message || 'Gagal mencatat pembayaran.');
    } finally {
      setPaying(false);
    }
  }

  return (
    <>
      {/* Success Hero Banner */}
      <section className="section-band section-band--blue100">
        <div className="container confirmation-hero">
          <img src={ASSETS.iconSuccess} alt="" width="64" height="64" />
          <div className="confirmation-hero__copy">
            <h1 className="heading-display">BOOKING REQUEST SUBMITTED!</h1>
            <p className="body-text">
              Thank you for choosing MARSALANE BY BUKIT VISTA. Your booking request has
              been saved with reference code{' '}
              <strong>{submittedBooking.kode_booking}</strong>.
            </p>
            <p className="body-text">
              Our booking team will contact you to confirm the next steps, or you can
              complete payment below.
            </p>
          </div>
        </div>
      </section>

      {/* Summary Card + Payment + Actions */}
      <section className="section-band section-band--green">
        <div className="container confirmation-body">
          <BookingSummaryCard
            layout="wide"
            status={submittedBooking.status_pesanan || 'pending'}
            items={[
              {
                label: 'Villa / Service name',
                value: submittedBooking.nama_service || 'MARSALANE BY BUKIT VISTA',
              },
              {
                label: 'Booking code',
                value: submittedBooking.kode_booking,
                strong: true,
              },
              {
                label: 'Check-in date',
                value: formatDateOnly(submittedBooking.check_in_date),
              },
              {
                label: 'Check-out date',
                value: formatDateOnly(submittedBooking.check_out_date),
              },
              {
                label: 'Number of guests',
                value: `${submittedBooking.jumlah_tamu} Guest${
                  Number(submittedBooking.jumlah_tamu) > 1 ? 's' : ''
                }`,
              },
              {
                label: 'Guest name',
                value: submittedBooking.guest_name,
              },
            ]}
            pricing={{
              rows: [
                { label: 'Subtotal', amount: submittedBooking.subtotal },
                { label: 'Tax & service fee', amount: submittedBooking.pajak_dan_biaya },
              ],
              totalLabel: 'Total Amount',
              totalAmount: submittedBooking.total_harga,
            }}
          />

          {/* Payment Card wired to POST /api/payments */}
          <BaseCard variant="aqua" padding="lg" className="summary-card summary-card--wide">
            <h2 className="heading-card">Payment</h2>
            {payError && (
              <div className="status-banner status-banner--error" role="alert">
                {payError}
              </div>
            )}
            {paySuccess && (
              <div className="status-banner status-banner--success">{paySuccess}</div>
            )}

            {isCancelled ? (
              <p className="body-text">
                Pesanan ini berstatus <strong>cancelled</strong> sehingga pembayaran
                tidak lagi tersedia. Silakan buat reservasi baru jika masih memerlukan
                layanan.
              </p>
            ) : isPaid ? (
              <p className="body-text">
                Pembayaran lunas ({formatIDR(submittedBooking.total_harga)}). Anda dapat
                melihat riwayat pesanan dan pembayaran di halaman{' '}
                <Link to="/account" className="text-link-btn">
                  My Account
                </Link>
                .
              </p>
            ) : !hasPayableAmount ? (
              <p className="body-text">
                Tidak ada tagihan pembayaran untuk pesanan ini ({formatIDR(0)}).
              </p>
            ) : (
              <form
                onSubmit={handleCompletePayment}
                style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
              >
                <SelectField
                  label="Payment Method"
                  value={metode}
                  onChange={setMetode}
                  options={PAYMENT_METHODS.map((m) => ({ value: m, label: m }))}
                />
                <div>
                  <button
                    type="submit"
                    className="btn btn--primary"
                    disabled={paying}
                  >
                    {paying
                      ? 'PROCESSING PAYMENT...'
                      : `CONFIRM PAYMENT (${formatIDR(submittedBooking.total_harga)})`}
                  </button>
                </div>
              </form>
            )}
          </BaseCard>

          {/* Confirmation Actions */}
          <div className="confirmation-actions">
            <Link to="/" className="btn btn--primary">
              BACK TO HOME
            </Link>
            <Link to="/contact" className="btn btn--outline">
              CONTACT ASSISTANCE
            </Link>
          </div>
          <p className="caption-text" style={{ textAlign: 'center' }}>
            Reservation saved in MARSALANE backend · Booking code{' '}
            {submittedBooking.kode_booking}.
          </p>
        </div>
      </section>

      <hr className="section-divider section-divider--green" />
    </>
  );
}
