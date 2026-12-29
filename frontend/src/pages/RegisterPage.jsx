import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ASSETS } from '../data/catalogFallback';
import { useAuth } from '../context/AuthContext';

export default function RegisterPage() {
  const { registerUser } = useAuth();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [createdUser, setCreatedUser] = useState(null);

  async function handleSubmit(e) {
    e.preventDefault();
    setErrorMsg('');

    const cleanName = fullName.trim();
    const cleanEmail = email.trim();
    const cleanPhone = phone.trim();

    if (!cleanName) {
      setErrorMsg('Full Name wajib diisi.');
      return;
    }
    if (cleanName.length > 255) {
      setErrorMsg('Full Name maksimal 255 karakter.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || cleanEmail.length > 255) {
      setErrorMsg('Format email tidak valid.');
      return;
    }
    if (
      cleanPhone &&
      (cleanPhone.length > 50 || cleanPhone.replace(/[^\d]/g, '').length < 8)
    ) {
      setErrorMsg('Nomor WhatsApp harus berisi minimal 8 digit angka yang valid.');
      return;
    }
    if (password.length < 8) {
      setErrorMsg('Gunakan minimal 8 karakter untuk password.');
      return;
    }
    if (password.length > 128) {
      setErrorMsg('Password maksimal 128 karakter.');
      return;
    }
    if (!password.trim()) {
      setErrorMsg('Password tidak boleh hanya berisi spasi.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Konfirmasi password tidak cocok.');
      return;
    }
    if (!agreed) {
      setErrorMsg('Silakan setujui Terms & Conditions terlebih dahulu.');
      return;
    }

    setLoading(true);
    try {
      const user = await registerUser({
        full_name: fullName,
        email,
        phone_number: phone,
        password,
      });
      setCreatedUser(user);
    } catch (err) {
      setErrorMsg(err.message || 'Gagal membuat akun.');
    } finally {
      setLoading(false);
    }
  }

  // Register Success view (matching Figma 107:1647)
  if (createdUser) {
    return (
      <section className="section-band section-band--green auth-section">
        <div className="container">
          <div className="auth-card auth-card--centered">
            <img src={ASSETS.iconSuccess} alt="" width="64" height="64" />
            <h1 className="heading-display">ACCOUNT CREATED!</h1>
            <p className="body-text">
              Welcome to MARSALANE BY BUKIT VISTA. Your customer profile has been saved
              and is ready for your stay.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <p className="heading-card">{createdUser.full_name}</p>
              <p className="body-sm">
                {createdUser.email} · {createdUser.role || 'customer'}
              </p>
            </div>
            <Link to="/account" className="btn btn--primary btn--full">
              Go to My Account
            </Link>
            <Link to="/" className="text-link-btn">
              Continue to Home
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
              A little closer to
              <br />
              your next escape.
            </h1>
            <p className="body-text">
              Create your account and keep your customer details ready for your time at
              MARSALANE.
            </p>
            <div className="auth-promo__photo">
              <img src={ASSETS.heroVilla} alt="MARSALANE BY BUKIT VISTA" />
            </div>
            <p className="heading-card auth-promo__tagline">
              Unhurried days. Thoughtful stays.
            </p>
          </div>

          <form className="auth-card" onSubmit={handleSubmit} noValidate>
            <h2 className="heading-section">CREATE AN ACCOUNT</h2>
            <p className="body-sm">A few details to make your stay feel like you.</p>

            {errorMsg && (
              <div className="status-banner status-banner--error" role="alert">
                {errorMsg}
              </div>
            )}

            <label className="form-field">
              <span className="label-text">Full Name</span>
              <span className="input-control">
                <input
                  type="text"
                  autoComplete="name"
                  placeholder="Alex Morgan"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                />
              </span>
            </label>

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

            <label className="form-field">
              <span className="label-text">WhatsApp Number</span>
              <span className="input-control">
                <input
                  type="tel"
                  autoComplete="tel"
                  placeholder="+62 812 3456 7890"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </span>
            </label>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <label className="form-field">
                <span className="label-text">Password</span>
                <span className="input-control">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    placeholder="••••••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                </span>
              </label>

              <div>
                <button
                  type="button"
                  className="text-link-btn"
                  onClick={() => setShowPassword((v) => !v)}
                >
                  {showPassword ? 'Hide password' : 'Show password'}
                </button>
              </div>

              <label className="form-field">
                <span className="label-text">Confirm Password</span>
                <span className="input-control">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    placeholder="••••••••••••"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                  />
                </span>
              </label>
            </div>

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={agreed}
                onChange={(e) => setAgreed(e.target.checked)}
              />
              <span>I agree to the Terms &amp; Conditions.</span>
            </label>

            <p className="caption-text">
              Use at least 8 characters for your password.
            </p>

            <button
              type="submit"
              className="btn btn--primary btn--full"
              disabled={loading}
            >
              {loading ? 'Creating Account...' : 'Create Account'}
            </button>

            <div style={{ textAlign: 'center' }}>
              <Link to="/login" className="text-link-btn">
                Already have an account? Login
              </Link>
            </div>

            <p className="caption-text">
              Your customer profile is saved securely for future stays at MARSALANE.
            </p>
          </form>
        </div>
      </div>
    </section>
  );
}
