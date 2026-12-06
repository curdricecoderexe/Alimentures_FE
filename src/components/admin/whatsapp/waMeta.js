import { useEffect, useState } from 'react';

/** Constants and a hook shared by Admin → WhatsApp (kept out of .jsx for fast refresh). */

export const TEMPLATE_STATUS = {
  APPROVED: { label: 'Approved', cls: 'bg-emerald-50 text-emerald-700' },
  PENDING: { label: 'In review', cls: 'bg-amber-50 text-amber-700' },
  REJECTED: { label: 'Rejected', cls: 'bg-red-50 text-red-700' },
  PAUSED: { label: 'Paused', cls: 'bg-gray-100 text-gray-500' },
  DISABLED: { label: 'Disabled', cls: 'bg-gray-100 text-gray-500' },
};

export const CAMPAIGN_STATUS = {
  preparing: { label: 'Preparing', cls: 'bg-gray-100 text-gray-600' },
  scheduled: { label: 'Scheduled', cls: 'bg-sky-50 text-sky-700' },
  sending: { label: 'Sending', cls: 'bg-amber-50 text-amber-700' },
  done: { label: 'Sent', cls: 'bg-emerald-50 text-emerald-700' },
  paused: { label: 'Paused', cls: 'bg-red-50 text-red-700' },
  cancelled: { label: 'Cancelled', cls: 'bg-gray-100 text-gray-500' },
};

export const LANGUAGE_LABEL = { en: 'English', en_US: 'English (US)', en_GB: 'English (UK)', ta: 'Tamil', hi: 'Hindi', te: 'Telugu', kn: 'Kannada', ml: 'Malayalam' };
export const CATEGORY_LABEL = { MARKETING: 'Marketing', UTILITY: 'Utility', AUTHENTICATION: 'Authentication' };

const pct = (n, d) => (d > 0 ? `${Math.round((n / d) * 100)}%` : '—');
export { pct };

/** Follows the admin's light / dark switch (OpsShell toggles html.dark). */
export function useIsDark() {
  const [dark, setDark] = useState(() => typeof document !== 'undefined' && document.documentElement.classList.contains('dark'));
  useEffect(() => {
    const el = document.documentElement;
    const obs = new MutationObserver(() => setDark(el.classList.contains('dark')));
    obs.observe(el, { attributes: true, attributeFilter: ['class'] });
    return () => obs.disconnect();
  }, []);
  return dark;
}
