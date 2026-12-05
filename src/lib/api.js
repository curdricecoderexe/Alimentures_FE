import { toast } from 'sonner';
import { resetForLogout, resetForExpiredSession, SESSION_RESET_EVENT } from './siteStorage';
import { loginPathFor } from './opsPaths';

let isRedirecting = false;

// In-memory SWR cache for GET requests
const memoryCache = new Map();
// Requests already on the wire, so concurrent callers share one response.
const inFlight = new Map();

export const cachedFetch = async (url, ttlMs = 120000) => {
  const now = Date.now();
  const cached = memoryCache.get(url);
  if (cached && (now - cached.timestamp < ttlMs)) {
    return cached.data;
  }
  if (inFlight.has(url)) return inFlight.get(url);
  const request = (async () => {
    try {
      const res = await fetch(url);
      const json = await res.json().catch(() => null);
      if (!res.ok || !json || json.success === false) {
        // A 429 / 5xx must never be cached (it would blank the page for the whole
        // TTL) nor replace good data — keep serving the last good copy instead.
        if (cached) return cached.data;
        return json || { success: false, error: `Request failed (${res.status})` };
      }
      memoryCache.set(url, { timestamp: now, data: json });
      return json;
    } catch (err) {
      if (cached) return cached.data; // Fallback to stale data on network error
      throw err;
    } finally {
      inFlight.delete(url);
    }
  })();
  inFlight.set(url, request);
  return request;
};

// A login/logout must never serve the previous account's cached responses.
try { window.addEventListener(SESSION_RESET_EVENT, () => memoryCache.clear()); } catch { /* no window (tests) */ }

export const clearApiCache = (url) => {
  if (url) memoryCache.delete(url);
  else memoryCache.clear();
};

export const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:3000/api';

/**
 * Sessions are httpOnly cookies set by the API (see the backend's lib/session.js);
 * page scripts never hold the tokens. localStorage 'token' is only this marker,
 * which the UI uses as a "signed in" flag. Sent as a Bearer value it is ignored
 * by the server, which then reads the cookie.
 */
export const SESSION_MARKER = 'cookie-session';

/** The "signed in" marker (no secret). */
export const getToken = () => localStorage.getItem('token');

const API_ORIGIN = (() => { try { return new URL(API_BASE, window.location.href).origin; } catch { return ''; } })();

/**
 * Send the session cookie with every request to our API, including from the
 * dev server (a different port). Installed once from main.jsx.
 */
export function installCredentialedFetch() {
  if (typeof window === 'undefined' || window.__alimFetchPatched) return;
  const nativeFetch = window.fetch.bind(window);
  window.fetch = (input, init = {}) => {
    try {
      const url = typeof input === 'string' ? input : input?.url;
      if (url && new URL(url, window.location.href).origin === API_ORIGIN) {
        return nativeFetch(input, { credentials: 'include', ...init });
      }
    } catch { /* fall through */ }
    return nativeFetch(input, init);
  };
  window.__alimFetchPatched = true;
}

/**
 * Sign out: tell the server to invalidate every existing token for this user,
 * then clear local state and go to /login.
 */
export const logout = async ({ redirect = true } = {}) => {
  const token = getToken();
  if (token) {
    try {
      await fetch(`${API_BASE}/users/logout`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        credentials: 'include',
      });
    } catch { /* best effort — clear local state regardless */ }
  }
  // Admin/staff go back to the console sign-in, customers to the storefront one.
  const loginPath = loginPathFor(localStorage.getItem('role'));
  // Everything personal goes, cart included, so the next person starts clean.
  resetForLogout();
  memoryCache.clear();
  if (redirect) window.location.href = loginPath;
};

export const authenticatedFetch = async (url, options = {}) => {
  const token = localStorage.getItem('token');
  const headers = { ...options.headers };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const targetUrl = url.startsWith('http')
    ? url
    : `${API_BASE}${url.startsWith('/') ? '' : '/'}${url}`;

  try {
    const response = await fetch(targetUrl, { ...options, headers });

    // 401 = the session is invalid/expired -> force re-login.
    if (response.status === 401) {
      if (!isRedirecting) {
        isRedirecting = true;
        toast.error('Session expired. Please login again.');
        // Keeps consent/theme/remembered email and the cart (a bare
        // localStorage.clear() wiped them — and emptied carts mid-checkout).
        const loginPath = loginPathFor(localStorage.getItem('role'));
        resetForExpiredSession();
        memoryCache.clear();
        window.location.href = loginPath;
      }
      return null;
    }

    // 403 = authenticated but not allowed -> keep the session, surface the message.
    if (response.status === 403) {
      let msg = 'You do not have permission to do that.';
      try {
        const data = await response.clone().json();
        if (data?.error) msg = data.error;
      } catch { /* ignore */ }
      toast.error(msg);
      return response;
    }

    return response;
  } catch (error) {
    console.error('API Error:', error);
    throw error;
  }
};
