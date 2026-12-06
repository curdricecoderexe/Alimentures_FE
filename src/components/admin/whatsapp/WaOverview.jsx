import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, LabelList,
} from 'recharts';
import {
  RefreshCw, Hand, MessageSquare, Reply, Users, Megaphone, Smartphone, ChevronRight, Table2, LineChart as LineIcon, CircleCheck, TriangleAlert,
} from 'lucide-react';
import { waApi, notifyError, prettyNumber, initials, fmtWhen } from '../../../lib/whatsappApi';
import { Card, Loading, Pill } from './waUi';
import { CAMPAIGN_STATUS, pct, useIsDark } from './waMeta';

const REASONS = {
  customer_request: 'Asked for a person',
  bot_unsure: "Bot couldn't answer",
  media: 'Sent a photo / file',
  bulk: 'Bulk / corporate enquiry',
  bot_off: 'Bot switched off',
  flow: 'Chose a team option',
  payment_issue: 'Payment problem',
  complaint: 'Complaint',
  order_problem: 'Problem with an order',
  other: 'Other',
};

// Categorical slots 1–2 of the validated reference palette, stepped per theme.
const SERIES = {
  light: { received: '#257de0', replies: '#f47230', grid: '#eeeeee', axis: '#8a8a8a', surface: '#ffffff' },
  dark: { received: '#338ced', replies: '#e76624', grid: '#2c2c2c', axis: '#9c9c9c', surface: '#191919' },
};

const sum = (rows, k) => rows.reduce((s, r) => s + (r[k] || 0), 0);
const dayShort = (d) => new Date(`${d}T00:00:00+05:30`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });

function Kpi({ icon: Icon, label, value, sub, tone = 'default', onClick }) {
  const toneCls = tone === 'warn' ? 'text-amber-700' : 'text-gray-900';
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag onClick={onClick} className={`text-left bg-white rounded-2xl border border-gray-100 shadow-sm p-4 ${onClick ? 'hover:border-[#C41E6B]/40 transition-colors' : ''}`}>
      <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400 flex items-center gap-1.5"><Icon className="h-3.5 w-3.5" /> {label}</p>
      <p className={`text-2xl sm:text-3xl font-bold mt-2 tabular-nums ${toneCls}`}>{value}</p>
      {sub && <p className="text-xs text-gray-500 mt-1">{sub}</p>}
    </Tag>
  );
}

function delta(now, before) {
  if (!before) return now ? 'new this week' : 'no change';
  const d = Math.round(((now - before) / before) * 100);
  return d === 0 ? 'same as last week' : `${d > 0 ? '+' : ''}${d}% vs last week`;
}

function ChartTip({ active, payload, label, colors }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl bg-white border border-gray-100 shadow-lg px-3 py-2 text-xs">
      <p className="font-bold text-gray-900 mb-1">{dayShort(label)}</p>
      {payload.map((p) => (
        <p key={p.dataKey} className="flex items-center gap-2 text-gray-600">
          <span className="inline-block h-0.5 w-3 rounded" style={{ background: colors[p.dataKey] }} />
          {p.name}: <span className="font-bold text-gray-900 tabular-nums">{p.value}</span>
        </p>
      ))}
    </div>
  );
}

/**
 * End-of-line label: the series name next to its last point (direct labelling).
 * `below` puts it under the point, so the two labels never sit on top of each other.
 */
const endLabel = (name, color, count, below) => function EndLabel({ x, y, index }) {
  if (index !== count - 1) return null;
  return <text x={x + 8} y={y + (below ? 14 : -4)} fontSize={11} fontWeight={700} fill={color}>{name}</text>;
};

