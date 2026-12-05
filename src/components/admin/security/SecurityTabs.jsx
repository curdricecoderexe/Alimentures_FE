import { Fragment, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  AlertOctagon, Ban, CheckCircle2, ChevronDown, ChevronRight, Download, Eye, FileClock, KeyRound, ListTree,
  LogOut, Pause, Play, Radar, ScrollText, ShieldBan, ShieldCheck, Unlock, UserCog, Users,
} from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '../../ui/dialog';
import { secApi, usePolled } from './useSecurityApi';
import {
  EmptyState, LevelChip, ScoreMeter, SearchInput, SectionCard, Segmented, SeverityChip, StatusCode, ThemeScope,
  btn, btnDanger, exportCSV, fmt, fmtAgo, fmtDateTime, fmtTime, td, th,
} from './ui';

const qs = (obj) => {
  const p = new URLSearchParams();
  Object.entries(obj).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '' && v !== 'all') p.set(k, v); });
  const s = p.toString();
  return s ? `?${s}` : '';
};

const Loading = () => (
  <div className="space-y-2 p-4">{[0, 1, 2, 3, 4].map((i) => <div key={i} className="h-9 rounded-xl bg-gray-50 animate-pulse" />)}</div>
);
const ErrorNote = ({ error }) => (error ? <p className="px-4 sm:px-6 py-3 text-xs font-bold text-red-500">{error}</p> : null);

const IpLink = ({ ip, onInspectIp }) => (ip
  ? <button type="button" onClick={() => onInspectIp(ip)} className="font-mono text-[11px] font-bold text-[#B0128F] hover:underline">{ip}</button>
  : <span className="text-gray-400">—</span>);

/** Short, human summary of a log event's fields. */
function eventSummary(e) {
  const skip = new Set(['id', 'ts', 'level', 'event', 'requestId', 'service', 'err']);
  const parts = Object.entries(e).filter(([k, v]) => !skip.has(k) && v != null && v !== '' && typeof v !== 'object')
    .map(([k, v]) => `${k}=${v}`);
  if (e.err?.message) parts.unshift(`err="${e.err.message}"`);
  return parts.join('  ');
}

