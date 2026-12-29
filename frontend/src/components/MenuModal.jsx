import { useEffect, useRef, useState } from 'react';
import { SAMPLE_MENU } from '../data/catalogFallback';
import { DishCard } from './cards';
import { formatIDR } from '../services/api';
import {
  buildMenuWhatsAppMessage,
  buildWhatsAppUrl,
  getSelectedMenuItems,
} from '../utils/whatsapp';

const TABS = ['Food', 'Drinks', 'Snacks'];

export default function MenuModal({
  isOpen,
  onClose,
  restaurantName,
  whatsappPhone,
  whatsappDisplay,
  guestName = '',
  initialCart = {},
  initialNote = '',
  onSave,
}) {
  const [activeTab, setActiveTab] = useState('Food');
  const [cart, setCart] = useState(initialCart);
  const [note, setNote] = useState(initialNote);
  const cardRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      setCart(initialCart);
      setNote(initialNote);
    }
  }, [isOpen, initialCart, initialNote]);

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

  const dishes = SAMPLE_MENU[activeTab] || [];
  const selectedItems = getSelectedMenuItems(cart);
  const totalItems = selectedItems.reduce((sum, item) => sum + item.qty, 0);
  const totalPrice = selectedItems.reduce((sum, item) => sum + item.lineTotal, 0);

  const waMessage = buildMenuWhatsAppMessage({
    restaurantName,
    cart,
    guestName,
    note,
  });
  const waUrl = buildWhatsAppUrl(waMessage, whatsappPhone);

  function updateQty(id, delta) {
    setCart((prev) => {
      const nextQty = Math.max(0, (prev[id] || 0) + delta);
      const next = { ...prev };
      if (nextQty === 0) delete next[id];
      else next[id] = nextQty;
      return next;
    });
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="menu-modal-title"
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
            <h2 id="menu-modal-title" className="heading-section">
              Menu
            </h2>
            <p className="body-sm">
              Choose your favorite dishes from {restaurantName || 'this restaurant'} and
              send your order directly via WhatsApp.
            </p>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            aria-label="Close menu"
            onClick={onClose}
          >
            ×
          </button>
        </div>

        <div className="modal-body">
          <div className="menu-tabs" role="tablist">
            {TABS.map((tab) => (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={activeTab === tab}
                className={`menu-tab ${activeTab === tab ? 'menu-tab--active' : ''}`}
                onClick={() => setActiveTab(tab)}
              >
                {tab}
              </button>
            ))}
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 12,
            }}
          >
            <p className="label-text" style={{ fontSize: 15 }}>
              {activeTab} selection
            </p>
            <p className="caption-text">
              Sample menu · {dishes.length} dishes
            </p>
          </div>

          <div className="menu-grid">
            {dishes.map((dish) => (
              <DishCard
                key={dish.id}
                dish={dish}
                quantity={cart[dish.id] || 0}
                onIncrement={(id) => updateQty(id, 1)}
                onDecrement={(id) => updateQty(id, -1)}
              />
            ))}
          </div>

          {totalItems > 0 && (
            <div className="handoff-box" style={{ marginTop: 4 }}>
              <label className="form-field" style={{ gap: 8 }}>
                <span className="label-text">
                  Catatan pesanan untuk WhatsApp (opsional)
                </span>
                <span className="input-control" style={{ height: 44 }}>
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Contoh: Antar ke Villa Marsalane jam 19:00, tidak pedas"
                  />
                </span>
              </label>
              <p className="caption-text" style={{ whiteSpace: 'pre-line' }}>
                <strong>Preview pesan WA:</strong>
                {'\n'}
                {waMessage}
              </p>
            </div>
          )}
        </div>

        <div className="modal-footer">
          <div>
            <p className="label-text" style={{ fontSize: 15 }}>
              {totalItems > 0 ? 'Ready to order via WhatsApp' : 'Choose your dishes'}
            </p>
            <p className="body-sm">
              {totalItems > 0
                ? `${totalItems} item(s) selected · Subtotal ${formatIDR(totalPrice)}${
                    whatsappDisplay ? ` · WA ${whatsappDisplay}` : ''
                  }`
                : 'Select at least one item to send your menu order directly to WhatsApp.'}
            </p>
          </div>
          <div className="modal-footer__actions">
            <button
              type="button"
              className="btn btn--outline"
              onClick={() => onSave?.(cart, note)}
            >
              Save
            </button>
            {totalItems > 0 ? (
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn--primary"
                onClick={() => {
                  setTimeout(() => onSave?.(cart, note), 0);
                }}
              >
                <span>Order via WhatsApp</span>
                <span aria-hidden="true" style={{ fontSize: 18, lineHeight: 1 }}>
                  ↗
                </span>
              </a>
            ) : (
              <button
                type="button"
                className="btn btn--primary"
                disabled
              >
                Order via WhatsApp ↗
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
