import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BaseCard } from '../components/cards';
import { useAuth } from '../context/AuthContext';
import AdminStatsGrid from '../components/admin/AdminStatsGrid';
import AdminServicesPanel from '../components/admin/AdminServicesPanel';
import AdminBookingsPanel from '../components/admin/AdminBookingsPanel';
import AdminPaymentsPanel from '../components/admin/AdminPaymentsPanel';
import AdminUsersPanel from '../components/admin/AdminUsersPanel';
import { api, formatDateOnly, formatIDR } from '../services/api';

const ADMIN_TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'services', label: 'Services & Photos' },
  { id: 'bookings', label: 'Bookings' },
  { id: 'payments', label: 'Payments' },
  { id: 'users', label: 'Users' },
];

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

export default function AdminDashboardPage() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const [activeTab, setActiveTab] = useState('overview');
  const [services, setServices] = useState([]);
  const [users, setUsers] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [payments, setPayments] = useState([]);
  const [dbHealthy, setDbHealthy] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [pendingCreateCategory, setPendingCreateCategory] = useState(null);
  const [pendingPaymentBooking, setPendingPaymentBooking] = useState(null);

  const mountedRef = useRef(true);
  const loadSeqRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const loadAll = useCallback(async () => {
    const seq = ++loadSeqRef.current;
    setLoading(true);
    setLoadError('');

    const [healthRes, servicesRes, usersRes, bookingsRes, paymentsRes] =
      await Promise.allSettled([
        api.getHealth(),
        api.getServices(),
        api.getUsers(),
        api.getPesanan(),
        api.getPayments(),
      ]);

    if (!mountedRef.current || seq !== loadSeqRef.current) return;

    const healthy =
      healthRes.status === 'fulfilled' && Boolean(healthRes.value?.success);
    setDbHealthy(healthy);

    const failedParts = [];

    if (servicesRes.status === 'fulfilled') {
      setServices(Array.isArray(servicesRes.value?.data) ? servicesRes.value.data : []);
    } else {
      failedParts.push(`services (${servicesRes.reason?.message || 'error'})`);
    }

    if (usersRes.status === 'fulfilled') {
      setUsers(Array.isArray(usersRes.value?.data) ? usersRes.value.data : []);
    } else {
      failedParts.push(`users (${usersRes.reason?.message || 'error'})`);
    }

    if (bookingsRes.status === 'fulfilled') {
      setBookings(Array.isArray(bookingsRes.value?.data) ? bookingsRes.value.data : []);
    } else {
      failedParts.push(`bookings (${bookingsRes.reason?.message || 'error'})`);
    }

    if (paymentsRes.status === 'fulfilled') {
      setPayments(Array.isArray(paymentsRes.value?.data) ? paymentsRes.value.data : []);
    } else {
      failedParts.push(`payments (${paymentsRes.reason?.message || 'error'})`);
    }

    if (failedParts.length === 4 && !healthy) {
      setLoadError(
        servicesRes.reason?.message ||
          'Gagal memuat data dashboard dari backend. Pastikan server API berjalan.',
      );
    } else if (failedParts.length > 0) {
      setLoadError(`Sebagian data dashboard gagal dimuat: ${failedParts.join('; ')}`);
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const clearInitialCreate = useCallback(() => {
    setPendingCreateCategory(null);
  }, []);

  const clearPreselectedBooking = useCallback(() => {
    setPendingPaymentBooking(null);
  }, []);

  function jumpToCreateService(category) {
    setPendingCreateCategory(category);
    setActiveTab('services');
  }

  function jumpToPaymentForBooking(booking) {
    setPendingPaymentBooking(booking);
    setActiveTab('payments');
  }

  const tabCount = {
    services: services.length,
    bookings: bookings.length,
    payments: payments.length,
    users: users.length,
  };

  return (
    <>
      {/* Admin Header Band */}
      <section className="section-band section-band--green">
        <div className="container admin-hero">
          <div className="admin-panel-header">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <nav className="breadcrumb" aria-label="Breadcrumb">
                <Link to="/">Home</Link>
                <span aria-hidden="true">/</span>
                <span>Admin Dashboard</span>
              </nav>
              <h1 className="heading-display">ADMIN DASHBOARD</h1>
              <p className="body-text">
                Kontrol penuh katalog Villa, Restaurant, Spa, Rental, upload foto,
                reservasi, pembayaran, dan pengguna MARSALANE BY BUKIT VISTA.
              </p>
            </div>

            <div className="admin-hero__status">
              <span
                className={`status-badge ${
                  dbHealthy === true
                    ? 'status-badge--paid'
                    : dbHealthy === false
                      ? 'status-badge--cancelled'
                      : 'status-badge--pending'
                }`}
              >
                {dbHealthy === true
                  ? 'Database Connected'
                  : dbHealthy === false
                    ? 'Backend Offline'
                    : 'Checking DB...'}
              </span>
              <button
                type="button"
                className="btn btn--outline btn--sm"
                disabled={loading}
                onClick={loadAll}
              >
                {loading ? 'Memuat...' : 'Refresh Data'}
              </button>
              <button
                type="button"
                className="btn btn--danger-outline btn--sm"
                onClick={() => {
                  logout();
                  navigate('/', { replace: true, state: {} });
                }}
              >
                Logout ({user?.email || 'Admin'})
              </button>
            </div>
          </div>

          <div className="admin-tabs" role="tablist" aria-label="Admin sections">
            {ADMIN_TABS.map((tab) => {
              const count = tabCount[tab.id];
              return (
                <button
                  key={tab.id}
                  id={`admin-tab-${tab.id}`}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab.id}
                  aria-controls={`admin-panel-${tab.id}`}
                  className={`btn btn--sm ${
                    activeTab === tab.id ? 'btn--primary' : 'btn--outline'
                  }`}
                  onClick={() => setActiveTab(tab.id)}
                >
                  {tab.label}
                  {typeof count === 'number' ? ` (${count})` : ''}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Main Admin Workspace Band */}
      <section className="section-band section-band--blue50">
        <div
          className="container admin-body"
          role="tabpanel"
          id={`admin-panel-${activeTab}`}
          aria-labelledby={`admin-tab-${activeTab}`}
        >
          {loadError && (
            <div className="status-banner status-banner--error" role="alert">
              {loadError}
            </div>
          )}

          {activeTab === 'overview' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 32 }}>
              <AdminStatsGrid
                services={services}
                users={users}
                bookings={bookings}
                payments={payments}
                onSelectTab={setActiveTab}
              />

              {/* Quick Upload Shortcuts */}
              <BaseCard variant="aqua" padding="lg" elevated className="admin-form-card">
                <div className="admin-panel-header">
                  <div>
                    <h2 className="heading-sub">Quick Upload Catalog</h2>
                    <p className="body-sm">
                      Tambahkan partner Restaurant, Spa, Rental, atau Villa baru lengkap
                      dengan upload foto langsung dari perangkat Anda.
                    </p>
                  </div>
                </div>
                <div className="admin-quick-grid">
                  <button
                    type="button"
                    className="btn btn--primary"
                    onClick={() => jumpToCreateService('restaurant')}
                  >
                    + Upload Restaurant
                  </button>
                  <button
                    type="button"
                    className="btn btn--lime"
                    onClick={() => jumpToCreateService('spa')}
                  >
                    + Upload Spa
                  </button>
                  <button
                    type="button"
                    className="btn btn--outline"
                    onClick={() => jumpToCreateService('rental')}
                  >
                    + Upload Rental
                  </button>
                  <button
                    type="button"
                    className="btn btn--outline"
                    onClick={() => jumpToCreateService('villa')}
                  >
                    + Upload Villa
                  </button>
                </div>
              </BaseCard>

              {/* Recent Activity 2-column */}
              <div className="form-row-2">
                <BaseCard variant="white" padding="lg" elevated={false} className="admin-form-card">
                  <div className="admin-panel-header">
                    <h3 className="heading-card">Pesanan Terbaru</h3>
                    <button
                      type="button"
                      className="text-link-btn"
                      onClick={() => setActiveTab('bookings')}
                    >
                      Kelola semua →
                    </button>
                  </div>
                  {bookings.length === 0 ? (
                    <p className="body-sm">Belum ada pesanan masuk.</p>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                      {bookings.slice(0, 5).map((b) => (
                        <div key={b.id} className="admin-mini-row">
                          <div>
                            <p className="label-text">
                              {b.kode_booking || `#${b.id}`} · {b.guest_name || '-'}
                            </p>
                            <p className="caption-text">
                              {b.nama_service ||
                                (b.service_id ? `Service #${b.service_id}` : 'Layanan')}{' '}
                              · {formatDateOnly(b.check_in_date)}
                            </p>
                          </div>
                          <div style={{ textAlign: 'right' }}>
                            <span
                              className={`status-badge ${getBookingBadgeClass(b.status_pesanan)}`}
                            >
                              {b.status_pesanan || 'pending'}
                            </span>
                            <p className="caption-text" style={{ marginTop: 4 }}>
                              {formatIDR(b.total_harga)}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </BaseCard>

                <BaseCard variant="white" padding="lg" elevated={false} className="admin-form-card">
                  <div className="admin-panel-header">
                    <h3 className="heading-card">Katalog Layanan</h3>
                    <button
                      type="button"
                      className="text-link-btn"
                      onClick={() => setActiveTab('services')}
                    >
                      Kelola semua →
                    </button>
                  </div>
                  {services.length === 0 ? (
                    <p className="body-sm">
                      Belum ada layanan di database. Upload Restaurant, Spa, Rental, atau
                      Villa melalui tombol di atas.
                    </p>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                      {services.slice(0, 5).map((s) => (
                        <div key={s.id} className="admin-mini-row">
                          <div>
                            <p className="label-text">{s.nama_service || `Service #${s.id}`}</p>
                            <p className="caption-text">
                              {s.kategori || '-'} ·{' '}
                              {Array.isArray(s.fotos) ? s.fotos.length : 0} foto
                            </p>
                          </div>
                          <div style={{ textAlign: 'right' }}>
                            <p className="label-text">{formatIDR(s.harga_dasar)}</p>
                            <p className="caption-text">
                              {s.is_active ? 'Active' : 'Inactive'}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </BaseCard>
              </div>
            </div>
          )}

          {activeTab === 'services' && (
            <AdminServicesPanel
              services={services}
              initialCategoryToCreate={pendingCreateCategory}
              onClearInitialCreate={clearInitialCreate}
              onRefresh={loadAll}
            />
          )}

          {activeTab === 'bookings' && (
            <AdminBookingsPanel
              bookings={bookings}
              services={services}
              users={users}
              onRefresh={loadAll}
              onOpenPaymentForBooking={jumpToPaymentForBooking}
            />
          )}

          {activeTab === 'payments' && (
            <AdminPaymentsPanel
              payments={payments}
              bookings={bookings}
              preselectedBooking={pendingPaymentBooking}
              onClearPreselectedBooking={clearPreselectedBooking}
              onRefresh={loadAll}
            />
          )}

          {activeTab === 'users' && (
            <AdminUsersPanel users={users} onRefresh={loadAll} />
          )}
        </div>
      </section>
    </>
  );
}
