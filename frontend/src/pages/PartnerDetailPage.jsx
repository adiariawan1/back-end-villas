import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import {
  ASSETS,
  CATEGORY_CONFIG,
  VILLA_CONTACT,
  extractSpecialtyParts,
  extractSubCategory,
} from '../data/catalogFallback';
import { api, formatIDR, resolveMediaUrl } from '../services/api';
import { useAuth } from '../context/AuthContext';
import {
  buildMenuWhatsAppMessage,
  buildWhatsAppUrl,
  extractWhatsAppFromService,
  getSelectedMenuItems,
} from '../utils/whatsapp';
import MenuModal from '../components/MenuModal';
import TrackOrderModal from '../components/TrackOrderModal';

export default function PartnerDetailPage({ categoryKey }) {
  const { id } = useParams();
  const location = useLocation();
  const { user } = useAuth();
  const config = CATEGORY_CONFIG[categoryKey];

  const stateItem =
    location.state?.item && String(location.state.item.id) === String(id)
      ? location.state.item
      : null;

  const [service, setService] = useState(stateItem);
  const [loading, setLoading] = useState(!stateItem);
  const [errorMsg, setErrorMsg] = useState('');
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);

  // Restaurant Menu + Track Order modal states (Figma 71:1487 / 73:1594 / 83:1592)
  const [menuOpen, setMenuOpen] = useState(false);
  const [trackOpen, setTrackOpen] = useState(false);
  const [savedCart, setSavedCart] = useState({});
  const [menuNote, setMenuNote] = useState('');
  const [cartNotice, setCartNotice] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setActivePhotoIndex(0);
    setErrorMsg('');
    setSavedCart({});
    setMenuNote('');
    setCartNotice('');
    setMenuOpen(false);
    setTrackOpen(false);

    setService(stateItem);
    setLoading(!stateItem);
    api
      .getServiceById(id, { signal: controller.signal })
      .then((res) => {
        if (!active) return;
        setService(res?.data || null);
      })
      .catch((err) => {
        if (!active || err?.name === 'AbortError') return;
        setService(null);
        setErrorMsg(err.message || 'Layanan tidak ditemukan.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [id, categoryKey, stateItem]);

  if (loading) {
    return (
      <section className="section-band section-band--blue50">
        <div className="container detail-overview">
          <p className="body-text">Memuat detail layanan...</p>
        </div>
      </section>
    );
  }

  if (!service) {
    return (
      <section className="section-band section-band--blue50">
        <div className="container detail-overview">
          <div className="summary-card">
            <h1 className="heading-section">Service Not Found</h1>
            <p className="body-text">
              {errorMsg || 'Layanan yang Anda cari tidak tersedia.'}
            </p>
            <div>
              <Link to={config.route} className="btn btn--primary">
                Back to {config.breadcrumbLabel}
              </Link>
            </div>
          </div>
        </div>
      </section>
    );
  }

  const rawPhotos = (service.fotos || [])
    .map((f) => resolveMediaUrl(f.url_foto))
    .filter(Boolean);
  const galleryPhotos =
    rawPhotos.length >= 4
      ? rawPhotos.slice(0, 4)
      : [
          ...rawPhotos,
          ...config.defaultPhotos.slice(rawPhotos.length, 4),
        ];

  const mainPhoto = galleryPhotos[activePhotoIndex] || galleryPhotos[0];
  const thumbPhotos = galleryPhotos.slice(0, 3);
  const subCategory = extractSubCategory(service, categoryKey);
  const specialtyParts = extractSpecialtyParts(service, categoryKey);
  const addressText = service.lokasi || VILLA_CONTACT.fullAddress;
  const waContact = extractWhatsAppFromService(service);
  const selectedMenuItems = getSelectedMenuItems(savedCart);
  const totalSelectedDishes = selectedMenuItems.reduce((s, item) => s + item.qty, 0);
  const prefilledWa =
    categoryKey === 'restaurant' && totalSelectedDishes > 0
      ? buildMenuWhatsAppMessage({
          restaurantName: service.nama_service,
          cart: savedCart,
          guestName: user?.full_name || '',
          note: menuNote,
        })
      : `Hello, I am staying at ${VILLA_CONTACT.brand} and would like to inquire about ${service.nama_service}. Referral: ${VILLA_CONTACT.brand}.`;
  const waHref = buildWhatsAppUrl(prefilledWa, waContact.digits);
  const mapsHref = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${service.nama_service} ${addressText}`,
  )}`;

  return (
    <>
      {/* Overview + Gallery */}
      <section className="section-band section-band--blue50">
        <div className="container detail-overview">
          <nav className="breadcrumb" aria-label="Breadcrumb">
            <Link to="/">Home</Link>
            <span aria-hidden="true">/</span>
            <Link to={config.route}>{config.breadcrumbLabel}</Link>
            <span aria-hidden="true">/</span>
            <span>{service.nama_service}</span>
          </nav>

          <div className="photo-gallery">
            <div className="photo-gallery__main">
              {mainPhoto ? (
                <img
                  src={mainPhoto}
                  alt={service.nama_service}
                  className="gallery-photo"
                />
              ) : (
                <img
                  src={ASSETS.iconPlaceholder}
                  alt=""
                  width="32"
                  height="32"
                />
              )}
            </div>

            <div className="photo-gallery__thumbs">
              {thumbPhotos.map((src, idx) => (
                <button
                  key={`${src}-${idx}`}
                  type="button"
                  className={`photo-gallery__thumb ${
                    activePhotoIndex === idx ? 'photo-gallery__thumb--active' : ''
                  }`}
                  aria-label={`View photo ${idx + 1} of ${service.nama_service}`}
                  onClick={() => setActivePhotoIndex(idx)}
                >
                  <img src={src} alt={`${service.nama_service} view ${idx + 1}`} />
                </button>
              ))}
            </div>
          </div>

          <div className="partner-identity">
            <h1 className="heading-display">{service.nama_service}</h1>
            <p className="body-sm">{service.rating || '☆ 4.8 / 5 · Partner MARSALANE'}</p>
            <p className="body-sm">Category: {subCategory}</p>
            <p className="body-sm">Location: {addressText}</p>
            {service.harga_dasar != null &&
              Number.isFinite(Number(service.harga_dasar)) && (
                <p className="body-sm">
                  <strong>Starting Rate:</strong> {formatIDR(service.harga_dasar)} · Max{' '}
                  {service.kapasitas_maks_tamu || 4} guests
                </p>
              )}

            <div className="partner-identity__actions">
              {service.is_active !== false && (
                <Link
                  to={`/book?serviceId=${service.id}`}
                  className="btn btn--primary"
                >
                  Reserve This Service
                </Link>
              )}
              {categoryKey === 'restaurant' && (
                <>
                  <button
                    type="button"
                    className="btn btn--outline"
                    onClick={() => setMenuOpen(true)}
                  >
                    {totalSelectedDishes > 0
                      ? `View Menu (${totalSelectedDishes} selected)`
                      : 'View Menu'}
                  </button>
                  <button
                    type="button"
                    className="btn btn--lime"
                    onClick={() => setTrackOpen(true)}
                  >
                    Track Order
                  </button>
                </>
              )}
            </div>

            {cartNotice && (
              <div className="status-banner status-banner--success">
                <span>{cartNotice}</span>
                <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
                  {totalSelectedDishes > 0 && (
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn--primary btn--sm"
                    >
                      Order Menu via WhatsApp ↗
                    </a>
                  )}
                  <button
                    type="button"
                    className="text-link-btn"
                    onClick={() => setTrackOpen(true)}
                  >
                    Track your order →
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Partner Information */}
      <section className="section-band section-band--blue50">
        <div className="container detail-info-section">
          <hr className="section-divider" />

          <div className="detail-info-grid">
            <div className="detail-block">
              <h2 className="heading-section">{config.detailAboutHeading}</h2>
              <p className="body-text">
                {service.deskripsi ||
                  `${service.nama_service} is a curated partner selected for guests staying at MARSALANE BY BUKIT VISTA.`}
              </p>
              <p className="body-text">
                Enjoy seamless coordination through our villa team in Pererenan. Mention{' '}
                <strong>MARSALANE BY BUKIT VISTA</strong> when reaching out or reserve
                directly through our booking page for priority guest assistance.
              </p>
            </div>

            <div className="detail-block">
              <h2 className="heading-section">{config.detailInfoHeading}</h2>
              {config.detailInfoLabels.map((label, idx) => (
                <div key={label} className="info-field">
                  <p className="label-text">{label}</p>
                  <p className="body-text">{specialtyParts[idx]}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Location and Contact */}
      <section className="section-band section-band--blue50 detail-enquiry">
        <div className="container">
          <div className="detail-enquiry-grid">
            <div className="detail-block">
              <h2 className="heading-section">Location</h2>
              <div className="info-field">
                <p className="label-text">Address</p>
                <p className="body-text">{addressText}</p>
              </div>
              <div className="map-placeholder">
                <img src={ASSETS.iconMapPin} alt="" width="28" height="32" />
                <p className="caption-text" style={{ letterSpacing: '0.5px' }}>
                  GOOGLE MAPS PREVIEW
                </p>
                <p className="body-sm">{addressText}</p>
              </div>
              <div className="detail-directions-wrap">
                <a
                  href={mapsHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn--outline"
                >
                  Get Directions
                </a>
              </div>
              <p className="body-sm">
                Opens Google Maps with directions from MARSALANE BY BUKIT VISTA.
              </p>
            </div>

            <div className="contact-box">
              <h2 className="heading-section">Contact</h2>
              <div className="info-field">
                <p className="label-text">Phone number</p>
                <p className="body-text">{waContact.display}</p>
              </div>
              <div className="info-field">
                <p className="label-text">Partner WhatsApp destination</p>
                <p className="body-text">
                  {waContact.isCustom
                    ? `${service.nama_service} · ${waContact.display}`
                    : `Villa Concierge · ${waContact.display}`}
                </p>
              </div>
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn--primary btn--full"
              >
                WhatsApp
              </a>
              <div className="handoff-box">
                <p className="body-sm" style={{ fontWeight: 500 }}>
                  Prefilled WhatsApp message
                </p>
                <p className="body-text" style={{ whiteSpace: 'pre-line' }}>
                  {prefilledWa}
                </p>
              </div>
              <p className="body-sm">
                Need extra help? Visit our{' '}
                <Link to="/contact" className="text-link-btn">
                  Contact &amp; Assistance
                </Link>{' '}
                page anytime during your stay.
              </p>
            </div>
          </div>
        </div>
      </section>

      {categoryKey === 'restaurant' && (
        <>
          <MenuModal
            isOpen={menuOpen}
            onClose={() => setMenuOpen(false)}
            restaurantName={service.nama_service}
            whatsappPhone={waContact.digits}
            whatsappDisplay={waContact.display}
            guestName={user?.full_name || ''}
            initialCart={savedCart}
            initialNote={menuNote}
            onSave={(nextCart, nextNote = '') => {
              setSavedCart(nextCart);
              setMenuNote(nextNote);
              setMenuOpen(false);
              const items = getSelectedMenuItems(nextCart);
              const count = items.reduce((s, item) => s + item.qty, 0);
              const sum = items.reduce((s, item) => s + item.lineTotal, 0);
              setCartNotice(
                count > 0
                  ? `${count} menu item(s) saved (${formatIDR(sum)}) for ${service.nama_service}.`
                  : 'Menu selection cleared.',
              );
            }}
          />
          <TrackOrderModal
            isOpen={trackOpen}
            onClose={() => setTrackOpen(false)}
            restaurantName={service.nama_service}
            whatsappPhone={waContact.digits}
            cart={savedCart}
          />
        </>
      )}
    </>
  );
}
