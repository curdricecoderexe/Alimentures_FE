import { useCallback, useEffect, useRef, useState } from 'react';
import { authenticatedFetch } from '../../../lib/api';

/** Call the admin security API; resolves to `data` or throws with the server's message. */
export async function secApi(path, options = {}) {
  const res = await authenticatedFetch(`/security${path}`, {
    ...options,
    headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers },
  });
  if (!res) throw new Error('Session expired');
  let body = {};
  try { body = await res.json(); } catch { /* empty */ }
  if (!res.ok || body.success === false) throw new Error(body.error || `Request failed (${res.status})`);
  return body.data;
}

/**
 * Load `path` now and then every `intervalMs` while `live` is on and the tab
 * is visible. `reloadKey` forces an immediate reload (manual refresh).
 */
export function usePolled(path, { intervalMs = 10000, live = true, reloadKey = 0 } = {}) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [updatedAt, setUpdatedAt] = useState(null);
  const seq = useRef(0);

  const load = useCallback(async () => {
    const mine = ++seq.current;
    try {
      const d = await secApi(path);
      if (mine !== seq.current) return; // a newer request superseded this one
      setData(d); setError(null); setUpdatedAt(new Date());
    } catch (e) {
      if (mine === seq.current) setError(e.message);
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  }, [path]);

  useEffect(() => { load(); }, [load, reloadKey]);

  useEffect(() => {
    if (!live || !intervalMs) return undefined;
    const t = setInterval(() => { if (document.visibilityState === 'visible') load(); }, intervalMs);
    return () => clearInterval(t);
  }, [load, live, intervalMs]);

  return { data, error, loading, updatedAt, reload: load, setData };
}
