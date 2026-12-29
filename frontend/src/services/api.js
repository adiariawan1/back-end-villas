const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');

function getBackendOrigin() {
  if (/^https?:\/\//i.test(API_BASE)) {
    try {
      return new URL(API_BASE).origin;
    } catch {
      return '';
    }
  }
  return '';
}

export function resolveMediaUrl(url) {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/uploads/')) {
    const origin = getBackendOrigin();
    return origin ? `${origin}${trimmed}` : trimmed;
  }
  return trimmed;
}

export class ApiError extends Error {
  constructor(message, status, details = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

async function request(path, options = {}) {
  const url = `${API_BASE}${path.startsWith('/') ? path : `/${path}`}`;
  const headers = {
    Accept: 'application/json',
    ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...(options.headers || {}),
  };

  let res;
  try {
    res = await fetch(url, {
      ...options,
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch (networkErr) {
    if (networkErr?.name === 'AbortError') {
      throw networkErr;
    }
    throw new ApiError(
      'Tidak dapat terhubung ke server backend. Pastikan API backend berjalan di port 3000.',
      0,
      networkErr.message,
    );
  }

  const contentType = res.headers.get('content-type') || '';
  let payload = null;
  if (res.status !== 204 && contentType.includes('application/json')) {
    try {
      payload = await res.json();
    } catch {
      payload = null;
    }
  }

  if (!res.ok || (payload && payload.success === false)) {
    throw new ApiError(
      payload?.message || `Permintaan gagal (${res.status})`,
      res.status,
      payload?.details ?? null,
    );
  }

  return payload;
}

function toQueryString(params = {}) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      search.set(key, String(value));
    }
  });
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

export const api = {
  // Health
  getHealth: () => request('/health'),

  // Auth (special admin account & regular user register/login with password)
  register: ({ full_name, email, phone_number, password }) =>
    request('/auth/register', {
      method: 'POST',
      body: { full_name, email, phone_number, password },
    }),
  login: ({ email, password }) =>
    request('/auth/login', { method: 'POST', body: { email, password } }),
  verifyAdmin: (adminToken) =>
    request('/auth/verify-admin', {
      headers: { 'X-Admin-Token': adminToken },
    }),

  // Users (Table 2)
  getUsers: (params, options) => request(`/users${toQueryString(params)}`, options),
  getUserById: (id, options) => request(`/users/${id}`, options),
  createUser: (data) => request('/users', { method: 'POST', body: data }),
  updateUser: (id, data) => request(`/users/${id}`, { method: 'PUT', body: data }),
  deleteUser: (id) => request(`/users/${id}`, { method: 'DELETE' }),

  // Services (Table 3)
  getServices: (params, options) => request(`/services${toQueryString(params)}`, options),
  getServiceById: (id, options) => request(`/services/${id}`, options),
  createService: (data) => request('/services', { method: 'POST', body: data }),
  updateService: (id, data) => request(`/services/${id}`, { method: 'PUT', body: data }),
  deleteService: (id) => request(`/services/${id}`, { method: 'DELETE' }),

  // Fotos (Table 4)
  getFotos: (params, options) => request(`/fotos${toQueryString(params)}`, options),
  getFotosByServiceId: (serviceId, options) => request(`/services/${serviceId}/fotos`, options),
  createFoto: (data) => request('/fotos', { method: 'POST', body: data }),
  updateFoto: (id, data) => request(`/fotos/${id}`, { method: 'PUT', body: data }),
  deleteFoto: (id) => request(`/fotos/${id}`, { method: 'DELETE' }),

  // Uploads (local image storage served at /uploads/*)
  uploadImageFile: (file) =>
    new Promise((resolve, reject) => {
      if (!file) {
        reject(new ApiError('File gambar tidak ditemukan.', 400));
        return;
      }
      const reader = new FileReader();
      reader.onerror = () =>
        reject(new ApiError('Gagal membaca file gambar dari perangkat.', 0));
      reader.onabort = () =>
        reject(new ApiError('Pembacaan file gambar dibatalkan.', 0));
      reader.onload = async () => {
        try {
          const res = await request('/uploads', {
            method: 'POST',
            body: {
              filename: file.name,
              dataUrl: reader.result,
            },
          });
          resolve(res);
        } catch (err) {
          reject(err);
        }
      };
      reader.readAsDataURL(file);
    }),

  // Pesanan (Table 5)
  getPesanan: (params, options) => request(`/pesanan${toQueryString(params)}`, options),
  getPesananById: (id, options) => request(`/pesanan/${id}`, options),
  getPesananByKode: (kode, options) =>
    request(`/pesanan/kode/${encodeURIComponent(kode)}`, options),
  createPesanan: (data) => request('/pesanan', { method: 'POST', body: data }),
  updatePesanan: (id, data) => request(`/pesanan/${id}`, { method: 'PUT', body: data }),
  updatePesananStatus: (id, status_pesanan) =>
    request(`/pesanan/${id}/status`, { method: 'PATCH', body: { status_pesanan } }),
  deletePesanan: (id) => request(`/pesanan/${id}`, { method: 'DELETE' }),

  // Payments (Table 6)
  getPayments: (params, options) => request(`/payments${toQueryString(params)}`, options),
  getPaymentsByPesananId: (pesananId, options) =>
    request(`/payments/pesanan/${pesananId}`, options),
  createPayment: (data) => request('/payments', { method: 'POST', body: data }),
  updatePaymentStatus: (id, data) =>
    request(`/payments/${id}/status`, { method: 'PATCH', body: data }),
  deletePayment: (id) => request(`/payments/${id}`, { method: 'DELETE' }),
};

export function formatIDR(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 'Rp0';
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(num);
}

export function formatDateOnly(value) {
  if (!value) return '-';
  const str = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    return str;
  }
  if (/^\d{4}-\d{2}-\d{2}T00:00:00(?:\.0+)?Z$/i.test(str)) {
    return str.slice(0, 10);
  }
  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return str.slice(0, 10);
}

function parseStrictUtcDate(dateStr) {
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || '').trim())
    ? String(dateStr).trim()
    : formatDateOnly(dateStr);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(normalized);
  if (!match) return Number.NaN;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const ms = Date.UTC(year, month - 1, day);
  const check = new Date(ms);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return Number.NaN;
  }
  return ms;
}

export function calculateNights(checkIn, checkOut) {
  if (!checkIn || !checkOut) return 0;
  const start = parseStrictUtcDate(checkIn);
  const end = parseStrictUtcDate(checkOut);
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) return 0;
  return Math.round((end - start) / 86400000);
}
