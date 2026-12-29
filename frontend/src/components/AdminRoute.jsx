import { useEffect, useRef, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';

const ADMIN_TOKEN_KEY = 'marsalane_admin_token';

export default function AdminRoute({ children }) {
  const { user, adminToken, isAdmin, authChecked, saveSession } = useAuth();
  const [verification, setVerification] = useState({
    status: 'checking',
    token: '',
  });

  const userRef = useRef(user);
  const saveSessionRef = useRef(saveSession);
  userRef.current = user;
  saveSessionRef.current = saveSession;

  // Always verify active adminToken server-side on mount / token change
  useEffect(() => {
    if (!authChecked) {
      setVerification({ status: 'checking', token: '' });
      return;
    }

    if (!isAdmin || !adminToken) {
      setVerification({ status: 'denied', token: '' });
      return;
    }

    let active = true;
    setVerification({ status: 'checking', token: adminToken });

    api
      .verifyAdmin(adminToken)
      .then((res) => {
        if (!active) return;
        const ok = Boolean(res?.data?.isAdmin);
        if (ok) {
          setVerification({ status: 'verified', token: adminToken });
        } else {
          setVerification({ status: 'denied', token: adminToken });
          const currentUser = userRef.current;
          const preservedUser =
            currentUser && String(currentUser.role || '').toLowerCase() !== 'admin'
              ? currentUser
              : null;
          saveSessionRef.current(preservedUser, '');
        }
      })
      .catch(() => {
        if (!active) return;
        setVerification({ status: 'denied', token: adminToken });
        const currentUser = userRef.current;
        const preservedUser =
          currentUser && String(currentUser.role || '').toLowerCase() !== 'admin'
            ? currentUser
            : null;
        saveSessionRef.current(preservedUser, '');
      });

    return () => {
      active = false;
    };
  }, [authChecked, isAdmin, adminToken]);

  // Revoke admin access immediately if admin token is cleared/changed in another tab
  useEffect(() => {
    function handleStorage(e) {
      if (e.key !== null && e.key !== ADMIN_TOKEN_KEY) return;
      const nextToken = e.key === null ? '' : e.newValue || '';
      if (!nextToken) {
        setVerification({ status: 'denied', token: '' });
        const currentUser = userRef.current;
        const preservedUser =
          e.key !== null &&
          currentUser &&
          String(currentUser.role || '').toLowerCase() !== 'admin'
            ? currentUser
            : null;
        saveSessionRef.current(preservedUser, '');
      } else if (nextToken !== adminToken) {
        setVerification({ status: 'checking', token: '' });
        saveSessionRef.current(userRef.current, nextToken);
      }
    }

    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [adminToken]);

  if (!authChecked) {
    return (
      <section className="section-band section-band--green">
        <div className="container confirmation-body">
          <p className="body-text" role="status" aria-live="polite">
            Memverifikasi akses akun...
          </p>
        </div>
      </section>
    );
  }

  if (!isAdmin || !adminToken || verification.status === 'denied') {
    return <Navigate to="/" replace state={{ adminDenied: true }} />;
  }

  if (verification.status !== 'verified' || verification.token !== adminToken) {
    return (
      <section className="section-band section-band--green">
        <div className="container confirmation-body">
          <p className="body-text" role="status" aria-live="polite">
            Memverifikasi akses akun...
          </p>
        </div>
      </section>
    );
  }

  return children;
}
