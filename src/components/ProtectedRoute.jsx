import { Suspense, lazy } from 'react';
import { Navigate, useLocation } from 'react-router-dom';

const NotFound = lazy(() => import('../pages/NotFound'));

/**
 * Client-side route guard. This is a UX gate only — a user can edit
 * localStorage to render a privileged shell, but every privileged API call is
 * enforced server-side (verifyToken + isAdmin/isStaff) and `authenticatedFetch`
 * logs the session out on the resulting 401. Do not treat this as a security
 * boundary.
 *
 * `stealth`: for the admin/staff consoles. Anyone not allowed in sees a plain
 * 404 rather than a redirect to a sign-in page, so the console's existence and
 * its (hidden) sign-in path are never revealed — see lib/opsPaths.js.
 */
export default function ProtectedRoute({ children, allowedRoles, stealth = false }) {
  const token = localStorage.getItem('token');
  const role = localStorage.getItem('role') || 'customer';
  const location = useLocation();
  const allowed = !allowedRoles || allowedRoles.some(r => r.toLowerCase() === role.toLowerCase());

  if (stealth && (!token || !allowed)) {
    return <Suspense fallback={null}><NotFound /></Suspense>;
  }

  if (!token) {
    // Redirect to login if no token is found
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (!allowed) {
    // Redirect to home if role is not allowed
    return <Navigate to="/" replace />;
  }

  return children;
}
