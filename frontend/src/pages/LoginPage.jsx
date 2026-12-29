import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ASSETS } from '../data/catalogFallback';
import { useAuth } from '../context/AuthContext';

export default function LoginPage() {
  const navigate = useNavigate();
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [forgotNotice, setForgotNotice] = useState('');
  const [signedInUser, setSignedInUser] = useState(null);

  async function handleSubmit(e) {
    e.preventDefault();
    setErrorMsg('');
    setForgotNotice('');

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setErrorMsg('Masukkan alamat email yang valid.');
      return;
    }
    if (!password) {
      setErrorMsg('Password wajib diisi.');
      return;
    }

    setLoading(true);
    try {
      const result = await login({ email, password });
      if (result.isAdmin) {
        navigate('/admin', { replace: true });
        return;
      }
      setSignedInUser(result.user);
    } catch (err) {
      setErrorMsg(err.message || 'Gagal masuk ke akun.');
    } finally {
      setLoading(false);
    }
  }

  // Login Success view (matching Figma 107:1639)
  if (signedInUser) {
    return (
      <section className="section-band section-band--green auth-section">
        <div className="container">
          <div className="auth-card auth-card--centered">
            <img src={ASSETS.iconSuccess} alt="" width="64" height="64" />
            <h1 className="heading-display">WELCOME BACK!</h1>
            <p className="body-text">
              You have successfully logged in. Your MARSALANE account is ready for your
              stay.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <p className="heading-card">{signedInUser.full_name}</p>
              <p className="body-sm">
                Signed in · {signedInUser.role || 'Customer'} account ({signedInUser.email})
              </p>
            </div>
            <Link to="/" className="btn btn--primary btn--full">
              Continue to Home
            </Link>
            <Link to="/account" className="text-link-btn">
              Go to My Account
            </Link>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="section-band section-band--green auth-section">
      <div className="container">
        <div className="auth-grid">
          <div className="auth-promo">
            <p className="caption-text" style={{ color: 'var(--blue-700)' }}>
              MARSALANE BY BUKIT VISTA
            </p>
            <h1 className="heading-display">
              Your stay,
              <br />
              made effortless.
            </h1>
            <p className="body-text">
              Welcome back to your private retreat. Log in to manage your customer
              details and feel at home.
            </p>
            <div className="auth-promo__photo">
              <img src={ASSETS.heroVilla} alt="MARSALANE BY BUKIT VISTA" />
            </div>
            <p className="heading-card auth-promo__tagline">
              Unhurried days. Thoughtful stays.
            </p>
          </div>

          <form className="auth-card" onSubmit={handleSubmit} noValidate>
            <h2 className="heading-section">WELCOME BACK</h2>
            <p className="body-sm">Log in to your MARSALANE account.</p>

            {errorMsg && (
              <div className="status-banner status-banner--error" role="alert">
                {errorMsg}
              </div>
            )}
            {forgotNotice && (
              <div className="status-banner status-banner--info">{forgotNotice}</div>
            )}

            <label className="form-field">
              <span className="label-text">Email</span>
              <span className="input-control">
                <input
                  type="email"
                  autoComplete="email"
                  placeholder="alex.morgan@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </span>
            </label>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <label className="form-field">
                <span className="label-text">Password</span>
                <span className="input-control">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="••••••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </span>
              </label>

              <div className="auth-password-row">
                <button
                  type="button"
                  className="text-link-btn"
                  onClick={() => setShowPassword((v) => !v)}
                >
                  {showPassword ? 'Hide password' : 'Show password'}
                </button>
                <button
                  type="button"
                  className="text-link-btn"
                  onClick={() =>
                    setForgotNotice(
                      'Untuk bantuan reset password akun Anda, silakan hubungi tim villa MARSALANE melalui halaman Contact atau WhatsApp.',
                    )
                  }
                >
                  Forgot Password?
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="btn btn--primary btn--full"
              disabled={loading}
            >
              {loading ? 'Logging in...' : 'Login'}
            </button>

            <div style={{ textAlign: 'center' }}>
              <Link to="/register" className="text-link-btn">
                New to MARSALANE? Register
              </Link>
            </div>

            <p className="caption-text">
              Log in with your registered MARSALANE account.
            </p>
          </form>
        </div>
      </div>
    </section>
  );
}
