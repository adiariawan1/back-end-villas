import BaseCard from './BaseCard';
import { formatIDR } from '../../services/api';

export function VillaPreviewCard({ image, title, description, rateText }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <div className="villa-preview-media">
        <img src={image} alt={title} />
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2 className="heading-card">{title}</h2>
        <p className="body-text">{description}</p>
        {rateText && <p className="body-sm">{rateText}</p>}
      </div>
    </div>
  );
}

export default function BookingSummaryCard({
  title = 'Booking Summary',
  subtitle = 'Review your stay and guest details.',
  layout = 'sidebar', // 'sidebar' | 'wide'
  dividerTone = 'aqua', // 'aqua' | 'green'
  status,
  items = [],
  pricing = null,
}) {
  const isWide = layout === 'wide';

  return (
    <BaseCard
      variant="aqua"
      padding="lg"
      elevated
      className={`summary-card ${isWide ? 'summary-card--wide' : ''}`}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h3 className="heading-card">{title}</h3>
          {subtitle && !isWide && <p className="body-sm">{subtitle}</p>}
        </div>
        {status && (
          <span className={`status-badge status-badge--${status}`}>
            {status}
          </span>
        )}
      </div>

      <hr
        className={`section-divider ${
          dividerTone === 'green' ? 'section-divider--green' : ''
        }`}
      />

      {isWide ? (
        <div className="form-row-2">
          {items.map((item) => (
            <div key={item.label} className="summary-item">
              <p className="label-text">{item.label}</p>
              <p className="body-sm">
                {item.strong ? <strong>{item.value}</strong> : item.value}
              </p>
            </div>
          ))}
        </div>
      ) : (
        <div className="summary-list">
          {items.map((item) => (
            <div key={item.label} className="summary-item">
              <p className="label-text">{item.label}</p>
              <p className="body-sm">
                {item.strong ? <strong>{item.value}</strong> : item.value}
              </p>
            </div>
          ))}
        </div>
      )}

      {pricing && (
        <>
          <hr className="section-divider" />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {pricing.rows.map((row) => (
              <div key={row.label} className="summary-price-row">
                <span>{row.label}</span>
                <span>{formatIDR(row.amount)}</span>
              </div>
            ))}
            <div className="summary-price-row summary-price-row--total">
              <span>{pricing.totalLabel || 'Total'}</span>
              <span>{formatIDR(pricing.totalAmount)}</span>
            </div>
          </div>
        </>
      )}
    </BaseCard>
  );
}
