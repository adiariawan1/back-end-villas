import { SAMPLE_MENU, VILLA_CONTACT } from '../data/catalogFallback';
import { formatIDR } from '../services/api';

const WA_SEGMENT_REGEX = /^WA\s*:\s*(.*)$/i;

function isValidWhatsAppDigits(digits = '') {
  return typeof digits === 'string' && digits.length >= 8 && digits.length <= 15;
}

export function normalizeWhatsAppNumber(raw = '') {
  let digitsOnly = String(raw || '').replace(/[^\d]/g, '');
  if (!digitsOnly) return '';
  if (digitsOnly.startsWith('00')) {
    digitsOnly = digitsOnly.replace(/^0+/, '');
    if (!digitsOnly) return '';
  } else if (digitsOnly.startsWith('0')) {
    const rest = digitsOnly.replace(/^0+/, '');
    if (!rest) return '';
    digitsOnly = `62${rest}`;
  }
  if (digitsOnly.startsWith('620')) {
    digitsOnly = `62${digitsOnly.slice(2).replace(/^0+/, '')}`;
  }
  return digitsOnly;
}

export function formatWhatsAppDisplay(raw = '') {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return VILLA_CONTACT.phoneDisplay;
  const digits = normalizeWhatsAppNumber(trimmed);
  if (!isValidWhatsAppDigits(digits)) return VILLA_CONTACT.phoneDisplay;
  if (trimmed.startsWith('+') && /^\+[\d\s\-()]+$/.test(trimmed) && !/^\+\s*62\s*0/.test(trimmed)) {
    return trimmed;
  }
  return `+${digits}`;
}

export function stripWhatsAppFromSpecs(specs = '') {
  if (!specs || typeof specs !== 'string') return '';
  return specs
    .split('|')
    .map((part) => part.trim())
    .filter((part) => part && !WA_SEGMENT_REGEX.test(part))
    .join(' | ');
}

export function mergeWhatsAppIntoSpecs(specs = '', rawWa = '') {
  const cleanSpecs = stripWhatsAppFromSpecs(specs);
  const digits = normalizeWhatsAppNumber(rawWa);
  if (!digits) return cleanSpecs || null;
  const waTag = `WA:${digits}`;
  return cleanSpecs ? `${cleanSpecs} | ${waTag}` : waTag;
}

export function extractWhatsAppFromService(service) {
  let raw = '';
  if (service?.whatsapp_number && String(service.whatsapp_number).trim()) {
    raw = String(service.whatsapp_number).trim();
  } else if (typeof service?.spesialisasi_fasilitas === 'string') {
    const parts = service.spesialisasi_fasilitas.split('|').map((p) => p.trim());
    for (const part of parts) {
      const m = part.match(WA_SEGMENT_REGEX);
      if (m && m[1]?.trim()) {
        raw = m[1].trim();
        break;
      }
    }
  }

  const digits = normalizeWhatsAppNumber(raw);
  if (isValidWhatsAppDigits(digits)) {
    return {
      raw,
      digits,
      display: formatWhatsAppDisplay(raw),
      isCustom: true,
    };
  }

  return {
    raw: '',
    digits: VILLA_CONTACT.phoneWa,
    display: VILLA_CONTACT.phoneDisplay,
    isCustom: false,
  };
}

export function getSelectedMenuItems(cart = {}) {
  const safeCart = cart && typeof cart === 'object' ? cart : {};
  const allDishes = Object.values(SAMPLE_MENU).flat();
  return allDishes
    .map((dish) => {
      const qty = Math.floor(Number(safeCart[dish.id]) || 0);
      return {
        ...dish,
        qty,
        lineTotal: dish.price * qty,
      };
    })
    .filter((item) => item.qty > 0);
}

export function buildMenuWhatsAppMessage({
  restaurantName,
  cart = {},
  guestName = '',
  note = '',
}) {
  const items = getSelectedMenuItems(cart);
  if (items.length === 0) {
    return `Hello, I am staying at ${VILLA_CONTACT.brand} and would like to inquire about ${
      restaurantName || 'your restaurant'
    }. Referral: ${VILLA_CONTACT.brand}.`;
  }

  const subtotal = items.reduce((sum, item) => sum + item.lineTotal, 0);
  const lines = [
    `Halo ${VILLA_CONTACT.brand}, saya ingin memesan menu dari *${
      restaurantName || 'Restaurant Partner'
    }*:`,
    '',
    ...items.map(
      (item) => `• ${item.qty} × ${item.name} (${formatIDR(item.lineTotal)})`,
    ),
    '',
    `Estimasi Subtotal: ${formatIDR(subtotal)}`,
  ];

  if (guestName && guestName.trim()) {
    lines.push(`Nama Tamu: ${guestName.trim()}`);
  }
  if (note && note.trim()) {
    lines.push(`Catatan: ${note.trim()}`);
  }
  lines.push(`Referral: ${VILLA_CONTACT.brand}`);

  return lines.join('\n');
}

export function buildWhatsAppUrl(message, phone = VILLA_CONTACT.phoneWa) {
  const normalized = normalizeWhatsAppNumber(phone);
  const safePhone = isValidWhatsAppDigits(normalized)
    ? normalized
    : VILLA_CONTACT.phoneWa;
  return `https://api.whatsapp.com/send/?phone=${safePhone}&text=${encodeURIComponent(
    message,
  )}`;
}
