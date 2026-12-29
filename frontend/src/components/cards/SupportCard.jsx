import BaseCard from './BaseCard';

export default function SupportCard({
  icon,
  title,
  description,
  tone = 'sage',
  ctaLabel,
  ctaHref,
  ctaExternal = true,
  detailText,
  detailHref,
}) {
  return (
    <BaseCard
      variant={tone}
      padding="lg"
      elevated
      className="support-card"
    >
      {icon && <img src={icon} alt="" width="24" height="24" />}
      <h3 className="heading-card">{title}</h3>
      <p className="body-text">{description}</p>

      {ctaLabel && ctaHref ? (
        <a
          href={ctaHref}
          target={ctaExternal ? '_blank' : undefined}
          rel={ctaExternal ? 'noopener noreferrer' : undefined}
          className="btn btn--primary btn--full"
        >
          {ctaLabel}
        </a>
      ) : detailText ? (
        <div className="support-card__detail">
          {detailHref ? <a href={detailHref}>{detailText}</a> : detailText}
        </div>
      ) : null}
    </BaseCard>
  );
}
