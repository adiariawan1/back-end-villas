import { useEffect, useRef, useState } from 'react';
import { SAMPLE_MENU, VILLA_CONTACT } from '../data/catalogFallback';
import { api, formatIDR } from '../services/api';
import { buildWhatsAppUrl, getSelectedMenuItems } from '../utils/whatsapp';

const ORDER_STEPS = [
  {
    num: '01',
    title: 'Accepted by restaurant',
    subtitle: 'Order confirmed · 12:10',
  },
  {
    num: '02',
    title: 'Being prepared',
    subtitle: 'The restaurant is preparing your food.',
  },
  {
    num: '03',
    title: 'Out for delivery',
    subtitle: 'Waiting for your order to be ready.',
  },
  {
    num: '04',
    title: 'Delivered',
    subtitle: 'Your order will arrive at your location.',
  },
];

function mapBookingStatusToStep(status) {
  switch (status) {
    case 'pending':
      return 0;
    case 'confirmed':
    case 'paid':
      return 1;
    case 'checked_in':
      return 2;
    case 'completed':
      return 3;
    case 'cancelled':
      return -1;
    default:
      return 1;
  }
}

export default function TrackOrderModal({
  isOpen,
  onClose,
  restaurantName,
  whatsappPhone,
  cart = {},
}) {
  const [kodeInput, setKodeInput] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState('');
  const [bookingRecord, setBookingRecord] = useState(null);
  const cardRef = useRef(null);

  useEffect(() => {
    setKodeInput('');
    setLookupError('');
    setBookingRecord(null);
  }, [restaurantName]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const prevFocus = document.activeElement;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    cardRef.current?.focus();

    const handleEsc = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('keydown', handleEsc);
      document.body.style.overflow = prevOverflow;
      if (prevFocus instanceof HTMLElement) {
        prevFocus.focus();
      }
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const selectedItems = getSelectedMenuItems(cart);

  // Fall back to exact Figma sample items when cart is empty
  const displayItems =
    selectedItems.length > 0
      ? selectedItems
      : [
          { ...SAMPLE_MENU.Food[0], qty: 1 },
          { ...SAMPLE_MENU.Food[1], qty: 1 },
        ];

  const totalCount = displayItems.reduce((sum, item) => sum + item.qty, 0);
  const subtotal = displayItems.reduce((sum, item) => sum + item.qty * item.price, 0);
  const isCancelledBooking = bookingRecord?.status_pesanan === 'cancelled';
  const currentStep = bookingRecord
    ? mapBookingStatusToStep(bookingRecord.status_pesanan)
    : 1;

  async function handleLookup(e) {
    e.preventDefault();
    const kode = kodeInput.trim();
    if (!kode) return;
    setLookupLoading(true);
    setLookupError('');
    try {
      const res = await api.getPesananByKode(kode);
      setBookingRecord(res.data);
    } catch (err) {
      setBookingRecord(null);
      setLookupError(err.message || 'Kode booking tidak ditemukan.');
    } finally {
      setLookupLoading(false);
    }
  }

  const waHref = buildWhatsAppUrl(
    `Hello, I am staying at ${VILLA_CONTACT.brand} and have a question about my order at ${
      restaurantName || 'the restaurant'
    }${bookingRecord ? ` (Booking ${bookingRecord.kode_booking})` : ''}.`,
    whatsappPhone,
  );

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="track-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card" ref={cardRef} tabIndex={-1}>
        <div className="modal-sheet-handle" aria-hidden="true">
          <span />
        </div>
        <div className="modal-header">
          <div>
            <h2 id="track-modal-title" className="heading-section">
              Track your order
            </h2>
            <p className="body-sm">
              {bookingRecord
                ? `Booking ${bookingRecord.kode_booking} · Status: ${bookingRecord.status_pesanan}`
                : 'Order #MS-1024 · Sample order'}
            </p>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            aria-label="Close order tracking"
            onClick={onClose}
          >
            ×
          </button>
        </div>

        <div className="modal-body">
          <form onSubmit={handleLookup} className="track-lookup-form">
            <div className="input-control track-lookup-form__input">
              <input
                type="text"
                value={kodeInput}
                onChange={(e) => setKodeInput(e.target.value)}
                placeholder="Track live booking code (e.g. BK-20261229-XXXXXX)"
                aria-label="Booking code lookup"
              />
            </div>
            <button
              type="submit"
              className="btn btn--outline btn--sm track-lookup-form__btn"
              disabled={lookupLoading}
            >
              {lookupLoading ? 'Checking...' : 'Check Booking Code'}
            </button>
            {bookingRecord && (
              <button
                type="button"
                className="text-link-btn"
                onClick={() => {
                  setBookingRecord(null);
                  setKodeInput('');
                  setLookupError('');
                }}
              >
                Reset
              </button>
            )}
          </form>

          {lookupError && (
            <div className="status-banner status-banner--error">{lookupError}</div>
          )}

          <div className="track-grid">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div className="track-banner">
                <div>
                  <p
                    className="heading-card"
                    style={{ color: '#ffffff', marginBottom: 4 }}
                  >
                    {bookingRecord
                      ? `Booking ${bookingRecord.status_pesanan}`
                      : 'Being prepared'}
                  </p>
                  <p className="body-sm" style={{ color: '#ffffff' }}>
                    {bookingRecord
                      ? `${bookingRecord.nama_service || restaurantName} · ${bookingRecord.guest_name}`
                      : 'Preparation started · 12:14'}
                  </p>
                </div>
                <div>
                  <p className="caption-text" style={{ color: '#d6eef5' }}>
                    {bookingRecord ? 'Total amount' : 'Estimated arrival'}
                  </p>
                  <p className="heading-card" style={{ color: '#ffffff' }}>
                    {bookingRecord
                      ? formatIDR(bookingRecord.total_harga)
                      : '12:45–12:55'}
                  </p>
                </div>
              </div>

              <p className="label-text" style={{ fontSize: 15 }}>
                Your order progress
              </p>

              {isCancelledBooking && (
                <div className="status-banner status-banner--error" role="status">
                  Pesanan {bookingRecord.kode_booking} berstatus cancelled dan tidak lagi
                  diproses.
                </div>
              )}

              <div className="track-timeline">
                {ORDER_STEPS.map((step, idx) => {
                  const isDone = currentStep >= 0 && idx < currentStep;
                  const isCurrent = currentStep >= 0 && idx === currentStep;
                  const isLast = idx === ORDER_STEPS.length - 1;
                  return (
                    <div
                      key={step.num}
                      className={`track-step ${isCurrent ? 'track-step--current' : ''}`}
                    >
                      <div className="track-rail">
                        <div
                          className={`track-dot ${
                            isDone
                              ? 'track-dot--done'
                              : isCurrent
                                ? 'track-dot--current'
                                : ''
                          }`}
                        >
                          {isDone ? '✓' : step.num}
                        </div>
                        {!isLast && (
                          <div
                            className={`track-line ${isDone ? 'track-line--done' : ''}`}
                          />
                        )}
                      </div>
                      <div style={{ paddingTop: 4 }}>
                        <p className="label-text" style={{ fontSize: 15 }}>
                          {isCurrent ? `${step.title} · Current` : step.title}
                        </p>
                        <p className="body-sm">{step.subtitle}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <aside className="track-summary">
              <h3 className="heading-card">Your order</h3>
              <p className="caption-text">
                {totalCount} {totalCount === 1 ? 'dish' : 'dishes'} · Ordered at 12:10
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {displayItems.map((item) => (
                  <div key={item.id} className="track-dish">
                    <img src={item.image} alt={item.name} />
                    <div>
                      <p className="label-text">{item.name}</p>
                      <p className="body-sm">
                        {item.qty} × {formatIDR(item.price)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              <div className="summary-price-row summary-price-row--total">
                <span>Food subtotal</span>
                <span>{formatIDR(subtotal)}</span>
              </div>

              <div className="track-courier">
                <p className="label-text">Courier not assigned yet</p>
                <p className="body-sm">
                  Courier details appear when your order is ready for delivery.
                </p>
              </div>
            </aside>
          </div>
        </div>

        <div className="modal-footer">
          <div>
            <p className="label-text" style={{ fontSize: 15 }}>
              Have a question about your order?
            </p>
            <p className="body-sm">
              Contact the restaurant for more information.
            </p>
          </div>
          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn--primary modal-footer__cta"
          >
            Contact restaurant
          </a>
        </div>
      </div>
    </div>
  );
}
