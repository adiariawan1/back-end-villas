import { createContext, useCallback, useContext, useState } from 'react';

const DRAFT_KEY = 'marsalane_booking_draft';
const LAST_KEY = 'marsalane_last_booking';

const initialDraft = {
  serviceId: '',
  serviceName: 'MARSALANE BY BUKIT VISTA',
  serviceImage: '',
  serviceDescription: '',
  hargaDasar: 2500000,
  kapasitasMaks: 6,
  checkInDate: '',
  checkOutDate: '',
  jumlahTamu: '',
  guestName: '',
  guestEmail: '',
  guestPhone: '',
  catatanKhusus: '',
};

function safeSessionSet(key, value) {
  try {
    sessionStorage.setItem(key, value);
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

function safeSessionRemove(key) {
  try {
    sessionStorage.removeItem(key);
  } catch {
    // Ignore storage errors
  }
}

function readPlainObject(key, fallback) {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      safeSessionRemove(key);
      return fallback;
    }
    return parsed;
  } catch {
    safeSessionRemove(key);
    return fallback;
  }
}

function readLastBooking() {
  const parsed = readPlainObject(LAST_KEY, null);
  if (!parsed || (!parsed.id && !parsed.kode_booking)) {
    return null;
  }
  return parsed;
}

const BookingContext = createContext(null);

export function BookingProvider({ children }) {
  const [draft, setDraftState] = useState(() => ({
    ...initialDraft,
    ...readPlainObject(DRAFT_KEY, {}),
  }));
  const [submittedBooking, setSubmittedBookingState] = useState(readLastBooking);

  const updateDraft = useCallback((patch) => {
    setDraftState((prev) => {
      const next = typeof patch === 'function' ? patch(prev) : { ...prev, ...patch };
      safeSessionSet(DRAFT_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const setSubmittedBooking = useCallback((booking) => {
    const valid =
      booking && typeof booking === 'object' && !Array.isArray(booking)
        ? booking
        : null;
    setSubmittedBookingState(valid);
    if (valid) {
      safeSessionSet(LAST_KEY, JSON.stringify(valid));
    } else {
      safeSessionRemove(LAST_KEY);
    }
  }, []);

  const resetDraft = useCallback(() => {
    setDraftState(initialDraft);
    safeSessionRemove(DRAFT_KEY);
  }, []);

  return (
    <BookingContext.Provider
      value={{
        draft,
        updateDraft,
        resetDraft,
        submittedBooking,
        setSubmittedBooking,
      }}
    >
      {children}
    </BookingContext.Provider>
  );
}

export function useBooking() {
  const ctx = useContext(BookingContext);
  if (!ctx) throw new Error('useBooking must be used inside BookingProvider');
  return ctx;
}