// ══════════════════════════════════════════════════════════════════════════════
// ALERTS
// ══════════════════════════════════════════════════════════════════════════════
export function AlertsTab({ live, reloadKey, onInspectIp, onBlock }) {
  const [status, setStatus] = useState('open');
  const [showRules, setShowRules] = useState(false);
  const { data, error, loading, reload } = usePolled(`/alerts${qs({ status })}`, { live, reloadKey, intervalMs: 15000 });
  const rules = usePolled('/rules', { live: false });
  const [busy, setBusy] = useState(null);

  const setAlert = async (a, next) => {
    setBusy(a.id);
    try { await secApi(`/alerts/${encodeURIComponent(a.id)}`, { method: 'PATCH', body: JSON.stringify({ status: next }) }); toast.success(`Alert ${next}`); reload(); }
    catch (e) { toast.error(e.message); } finally { setBusy(null); }
  };

  return (
    <div className="space-y-6">
      <SectionCard title="Security alerts" subtitle="Detections raised by the rule engine — triage, then act" icon={AlertOctagon} color="#dc3c3d" bodyClass="p-0"
        extra={<div className="flex flex-wrap items-center gap-2">
          <Segmented value={status} onChange={setStatus} options={[{ v: 'open', l: 'Open' }, { v: 'acknowledged', l: 'Acked' }, { v: 'resolved', l: 'Resolved' }, { v: 'all', l: 'All' }]} />
          <button type="button" className={btn} disabled={!data?.length}
            onClick={() => exportCSV(`alerts-${Date.now()}.csv`, data, ['createdAt', 'severity', 'title', 'ip', 'subject', 'status', 'details'])}><Download className="w-3.5 h-3.5" /> CSV</button>
        </div>}>
        <ErrorNote error={error} />
        {loading ? <Loading /> : data?.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead><tr className="border-b border-gray-100">
                <th className={th}>Severity</th><th className={th}>Detection</th><th className={th}>Source</th>
                <th className={th}>Raised</th><th className={th}>Status</th><th className={`${th} text-right`}>Actions</th>
              </tr></thead>
              <tbody>
                {data.map((a) => (
                  <tr key={a.id} className="border-b border-gray-50 hover:bg-gray-50">
                    <td className={td}><SeverityChip severity={a.severity} /></td>
                    <td className={td}>
                      <p className="font-bold text-gray-900">{a.title}</p>
                      <p className="text-[10.5px] text-gray-500 font-mono break-all">
                        {Object.entries(a.details || {}).filter(([k]) => k !== 'ip').map(([k, v]) => `${k}: ${v}`).join(' · ')}
                      </p>
                    </td>
                    <td className={td}><IpLink ip={a.ip} onInspectIp={onInspectIp} />{!a.ip && <span className="font-mono text-[11px] text-gray-500">{a.subject}</span>}</td>
                    <td className={`${td} whitespace-nowrap text-gray-500`} title={a.createdAt}>{fmtDateTime(a.createdAt)}</td>
                    <td className={`${td} capitalize font-bold text-gray-700`}>{a.status}</td>
                    <td className={`${td} text-right`}>
                      <div className="inline-flex flex-wrap justify-end gap-1.5">
                        {a.status === 'open' && <button type="button" className={btn} disabled={busy === a.id} onClick={() => setAlert(a, 'acknowledged')}><Eye className="w-3.5 h-3.5" /> Ack</button>}
                        {a.status !== 'resolved' && <button type="button" className={btn} disabled={busy === a.id} onClick={() => setAlert(a, 'resolved')}><CheckCircle2 className="w-3.5 h-3.5" /> Resolve</button>}
                        {a.status === 'resolved' && <button type="button" className={btn} disabled={busy === a.id} onClick={() => setAlert(a, 'open')}>Reopen</button>}
                        {a.ip && <button type="button" className={btnDanger} onClick={() => onBlock(a.ip, a.title)}><Ban className="w-3.5 h-3.5" /> Block</button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <EmptyState icon={ShieldCheck} message={status === 'open' ? 'No open alerts. All clear.' : 'Nothing here.'} />}
      </SectionCard>

      <SectionCard title="Detection rules" subtitle="What the engine watches for, and when it fires" icon={ListTree} color="#4F52D9"
        extra={<button type="button" className={btn} onClick={() => setShowRules((v) => !v)}>{showRules ? 'Hide' : 'Show'} rules</button>}
        bodyClass={showRules ? 'p-0' : 'hidden'}>
        {showRules && (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead><tr className="border-b border-gray-100"><th className={th}>Rule</th><th className={th}>Severity</th><th className={th}>Fires when</th></tr></thead>
              <tbody>
                {(rules.data || []).map((r) => (
                  <tr key={r.key} className="border-b border-gray-50">
                    <td className={`${td} font-bold text-gray-900`}>{r.label}<span className="block font-mono text-[10px] text-gray-400">{r.key}</span></td>
                    <td className={td}><SeverityChip severity={r.severity} /></td>
                    <td className={`${td} text-gray-600`}>≥ {r.threshold} occurrence{r.threshold > 1 ? 's' : ''} within {r.windowMin >= 60 ? `${r.windowMin / 60} h` : `${r.windowMin} min`} (one alert per source per window)</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// THREATS (IP intelligence)
// ══════════════════════════════════════════════════════════════════════════════
export function ThreatsTab({ live, reloadKey, onInspectIp, onBlock }) {
  const [q, setQ] = useState('');
  const [minScore, setMinScore] = useState('0');
  const { data, error, loading } = usePolled(`/ips${qs({ q, minScore, limit: 300 })}`, { live, reloadKey, intervalMs: 15000 });

  return (
    <SectionCard title="IP intelligence" subtitle="Every client seen in the last 24 h, scored by behaviour" icon={Radar} color="#920075" bodyClass="p-0"
      extra={<div className="flex flex-wrap items-center gap-2">
        <SearchInput value={q} onChange={setQ} placeholder="Search IP, email, user agent…" />
        <Segmented value={minScore} onChange={setMinScore} options={[{ v: '0', l: 'All' }, { v: '15', l: 'Watch+' }, { v: '40', l: 'Suspicious+' }, { v: '70', l: 'Hostile' }]} />
        <button type="button" className={btn} disabled={!data?.length}
          onClick={() => exportCSV(`ips-${Date.now()}.csv`, data, ['ip', 'score', 'total', 's4xx', 's5xx', 's401', 's403', 's404', 's429', 'authFail', 'otpFail', 'probes', 'injections', 'blocked', 'emails', 'topAgent', 'firstSeen', 'lastSeen'])}>
          <Download className="w-3.5 h-3.5" /> CSV</button>
      </div>}>
      <ErrorNote error={error} />
      {loading ? <Loading /> : data?.length ? (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead><tr className="border-b border-gray-100">
              <th className={th}>IP</th><th className={th}>Threat score</th><th className={`${th} text-right`}>Requests</th>
              <th className={`${th} text-right`}>4xx</th><th className={`${th} text-right`}>Login fails</th>
              <th className={`${th} text-right`}>Probes</th><th className={th}>Accounts tried</th><th className={th}>Last seen</th><th className={`${th} text-right`}>Actions</th>
            </tr></thead>
            <tbody>
              {data.map((p) => (
                <tr key={p.ip} className="border-b border-gray-50 hover:bg-gray-50">
                  <td className={td}>
                    <IpLink ip={p.ip} onInspectIp={onInspectIp} />
                    {p.blocked && <span className="ml-1.5 inline-flex items-center gap-0.5 text-[9.5px] font-bold uppercase text-red-500"><Ban className="w-3 h-3" />Blocked</span>}
                    <span className="block text-[10px] text-gray-400 truncate max-w-[220px]" title={p.topAgent || ''}>{p.topAgent || '—'}</span>
                  </td>
                  <td className={td}><ScoreMeter score={p.score} /></td>
                  <td className={`${td} text-right tabular-nums text-gray-700`}>{fmt(p.total)}</td>
                  <td className={`${td} text-right tabular-nums text-gray-700`}>{fmt(p.s4xx)}</td>
                  <td className={`${td} text-right tabular-nums text-gray-700`}>{p.authFail + p.otpFail}</td>
                  <td className={`${td} text-right tabular-nums text-gray-700`}>{p.probes + p.injections}</td>
                  <td className={`${td} text-[10.5px] text-gray-500 max-w-[200px] truncate`} title={p.emails.join(', ')}>{p.emails.length ? p.emails.join(', ') : '—'}</td>
                  <td className={`${td} whitespace-nowrap text-gray-500`}>{fmtAgo(p.lastSeen)}</td>
                  <td className={`${td} text-right`}>
                    <div className="inline-flex gap-1.5">
                      <button type="button" className={btn} onClick={() => onInspectIp(p.ip)}><Eye className="w-3.5 h-3.5" /> Inspect</button>
                      {!p.blocked && <button type="button" className={btnDanger} onClick={() => onBlock(p.ip, `Threat score ${p.score}`)}><Ban className="w-3.5 h-3.5" /> Block</button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <EmptyState icon={Radar} message="No IPs match." />}
    </SectionCard>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// LIVE LOGS
// ══════════════════════════════════════════════════════════════════════════════
export function LogsTab({ live, reloadKey, onInspectIp }) {
  const [level, setLevel] = useState('all');
  const [q, setQ] = useState('');
  const [paused, setPaused] = useState(false);
  const [open, setOpen] = useState(null);
  const { data, error, loading } = usePolled(`/events${qs({ level, q, limit: 500 })}`, { live: live && !paused, reloadKey, intervalMs: 4000 });

  return (
    <SectionCard title="Live security log" subtitle="Warnings, errors and auth/security events — newest first" icon={ScrollText} color="#4F52D9" bodyClass="p-0"
      extra={<div className="flex flex-wrap items-center gap-2">
        <SearchInput value={q} onChange={setQ} placeholder="Filter: event, IP, email, message…" />
        <Segmented value={level} onChange={setLevel} options={[{ v: 'all', l: 'All' }, { v: 'error', l: 'Error' }, { v: 'warn', l: 'Warn' }, { v: 'info', l: 'Info' }]} />
        <button type="button" className={btn} onClick={() => setPaused((v) => !v)}>
          {paused ? <><Play className="w-3.5 h-3.5" /> Resume</> : <><Pause className="w-3.5 h-3.5" /> Pause</>}
        </button>
        <button type="button" className={btn} disabled={!data?.length}
          onClick={() => exportCSV(`security-log-${Date.now()}.csv`, data.map((e) => ({ ...e, fields: eventSummary(e) })), ['ts', 'level', 'event', 'ip', 'fields'])}>
          <Download className="w-3.5 h-3.5" /> CSV</button>
      </div>}>
      <ErrorNote error={error} />
      {loading ? <Loading /> : data?.length ? (
        <div className="max-h-[68vh] overflow-y-auto font-mono text-[11px]">
          {data.map((e) => (
            <Fragment key={e.id}>
              <button type="button" onClick={() => setOpen(open === e.id ? null : e.id)}
                className="w-full text-left flex items-start gap-3 px-4 sm:px-6 py-2 border-b border-gray-50 hover:bg-gray-50">
                {open === e.id ? <ChevronDown className="w-3.5 h-3.5 mt-0.5 text-gray-400 shrink-0" /> : <ChevronRight className="w-3.5 h-3.5 mt-0.5 text-gray-400 shrink-0" />}
                <span className="text-gray-400 shrink-0 tabular-nums">{fmtTime(e.ts)}</span>
                <span className="shrink-0 w-16"><LevelChip level={e.level} /></span>
                <span className="font-bold text-gray-900 shrink-0">{e.event}</span>
                <span className="text-gray-500 truncate">{eventSummary(e)}</span>
              </button>
              {open === e.id && (
                <div className="px-4 sm:px-6 py-3 bg-gray-50 border-b border-gray-100">
                  {e.ip && <p className="mb-2 text-[11px]">IP: <IpLink ip={e.ip} onInspectIp={onInspectIp} /></p>}
                  <pre className="whitespace-pre-wrap break-all text-[10.5px] text-gray-700">{JSON.stringify(e, null, 2)}</pre>
                </div>
              )}
            </Fragment>
          ))}
        </div>
      ) : <EmptyState icon={ScrollText} message="No matching events yet. They appear here as they happen." />}
    </SectionCard>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// REQUESTS
// ══════════════════════════════════════════════════════════════════════════════
export function RequestsTab({ live, reloadKey, onInspectIp }) {
  const [status, setStatus] = useState('all');
  const [method, setMethod] = useState('all');
  const [slow, setSlow] = useState(false);
  const [q, setQ] = useState('');
  const { data, error, loading } = usePolled(`/requests${qs({ status, method, q, minMs: slow ? 1000 : '', limit: 500 })}`, { live, reloadKey, intervalMs: 6000 });

  return (
    <SectionCard title="Request explorer" subtitle="Every API call (query strings are never stored)" icon={ListTree} color="#920075" bodyClass="p-0"
      extra={<div className="flex flex-wrap items-center gap-2">
        <SearchInput value={q} onChange={setQ} placeholder="Path, IP, user agent, uid…" />
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="h-9 px-3 rounded-xl border border-gray-200 bg-gray-50 text-xs font-bold text-gray-700">
          {['all', '2xx', '3xx', '4xx', '5xx', '401', '403', '404', '429'].map((s) => <option key={s} value={s}>{s === 'all' ? 'All statuses' : s}</option>)}
        </select>
        <select value={method} onChange={(e) => setMethod(e.target.value)} className="h-9 px-3 rounded-xl border border-gray-200 bg-gray-50 text-xs font-bold text-gray-700">
          {['all', 'GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map((m) => <option key={m} value={m}>{m === 'all' ? 'All methods' : m}</option>)}
        </select>
        <button type="button" className={btn} onClick={() => setSlow((v) => !v)} aria-pressed={slow}>{slow ? '✓ ' : ''}Slow ≥1s</button>
        <button type="button" className={btn} disabled={!data?.length}
          onClick={() => exportCSV(`requests-${Date.now()}.csv`, data, ['ts', 'method', 'path', 'status', 'ms', 'ip', 'uid', 'role', 'ua', 'id'])}>
          <Download className="w-3.5 h-3.5" /> CSV</button>
      </div>}>
      <ErrorNote error={error} />
      {loading ? <Loading /> : data?.length ? (
        <div className="overflow-x-auto max-h-[68vh] overflow-y-auto">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-white z-[1]"><tr className="border-b border-gray-100">
              <th className={th}>Time</th><th className={th}>Method</th><th className={th}>Path</th><th className={th}>Status</th>
              <th className={`${th} text-right`}>ms</th><th className={th}>IP</th><th className={th}>User</th><th className={th}>Agent</th>
            </tr></thead>
            <tbody>
              {data.map((r) => (
                <tr key={`${r.id}-${r.ts}`} className="border-b border-gray-50 hover:bg-gray-50">
                  <td className={`${td} text-gray-500 tabular-nums whitespace-nowrap`}>{fmtTime(r.ts)}</td>
                  <td className={`${td} font-mono font-bold text-gray-700`}>{r.method}</td>
                  <td className={`${td} font-mono text-[11px] text-gray-900 break-all`}>{r.path}{r.blocked && <span className="ml-1.5 text-[9.5px] font-bold uppercase text-red-500">blocked</span>}</td>
                  <td className={td}><StatusCode status={r.status} /></td>
                  <td className={`${td} text-right tabular-nums ${r.ms >= 1000 ? 'font-bold text-red-500' : 'text-gray-600'}`}>{r.ms}</td>
                  <td className={td}><IpLink ip={r.ip} onInspectIp={onInspectIp} /></td>
                  <td className={`${td} text-[10.5px] text-gray-500`}>{r.role ? <span className="font-bold capitalize text-gray-700">{r.role}</span> : 'guest'}</td>
                  <td className={`${td} text-[10px] text-gray-400 max-w-[220px] truncate`} title={r.ua}>{r.ua || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <EmptyState icon={ListTree} message="No requests match these filters." />}
    </SectionCard>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// ACCESS (privileged accounts, lockouts, sign-ins)
// ══════════════════════════════════════════════════════════════════════════════
const SIGNIN_EVENTS = {
  'auth.ops_login': ['Console sign-in', '#920075'],
  'auth.login_success': ['Customer sign-in', '#0a8f1f'],
  'auth.login_failed': ['Failed password', '#dc3c3d'],
  'auth.wrong_portal': ['Wrong portal', '#e0662b'],
  'auth.otp_failed': ['Wrong OTP', '#e0662b'],
  'auth.account_locked': ['Account locked', '#dc3c3d'],
  'auth.login_while_locked': ['Attempt while locked', '#c48a00'],
};

export function AccessTab({ live, reloadKey, onInspectIp }) {
  const priv = usePolled('/privileged', { live: false, reloadKey });
  const locks = usePolled('/lockouts', { live, reloadKey, intervalMs: 20000 });
  const signins = usePolled('/events?q=auth.&limit=300', { live, reloadKey, intervalMs: 8000 });
  const [busy, setBusy] = useState(null);
  const myUid = localStorage.getItem('uid');

  const revoke = async (u) => {
    if (!window.confirm(`Force ${u.email || u.uid} to sign out on every device? Their current sessions stop working immediately.`)) return;
    setBusy(u.uid);
    try { await secApi(`/sessions/${encodeURIComponent(u.uid)}/revoke`, { method: 'POST' }); toast.success('Sessions revoked'); priv.reload(); }
    catch (e) { toast.error(e.message); } finally { setBusy(null); }
  };
  const unlock = async (l) => {
    setBusy(l.id);
    try { await secApi(`/lockouts/${encodeURIComponent(l.id)}`, { method: 'DELETE' }); toast.success(`${l.email} unlocked`); locks.reload(); }
    catch (e) { toast.error(e.message); } finally { setBusy(null); }
  };

  const authEvents = (signins.data || []).filter((e) => SIGNIN_EVENTS[e.event]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <SectionCard title="Privileged accounts" subtitle="Everyone who can open the admin or staff console" icon={UserCog} color="#920075" bodyClass="p-0">
          <ErrorNote error={priv.error} />
          {priv.loading ? <Loading /> : priv.data?.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-gray-100"><th className={th}>Account</th><th className={th}>Role</th><th className={th}>State</th><th className={`${th} text-right`}>Action</th></tr></thead>
                <tbody>
                  {priv.data.map((u) => (
                    <tr key={u.uid} className="border-b border-gray-50">
                      <td className={td}><p className="font-bold text-gray-900">{u.name || '—'}</p><p className="text-[10.5px] text-gray-500">{u.email}</p></td>
                      <td className={`${td} capitalize font-bold text-gray-700`}>{u.role}</td>
                      <td className={`${td} text-[10.5px]`}>
                        <span className={u.isActive ? 'text-gray-700 font-bold' : 'text-red-500 font-bold'}>{u.isActive ? 'Active' : 'Deactivated'}</span>
                        {u.tokensValidAfter && <span className="block text-gray-400">Signed out {fmtAgo(u.tokensValidAfter)}</span>}
                      </td>
                      <td className={`${td} text-right`}>
                        {u.uid === myUid ? <span className="text-[10.5px] font-bold text-gray-400">You</span> : (
                          <button type="button" className={btn} disabled={busy === u.uid} onClick={() => revoke(u)}><LogOut className="w-3.5 h-3.5" /> Force sign-out</button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <EmptyState icon={Users} message="No admin or staff accounts found." />}
        </SectionCard>

        <SectionCard title="Login lockouts" subtitle="Accounts with failed attempts or an active lock" icon={KeyRound} color="#A8770A" bodyClass="p-0">
          <ErrorNote error={locks.error} />
          {locks.loading ? <Loading /> : locks.data?.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-gray-100"><th className={th}>Account</th><th className={`${th} text-right`}>Fails</th><th className={th}>State</th><th className={`${th} text-right`}>Action</th></tr></thead>
                <tbody>
                  {locks.data.map((l) => (
                    <tr key={l.id} className="border-b border-gray-50">
                      <td className={`${td} font-bold text-gray-900 break-all`}>{l.email}<span className="block text-[10px] font-medium text-gray-400">{fmtAgo(l.updatedAt)}</span></td>
                      <td className={`${td} text-right tabular-nums text-gray-700`}>{l.failCount}</td>
                      <td className={`${td} text-[10.5px]`}>{l.locked
                        ? <span className="font-bold text-red-500">Locked until {fmtTime(l.lockedUntil)}</span>
                        : <span className="text-gray-500">Counting</span>}</td>
                      <td className={`${td} text-right`}><button type="button" className={btn} disabled={busy === l.id} onClick={() => unlock(l)}><Unlock className="w-3.5 h-3.5" /> {l.locked ? 'Unlock' : 'Reset'}</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <EmptyState icon={ShieldCheck} message="No accounts are failing to sign in." />}
        </SectionCard>
      </div>

      <SectionCard title="Sign-in activity" subtitle="Successful and failed sign-ins, both portals — newest first" icon={FileClock} color="#4F52D9" bodyClass="p-0"
        extra={<button type="button" className={btn} disabled={!authEvents.length}
          onClick={() => exportCSV(`signins-${Date.now()}.csv`, authEvents, ['ts', 'event', 'email', 'role', 'portal', 'ip', 'userAgent'])}><Download className="w-3.5 h-3.5" /> CSV</button>}>
        {signins.loading ? <Loading /> : authEvents.length ? (
          <div className="overflow-x-auto max-h-[60vh] overflow-y-auto">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-white z-[1]"><tr className="border-b border-gray-100">
                <th className={th}>Time</th><th className={th}>Outcome</th><th className={th}>Account</th><th className={th}>Portal</th><th className={th}>IP</th><th className={th}>Agent</th>
              </tr></thead>
              <tbody>
                {authEvents.map((e) => {
                  const [label, color] = SIGNIN_EVENTS[e.event];
                  return (
                    <tr key={e.id} className="border-b border-gray-50">
                      <td className={`${td} whitespace-nowrap text-gray-500 tabular-nums`}>{fmtDateTime(e.ts)}</td>
                      <td className={td}><span className="inline-flex items-center gap-1.5 font-bold" style={{ color }}><span className="w-1.5 h-1.5 rounded-full" style={{ background: color }} />{label}</span></td>
                      <td className={`${td} text-gray-900 break-all`}>{e.email || e.uid || '—'}{e.role && <span className="ml-1 text-[10px] font-bold uppercase text-gray-400">{e.role}</span>}</td>
                      <td className={`${td} text-gray-600 capitalize`}>{e.portal === 'ops' ? 'Console' : e.portal ? 'Store' : '—'}</td>
                      <td className={td}><IpLink ip={e.ip} onInspectIp={onInspectIp} /></td>
                      <td className={`${td} text-[10px] text-gray-400 max-w-[220px] truncate`} title={e.userAgent}>{e.userAgent || '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : <EmptyState icon={FileClock} message="No sign-in activity since the API last started." />}
      </SectionCard>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// AUDIT TRAIL
// ══════════════════════════════════════════════════════════════════════════════
export function AuditTab({ reloadKey }) {
  const [q, setQ] = useState('');
  const [action, setAction] = useState('');
  const [open, setOpen] = useState(null);
  const { data, error, loading } = usePolled('/audit?limit=500', { live: false, reloadKey });
  const actions = useMemo(() => [...new Set((data || []).map((r) => r.action).filter(Boolean))].sort(), [data]);
  const rows = useMemo(() => (data || []).filter((r) => (!action || r.action === action)
    && (!q || JSON.stringify(r).toLowerCase().includes(q.toLowerCase()))), [data, action, q]);

  return (
    <SectionCard title="Admin audit trail" subtitle="Every sensitive admin change, who made it and from where" icon={FileClock} color="#920075" bodyClass="p-0"
      extra={<div className="flex flex-wrap items-center gap-2">
        <SearchInput value={q} onChange={setQ} placeholder="Search admin, resource, IP…" />
        <select value={action} onChange={(e) => setAction(e.target.value)} className="h-9 px-3 rounded-xl border border-gray-200 bg-gray-50 text-xs font-bold text-gray-700 max-w-[220px]">
          <option value="">All actions</option>
          {actions.map((a) => <option key={a} value={a}>{a}</option>)}
        </select>
        <button type="button" className={btn} disabled={!rows.length}
          onClick={() => exportCSV(`audit-${Date.now()}.csv`, rows, ['timestamp', 'adminEmail', 'action', 'resourceId', 'ipAddress', 'previousState', 'newState'])}><Download className="w-3.5 h-3.5" /> CSV</button>
      </div>}>
      <ErrorNote error={error} />
      {loading ? <Loading /> : rows.length ? (
        <div className="overflow-x-auto max-h-[68vh] overflow-y-auto">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-white z-[1]"><tr className="border-b border-gray-100">
              <th className={th}></th><th className={th}>Time</th><th className={th}>Admin</th><th className={th}>Action</th><th className={th}>Resource</th><th className={th}>IP</th>
            </tr></thead>
            <tbody>
              {rows.map((r) => (
                <Fragment key={r.id}>
                  <tr className="border-b border-gray-50 hover:bg-gray-50 cursor-pointer" onClick={() => setOpen(open === r.id ? null : r.id)}>
                    <td className={`${td} w-6`}>{open === r.id ? <ChevronDown className="w-3.5 h-3.5 text-gray-400" /> : <ChevronRight className="w-3.5 h-3.5 text-gray-400" />}</td>
                    <td className={`${td} whitespace-nowrap text-gray-500`}>{fmtDateTime(r.timestamp)}</td>
                    <td className={`${td} text-gray-900`}>{r.adminEmail}</td>
                    <td className={`${td} font-mono text-[10.5px] font-bold text-gray-700`}>{r.action}</td>
                    <td className={`${td} font-mono text-[10.5px] text-gray-500 break-all`}>{r.resourceId}</td>
                    <td className={`${td} font-mono text-[10.5px] text-gray-500`}>{r.ipAddress}</td>
                  </tr>
                  {open === r.id && (
                    <tr className="bg-gray-50 border-b border-gray-100">
                      <td />
                      <td colSpan={5} className="p-3">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {[['Before', r.previousState], ['After', r.newState]].map(([k, v]) => (
                            <div key={k}><p className="text-[9.5px] font-bold uppercase tracking-wider text-gray-400 mb-1">{k}</p>
                              <pre className="whitespace-pre-wrap break-all text-[10.5px] font-mono text-gray-700 bg-white rounded-xl border border-gray-100 p-2.5">{v == null ? '—' : JSON.stringify(v, null, 2)}</pre></div>
                          ))}
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      ) : <EmptyState icon={FileClock} message="No audit entries match." />}
    </SectionCard>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// BLOCKLIST
// ══════════════════════════════════════════════════════════════════════════════
export function BlocklistTab({ reloadKey, onBlock, onChanged }) {
  const { data, error, loading, reload } = usePolled('/blocklist', { live: false, reloadKey });
  const [busy, setBusy] = useState(null);

  const unblock = async (b) => {
    if (!window.confirm(`Unblock ${b.ip}?`)) return;
    setBusy(b.id);
    try { await secApi(`/blocklist/${encodeURIComponent(b.id)}`, { method: 'DELETE' }); toast.success(`${b.ip} unblocked`); reload(); onChanged?.(); }
    catch (e) { toast.error(e.message); } finally { setBusy(null); }
  };

  return (
    <SectionCard title="IP blocklist" subtitle="Blocked IPs get 403 on every API call before any route runs" icon={ShieldBan} color="#dc3c3d" bodyClass="p-0"
      extra={<button type="button" className={btnDanger} onClick={() => onBlock('', '')}><Ban className="w-3.5 h-3.5" /> Block an IP</button>}>
      <ErrorNote error={error} />
      {loading ? <Loading /> : data?.length ? (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead><tr className="border-b border-gray-100">
              <th className={th}>IP</th><th className={th}>Reason</th><th className={th}>By</th><th className={th}>Blocked</th><th className={th}>Expires</th><th className={`${th} text-right`}>Action</th>
            </tr></thead>
            <tbody>
              {data.map((b) => (
                <tr key={b.id} className="border-b border-gray-50">
                  <td className={`${td} font-mono font-bold text-gray-900`}>{b.ip}</td>
                  <td className={`${td} text-gray-600`}>{b.reason || '—'}</td>
                  <td className={`${td} text-gray-500`}>{b.createdBy || '—'}</td>
                  <td className={`${td} whitespace-nowrap text-gray-500`}>{b.createdAt ? fmtDateTime(new Date(b.createdAt).toISOString()) : '—'}</td>
                  <td className={`${td} whitespace-nowrap font-bold text-gray-700`}>{b.expiresAt ? fmtDateTime(new Date(b.expiresAt).toISOString()) : 'Never'}</td>
                  <td className={`${td} text-right`}><button type="button" className={btn} disabled={busy === b.id} onClick={() => unblock(b)}><Unlock className="w-3.5 h-3.5" /> Unblock</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <EmptyState icon={ShieldCheck} message="No IPs are blocked." />}
    </SectionCard>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// DIALOGS
// ══════════════════════════════════════════════════════════════════════════════
const dialogCls = 'max-w-lg rounded-2xl p-5 sm:p-8 border-0 shadow-2xl bg-white dark:bg-[#1A1021] text-gray-900 dark:text-gray-100 border border-gray-100 dark:border-white/10 w-[95vw]';
const fieldCls = 'h-11 w-full px-3.5 rounded-2xl bg-gray-50 dark:bg-[#24162E] border border-gray-100 dark:border-white/10 text-sm outline-none focus:border-gray-300';
const labelCls = 'text-[10px] font-bold uppercase text-gray-500 dark:text-gray-400 tracking-wider ml-1';

export function BlockDialog({ open, initialIp, initialReason, onClose, onDone }) {
  const [ip, setIp] = useState(initialIp || '');
  const [reason, setReason] = useState(initialReason || '');
  const [hours, setHours] = useState('24');
  const [saving, setSaving] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await secApi('/blocklist', { method: 'POST', body: JSON.stringify({ ip: ip.trim(), reason, hours: Number(hours) }) });
      toast.success(`${ip} blocked`);
      onDone?.();
      onClose();
    } catch (err) { toast.error(err.message); } finally { setSaving(false); }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className={dialogCls}>
        <ThemeScope>
        <DialogHeader className="mb-2">
          <DialogTitle className="text-2xl font-bold tracking-tight flex items-center gap-2"><ShieldBan className="w-6 h-6 text-[#B0128F]" /> Block IP</DialogTitle>
          <DialogDescription className="text-xs text-gray-500">Every API request from this address will get 403 until the block expires or is lifted.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5"><label className={labelCls}>IP address</label>
            <input value={ip} onChange={(e) => setIp(e.target.value)} required placeholder="203.0.113.7 or 2001:db8::1" className={`${fieldCls} font-mono`} /></div>
          <div className="space-y-1.5"><label className={labelCls}>Reason</label>
            <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} placeholder="e.g. Brute-force against admin login" className={fieldCls} /></div>
          <div className="space-y-1.5"><label className={labelCls}>Duration</label>
            <select value={hours} onChange={(e) => setHours(e.target.value)} className={fieldCls}>
              <option value="1">1 hour</option><option value="24">24 hours</option><option value="168">7 days</option>
              <option value="720">30 days</option><option value="0">Permanent</option>
            </select></div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className={btn} onClick={onClose}>Cancel</button>
            <button type="submit" className={btnDanger} disabled={saving || !ip.trim()}><Ban className="w-3.5 h-3.5" /> {saving ? 'Blocking…' : 'Block IP'}</button>
          </div>
        </form>
        </ThemeScope>
      </DialogContent>
    </Dialog>
  );
}

export function IpDetailDialog({ ip, onClose, onBlock }) {
  const { data, error, loading } = usePolled(`/ips/${encodeURIComponent(ip)}`, { live: true, intervalMs: 8000 });
  const p = data?.profile;

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className={`${dialogCls} max-w-3xl max-h-[90vh] overflow-y-auto`}>
        <ThemeScope>
        <DialogHeader>
          <DialogTitle className="text-xl sm:text-2xl font-bold tracking-tight font-mono flex flex-wrap items-center gap-3">
            {ip}
            {data?.blocked && <span className="text-[10px] font-sans font-bold uppercase text-red-500 inline-flex items-center gap-1"><Ban className="w-3.5 h-3.5" /> Blocked</span>}
          </DialogTitle>
          <DialogDescription className="text-xs text-gray-500">Everything this address did since the API last started (up to 24 h).</DialogDescription>
        </DialogHeader>
        {error && <p className="text-xs font-bold text-red-500">{error}</p>}
        {loading ? <Loading /> : !p ? <EmptyState icon={Radar} message="No activity recorded for this IP." /> : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <ScoreMeter score={p.score} />
              {!data.blocked && <button type="button" className={btnDanger} onClick={() => onBlock(ip, `Threat score ${p.score}`)}><Ban className="w-3.5 h-3.5" /> Block this IP</button>}
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {[['Requests', p.total], ['4xx', p.s4xx], ['5xx', p.s5xx], ['Login fails', p.authFail + p.otpFail], ['Probes', p.probes + p.injections], ['429', p.s429]].map(([k, v]) => (
                <div key={k} className="rounded-2xl bg-gray-50 border border-gray-100 px-3 py-2">
                  <p className="text-[9px] font-bold uppercase tracking-wider text-gray-400">{k}</p>
                  <p className="text-base font-bold tabular-nums text-gray-900">{fmt(v)}</p>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div><p className={labelCls}>Accounts tried</p><p className="mt-1 text-gray-700 break-all">{p.emails.length ? p.emails.join(', ') : '—'}</p></div>
              <div><p className={labelCls}>Seen</p><p className="mt-1 text-gray-700">{fmtAgo(p.firstSeen)} → {fmtAgo(p.lastSeen)}</p></div>
              <div className="sm:col-span-2"><p className={labelCls}>User agents</p>
                <ul className="mt-1 space-y-0.5">{p.agents.map((a) => <li key={a} className="font-mono text-[10.5px] text-gray-600 break-all">{a}</li>)}</ul></div>
              <div className="sm:col-span-2"><p className={labelCls}>Endpoints touched</p>
                <div className="mt-1 flex flex-wrap gap-1">{p.paths.map((x) => <span key={x} className="font-mono text-[10px] px-2 py-0.5 rounded-md bg-gray-50 border border-gray-100 text-gray-700">{x}</span>)}</div></div>
            </div>
            {data.alerts.length > 0 && (
              <div><p className={labelCls}>Alerts</p>
                <ul className="mt-1 divide-y divide-gray-100">{data.alerts.map((a) => (
                  <li key={a.id} className="py-1.5 flex items-center justify-between gap-2 text-xs"><span className="font-bold text-gray-900">{a.title}</span><span className="flex items-center gap-2"><span className="text-gray-400">{fmtAgo(a.createdAt)}</span><SeverityChip severity={a.severity} /></span></li>
                ))}</ul></div>
            )}
            <div><p className={labelCls}>Recent requests</p>
              <div className="mt-1 max-h-64 overflow-y-auto rounded-2xl border border-gray-100">
                <table className="w-full text-[11px]"><tbody>
                  {data.requests.map((r) => (
                    <tr key={`${r.id}-${r.ts}`} className="border-b border-gray-50">
                      <td className="py-1.5 px-2 text-gray-400 tabular-nums whitespace-nowrap">{fmtTime(r.ts)}</td>
                      <td className="py-1.5 px-2 font-mono font-bold text-gray-700">{r.method}</td>
                      <td className="py-1.5 px-2 font-mono text-gray-900 break-all">{r.path}</td>
                      <td className="py-1.5 px-2"><StatusCode status={r.status} /></td>
                      <td className="py-1.5 px-2 text-right tabular-nums text-gray-500">{r.ms}ms</td>
                    </tr>
                  ))}
                </tbody></table>
              </div>
            </div>
            {data.events.length > 0 && (
              <div><p className={labelCls}>Security events</p>
                <ul className="mt-1 max-h-48 overflow-y-auto font-mono text-[10.5px] space-y-1">
                  {data.events.map((e) => <li key={e.id} className="flex gap-2"><span className="text-gray-400">{fmtTime(e.ts)}</span><LevelChip level={e.level} /><span className="font-bold text-gray-900">{e.event}</span><span className="text-gray-500 truncate">{eventSummary(e)}</span></li>)}
                </ul></div>
            )}
          </div>
        )}
        </ThemeScope>
      </DialogContent>
    </Dialog>
  );
}
