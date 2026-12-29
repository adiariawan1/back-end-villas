import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ASSETS, CATEGORY_CONFIG } from '../data/catalogFallback';
import { ServiceCard } from '../components/cards';
import { api } from '../services/api';

const HOME_SERVICES = [
  {
    key: 'restaurant',
    title: 'Restaurant',
    description:
      'Enjoy relaxed dining and fresh flavors, from a leisurely breakfast to dinner together.',
    image: ASSETS.restaurantPrimary,
    to: '/restaurants',
    tone: 'sage',
  },
  {
    key: 'spa',
    title: 'Spa',
    description:
      'Make time to unwind with soothing treatments and moments of quiet restoration.',
    image: ASSETS.spaSecondary,
    to: '/spa',
    tone: 'aqua',
  },
  {
    key: 'rental',
    title: 'Rental',
    description:
      'Explore at your own pace with convenient rental options for your time away.',
    image: ASSETS.rentalPrimary,
    to: '/rental',
    tone: 'sage',
  },
];

export default function HomePage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [counts, setCounts] = useState(null);
  const [deniedNotice, setDeniedNotice] = useState(
    Boolean(location.state?.adminDenied),
  );

  useEffect(() => {
    if (location.state?.adminDenied) {
      setDeniedNotice(true);
      navigate('/', { replace: true, state: {} });
    }
  }, [location.state, navigate]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    api
      .getServices({ is_active: true }, { signal: controller.signal })
      .then((res) => {
        if (!active) return;
        const rows = res?.data || [];
        if (rows.length === 0) return;
        setCounts({
          restaurant: rows.filter((s) =>
            CATEGORY_CONFIG.restaurant.matchCategory(s.kategori),
          ).length,
          spa: rows.filter((s) => CATEGORY_CONFIG.spa.matchCategory(s.kategori)).length,
          rental: rows.filter((s) =>
            CATEGORY_CONFIG.rental.matchCategory(s.kategori),
          ).length,
        });
      })
      .catch(() => {
        // Silently keep clean Figma defaults when backend is offline or empty
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  function scrollToServices() {
    const el = document.getElementById('our-services');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  }

  return (
    <>
      {deniedNotice && (
        <section className="section-band section-band--green" style={{ paddingTop: 16, paddingBottom: 16 }}>
          <div className="container">
            <div className="status-banner status-banner--error" role="alert">
              <span>
                Akses ditolak: halaman admin hanya dapat diakses oleh akun khusus admin.
                Anda diarahkan sebagai pengguna biasa.
              </span>
              <button
                type="button"
                className="text-link-btn"
                style={{ color: 'var(--danger-text)' }}
                onClick={() => setDeniedNotice(false)}
              >
                Tutup
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Hero */}
      <section className="hero">
        <div className="hero__media" aria-hidden="true">
          <img
            src={ASSETS.heroVilla}
            alt=""
            className="hero__img"
          />
          <div className="hero__scrim" />
        </div>
        <div className="container">
          <div className="hero__content">
            <div className="hero__heading">
              <h1 className="hero__title">WELCOME TO MARSALANE.</h1>
              <p className="hero__sub">BY BUKIT VISTA.</p>
            </div>
            <p className="hero__copy">
              Settle into your own private retreat. Discover thoughtful dining, restful
              spa experiences and easy ways to explore during your stay.
            </p>
            <div className="hero__actions">
              <button
                type="button"
                className="btn btn--outline"
                onClick={scrollToServices}
              >
                Explore Services
              </button>
              <Link to="/book" className="btn btn--primary">
                Book Your Stay
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* About Villa */}
      <section className="section-band section-band--blue50 about-section">
        <div className="container">
          <div className="about-grid">
            <div className="about-media">
              <img
                src={ASSETS.aboutVilla}
                alt="MARSALANE BY BUKIT VISTA exterior view"
              />
            </div>
            <div className="about-copy">
              <h2 className="heading-section">About Villa</h2>
              <p className="body-text">
                Welcome to MARSALANE BY BUKIT VISTA, a private villa made for unhurried
                days. Find space to relax, reconnect and enjoy a stay shaped around you.
              </p>
              <p className="body-text">
                From a quiet morning to a shared evening meal, explore the services that
                make your time here feel effortless.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Our Services */}
      <section
        id="our-services"
        className="section-band section-band--green services-section"
      >
        <div className="container">
          <div className="section-intro">
            <h2 className="heading-section">Our Services</h2>
            <p className="body-text">
              A little more ease, a little more enjoyment. Make your stay your own.
            </p>
          </div>

          <div className="cards-grid-3">
            {HOME_SERVICES.map((svc) => {
              const liveCount = counts?.[svc.key];
              return (
                <ServiceCard
                  key={svc.key}
                  title={svc.title}
                  image={svc.image}
                  imageAlt={`${svc.title} service`}
                  description={svc.description}
                  metaNote={
                    typeof liveCount === 'number' && liveCount > 0
                      ? `${liveCount} partner${liveCount > 1 ? 's' : ''} tersedia di database`
                      : undefined
                  }
                  actionLabel="Explore"
                  actionTo={svc.to}
                  tone={svc.tone}
                  headingLevel="h3"
                />
              );
            })}
          </div>
        </div>
      </section>

      {/* Booking CTA */}
      <section className="section-band section-band--blue100 booking-cta">
        <div className="container">
          <div className="booking-cta__inner">
            <div className="booking-cta__copy">
              <h2 className="heading-section">NEED TO BOOK YOUR VILLA?</h2>
              <p className="body-text">
                Plan your escape to MARSALANE. Check availability and reserve your stay
                with our booking agent.
              </p>
            </div>
            <div className="booking-cta__action">
              <Link to="/book" className="btn btn--primary">
                <span>Book Now</span>
                <span aria-hidden="true" style={{ fontSize: 19, lineHeight: 1 }}>
                  ↗
                </span>
              </Link>
              <p className="caption-text">
                MARSALANE BY BUKIT VISTA · Direct reservation
              </p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
