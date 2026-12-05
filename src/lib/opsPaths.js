/**
 * opsPaths.js — where the admin/staff console signs in.
 *
 * The storefront /login only admits customers; admins and staff sign in at a
 * separate, unadvertised path. Nothing on the public site links to it, and
 * signed-out visits to /admin or /staff render a 404 instead of redirecting
 * here, so the path is never handed out. Override it per deploy with
 * VITE_OPS_LOGIN_PATH (e.g. "/my-secret-door").
 *
 * This is obscurity on top of real security, not instead of it: the backend
 * still enforces roles on every admin API and the ops login requires the
 * emailed OTP.
 *
 * Node-safe (scripts/prerender.js imports it), hence `import.meta.env?.`.
 */
const DEFAULT_OPS_LOGIN_PATH = '/console-459cdb52';

const normalize = (p) => `/${String(p || '').trim().replace(/^\/+|\/+$/g, '')}`;

const fromEnv = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_OPS_LOGIN_PATH)
  || (typeof process !== 'undefined' && process.env?.VITE_OPS_LOGIN_PATH)
  || '';

export const OPS_LOGIN_PATH = normalize(fromEnv) === '/' ? DEFAULT_OPS_LOGIN_PATH : normalize(fromEnv);

export const isOpsRole = (role) => ['admin', 'staff'].includes(String(role || '').toLowerCase());

/** The sign-in page a (former) session with this role belongs on. */
export const loginPathFor = (role) => (isOpsRole(role) ? OPS_LOGIN_PATH : '/login');
