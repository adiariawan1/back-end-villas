import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import BrandWordmark from './BrandWordmark';
import { ASSETS } from '../data/catalogFallback';
import { useAuth } from '../context/AuthContext';

export default function Header() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user, isAuthenticated, logout } = useAuth();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const headerRef = useRef(null);
  const menuRef = useRef(null);

  useEffect(() => {
    setDropdownOpen(false);
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!dropdownOpen && !mobileOpen) return undefined;
    function handleOutside(e) {
      if (dropdownOpen && menuRef.current && !menuRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
      if (mobileOpen && headerRef.current && !headerRef.current.contains(e.target)) {
        setMobileOpen(false);
      }
    }
    function handleEsc(e) {
      if (e.key === 'Escape') {
        setDropdownOpen(false);
        setMobileOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [dropdownOpen, mobileOpen]);

  const isHome = pathname === '/';
  const isRestaurant = pathname === '/restaurants' || pathname.startsWith('/restaurants/');
  const isSpa = pathname === '/spa' || pathname.startsWith('/spa/');
  const isRental = pathname === '/rental' || pathname.startsWith('/rental/');
  const isBooking = pathname === '/book' || pathname.startsWith('/book/');

  function handleLogout() {
    logout();
    setDropdownOpen(false);
    setMobileOpen(false);
    navigate('/');
  }

  return (
    <header className="site-header" ref={headerRef}>
      <div className="container site-header__inner">
        <BrandWordmark />

        <nav className="site-nav" aria-label="Primary navigation">
          <Link
            to="/"
            className={`site-nav__link ${isHome ? 'site-nav__link--active' : ''}`}
          >
            Home
          </Link>
          <Link
            to="/restaurants"
            className={`site-nav__link ${isRestaurant ? 'site-nav__link--active' : ''}`}
          >
            Restaurant
          </Link>
          <Link
            to="/spa"
            className={`site-nav__link ${isSpa ? 'site-nav__link--active' : ''}`}
          >
            Spa
          </Link>
          <Link
            to="/rental"
            className={`site-nav__link ${isRental ? 'site-nav__link--active' : ''}`}
          >
            Rental
          </Link>
          <Link
            to="/book"
            className={`btn btn--primary ${isBooking ? 'btn--active-book' : ''}`}
          >
            Book Villa
          </Link>

          <div className="account-menu-wrap" ref={menuRef}>
            <button
              type="button"
              className={`account-icon-btn ${isAuthenticated ? 'account-icon-btn--auth' : ''}`}
              aria-label={isAuthenticated ? 'Account menu (signed in)' : 'Account menu'}
              aria-expanded={dropdownOpen}
              onClick={() => setDropdownOpen((v) => !v)}
            >
              <img src={ASSETS.iconUser} alt="" width="24" height="24" />
            </button>

            {dropdownOpen && (
              <div className="account-dropdown" role="menu">
                {isAuthenticated ? (
                  <>
                    <p className="account-dropdown__eyebrow">YOUR ACCOUNT</p>
                    <p className="account-dropdown__user">
                      <strong>{user.full_name || 'Guest'}</strong>
                      <br />
                      {user.email}
                    </p>
                    <Link
                      to="/account"
                      className="btn btn--primary btn--full"
                      role="menuitem"
                    >
                      My Account
                    </Link>
                    <button
                      type="button"
                      className="btn btn--outline btn--full"
                      role="menuitem"
                      onClick={handleLogout}
                    >
                      Logout
                    </button>
                  </>
                ) : (
                  <>
                    <p className="account-dropdown__eyebrow">YOUR STAY</p>
                    <Link
                      to="/login"
                      className="btn btn--primary btn--full"
                      role="menuitem"
                    >
                      Login
                    </Link>
                    <Link
                      to="/register"
                      className="btn btn--outline btn--full"
                      role="menuitem"
                    >
                      Register
                    </Link>
                  </>
                )}
              </div>
            )}
          </div>
        </nav>

        <button
          type="button"
          className="mobile-menu-toggle"
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen((v) => !v)}
        >
          {mobileOpen ? (
            <span aria-hidden="true" style={{ fontSize: 22, lineHeight: 1 }}>
              ×
            </span>
          ) : (
            <svg width="20" height="16" viewBox="0 0 20 16" fill="none" aria-hidden="true">
              <path
                d="M1 1.5H19M1 8H19M1 14.5H19"
                stroke="#1E6091"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
          )}
        </button>
      </div>

      <div className={`mobile-drawer ${mobileOpen ? 'mobile-drawer--open' : ''}`}>
        <div className="mobile-drawer__links">
          <Link
            to="/"
            className={`mobile-drawer__link ${isHome ? 'mobile-drawer__link--active' : ''}`}
          >
            Home
          </Link>
          <Link
            to="/restaurants"
            className={`mobile-drawer__link ${isRestaurant ? 'mobile-drawer__link--active' : ''}`}
          >
            Restaurant
          </Link>
          <Link
            to="/spa"
            className={`mobile-drawer__link ${isSpa ? 'mobile-drawer__link--active' : ''}`}
          >
            Spa
          </Link>
          <Link
            to="/rental"
            className={`mobile-drawer__link ${isRental ? 'mobile-drawer__link--active' : ''}`}
          >
            Rental
          </Link>
          <Link
            to="/contact"
            className={`mobile-drawer__link ${pathname === '/contact' ? 'mobile-drawer__link--active' : ''}`}
          >
            Contact / Assistance
          </Link>
        </div>

        <div className="mobile-drawer__actions">
          <Link to="/book" className="btn btn--primary btn--full">
            Book Villa
          </Link>
          {isAuthenticated ? (
            <>
              <Link to="/account" className="btn btn--outline btn--full">
                My Account ({user.full_name || user.email || 'Guest'})
              </Link>
              <button
                type="button"
                className="btn btn--outline btn--full"
                onClick={handleLogout}
              >
                Logout
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className="btn btn--outline btn--full">
                Login
              </Link>
              <Link to="/register" className="btn btn--outline btn--full">
                Register
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
