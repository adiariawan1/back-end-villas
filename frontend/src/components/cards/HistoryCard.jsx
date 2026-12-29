import BaseCard from './BaseCard';
import { formatDateOnly, formatIDR } from '../../services/api';

export function BookingHistoryCard({
  booking,
  busy = false,
  onPay,
  onCancel,
}) {
  const canAct =
    booking.status_pesanan === 'pending' ||
    booking.status_pesanan === 'confirmed';
  const canPay = canAct && Number(booking.total_harga) > 0;

  return (
    <BaseCard
      variant="white"
      padding="md"
      elevated={false}
      className="booking-history-item"
    >
      <div className="booking-history-item__top">
        <div>
          <p className="label-text" style={{ fontSize: 16 }}>
            {booking.nama_service || `Service #${booking.service_id}`}
          </p>
          <p className="caption-text">Booking code: {booking.kode_booking}</p>
        </div>
        <span
          className={`status-badge status-badge--${booking.status_pesanan || 'pending'}`}
        >
          {booking.status_pesanan}
        </span>
      </div>

      <div className="booking-history-item__meta">
        <div>
          <p className="caption-text">Dates</p>
          <p className="body-sm">
            {formatDateOnly(booking.check_in_date)} →{' '}
            {formatDateOnly(booking.check_out_date)}
          </p>
        </div>
        <div>
          <p className="caption-text">Guests</p>
          <p className="body-sm">{booking.jumlah_tamu} guest(s)</p>
        </div>
        <div>
          <p className="caption-text">Total</p>
          <p className="body-sm">
            <strong>{formatIDR(booking.total_harga)}</strong>
          </p>
        </div>
      </div>

      {canAct && ((canPay && onPay) || onCancel) && (
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {canPay && onPay && (
            <button
              type="button"
              className="btn btn--primary btn--sm"
              disabled={busy}
              onClick={() => onPay(booking)}
            >
              {busy ? 'Processing...' : 'Pay Now'}
            </button>
          )}
          {onCancel && (
            <button
              type="button"
              className="btn btn--outline btn--sm"
              disabled={busy}
              onClick={() => onCancel(booking)}
            >
              Cancel Booking
            </button>
          )}
        </div>
      )}
    </BaseCard>
  );
}

export function PaymentHistoryCard({ payment }) {
  return (
    <BaseCard
      variant="white"
      padding="md"
      elevated={false}
      className="booking-history-item"
    >
      <div className="booking-history-item__top">
        <div>
          <p className="label-text">
            {payment.kode_booking || `Pesanan #${payment.pesanan_id}`} ·{' '}
            {payment.metode_pembayaran}
          </p>
          <p className="caption-text">
            Ref: {payment.gateway_reference_id || '-'}
          </p>
        </div>
        <span
          className={`status-badge status-badge--${payment.status_pembayaran || 'pending'}`}
        >
          {payment.status_pembayaran}
        </span>
      </div>
      <div className="summary-price-row">
        <span>Amount Paid ({payment.mata_uang || 'IDR'})</span>
        <strong>{formatIDR(payment.jumlah_bayar)}</strong>
      </div>
    </BaseCard>
  );
}
