import {
  AreaChart, Area, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from 'recharts';
import {
  Activity, AlertOctagon, Ban, Bug, Cpu, Fingerprint, Gauge, KeyRound, Lock, Radar, ServerCrash,
  ShieldAlert, Timer, TrendingUp,
} from 'lucide-react';
import {
  ChartTooltip, EmptyState, KpiCard, ScoreMeter, SectionCard, SeverityChip, StatusCode,
  fmt, fmtAgo, fmtUptime, td, th, useChartTheme,
} from './ui';

const SIGNAL_ORDER = ['authFail', 'denied', 'limited'];
const hhmm = (t) => new Date(t).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

export default function OverviewTab({ data, onInspectIp, onGoto }) {
  const theme = useChartTheme();
  if (!data) return null;
  const { kpis, timeline, topThreats, topFailingRoutes, recentAlerts, system } = data;
  const [c1, c2, c3] = theme.series;
  const axisTick = { fontSize: 10, fill: theme.axis, fontWeight: 700 };
  const hasTraffic = timeline.some((p) => p.total > 0);
  const hasThreats = timeline.some((p) => p.authFail || p.denied || p.limited);

  return (
    <div className="space-y-6">
      {/* KPIs — traffic health */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard icon={Activity} label="Requests" value={kpis.requests} sub={`${fmt(kpis.uniqueIps)} unique IPs`} color="#920075" />
        <KpiCard icon={TrendingUp} label="Error rate" value={`${kpis.errorRate}%`} sub={`${fmt(kpis.notFound)} not-found`} color="#6366f1" />
        <KpiCard icon={ServerCrash} label="Server errors" value={kpis.serverErrors} sub="5xx responses" color="#dc3c3d" tone={kpis.serverErrors > 0 ? 'bad' : undefined} />
        <KpiCard icon={Timer} label="Latency p95" value={`${kpis.p95} ms`} sub={`p50 ${kpis.p50} · p99 ${kpis.p99} ms`} color="#D4AF37" />
      </div>
      {/* KPIs — threat signals */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard icon={KeyRound} label="Failed logins" value={kpis.authFailures} sub="Wrong password / wrong portal" color="#920075" tone={kpis.authFailures >= 10 ? 'bad' : undefined} />
        <KpiCard icon={Lock} label="Denied" value={kpis.denied} sub="401 / 403 outside sign-in" color="#A8770A" />
        <KpiCard icon={Gauge} label="Rate-limited" value={kpis.rateLimited} sub={`${fmt(kpis.blocked)} blocked by IP rule`} color="#4F52D9" />
        <button type="button" onClick={() => onGoto('alerts')} className="text-left">
          <KpiCard icon={AlertOctagon} label="Open alerts" value={kpis.openAlerts}
            sub={kpis.criticalAlerts ? `${kpis.criticalAlerts} high / critical` : `${fmt(kpis.suspiciousIps)} suspicious IPs`}
            color="#dc3c3d" tone={kpis.criticalAlerts ? 'bad' : undefined} />
        </button>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <SectionCard title="Request volume" subtitle={`All API traffic · per ${Math.round(data.stepMs / 60000)} min`} icon={Activity} color="#920075">
          {hasTraffic ? (
            <ResponsiveContainer width="100%" height={240}>
              <AreaChart data={timeline} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="secVol" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={c1} stopOpacity={0.22} />
                    <stop offset="95%" stopColor={c1} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={theme.grid} />
                <XAxis dataKey="t" tickFormatter={hhmm} tick={axisTick} axisLine={false} tickLine={false} minTickGap={28} />
                <YAxis tick={axisTick} axisLine={false} tickLine={false} allowDecimals={false} width={44} />
                <Tooltip content={<ChartTooltip labelFormatter={hhmm} />} cursor={{ stroke: theme.cursor, strokeWidth: 1 }} />
                <Area type="monotone" dataKey="total" name="Requests" stroke={c1} strokeWidth={2} fill="url(#secVol)" activeDot={{ r: 4, strokeWidth: 2, stroke: '#fff' }} />
              </AreaChart>
            </ResponsiveContainer>
          ) : <EmptyState icon={Activity} message="No traffic recorded in this window yet." />}
        </SectionCard>

        <SectionCard title="Threat signals" subtitle="Failed logins, denials and rate-limit hits" icon={ShieldAlert} color="#dc3c3d">
          {hasThreats ? (
            <ResponsiveContainer width="100%" height={240}>
              <LineChart data={timeline} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={theme.grid} />
                <XAxis dataKey="t" tickFormatter={hhmm} tick={axisTick} axisLine={false} tickLine={false} minTickGap={28} />
                <YAxis tick={axisTick} axisLine={false} tickLine={false} allowDecimals={false} width={44} />
                <Tooltip content={<ChartTooltip labelFormatter={hhmm} />} cursor={{ stroke: theme.cursor, strokeWidth: 1 }} />
                <Legend iconType="circle" iconSize={8} wrapperStyle={{ paddingTop: 6 }} itemSorter={(item) => SIGNAL_ORDER.indexOf(item.dataKey)}
                  formatter={(v) => <span className="text-gray-500" style={{ fontSize: 11, fontWeight: 700 }}>{v}</span>} />
                <Line type="monotone" dataKey="authFail" name="Failed logins" stroke={c1} strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
                <Line type="monotone" dataKey="denied" name="Denied (401/403)" stroke={c2} strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
                <Line type="monotone" dataKey="limited" name="Rate-limited (429)" stroke={c3} strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
              </LineChart>
            </ResponsiveContainer>
          ) : <EmptyState icon={ShieldAlert} message="Quiet — no failed logins, denials or rate-limit hits in this window." />}
        </SectionCard>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
        <div className="xl:col-span-3">
          <SectionCard title="Top threat sources" subtitle="IPs ranked by behaviour score" icon={Radar} color="#920075"
            extra={<button type="button" onClick={() => onGoto('threats')} className="text-[11px] font-bold text-[#B0128F] hover:opacity-70">All IPs →</button>}
            bodyClass="p-0">
            {topThreats.length ? (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead><tr className="border-b border-gray-100">
                    <th className={th}>IP</th><th className={th}>Score</th><th className={`${th} text-right`}>Req</th>
                    <th className={`${th} text-right`}>Fails</th><th className={th}>Seen</th>
                  </tr></thead>
                  <tbody>
                    {topThreats.map((p) => (
                      <tr key={p.ip} onClick={() => onInspectIp(p.ip)} className="border-b border-gray-50 hover:bg-gray-50 cursor-pointer">
                        <td className={`${td} font-mono font-bold text-gray-900`}>{p.ip}{p.blocked && <Ban className="inline w-3 h-3 ml-1.5 text-red-500" aria-label="blocked" />}</td>
                        <td className={td}><ScoreMeter score={p.score} /></td>
                        <td className={`${td} text-right tabular-nums text-gray-700`}>{fmt(p.total)}</td>
                        <td className={`${td} text-right tabular-nums text-gray-700`}>{p.authFail + p.otpFail}</td>
                        <td className={`${td} text-gray-500 whitespace-nowrap`}>{fmtAgo(p.lastSeen)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <EmptyState icon={Radar} message="No IP activity in this window." />}
          </SectionCard>
        </div>

        <div className="xl:col-span-2">
          <SectionCard title="Latest alerts" subtitle="Detections from the rule engine" icon={AlertOctagon} color="#dc3c3d"
            extra={<button type="button" onClick={() => onGoto('alerts')} className="text-[11px] font-bold text-[#B0128F] hover:opacity-70">Triage →</button>}
            bodyClass="p-2 sm:p-3">
            {recentAlerts.length ? (
              <ul className="divide-y divide-gray-100">
                {recentAlerts.map((a) => (
                  <li key={a.id} className="px-2 py-2.5 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-gray-900 truncate">{a.title}</p>
                      <p className="text-[10.5px] text-gray-500 font-mono truncate">{a.ip || a.subject} · {fmtAgo(a.createdAt)}</p>
                    </div>
                    <SeverityChip severity={a.severity} />
                  </li>
                ))}
              </ul>
            ) : <EmptyState icon={AlertOctagon} message="No alerts raised. The rule engine is watching." />}
          </SectionCard>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <SectionCard title="Failing routes" subtitle="Endpoints returning 4xx / 5xx" icon={Bug} color="#A8770A" bodyClass="p-0">
          {topFailingRoutes.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-gray-100"><th className={th}>Route</th><th className={th}>Statuses</th><th className={`${th} text-right`}>Count</th></tr></thead>
                <tbody>
                  {topFailingRoutes.map((r) => (
                    <tr key={r.route} className="border-b border-gray-50">
                      <td className={`${td} font-mono text-[11px] text-gray-900 break-all`}>{r.route}</td>
                      <td className={td}><div className="flex flex-wrap gap-1">{Object.entries(r.statuses).map(([s, n]) => <span key={s} className="inline-flex items-center gap-1"><StatusCode status={Number(s)} /><span className="text-[10px] text-gray-500">×{n}</span></span>)}</div></td>
                      <td className={`${td} text-right font-bold tabular-nums text-gray-900`}>{r.count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <EmptyState icon={Bug} message="No failing routes in this window." />}
        </SectionCard>

        <SectionCard title="System health" subtitle={`API process · Node ${system.node}`} icon={Cpu} color="#4F52D9">
          <dl className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {[
              ['Uptime', fmtUptime(system.uptimeSec)],
              ['Memory (RSS)', `${system.rssMb} MB`],
              ['Heap', `${system.heapUsedMb} / ${system.heapTotalMb} MB`],
              ['Event loop p99', system.eventLoopP99Ms == null ? '—' : `${system.eventLoopP99Ms} ms`],
              ['Load avg', system.loadAvg?.length ? system.loadAvg.join(' · ') : '—'],
              ['Avg latency', `${kpis.avgMs} ms`],
              ['Slow (>2s)', fmt(kpis.slow)],
              ['Blocklisted IPs', fmt(system.blocklisted)],
              ['Tracked IPs', fmt(system.buffered.ips)],
            ].map(([k, v]) => (
              <div key={k} className="rounded-2xl bg-gray-50 border border-gray-100 px-3 py-2.5">
                <dt className="text-[9.5px] font-bold uppercase tracking-wider text-gray-400">{k}</dt>
                <dd className="text-sm font-bold text-gray-900 tabular-nums mt-0.5">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 text-[10.5px] text-gray-400 flex items-center gap-1.5">
            <Fingerprint className="w-3.5 h-3.5" /> Telemetry since {new Date(system.monitorSince).toLocaleString('en-IN')} ·
            buffer {fmt(system.buffered.requests)} requests / {fmt(system.buffered.events)} events
          </p>
        </SectionCard>
      </div>
    </div>
  );
}
