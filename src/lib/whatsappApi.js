import { toast } from 'sonner';
import { authenticatedFetch, API_BASE } from './api';

/**
 * Admin → WhatsApp API helper. Resolves to the response's `data`; throws an
 * Error with `.status` / `.code` (e.g. 'window_closed') on failure.
 */
export async function waApi(path, { method = 'GET', body } = {}) {
  const res = await authenticatedFetch(`/whatsapp/admin${path}`, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (!res) throw Object.assign(new Error('Session expired'), { toasted: true });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.success === false) {
    throw Object.assign(new Error(json.error || `Request failed (${res.status})`), {
      status: res.status,
      code: json.code,
      toasted: res.status === 403, // authenticatedFetch already showed it
    });
  }
  return json.data !== undefined ? json.data : json;
}

export const notifyError = (err) => { if (!err?.toasted) toast.error(err?.message || 'Something went wrong'); };

/** URL of a customer photo / file, streamed through our API (staff only). */
export const mediaUrl = (id) => `${API_BASE}/whatsapp/admin/media/${encodeURIComponent(id)}`;

export const SOCKET_URL = API_BASE.replace(/\/api\/?$/, '');

/** 919876543210 → +91 98765 43210 */
export const prettyNumber = (waId = '') => (/^91\d{10}$/.test(waId) ? `+91 ${waId.slice(2, 7)} ${waId.slice(7)}` : `+${waId}`);

export const initials = (name, waId) => {
  const n = String(name || '').trim();
  if (!n) return String(waId || '').slice(-2) || '?';
  return n.split(/\s+/).map((w) => [...w][0] || '').slice(0, 2).join('').toUpperCase();
};

export const fmtTime = (iso) => (iso ? new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '');

/** "10:42 am" today, "Yesterday", or "12 Nov". */
export function fmtListTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return fmtTime(iso);
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return 'Yesterday';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

/** "10:42 am" today, else "Yesterday, 10:42 am" / "12 Nov, 10:42 am". */
export function fmtWhen(iso) {
  if (!iso) return '';
  return new Date(iso).toDateString() === new Date().toDateString() ? fmtTime(iso) : `${fmtListTime(iso)}, ${fmtTime(iso)}`;
}

export function dayLabel(iso) {
  const d = iso ? new Date(iso) : new Date();
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return 'Today';
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return 'Yesterday';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}
