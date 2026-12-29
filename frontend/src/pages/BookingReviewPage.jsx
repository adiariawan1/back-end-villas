import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ASSETS } from '../data/catalogFallback';
import { BookingSummaryCard, VillaPreviewCard } from '../components/cards';
import { useAuth } from '../context/AuthContext';
import { useBooking } from '../context/BookingContext';
import { api, calculateNights, resolveMediaUrl } from '../services/api';

export default function BookingReviewPage() {
  const navigate = useNavigate();
  const { user, saveSession } = useAuth();
  const { draft, resetDraft, setSubmittedBooking } = useBooking();

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const nights = calculateNights(draft.checkInDate, draft.checkOutDate);
  const guestsNum = Number(draft.jumlahTamu);
  const unitPrice = Number.isFinite(Number(draft.hargaDasar))
    ? Number(draft.hargaDasar)
    : 0;
  const isDraftValid =
    Boolean(draft.checkInDate) &&
    Boolean(draft.checkOutDate) &&
    nights >= 1 &&
    Number.isInteger(guestsNum) &&
    guestsNum >= 1 &&
    Boolean(String(draft.guestName || '').trim()) &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(draft.guestEmail || '').trim()) &&
    String(draft.guestPhone || '').replace(/[^\d]/g, '').length >= 8;

  const subtotal = nights * unitPrice;
  const pajakDanBiaya = Math.round(subtotal * 0.1);
  const totalHarga = subtotal + pajakDanBiaya;

  async function resolveUserId() {
    if (user?.id) return user.id;

    const normalizedEmail = draft.guestEmail.trim().toLowerCase();
    const lookup = await api.getUsers({ search: normalizedEmail });
    const existing = (lookup?.data || []).find(
      (u) => String(u.email || '').trim().toLowerCase() === normalizedEmail,
    );
    if (existing) {
      saveSession(existing);
      return existing.id;
    }

    const created = await api.createUser({
      full_name: draft.guestName.trim(),
      email: normalizedEmail,
      phone_number: draft.guestPhone.trim(),
      role: 'customer',
    });
    saveSession(created.data);
    return created.data.id;
  }

  async function handleSubmit() {
    setErrorMsg('');

    if (!isDraftValid) {
      setErrorMsg('Data booking belum lengkap. Silakan kembali ke halaman booking.');
      return;
    }

    const numericServiceId = Number(draft.serviceId);
    if (!Number.isInteger(numericServiceId) || numericServiceId < 1) {
      setErrorMsg(
        'Belum ada layanan aktif yang tersedia untuk dipesan saat ini. Silakan coba kembali setelah layanan tersedia.',
      );
      return;
    }

    setSubmitting(true);
    try {
      const userId = await resolveUserId();
      const res = await api.createPesanan({
        user_id: userId,
        service_id: numericServiceId,
        check_in_date: draft.checkInDate,
        check_out_date: draft.checkOutDate,
        jumlah_tamu: guestsNum,
        guest_name: draft.guestName.trim(),
        guest_email: draft.guestEmail.trim().toLowerCase(),
        guest_phone: draft.guestPhone.trim(),
        catatan_khusus: draft.catatanKhusus?.trim() || null,
        pajak_dan_biaya: pajakDanBiaya,
      });

      setSubmittedBooking({
        ...res.data,
        nama_service: draft.serviceName,
      });
      resetDraft();
      navigate('/book/confirmation', { replace: true });
    } catch (err) {
      setErrorMsg(err.message || 'Gagal mengirim permintaan booking.');
    } finally {
      setSubmitting(false);
    }
  }

  if (!isDraftValid) {
    return (
      <section className="section-band section-band--green">
        <div className="container confirmation-body">
          <div className="summary-card summary-card--wide">
            <h1 className="heading-section">No booking details yet</h1>
            <p className="body-text">
              Silakan lengkapi tanggal menginap dan data tamu terlebih dahulu di halaman
              Book Villa.
            </p>
            <div>
              <Link to="/book" className="btn btn--primary">
                Go to Book Your Stay
              </Link>
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <>
      <section className="section-band section-band--green">
        <div className="container page-intro page-intro--compact">
          <h1 className="heading-display">REVIEW YOUR BOOKING</h1>
          <p className="body-text">
            Please review your booking request details before submitting.
          </p>
        </div>
      </section>

      <section className="section-band section-band--green">
        <div className="container booking-layout">
          <div className="booking-column">
            {errorMsg && (
              <div className="status-banner status-banner--error" role="alert">
                {errorMsg}
              </div>
            )}

            {/* Stay details */}
            <div className="booking-group">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <h2 className="heading-sub">Your stay</h2>
                <p className="body-text">
                  Review your dates and the number of guests.
                </p>
              </div>

              <div className="booking-group__fields">
                <div className="summary-item">
                  <p className="label-text">Villa / Service</p>
                  <p className="body-text">{draft.serviceName}</p>
                </div>

                <div className="form-row-2">
                  <div className="summary-item">
                    <p className="label-text">Check-in Date</p>
                    <p className="body-text">{draft.checkInDate}</p>
                  </div>
                  <div className="summary-item">
                    <p className="label-text">Check-out Date</p>
                    <p className="body-text">{draft.checkOutDate}</p>
                  </div>
                </div>

                <div className="summary-item">
                  <p className="label-text">Number of Guests</p>
                  <p className="body-text">
                    {draft.jumlahTamu} Guest{Number(draft.jumlahTamu) > 1 ? 's' : ''} ·{' '}
                    {nights} night{nights > 1 ? 's' : ''}
                  </p>
                </div>
              </div>
            </div>

            <hr className="section-divider" />

            {/* Guest details */}
            <div className="booking-group">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <h2 className="heading-sub">Guest information</h2>
                <p className="body-text">
                  Review the details of the main guest for your stay.
                </p>
              </div>

              <div className="booking-group__fields">
                <div className="summary-item">
                  <p className="label-text">Full Name</p>
                  <p className="body-text">{draft.guestName}</p>
                </div>
                <div className="summary-item">
                  <p className="label-text">Email Address</p>
                  <p className="body-text">{draft.guestEmail}</p>
                </div>
                <div className="summary-item">
                  <p className="label-text">WhatsApp Number</p>
                  <p className="body-text">{draft.guestPhone}</p>
                </div>
                {draft.catatanKhusus && (
                  <div className="summary-item">
                    <p className="label-text">Special Requests</p>
                    <p className="body-text">{draft.catatanKhusus}</p>
                  </div>
                )}
              </div>
            </div>

            <hr className="section-divider section-divider--green" />

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="review-actions-row">
                <Link to="/book" className="btn btn--outline btn--full">
                  EDIT BOOKING
                </Link>
                <button
                  type="button"
                  className="btn btn--primary btn--full"
                  disabled={submitting}
                  onClick={handleSubmit}
                >
                  {submitting ? 'SUBMITTING...' : 'SUBMIT BOOKING REQUEST'}
                </button>
              </div>
              <p className="caption-text">
                Submitting creates a real reservation record in our database and
                generates your booking reference code.
              </p>
            </div>
          </div>

          {/* Sidebar */}
          <aside className="booking-sidebar">
            <VillaPreviewCard
              image={resolveMediaUrl(draft.serviceImage) || ASSETS.bookingVilla}
              title={draft.serviceName}
              description={
                draft.serviceDescription ||
                'A private villa made for unhurried days. Find space to relax, reconnect and enjoy a stay shaped around you.'
              }
            />

            <BookingSummaryCard
              items={[
                { label: 'Check-in Date', value: draft.checkInDate },
                { label: 'Check-out Date', value: draft.checkOutDate },
                {
                  label: 'Number of Guests',
                  value: `${draft.jumlahTamu} Guest${Number(draft.jumlahTamu) > 1 ? 's' : ''}`,
                },
                { label: 'Full Name', value: draft.guestName },
                { label: 'Email Address', value: draft.guestEmail },
                { label: 'WhatsApp Number', value: draft.guestPhone },
              ]}
              pricing={{
                rows: [
                  {
                    label: `Subtotal (${nights} night${nights > 1 ? 's' : ''})`,
                    amount: subtotal,
                  },
                  { label: 'Tax & service fee (10%)', amount: pajakDanBiaya },
                ],
                totalLabel: 'Total Price',
                totalAmount: totalHarga,
              }}
            />
          </aside>
        </div>
      </section>

      <hr className="section-divider section-divider--green" />
    </>
  );
}
