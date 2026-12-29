import { Link } from 'react-router-dom';
import BaseCard from './BaseCard';
import { ASSETS } from '../../data/catalogFallback';

export default function ServiceCard({
  title,
  image,
  imageAlt,
  rating,
  category,
  priceText,
  metaNote,
  description,
  actionLabel = 'View Details',
  actionTo,
  actionState,
  onAction,
  tone = 'sage',
  headingLevel = 'h2',
}) {
  const Heading = headingLevel;

  return (
    <BaseCard variant={tone} padding="none" elevated interactive>
      <div className="surface-card__media">
        {image ? (
          <img
            src={image}
            alt={imageAlt || title}
            className="surface-card__photo"
          />
        ) : (
          <img src={ASSETS.iconPlaceholder} alt="" width="32" height="32" />
        )}
      </div>

      <div className="surface-card__body">
        <div className="surface-card__identity">
          <Heading className="heading-card">{title}</Heading>
          {rating && <p className="surface-card__meta">{rating}</p>}
          {category && <p className="surface-card__meta">{category}</p>}
          {priceText && <p className="surface-card__price">{priceText}</p>}
        </div>

        {description && <p className="surface-card__desc">{description}</p>}
        {metaNote && <p className="caption-text">{metaNote}</p>}

        {actionTo ? (
          <Link to={actionTo} state={actionState} className="btn btn--outline">
            {actionLabel}
          </Link>
        ) : onAction ? (
          <button type="button" className="btn btn--outline" onClick={onAction}>
            {actionLabel}
          </button>
        ) : null}
      </div>
    </BaseCard>
  );
}
