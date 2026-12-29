import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ASSETS } from '../data/catalogFallback';
import { BookingHistoryCard, PaymentHistoryCard } from '../components/cards';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';

function formatMemberSince(createdAt) {
  if (!createdAt) return 'Member · MARSALANE';
  const d = new Date(createdAt);
  if (Number.isNaN(d.getTime())) return 'Member · MARSALANE';
  return `Member since ${d.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  })}`;
}

export default function AccountPage() {
  const navigate = useNavigate();
  const { user, isAuthenticated, updateProfile, logout } = useAuth();

  const [editing, setEditing] = useState(false);
  const [fullName, setFullName] = useState(user?.full_name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState(user?.phone_number || '');
  const [saving, setSaving] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [profileSuccess, setProfileSuccess] = useState('');

  const [bookings, setBookings] = useState([]);
  const [payments, setPayments] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [actionBusyId, setActionBusyId] = useState(null);
  const [historyMessage, setHistoryMessage] = useState('');
  const [historyError, setHistoryError] = useState('');
  const activityReqIdRef = useRef(0);

  useEffect(() => {
    if (!user || editing) return;
    setFullName(user.full_name || '');
    setEmail(user.email || '');
    setPhone(user.phone_number || '');
  }, [user, editing]);

  const loadUserActivity = useCallback(async (userId, signal) => {
    const reqId = ++activityReqIdRef.current;
    setLoadingHistory(true);
    setHistoryError('');
    try {
      const [pesananRes, paymentsRes] = await Promise.all([
        api.getPesanan({ user_id: userId }, signal ? { signal } : undefined),
        api.getPayments({ user_id: userId }, signal ? { signal } : undefined),
      ]);
      if (reqId !== activityReqIdRef.current) return;
      setBookings(pesananRes?.data || []);
      setPayments(paymentsRes?.data || []);
    } catch (err) {
      if (err?.name === 'AbortError' || reqId !== activityReqIdRef.current) return;
      setHistoryError(err.message || 'Gagal memuat riwayat pesanan dan pembayaran.');
    } finally {
      if (reqId === activityReqIdRef.current) {
        setLoadingHistory(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!user?.id) {
      activityReqIdRef.current += 1;
      setBookings([]);
      setPayments([]);
      setHistoryMessage('');
      setHistoryError('');
      return undefined;
    }
    const controller = new AbortController();
    loadUserActivity(user.id, controller.signal);
    return () => {
      controller.abort();
    };
  }, [user?.id, loadUserActivity]);

  async function handleSaveProfile(e) {
    e.preventDefault();
    setProfileError('');
    setProfileSuccess('');

    const cleanName = fullName.trim();
    const cleanEmail = email.trim();
    const cleanPhone = phone.trim();

    if (!cleanName) {
      setProfileError('Full Name wajib diisi.');
      return;
    }
    if (cleanName.length > 255) {
      setProfileError('Full Name maksimal 255 karakter.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || cleanEmail.length > 255) {
      setProfileError('Format email tidak valid.');
      return;
    }
    if (
      cleanPhone &&
      (cleanPhone.length > 50 || cleanPhone.replace(/[^\d]/g, '').length < 8)
    ) {
      setProfileError('Nomor WhatsApp harus berisi minimal 8 digit angka yang valid.');
      return;
    }

    setSaving(true);
    try {
      await updateProfile({
        full_name: cleanName,
        email: cleanEmail,
        phone_number: cleanPhone,
      });
      setEditing(false);
      setProfileSuccess('Profil berhasil diperbarui di database.');
    } catch (err) {
      setProfileError(err.message || 'Gagal memperbarui profil.');
    } finally {
      setSaving(false);
    }
  }

  async function handleQuickPay(booking) {
    setHistoryMessage('');
    setHistoryError('');
    const amount = Number(booking.total_harga);
    if (!Number.isFinite(amount) || amount <= 0) {
      setHistoryError('Total harga pesanan tidak valid untuk pembayaran.');
      return;
    }
    setActionBusyId(booking.id);
    try {
      const refId = `PAY-${Date.now().toString(36).toUpperCase()}`;
      await api.createPayment({
        pesanan_id: booking.id,
        user_id: user.id,
        metode_pembayaran: 'Transfer Bank (BCA / Mandiri)',
        gateway_reference_id: refId,
        jumlah_bayar: amount,
        mata_uang: 'IDR',
        status_pembayaran: 'paid',
      });
      setHistoryMessage(
        `Pembayaran untuk ${booking.kode_booking} berhasil dicatat (${refId}).`,
      );
      await loadUserActivity(user.id);
    } catch (err) {
      setHistoryError(err.message || 'Gagal mencatat pembayaran.');
    } finally {
      setActionBusyId(null);
    }
  }

  async function handleCancelBooking(booking) {
    if (!window.confirm(`Batalkan pesanan ${booking.kode_booking}?`)) {
      return;
    }
    setHistoryMessage('');
    setHistoryError('');
    setActionBusyId(booking.id);
    try {
      await api.updatePesananStatus(booking.id, 'cancelled');
      setHistoryMessage(`Pesanan ${booking.kode_booking} berhasil dibatalkan.`);
      await loadUserActivity(user.id);
    } catch (err) {
      setHistoryError(err.message || 'Gagal membatalkan pesanan.');
    } finally {
      setActionBusyId(null);
    }
  }

  function handleLogout() {
    logout();
    navigate('/');
  }

  if (!isAuthenticated) {
    return (
      <section className="section-band section-band--green auth-section">
        <div className="container">
          <div className="auth-card auth-card--centered">
            <div className="profile-avatar">
              <img src={ASSETS.iconUser} alt="" width="24" height="24" />
            </div>
            <h1 className="heading-display">MY ACCOUNT</h1>
            <p className="body-text">
              Log in or create an account to view your profile details, reservations, and
              payment history.
            </p>
            <div className="confirmation-actions">
              <Link to="/login" className="btn btn--primary">
                Login
              </Link>
              <Link to="/register" className="btn btn--outline">
                Register
              </Link>
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="section-band section-band--green">
      <div className="container account-section">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <h1 className="heading-display">MY ACCOUNT</h1>
          <p className="body-text">Your details, ready for a more effortless stay.</p>
        </div>

        <div className="account-layout">
          {/* Customer identity card */}
          <aside className="profile-card">
            <div className="profile-avatar">
              <img src={ASSETS.iconUser} alt="" width="24" height="24" />
            </div>

            <h2 className="heading-sub" style={{ textAlign: 'center' }}>
              {user.full_name}
            </h2>
            <p className="body-sm" style={{ textAlign: 'center' }}>
              {user.email}
            </p>

            <div className="profile-card__info">
              <p className="label-text">
                {user.role ? `${user.role} account` : 'Customer account'} · Active
              </p>
              <hr className="section-divider" />
              <p className="label-text" style={{ marginTop: 6 }}>
                ACCOUNT INFORMATION
              </p>
              <p className="body-sm">
                {formatMemberSince(user.created_at)}
                <br />
                MARSALANE BY BUKIT VISTA
              </p>
            </div>

            <button
              type="button"
              className="btn btn--outline btn--full"
              onClick={handleLogout}
            >
              Logout
            </button>
          </aside>

          {/* Right column: Personal information + Bookings + Payments */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 32 }}>
            <div className="account-panel">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <h2 className="heading-sub">Personal information</h2>
                <p className="body-sm">Keep your customer details up to date.</p>
              </div>

              {profileError && (
                <div className="status-banner status-banner--error" role="alert">
                  {profileError}
                </div>
              )}
              {profileSuccess && (
                <div className="status-banner status-banner--success">
                  {profileSuccess}
                </div>
              )}

              {!editing ? (
                <>
                  <div className="account-detail-row">
                    <p className="label-text">Full Name</p>
                    <p className="body-text">{user.full_name}</p>
                  </div>
                  <div className="account-detail-row">
                    <p className="label-text">Email</p>
                    <p className="body-text">{user.email}</p>
                  </div>
                  <div className="account-detail-row">
                    <p className="label-text">WhatsApp Number</p>
                    <p className="body-text">{user.phone_number || 'Not provided'}</p>
                  </div>
                  <button
                    type="button"
                    className="btn btn--primary btn--full"
                    onClick={() => {
                      setProfileSuccess('');
                      setProfileError('');
                      setEditing(true);
                    }}
                  >
                    Edit Profile
                  </button>
                </>
              ) : (
                <form
                  onSubmit={handleSaveProfile}
                  noValidate
                  style={{ display: 'flex', flexDirection: 'column', gap: 20 }}
                >
                  <label className="form-field">
                    <span className="label-text">Full Name</span>
                    <span className="input-control">
                      <input
                        type="text"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        required
                      />
                    </span>
                  </label>

                  <label className="form-field">
                    <span className="label-text">Email</span>
                    <span className="input-control">
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                      />
                    </span>
                  </label>

                  <label className="form-field">
                    <span className="label-text">WhatsApp Number</span>
                    <span className="input-control">
                      <input
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+62 812 3456 7890"
                      />
                    </span>
                  </label>

                  <div className="review-actions-row">
                    <button
                      type="button"
                      className="btn btn--outline btn--full"
                      onClick={() => {
                        setEditing(false);
                        setFullName(user.full_name || '');
                        setEmail(user.email || '');
                        setPhone(user.phone_number || '');
                      }}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="btn btn--primary btn--full"
                      disabled={saving}
                    >
                      {saving ? 'Saving...' : 'Save Changes'}
                    </button>
                  </div>
                </form>
              )}

              <p className="caption-text">
                Your customer details stay synced for faster reservations at MARSALANE.
              </p>
            </div>

            {/* My Bookings */}
            <div className="account-panel">
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  flexWrap: 'wrap',
                }}
              >
                <div>
                  <h2 className="heading-sub">My Bookings</h2>
                  <p className="body-sm">
                    Your recent reservations at MARSALANE BY BUKIT VISTA.
                  </p>
                </div>
                <Link to="/book" className="btn btn--outline btn--sm">
                  New Booking
                </Link>
              </div>

              {historyError && (
                <div className="status-banner status-banner--error">{historyError}</div>
              )}
              {historyMessage && (
                <div className="status-banner status-banner--success">
                  {historyMessage}
                </div>
              )}

              {loadingHistory ? (
                <p className="body-sm">Memuat riwayat pesanan...</p>
              ) : bookings.length === 0 ? (
                <p className="body-sm">
                  Belum ada pesanan atas akun ini. Mulai reservasi di halaman Book Villa.
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  {bookings.map((b) => (
                    <BookingHistoryCard
                      key={b.id}
                      booking={b}
                      busy={actionBusyId === b.id}
                      onPay={handleQuickPay}
                      onCancel={handleCancelBooking}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Payment History */}
            <div className="account-panel">
              <div>
                <h2 className="heading-sub">Payment History</h2>
                <p className="body-sm">
                  Completed and pending payment records for your stays.
                </p>
              </div>

              {loadingHistory ? (
                <p className="body-sm">Memuat riwayat pembayaran...</p>
              ) : payments.length === 0 ? (
                <p className="body-sm">Belum ada riwayat pembayaran.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {payments.map((pay) => (
                    <PaymentHistoryCard key={pay.id} payment={pay} />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
