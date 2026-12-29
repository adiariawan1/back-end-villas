import { BaseCard } from '../cards';
import { formatIDR } from '../../services/api';

export default function AdminStatsGrid({
  services = [],
  users = [],
  bookings = [],
  payments = [],
  onSelectTab,
}) {
  const safeServices = Array.isArray(services) ? services : [];
  const safeUsers = Array.isArray(users) ? users : [];
  const safeBookings = Array.isArray(bookings) ? bookings : [];
  const safePayments = Array.isArray(payments) ? payments : [];

  const countByCat = (regex) =>
    safeServices.filter((s) => regex.test(String(s?.kategori || ''))).length;

  const villaCount = countByCat(/villa/i);
  const restCount = countByCat(/restaur|restoran|dining|cafe|food/i);
  const spaCount = countByCat(/spa|wellness|massage/i);
  const rentalCount = countByCat(/rental|vehicle|scooter|motorbike|transport/i);

  const pendingBookings = safeBookings.filter(
    (b) => b?.status_pesanan === 'pending',
  ).length;
  const paidBookings = safeBookings.filter(
    (b) => b?.status_pesanan === 'paid',
  ).length;

  const totalRevenue = safePayments
    .filter((p) => p?.status_pembayaran === 'paid')
    .reduce((sum, p) => {
      const amount = Number(p?.jumlah_bayar);
      return Number.isFinite(amount) ? sum + amount : sum;
    }, 0);

  const adminUsersCount = safeUsers.filter(
    (u) => String(u?.role || '').toLowerCase() === 'admin',
  ).length;
  const nonAdminUsersCount = safeUsers.length - adminUsersCount;

  const stats = [
    {
      label: 'Total Services',
      value: String(safeServices.length),
      sub: `Villa ${villaCount} · Resto ${restCount} · Spa ${spaCount} · Rental ${rentalCount}`,
      tone: 'sage',
      tab: 'services',
    },
    {
      label: 'Total Bookings',
      value: String(safeBookings.length),
      sub: `${pendingBookings} pending · ${paidBookings} paid`,
      tone: 'aqua',
      tab: 'bookings',
    },
    {
      label: 'Paid Revenue',
      value: formatIDR(totalRevenue),
      sub: `${safePayments.length} payment record(s)`,
      tone: 'sage',
      tab: 'payments',
    },
    {
      label: 'Registered Users',
      value: String(safeUsers.length),
      sub: `${adminUsersCount} admin · ${nonAdminUsersCount} guest/staff`,
      tone: 'aqua',
      tab: 'users',
    },
  ];

  return (
    <div className="admin-stats-grid">
      {stats.map((item) => (
        <BaseCard
          key={item.label}
          variant={item.tone}
          padding="lg"
          elevated
          interactive
          className="admin-stat-card"
          onClick={() => onSelectTab?.(item.tab)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onSelectTab?.(item.tab);
            }
          }}
        >
          <p className="label-text">{item.label}</p>
          <p className="admin-stat-card__value">{item.value}</p>
          <p className="caption-text">{item.sub}</p>
        </BaseCard>
      ))}
    </div>
  );
}
