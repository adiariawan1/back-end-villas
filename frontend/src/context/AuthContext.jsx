import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api } from '../services/api';

const STORAGE_KEY = 'marsalane_current_user';
const ADMIN_TOKEN_KEY = 'marsalane_admin_token';
const AuthContext = createContext(null);

function safeStorageSet(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

function safeStorageRemove(key) {
  try {
    localStorage.removeItem(key);
  } catch {
    // Ignore storage access errors
  }
}

function isValidStoredUser(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const idNum = Number(value.id);
  return Number.isInteger(idNum) && idNum > 0 && typeof value.email === 'string';
}

function readStoredUser() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!isValidStoredUser(parsed)) {
      safeStorageRemove(STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    safeStorageRemove(STORAGE_KEY);
    return null;
  }
}

function readStoredAdminToken() {
  try {
    const raw = localStorage.getItem(ADMIN_TOKEN_KEY);
    return typeof raw === 'string' ? raw.trim() : '';
  } catch {
    return '';
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(readStoredUser);
  const [adminToken, setAdminToken] = useState(readStoredAdminToken);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authChecked, setAuthChecked] = useState(() => !readStoredAdminToken());
  const [syncing, setSyncing] = useState(false);
  const verifiedTokenRef = useRef('');

  // Sync user profile from backend
  useEffect(() => {
    if (!user?.id) return undefined;
    const controller = new AbortController();
    let active = true;
    setSyncing(true);
    api
      .getUserById(user.id, { signal: controller.signal })
      .then((res) => {
        if (active && res?.data && isValidStoredUser(res.data)) {
          setUser(res.data);
          safeStorageSet(STORAGE_KEY, JSON.stringify(res.data));
        }
      })
      .catch((err) => {
        if (!active || err?.name === 'AbortError') return;
        if (err.status === 404 || err.status === 400) {
          verifiedTokenRef.current = '';
          setUser(null);
          setIsAdmin(false);
          setAdminToken('');
          setAuthChecked(true);
          safeStorageRemove(STORAGE_KEY);
          safeStorageRemove(ADMIN_TOKEN_KEY);
        }
      })
      .finally(() => {
        if (active) setSyncing(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [user?.id]);

  // Verify special admin token server-side on mount / token change
  useEffect(() => {
    if (!adminToken) {
      verifiedTokenRef.current = '';
      setIsAdmin(false);
      setAuthChecked(true);
      return undefined;
    }
    if (verifiedTokenRef.current === adminToken) {
      setIsAdmin(true);
      setAuthChecked(true);
      return undefined;
    }

    let active = true;
    setIsAdmin(false);
    setAuthChecked(false);

    function clearExpiredAdminSession() {
      verifiedTokenRef.current = '';
      setIsAdmin(false);
      setAdminToken('');
      safeStorageRemove(ADMIN_TOKEN_KEY);
      setUser((prev) => {
        if (prev && String(prev.role || '').toLowerCase() === 'admin') {
          safeStorageRemove(STORAGE_KEY);
          return null;
        }
        return prev;
      });
    }

    api
      .verifyAdmin(adminToken)
      .then((res) => {
        if (!active) return;
        const ok = Boolean(res?.data?.isAdmin);
        if (ok) {
          verifiedTokenRef.current = adminToken;
          setIsAdmin(true);
        } else {
          clearExpiredAdminSession();
        }
      })
      .catch(() => {
        if (!active) return;
        clearExpiredAdminSession();
      })
      .finally(() => {
        if (active) setAuthChecked(true);
      });
    return () => {
      active = false;
    };
  }, [adminToken]);

  const saveSession = useCallback((nextUser, nextAdminToken = '') => {
    const validUser = isValidStoredUser(nextUser) ? nextUser : null;
    setUser(validUser);
    if (validUser) {
      safeStorageSet(STORAGE_KEY, JSON.stringify(validUser));
    } else {
      safeStorageRemove(STORAGE_KEY);
    }

    const cleanToken = typeof nextAdminToken === 'string' ? nextAdminToken.trim() : '';
    if (cleanToken) {
      const alreadyVerified = verifiedTokenRef.current === cleanToken;
      setAdminToken(cleanToken);
      setIsAdmin(alreadyVerified);
      setAuthChecked(alreadyVerified);
      safeStorageSet(ADMIN_TOKEN_KEY, cleanToken);
    } else {
      verifiedTokenRef.current = '';
      setAdminToken('');
      setIsAdmin(false);
      setAuthChecked(true);
      safeStorageRemove(ADMIN_TOKEN_KEY);
    }
  }, []);

  async function login({ email, password = '' }) {
    const res = await api.login({
      email: email.trim().toLowerCase(),
      password,
    });
    if (!res?.data?.user) {
      throw new Error('Respon login dari server tidak valid.');
    }
    const { user: loggedInUser, isAdmin: adminFlag, adminToken: token } = res.data;
    const validToken = adminFlag && typeof token === 'string' && token.trim() ? token.trim() : '';
    verifiedTokenRef.current = validToken;
    saveSession(loggedInUser, validToken);
    return { user: loggedInUser, isAdmin: Boolean(validToken) };
  }

  async function registerUser({ full_name, email, phone_number, password }) {
    const res = await api.register({
      full_name: full_name.trim(),
      email: email.trim().toLowerCase(),
      phone_number: phone_number?.trim() || null,
      password,
    });
    if (!res?.data) {
      throw new Error('Respon registrasi dari server tidak valid.');
    }
    const created = res.data;
    verifiedTokenRef.current = '';
    saveSession(created, '');
    return created;
  }

  async function updateProfile({ full_name, email, phone_number }) {
    if (!user?.id) throw new Error('Belum login');
    const res = await api.updateUser(user.id, {
      full_name: full_name.trim(),
      email: email.trim().toLowerCase(),
      phone_number: phone_number?.trim() || null,
    });
    if (!res?.data) {
      throw new Error('Respon pembaruan profil dari server tidak valid.');
    }
    const updated = res.data;
    setUser(updated);
    safeStorageSet(STORAGE_KEY, JSON.stringify(updated));
    return updated;
  }

  const logout = useCallback(() => {
    verifiedTokenRef.current = '';
    saveSession(null, '');
  }, [saveSession]);

  return (
    <AuthContext.Provider
      value={{
        user,
        adminToken,
        isAdmin,
        authChecked,
        syncing,
        isAuthenticated: Boolean(user?.id),
        login,
        registerUser,
        updateProfile,
        saveSession,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
