import BrandWordmark from './BrandWordmark';
import { VILLA_CONTACT } from '../data/catalogFallback';

export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="container site-footer__inner">
        <div className="site-footer__grid">
          <div>
            <BrandWordmark />
          </div>

          <div className="site-footer__col">
            <p className="label-text">Contact</p>
            <a href={`mailto:${VILLA_CONTACT.email}`}>{VILLA_CONTACT.email}</a>
            <a
              href={`https://api.whatsapp.com/send/?phone=${VILLA_CONTACT.phoneWa}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              {VILLA_CONTACT.phoneDisplay}
            </a>
          </div>

          <div className="site-footer__col">
            <p className="label-text">Location</p>
            <p className="body-sm">{VILLA_CONTACT.fullAddress}</p>
          </div>

          <div className="site-footer__col">
            <p className="label-text">Social links</p>
            <a
              href="https://www.instagram.com/bukitvista/"
              target="_blank"
              rel="noopener noreferrer"
            >
              Instagram ↗
            </a>
            <a
              href="https://www.facebook.com/bukitvista/"
              target="_blank"
              rel="noopener noreferrer"
            >
              Facebook ↗
            </a>
          </div>
        </div>

        <hr className="section-divider" />
        <p className="site-footer__signature">{VILLA_CONTACT.brand}</p>
      </div>
    </footer>
  );
}
