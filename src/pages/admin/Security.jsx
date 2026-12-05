import { useState } from 'react';
import {
  AlertOctagon, FileClock, LayoutDashboard, ListTree, Radar, RefreshCw, ScrollText, ShieldBan, ShieldHalf, UserCog,
} from 'lucide-react';
import DashboardSkeleton from '../../components/skeletons/DashboardSkeleton';
import OverviewTab from '../../components/admin/security/OverviewTab';
import {
  AccessTab, AlertsTab, AuditTab, BlockDialog, BlocklistTab, IpDetailDialog, LogsTab, RequestsTab, ThreatsTab,
} from '../../components/admin/security/SecurityTabs';
import { usePolled } from '../../components/admin/security/useSecurityApi';
import { Segmented, fmtTime } from '../../components/admin/security/ui';

const TABS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'alerts', label: 'Alerts', icon: AlertOctagon },
  { id: 'threats', label: 'Threats', icon: Radar },
  { id: 'logs', label: 'Live Logs', icon: ScrollText },
  { id: 'requests', label: 'Requests', icon: ListTree },
  { id: 'access', label: 'Access', icon: UserCog },
  { id: 'audit', label: 'Audit Trail', icon: FileClock },
  { id: 'blocklist', label: 'Blocklist', icon: ShieldBan },
];

/**
 * Admin → Blue Team. Threat detection, live logs, request forensics, access
 * control and incident response (IP blocks, unlocks, forced sign-outs) over
 * the API's own telemetry (backend: lib/securityMonitor.js, /api/security).
 */
export default function AdminSecurity() {
  const [tab, setTab] = useState('overview');
  const [win, setWin] = useState('1h');
  const [live, setLive] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const [inspectIp, setInspectIp] = useState(null);
  const [block, setBlock] = useState(null); // { ip, reason }

  const overview = usePolled(`/overview?window=${win}`, { live, reloadKey, intervalMs: 10000 });
  const refresh = () => setReloadKey((k) => k + 1);
  const openBlock = (ip, reason) => setBlock({ ip: ip || '', reason: reason || '' });
  const openAlerts = overview.data?.kpis?.openAlerts || 0;
  const shared = { live, reloadKey, onInspectIp: setInspectIp, onBlock: openBlock };

  return (
    <div className="bg-transparent min-h-screen space-y-6 max-w-full overflow-hidden">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl sm:text-4xl font-bold text-gray-900 tracking-tight flex items-center gap-3">
            <ShieldHalf className="w-8 h-8 text-[#920075]" /> <span>Blue Team</span>
          </h1>
          <p className="text-xs text-gray-400 font-medium mt-1">Threat detection, live logs and incident response</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button type="button" onClick={() => setLive((v) => !v)} aria-pressed={live}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-2xl border text-xs font-bold transition-all ${
              live ? 'bg-emerald-50 border-emerald-100 text-emerald-700' : 'border-gray-200 text-gray-500 hover:bg-gray-50'}`}>
            <span className={`w-2 h-2 rounded-full ${live ? 'bg-emerald-500 animate-pulse' : 'bg-gray-300'}`} />
            {live ? 'Live' : 'Paused'}
            {overview.updatedAt && <span className="font-medium opacity-70 tabular-nums">· {fmtTime(overview.updatedAt.toISOString())}</span>}
          </button>
          <button type="button" onClick={refresh}
            className="flex items-center gap-2 px-3.5 py-2 rounded-2xl border border-gray-200 text-xs font-bold text-gray-700 hover:bg-gray-50 transition-all">
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
          {tab === 'overview' && (
            <Segmented value={win} onChange={setWin} options={[{ v: '15m', l: '15m' }, { v: '1h', l: '1h' }, { v: '6h', l: '6h' }, { v: '24h', l: '24h' }]} />
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 bg-gray-50 rounded-2xl p-1.5 border border-gray-100 overflow-x-auto">
        {TABS.map((t) => {
          const Icon = t.icon;
          return (
            <button key={t.id} type="button" onClick={() => setTab(t.id)}
              className={`flex items-center gap-2 px-3.5 sm:px-4 py-2.5 rounded-xl text-[10.5px] font-bold uppercase tracking-wider whitespace-nowrap transition-all ${
                tab === t.id ? 'bg-white shadow-sm text-[#E83D6E] border border-gray-100' : 'text-gray-400 hover:text-gray-600'}`}>
              <Icon className="w-3.5 h-3.5" /> {t.label}
              {t.id === 'alerts' && openAlerts > 0 && (
                <span className="ml-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#B0128F] text-white text-[9.5px] flex items-center justify-center tabular-nums">{openAlerts}</span>
              )}
            </button>
          );
        })}
      </div>

      {overview.error && tab === 'overview' && (
        <p className="text-xs font-bold text-red-500">Couldn't load telemetry: {overview.error}</p>
      )}

      {tab === 'overview' && (overview.loading && !overview.data
        ? <DashboardSkeleton />
        : <OverviewTab data={overview.data} onInspectIp={setInspectIp} onGoto={setTab} />)}
      {tab === 'alerts' && <AlertsTab {...shared} />}
      {tab === 'threats' && <ThreatsTab {...shared} />}
      {tab === 'logs' && <LogsTab {...shared} />}
      {tab === 'requests' && <RequestsTab {...shared} />}
      {tab === 'access' && <AccessTab {...shared} />}
      {tab === 'audit' && <AuditTab reloadKey={reloadKey} />}
      {tab === 'blocklist' && <BlocklistTab reloadKey={reloadKey} onBlock={openBlock} onChanged={refresh} />}

      {inspectIp && <IpDetailDialog key={inspectIp} ip={inspectIp} onClose={() => setInspectIp(null)} onBlock={openBlock} />}
      {block && (
        <BlockDialog key={`${block.ip}|${block.reason}`} open initialIp={block.ip} initialReason={block.reason}
          onClose={() => setBlock(null)} onDone={refresh} />
      )}
    </div>
  );
}
