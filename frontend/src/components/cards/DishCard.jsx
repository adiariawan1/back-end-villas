import BaseCard from './BaseCard';
import { formatIDR } from '../../services/api';

export default function DishCard({
  dish,
  quantity = 0,
  onIncrement,
  onDecrement,
}) {
  return (
    <BaseCard
      variant="white"
      padding="sm"
      elevated={false}
      className="dish-card"
    >
      <div className="dish-card__info">
        <p className="label-text" style={{ fontSize: 15 }}>
          {dish.name}
        </p>
        <p className="body-sm">{dish.description}</p>
        <p className="label-text" style={{ fontSize: 15, marginTop: 'auto' }}>
          {formatIDR(dish.price)}
        </p>
      </div>

      <div className="dish-card__media">
        <img src={dish.image} alt={dish.name} className="dish-card__photo" />
        {quantity === 0 ? (
          <button
            type="button"
            className="btn btn--outline btn--sm btn--full"
            onClick={() => onIncrement(dish.id)}
          >
            Add +
          </button>
        ) : (
          <div className="qty-stepper" aria-label={`Quantity for ${dish.name}`}>
            <button
              type="button"
              aria-label={`Remove one ${dish.name}`}
              onClick={() => onDecrement(dish.id)}
            >
              −
            </button>
            <span>{quantity}</span>
            <button
              type="button"
              aria-label={`Add one more ${dish.name}`}
              onClick={() => onIncrement(dish.id)}
            >
              +
            </button>
          </div>
        )}
      </div>
    </BaseCard>
  );
}
