/* eslint-disable react-refresh/only-export-components */
/**
 * Building blocks for Admin → Blue Team. Same card / KPI / tab / table language
 * as Cookies & Events (pages/admin/CookiesAnalytics.jsx) so the console reads
 * as part of the portal, light and dark.
 */
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { AlertOctagon, AlertTriangle, Info, ShieldAlert, CircleDot } from 'lucide-react';

// ── formatting ────────────────────────────────────────────────────────────────
export const fmt = (n) => {
  if (n == null || Number.isNaN(n)) return '0';
  if (typeof n === 'string') return n;
  if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
  if (n >= 10000) return `${(n / 1000).toFixed(1)}K`;
  return n.toLocaleString('en-IN');
};
export const fmtTime = (iso) => (iso ? new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—');
export const fmtDateTime = (iso) => (iso ? new Date(iso).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');
export const fmtAgo = (iso) => {
  if (!iso) return '—';
  const s = Math.max(0, Math.round((Date.now() - (typeof iso === 'number' ? iso : Date.parse(iso))) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
};
export const fmtUptime = (sec = 0) => {
  const d = Math.floor(sec / 86400); const h = Math.floor((sec % 86400) / 3600); const m = Math.floor((sec % 3600) / 60);
  return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m`;
};

export function exportCSV(filename, rows, headers) {
  const cell = (v) => JSON.stringify(v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : v);
  const csv = [headers.join(','), ...rows.map((r) => headers.map((h) => cell(r[h])).join(','))].join('\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

// ── chart palette (validated with the dataviz validator, light + dark) ───────
// light on #ffffff, dark on the portal's #1A1021 card surface — every slot
// clears 3:1 contrast and the CVD / normal-vision separation checks.
const SERIES = {
  light: ['#920075', '#A8770A', '#4F52D9'],
  dark: ['#E04BB4', '#C0901A', '#8B8EF5'],
};
const isDark = () => typeof document !== 'undefined' && document.documentElement.classList.contains('dark');

/** Series colours + recessive axis/grid inks for the current portal theme. */
export function useChartTheme() {
  const [dark, setDark] = useState(isDark);
  useEffect(() => {
    const obs = new MutationObserver(() => setDark(isDark()));
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => obs.disconnect();
  }, []);
  return {
    dark,
    series: SERIES[dark ? 'dark' : 'light'],
    grid: dark ? 'rgba(255,255,255,0.07)' : '#F0ECE4',
    axis: dark ? '#9CA3AF' : '#9a8f86',
    cursor: dark ? 'rgba(255,255,255,0.25)' : 'rgba(43,11,51,0.18)',
  };
}

/**
 * Dialogs render in a portal outside the portal's `.dark-theme` root, so the
 * theme's colour remaps don't reach them. Re-open the scope inside the dialog
 * (transparent, so the dialog keeps its own surface).
 */
export function ThemeScope({ children, className = '' }) {
  const { dark } = useChartTheme();
  return <div className={`${dark ? 'dark-theme' : ''} ${className}`} style={{ background: 'transparent' }}>{children}</div>;
}

export function ChartTooltip({ active, payload, label, labelFormatter }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-white border border-gray-100 rounded-2xl shadow-xl px-3 py-2.5 text-xs font-bold text-gray-900">
      <p className="text-gray-500 mb-1.5 text-[10px] uppercase tracking-wider">{labelFormatter ? labelFormatter(label) : label}</p>
      {payload.map((p) => (
        <p key={p.dataKey} className="flex items-center gap-2 text-gray-700">
          <span className="w-2 h-2 rounded-full inline-block" style={{ background: p.color || p.stroke }} />
          {p.name}: <strong className="text-gray-900 tabular-nums">{fmt(p.value)}</strong>
        </p>
      ))}
    </div>
  );
}

// ── severity / status chips (icon + label, never colour alone) ──────────────
const SEVERITY = {
  critical: { color: '#dc3c3d', icon: AlertOctagon, label: 'Critical' },
  high: { color: '#e0662b', icon: ShieldAlert, label: 'High' },
  medium: { color: '#c48a00', icon: AlertTriangle, label: 'Medium' },
  low: { color: '#6b7280', icon: Info, label: 'Low' },
};
export function SeverityChip({ severity }) {
  const s = SEVERITY[severity] || SEVERITY.low;
  const Icon = s.icon;
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider whitespace-nowrap"
      style={{ color: s.color, background: `${s.color}1A` }}>
      <Icon className="w-3 h-3" /> {s.label}
    </span>
  );
}

const LEVEL = { error: '#dc3c3d', warn: '#c48a00', info: '#4F52D9' };
export function LevelChip({ level }) {
  const c = LEVEL[level] || '#6b7280';
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider font-mono"
      style={{ color: c, background: `${c}1A` }}>
      <CircleDot className="w-2.5 h-2.5" /> {level}
    </span>
  );
}

export function StatusCode({ status }) {
  const c = status >= 500 ? '#dc3c3d' : status === 429 ? '#e0662b' : status >= 400 ? '#c48a00' : status >= 300 ? '#6b7280' : '#0a8f1f';
  return <span className="font-mono font-bold text-[11px] px-1.5 py-0.5 rounded-md" style={{ color: c, background: `${c}14` }}>{status}</span>;
}

/** 0–100 threat score as a small labelled meter. */
export function ScoreMeter({ score }) {
  const c = score >= 70 ? '#dc3c3d' : score >= 40 ? '#e0662b' : score >= 15 ? '#c48a00' : '#9ca3af';
  const label = score >= 70 ? 'Hostile' : score >= 40 ? 'Suspicious' : score >= 15 ? 'Watch' : 'Normal';
  return (
    <div className="flex items-center gap-2 min-w-[120px]">
      <div className="h-1.5 flex-1 rounded-full bg-gray-100 overflow-hidden">
        <div className="h-full rounded-full" style={{ width: `${Math.max(4, score)}%`, background: c }} />
      </div>
      <span className="text-[10px] font-bold tabular-nums w-6 text-right text-gray-900">{score}</span>
      <span className="text-[9px] font-bold uppercase tracking-wider w-16" style={{ color: c }}>{label}</span>
    </div>
  );
}

// ── layout pieces ─────────────────────────────────────────────────────────────
export function KpiCard({ icon: Icon, label, value, sub, color = '#920075', tone }) {
  const toneCls = tone === 'bad' ? 'ring-1 ring-red-200' : '';
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
      className={`bg-white rounded-3xl border border-gray-100 shadow-sm p-4 sm:p-5 flex flex-col gap-3 ${toneCls}`}>
      <div className="w-10 h-10 rounded-2xl flex items-center justify-center" style={{ background: `${color}18` }}>
        <Icon className="w-5 h-5" style={{ color }} />
      </div>
      <p className="font-bold text-2xl sm:text-[1.7rem] text-gray-900 tracking-tight tabular-nums">{typeof value === 'number' ? fmt(value) : value}</p>
      <div>
        <p className="text-[10.5px] font-bold text-gray-500 uppercase tracking-wider">{label}</p>
        {sub && <p className="text-[10px] text-gray-400 mt-0.5">{sub}</p>}
      </div>
    </motion.div>
  );
}

export function SectionCard({ title, subtitle, icon: Icon, color = '#920075', children, extra, bodyClass = 'p-4 sm:p-6' }) {
  return (
    <div className="bg-white rounded-3xl border border-gray-100 shadow-sm overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 pt-5 pb-4 border-b border-gray-100">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ background: `${color}18` }}>
            <Icon className="w-4 h-4" style={{ color }} />
          </div>
          <div>
            <h3 className="font-bold text-sm text-gray-900">{title}</h3>
            {subtitle && <p className="text-[10px] text-gray-400 font-medium">{subtitle}</p>}
          </div>
        </div>
        {extra}
      </div>
      <div className={bodyClass}>{children}</div>
    </div>
  );
}

export function EmptyState({ icon: Icon = Info, message }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-center gap-3">
      <div className="w-12 h-12 rounded-2xl bg-gray-50 flex items-center justify-center">
        <Icon className="w-6 h-6 text-gray-400" />
      </div>
      <p className="text-xs font-bold text-gray-400 max-w-xs">{message}</p>
    </div>
  );
}

/** Pill segmented control — same look as the analytics range selector. */
export function Segmented({ value, onChange, options }) {
  return (
    <div className="flex items-center gap-1 bg-gray-50 rounded-2xl p-1 border border-gray-100">
      {options.map((o) => (
        <button key={o.v} type="button" onClick={() => onChange(o.v)}
          className={`px-2.5 sm:px-3 py-1.5 rounded-xl text-[10px] font-bold uppercase tracking-wider transition-all whitespace-nowrap ${
            value === o.v ? 'bg-white shadow-sm text-[#E83D6E] border border-gray-100' : 'text-gray-400 hover:text-gray-600'}`}>
          {o.l}
        </button>
      ))}
    </div>
  );
}

export function SearchInput({ value, onChange, placeholder }) {
  return (
    <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder}
      className="h-9 w-full sm:w-64 px-3.5 rounded-xl border border-gray-200 bg-gray-50 text-xs font-medium text-gray-900 placeholder:text-gray-400 outline-none focus:border-gray-300" />
  );
}

export const btn = 'inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 text-[11px] font-bold text-gray-700 hover:bg-gray-50 transition-all disabled:opacity-50';
export const btnDanger = 'inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-bold text-white bg-[#B0128F] hover:bg-[#920075] transition-all disabled:opacity-50';
export const th = 'text-left py-3 px-3 text-[10px] font-bold text-gray-400 uppercase tracking-wider whitespace-nowrap';
export const td = 'py-2.5 px-3 align-top';