export default function WaOverview({ onOpenChat, onOpenTab }) {
  const [stats, setStats] = useState(null);
  const [conn, setConn] = useState(null);
  const [loading, setLoading] = useState(false);
  const [asTable, setAsTable] = useState(false);
  const dark = useIsDark();
  const colors = SERIES[dark ? 'dark' : 'light'];

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [s, o] = await Promise.all([waApi('/stats?days=14'), waApi('/overview').catch(() => null)]);
      setStats(s);
      setConn(o);
    } catch (e) {
      notifyError(e);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const rows = useMemo(() => (stats?.series || []).map((d) => ({ ...d, replies: d.bot + d.staff })), [stats]);
  if (!stats) return <Loading label="Loading WhatsApp overview…" />;

  const last7 = rows.slice(-7);
  const prev7 = rows.slice(-14, -7);
  const received = sum(last7, 'in');
  const bot = sum(last7, 'bot');
  const team = sum(last7, 'staff');
  const handoffs = sum(last7, 'handoffs');
  const newChats = sum(last7, 'newChats');
  const sentAll = sum(last7, 'out');
  const delivered = sum(last7, 'delivered');
  const read = sum(last7, 'read');
  const failed = sum(last7, 'failed');
  const c = stats.conversations;
  const phone = conn?.phone?.ok ? conn.phone : null;
  const connected = conn?.configured?.token && conn?.configured?.phoneNumberId && conn?.configured?.appSecret && conn?.configured?.verifyToken;
  const quietPeriod = !rows.some((r) => r.in || r.out);
  const lastRow = rows[rows.length - 1] || {};
  const receivedBelow = (lastRow.in || 0) <= (lastRow.replies || 0);

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <Kpi icon={Hand} label="Waiting for a reply" value={c.needsHuman} tone={c.needsHuman ? 'warn' : 'default'} sub={c.needsHuman ? 'Open the inbox to reply' : 'All caught up'} onClick={() => onOpenTab('inbox')} />
        <Kpi icon={MessageSquare} label="Messages received" value={received.toLocaleString('en-IN')} sub={`Last 7 days · ${delta(received, sum(prev7, 'in'))}`} />
        <Kpi icon={Reply} label="Replies sent" value={(bot + team).toLocaleString('en-IN')} sub={`Bot ${bot.toLocaleString('en-IN')} · Team ${team.toLocaleString('en-IN')}`} />
        <Kpi icon={Users} label="New chats" value={newChats.toLocaleString('en-IN')} sub={`${handoffs} handed to the team`} />
        <Kpi icon={Megaphone} label="Campaign messages" value={sum(last7, 'campaign').toLocaleString('en-IN')} sub="Last 7 days" onClick={() => onOpenTab('campaigns')} />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 sm:gap-5">
        <Card
          className="xl:col-span-2"
          icon={LineIcon}
          title="Messages, last 14 days"
          hint="Customer messages received, and replies from the bot and your team (campaigns not included)."
          right={(
            <div className="flex items-center gap-1.5">
              <button onClick={() => setAsTable((v) => !v)} className="h-8 px-2.5 rounded-lg border border-gray-200 text-[11px] font-bold text-gray-500 hover:text-[#C41E6B] inline-flex items-center gap-1" aria-pressed={asTable}>
                {asTable ? <LineIcon className="h-3.5 w-3.5" /> : <Table2 className="h-3.5 w-3.5" />} {asTable ? 'Chart' : 'Table'}
              </button>
              <button onClick={load} className="h-8 w-8 rounded-lg border border-gray-200 text-gray-500 hover:text-[#C41E6B] flex items-center justify-center" aria-label="Refresh"><RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /></button>
            </div>
          )}
        >
          <div className="flex items-center gap-4 text-xs font-semibold text-gray-600 mb-2" aria-hidden={asTable}>
            <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 rounded" style={{ background: colors.received }} /> Received</span>
            <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 rounded" style={{ background: colors.replies }} /> Replies sent</span>
          </div>
          {asTable ? (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="text-left text-gray-400"><th className="py-1.5 font-bold">Day</th><th className="font-bold text-right">Received</th><th className="font-bold text-right">Bot</th><th className="font-bold text-right">Team</th><th className="font-bold text-right">New chats</th><th className="font-bold text-right">Handed over</th><th className="font-bold text-right">Campaign</th></tr></thead>
                <tbody>
                  {[...rows].reverse().map((r) => (
                    <tr key={r.date} className="border-t border-gray-50 tabular-nums text-gray-700">
                      <td className="py-1.5 font-semibold">{dayShort(r.date)}</td><td className="text-right">{r.in}</td><td className="text-right">{r.bot}</td><td className="text-right">{r.staff}</td><td className="text-right">{r.newChats}</td><td className="text-right">{r.handoffs}</td><td className="text-right">{r.campaign}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="h-64 relative">
              {quietPeriod && <p className="absolute inset-0 flex items-center justify-center text-xs font-semibold text-gray-400 z-10 pointer-events-none">No WhatsApp messages in the last 14 days yet</p>}
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={rows} margin={{ top: 8, right: 84, bottom: 0, left: -18 }}>
                  <CartesianGrid stroke={colors.grid} strokeWidth={1} vertical={false} />
                  <XAxis dataKey="date" tickFormatter={dayShort} tick={{ fontSize: 11, fill: colors.axis }} axisLine={{ stroke: colors.grid }} tickLine={false} interval="preserveStartEnd" minTickGap={18} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: colors.axis }} axisLine={false} tickLine={false} width={44} />
                  <Tooltip content={<ChartTip colors={colors} />} cursor={{ stroke: colors.axis, strokeWidth: 1, strokeDasharray: '0' }} />
                  <Line type="monotone" dataKey="in" name="Received" stroke={colors.received} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" dot={false} activeDot={{ r: 5, strokeWidth: 2, stroke: colors.surface, fill: colors.received }} isAnimationActive={false}>
                    <LabelList content={endLabel('Received', colors.received, rows.length, receivedBelow)} />
                  </Line>
                  <Line type="monotone" dataKey="replies" name="Replies sent" stroke={colors.replies} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" dot={false} activeDot={{ r: 5, strokeWidth: 2, stroke: colors.surface, fill: colors.replies }} isAnimationActive={false}>
                    <LabelList content={endLabel('Replies', colors.replies, rows.length, !receivedBelow)} />
                  </Line>
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card icon={Hand} title="Waiting for your team" hint={c.needsHuman ? 'Oldest first — tap to open the chat.' : 'Nobody is waiting right now.'}>
          {!stats.waiting.length ? (
            <p className="text-sm text-gray-400 flex items-center gap-2"><CircleCheck className="h-4 w-4 text-emerald-500" /> All caught up</p>
          ) : (
            <ul className="-mx-2">
              {stats.waiting.map((w) => (
                <li key={w.waId}>
                  <button onClick={() => onOpenChat(w.waId)} className="w-full flex items-center gap-3 px-2 py-2.5 rounded-xl hover:bg-gray-50 text-left">
                    <span className="w-9 h-9 rounded-full bg-amber-50 text-amber-700 text-xs font-bold flex items-center justify-center shrink-0">{initials(w.name, w.waId)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-bold text-gray-900 truncate">{w.name || prettyNumber(w.waId)}</span>
                      <span className="block text-[11px] text-gray-500 truncate">{REASONS[w.handoffReason] || 'Needs help'} · {fmtWhen(w.handoffAt || w.lastMessageAt)}</span>
                    </span>
                    <ChevronRight className="h-4 w-4 text-gray-300 shrink-0" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 sm:gap-5">
        <Card
          className="xl:col-span-2"
          icon={Megaphone}
          title="Recent campaigns"
          right={<button onClick={() => onOpenTab('campaigns')} className="text-xs font-bold text-[#C41E6B] hover:underline shrink-0">All campaigns</button>}
        >
          {!stats.campaigns.length ? (
            <p className="text-sm text-gray-400">No campaigns yet. Send an approved template to your customers from the Campaigns tab.</p>
          ) : (
            <div className="overflow-x-auto -mx-1">
              <table className="w-full text-sm min-w-[520px]">
                <thead><tr className="text-left text-[11px] uppercase tracking-wider text-gray-400"><th className="px-1 py-1.5 font-bold">Campaign</th><th className="font-bold">Status</th><th className="font-bold text-right">Sent</th><th className="font-bold text-right">Delivered</th><th className="font-bold text-right">Read</th><th className="font-bold text-right px-1">Replied</th></tr></thead>
                <tbody>
                  {stats.campaigns.map((k) => (
                    <tr key={k.id} onClick={() => onOpenTab('campaigns', { campaign: k.id })} className="border-t border-gray-50 cursor-pointer hover:bg-gray-50/60">
                      <td className="px-1 py-2.5"><span className="font-bold text-gray-900 block truncate max-w-[220px]">{k.name}</span><span className="text-[11px] text-gray-400">{fmtWhen(k.startedAt || k.scheduledAt || k.createdAt)}</span></td>
                      <td><Pill meta={CAMPAIGN_STATUS[k.status]} fallback={k.status} /></td>
                      <td className="text-right tabular-nums">{k.counts.sent.toLocaleString('en-IN')}</td>
                      <td className="text-right tabular-nums">{pct(k.counts.delivered, k.counts.sent)}</td>
                      <td className="text-right tabular-nums">{pct(k.counts.read, k.counts.sent)}</td>
                      <td className="text-right tabular-nums px-1">{k.counts.replied.toLocaleString('en-IN')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card icon={Smartphone} title="WhatsApp number" right={<button onClick={() => onOpenTab('connection')} className="text-xs font-bold text-[#C41E6B] hover:underline shrink-0">Connection</button>}>
          {!conn ? <p className="text-sm text-gray-400">Couldn’t check the connection.</p> : (
            <div className="space-y-3 text-sm">
              <p className={`flex items-start gap-2 font-semibold ${connected ? 'text-emerald-700' : 'text-amber-700'}`}>
                {connected ? <CircleCheck className="h-4 w-4 shrink-0 mt-0.5" /> : <TriangleAlert className="h-4 w-4 shrink-0 mt-0.5" />}
                {connected ? 'Connected — sending and receiving' : 'Not fully connected — see the Connection tab'}
              </p>
              {phone && (
                <dl className="grid grid-cols-2 gap-2">
                  <div><dt className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Number</dt><dd className="font-bold text-gray-900">{phone.display_phone_number}</dd></div>
                  <div><dt className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Quality</dt><dd className="font-bold text-gray-900">{phone.quality_rating || '—'}</dd></div>
                  <div className="col-span-2"><dt className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Daily limit for new conversations</dt><dd className="font-semibold text-gray-700">{String(phone.messaging_limit_tier || '—').replace('TIER_', '').replace(/_/g, ' ')}</dd></div>
                </dl>
              )}
              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-gray-50">
                <div><p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Delivered</p><p className="font-bold text-gray-900 tabular-nums">{pct(delivered, sentAll)}</p></div>
                <div><p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Read</p><p className="font-bold text-gray-900 tabular-nums">{pct(read, delivered)}</p></div>
                <div><p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Failed</p><p className={`font-bold tabular-nums ${failed ? 'text-red-600' : 'text-gray-900'}`}>{failed}</p></div>
              </div>
              <p className="text-[11px] text-gray-400">Delivery figures cover every message sent in the last 7 days.{c.optedOut ? ` ${c.optedOut} customer${c.optedOut === 1 ? ' has' : 's have'} opted out of promotions.` : ''}</p>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
