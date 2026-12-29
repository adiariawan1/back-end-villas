import { ASSETS, VILLA_CONTACT } from '../data/catalogFallback';
import { SupportCard } from '../components/cards';
import { buildWhatsAppUrl } from '../utils/whatsapp';

export default function ContactPage() {
  const waHref = buildWhatsAppUrl(
    `Hello, I am staying at ${VILLA_CONTACT.brand} and would like to ask for assistance.`,
    VILLA_CONTACT.phoneWa,
  );
  const mapsHref = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${VILLA_CONTACT.brand} ${VILLA_CONTACT.fullAddress}`,
  )}`;

  return (
    <>
      {/* Assistance introduction */}
      <section className="section-band section-band--green">
        <div className="container page-intro page-intro--compact">
          <h1 className="heading-display">NEED ASSISTANCE?</h1>
          <p className="body-text">
            We&apos;re here to help make your stay comfortable and memorable.
          </p>
        </div>
      </section>

      {/* Contact the villa team */}
      <section className="section-band section-band--blue50 services-section">
        <div className="container">
          <div className="section-intro">
            <h2 className="heading-section">Contact the villa team</h2>
            <p className="body-text">Choose the most convenient way to get in touch.</p>
          </div>

          <div className="cards-grid-3">
            <SupportCard
              icon={ASSETS.iconMessageCircle}
              title="WhatsApp Support"
              description="Message the villa team for help with your stay."
              tone="sage"
              ctaLabel="CHAT ON WHATSAPP"
              ctaHref={waHref}
            />

            <SupportCard
              icon={ASSETS.iconPhone}
              title="Phone Support"
              description="Speak with the villa team for assistance."
              tone="aqua"
              detailText={VILLA_CONTACT.phoneDisplay}
              detailHref={`tel:${VILLA_CONTACT.phoneDisplay}`}
            />

            <SupportCard
              icon={ASSETS.iconMail}
              title="Email Support"
              description="Send us your questions or stay requests."
              tone="sage"
              detailText={VILLA_CONTACT.email}
              detailHref={`mailto:${VILLA_CONTACT.email}`}
            />
          </div>
        </div>
      </section>

      {/* Villa Location */}
      <section className="section-band section-band--green services-section">
        <div className="container">
          <div className="section-intro">
            <h2 className="heading-section">Villa Location</h2>
          </div>

          <div className="location-card-grid">
            <div className="contact-location-copy">
              <h3 className="heading-card">{VILLA_CONTACT.brand}</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <p className="body-text">{VILLA_CONTACT.addressLine1}</p>
                <p className="body-text">{VILLA_CONTACT.addressLine2}</p>
              </div>
              <a
                href={mapsHref}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn--outline contact-directions-btn"
              >
                GET DIRECTIONS
              </a>
            </div>

            <div className="map-placeholder map-placeholder--tall">
              <img src={ASSETS.iconMapPin} alt="" width="28" height="32" />
              <p className="caption-text" style={{ letterSpacing: '0.5px' }}>
                GOOGLE MAPS PREVIEW
              </p>
              <p className="body-sm">{VILLA_CONTACT.fullAddress}</p>
            </div>
          </div>
        </div>
      </section>

      {/* Assistance during your stay */}
      <section className="section-band section-band--blue100">
        <div className="container stay-help-section">
          <h2 className="heading-section">Here to help during your stay</h2>
          <p className="body-text">
            Need help with the villa, a service, or a request during your stay? Contact
            our villa team by WhatsApp, phone, or email. We&apos;re here to help.
          </p>
          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn--primary"
          >
            <span>CONTACT VILLA TEAM</span>
            <span aria-hidden="true" style={{ fontSize: 19, lineHeight: 1 }}>
              ↗
            </span>
          </a>
        </div>
      </section>
    </>
  );
}
