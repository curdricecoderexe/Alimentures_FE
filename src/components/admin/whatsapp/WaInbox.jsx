import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { io } from 'socket.io-client';
import { toast } from 'sonner';
import {
  Search, Send, CheckCheck, Check, CircleAlert, Hand, CircleCheck, ShoppingBag, ExternalLink, FileText,
  MessageCircle, RefreshCw, LayoutTemplate, ArrowLeft, Lock, Clock, Phone, LoaderCircle,
} from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '../../ui/dialog';
import {
  waApi, notifyError, mediaUrl, SOCKET_URL, prettyNumber, initials, fmtTime, fmtListTime, fmtWhen, dayLabel,
} from '../../../lib/whatsappApi';

const WINDOW_MS = 24 * 60 * 60 * 1000;

const FILTERS = [
  { key: 'all', label: 'All', test: () => true },
  { key: 'needs_human', label: 'Needs reply', test: (c) => c.needsHuman && c.status !== 'closed' },
  { key: 'human', label: 'With team', test: (c) => c.mode === 'human' && c.status !== 'closed' },
  { key: 'bot', label: 'Bot', test: (c) => c.mode !== 'human' && c.status !== 'closed' },
  { key: 'closed', label: 'Resolved', test: (c) => c.status === 'closed' },
];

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
};

const byRecent = (a, b) => new Date(b.lastMessageAt || 0) - new Date(a.lastMessageAt || 0);

function windowOf(conv) {
  const last = conv?.lastInboundAt ? new Date(conv.lastInboundAt).getTime() : 0;
  const closesAt = last ? last + WINDOW_MS : 0;
  return { open: !!last && Date.now() < closesAt - 60 * 1000, closesAt: closesAt ? new Date(closesAt).toISOString() : null };
}

/** WhatsApp *bold* _italic_ ~strike~ and links, rendered without innerHTML. */
function RichText({ text, light }) {
  const parts = String(text || '').split(/(\*[^*\n]+\*|_[^_\n]+_|~[^~\n]+~|https?:\/\/[^\s<>"]+)/g);
  return parts.map((p, i) => {
    if (/^\*[^*\n]+\*$/.test(p)) return <strong key={i}>{p.slice(1, -1)}</strong>;
    if (/^_[^_\n]+_$/.test(p)) return <em key={i}>{p.slice(1, -1)}</em>;
    if (/^~[^~\n]+~$/.test(p)) return <s key={i} className="opacity-70">{p.slice(1, -1)}</s>;
    if (/^https?:\/\//.test(p)) {
      return <a key={i} href={p} target="_blank" rel="noopener noreferrer" className={`underline break-all ${light ? 'text-white' : 'text-sky-700'}`}>{p}</a>;
    }
    return <React.Fragment key={i}>{p}</React.Fragment>;
  });
}

function Ticks({ status, light }) {
  const c = light ? 'text-white/80' : 'text-gray-400';
  if (status === 'failed') return <CircleAlert className="h-3.5 w-3.5 text-red-500" aria-label="Failed" />;
  if (status === 'read') return <CheckCheck className={`h-3.5 w-3.5 ${light ? 'text-sky-200' : 'text-sky-500'}`} aria-label="Read" />;
  if (status === 'delivered') return <CheckCheck className={`h-3.5 w-3.5 ${c}`} aria-label="Delivered" />;
  if (status === 'sent') return <Check className={`h-3.5 w-3.5 ${c}`} aria-label="Sent" />;
  return null;
}

function Media({ m, onLoad }) {
  if (!m.media?.id) return null;
  const url = mediaUrl(m.media.id);
  if (m.type === 'image' || m.type === 'sticker') {
    return (
      <a href={url} target="_blank" rel="noopener noreferrer" className="block mb-1">
        <img src={url} onLoad={onLoad} alt={m.type === 'sticker' ? 'Sticker' : 'Photo from customer'} className={`rounded-lg object-cover ${m.type === 'sticker' ? 'h-24 w-24' : 'max-h-64 w-full'}`} />
      </a>
    );
  }
  if (m.type === 'audio') return <audio controls preload="none" src={url} className="max-w-full mb-1" />;
  if (m.type === 'video') return <video controls preload="none" src={url} className="rounded-lg max-h-64 w-full mb-1" />;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 rounded-lg bg-black/5 px-3 py-2 mb-1 text-sm font-semibold hover:bg-black/10">
      <FileText className="h-4 w-4 shrink-0" /> <span className="truncate">{m.media.filename || 'Document'}</span>
    </a>
  );
}

function Bubble({ m, grouped, onMediaLoad }) {
  const out = m.direction === 'out';
  const staff = out && m.from === 'staff';
  const system = out && m.from === 'system';
  const tone = !out ? 'bg-white text-gray-800'
    : staff ? 'bg-[#E83D6E] text-white'
      : system ? 'bg-amber-50 text-amber-900 border border-amber-100'
        : 'bg-[#D9FDD3] text-gray-800';
  const label = !out ? null
    : m.from === 'bot' ? '🤖 Bot'
      : m.from === 'campaign' ? '📣 Campaign'
        : staff ? (m.staff?.name || 'Team')
          : 'Order update';
  return (
    <div className={`flex max-w-[85%] sm:max-w-[72%] ${out ? 'self-end' : 'self-start'} ${grouped ? 'mt-0.5' : 'mt-2.5'}`}>
      <div className={`px-3 py-2 text-sm shadow-sm rounded-2xl ${tone} ${grouped ? '' : out ? 'rounded-br-md' : 'rounded-bl-md'}`}>
        {label && !grouped && <p className={`text-[10px] font-bold uppercase tracking-wider mb-0.5 ${staff ? 'text-white/80' : 'text-gray-500'}`}>{label}</p>}
        <Media m={m} onLoad={onMediaLoad} />
        {m.type === 'reaction' ? <span className="text-xl">{m.text}</span> : (
          <span className="whitespace-pre-wrap break-words leading-relaxed"><RichText text={m.text || (m.media ? '' : `[${m.type}]`)} light={staff} /></span>
        )}
        <span className={`float-right ml-2 mt-1 flex items-center gap-0.5 text-[10px] select-none ${staff ? 'text-white/70' : 'text-gray-400'}`}>
          {fmtTime(m.timestamp)} {out && <Ticks status={m.status} light={staff} />}
        </span>
        {m.status === 'failed' && m.error && <p className={`clear-both text-[11px] font-semibold mt-1 ${staff ? 'text-white' : 'text-red-600'}`}>Not delivered: {m.error}</p>}
      </div>
    </div>
  );
}

function OrdersPanel({ orders }) {
  if (!orders?.length) {
    return <p className="text-xs text-gray-400 py-6 text-center">No paid orders from this number.</p>;
  }
  return (
    <div className="space-y-2.5">
      {orders.map((o) => (
        <div key={o.id} className="p-3 rounded-2xl border border-gray-100 bg-white space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-[#E83D6E] tracking-wider">{o.ref}</span>
            <span className="text-sm font-bold text-gray-900">₹{Number(o.total).toLocaleString('en-IN')}</span>
          </div>
          <p className="text-[11px] font-semibold text-gray-700">{o.statusText}</p>
          <p className="text-[10px] text-gray-400">{o.createdAt ? new Date(o.createdAt).toLocaleDateString('en-IN', { dateStyle: 'medium' }) : ''}</p>
          {o.items?.length > 0 && <p className="text-[11px] text-gray-500 line-clamp-2">{o.items.join(', ')}</p>}
          {o.awb && (
            <a href={o.trackUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-700 hover:underline">
              {o.courier || 'Courier'} · {o.awb} <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>
      ))}
      <Link to="/admin/orders" className="block text-center text-[11px] font-bold text-gray-500 hover:text-[#C41E6B] pt-1">Open Orders →</Link>
    </div>
  );
}

function TemplateDialog({ open, onOpenChange, waId, onSent }) {
  const [templates, setTemplates] = useState(null);
  const [error, setError] = useState('');
  const [sel, setSel] = useState('');
  const [params, setParams] = useState([]);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!open || templates) return;
    waApi('/templates')
      // Only templates whose variables are all in the body can be filled in here.
      .then((t) => setTemplates(t.filter((x) => x.status === 'APPROVED' && !x.header?.hasVar
        && !['IMAGE', 'VIDEO', 'DOCUMENT'].includes(x.header?.format) && !(x.buttons || []).some((b) => b.hasVar))))
      .catch((e) => setError(e.message));
  }, [open, templates]);

  const tpl = templates?.find((t) => `${t.name}|${t.language}` === sel);
  const pick = (value) => {
    setSel(value);
    const t = templates?.find((x) => `${x.name}|${x.language}` === value);
    setParams(Array(t?.params || 0).fill(''));
  };
  const preview = tpl ? tpl.body.replace(/\{\{(\d+)\}\}/g, (_, n) => params[Number(n) - 1] || `{{${n}}}`) : '';

  const send = async () => {
    if (!tpl) return;
    setSending(true);
    try {
      const msg = await waApi(`/conversations/${waId}/template`, { method: 'POST', body: { name: tpl.name, language: tpl.language, params } });
      toast.success('Template sent');
      onSent(msg);
      onOpenChange(false);
      setSel('');
    } catch (e) {
      notifyError(e);
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg rounded-3xl">
        <DialogHeader>
          <DialogTitle>Send an approved template</DialogTitle>
          <DialogDescription>Templates can be sent any time, even after the 24-hour reply window closes.</DialogDescription>
        </DialogHeader>
        {error ? <p className="text-sm text-red-600">{error}</p> : !templates ? (
          <p className="text-sm text-gray-400 flex items-center gap-2"><LoaderCircle className="h-4 w-4 animate-spin" /> Loading templates…</p>
        ) : !templates.length ? (
          <p className="text-sm text-gray-500">No approved templates yet. Create one on the Templates tab — Meta usually approves it within minutes.</p>
        ) : (
          <div className="space-y-3">
            <select value={sel} onChange={(e) => pick(e.target.value)} className="w-full h-11 rounded-xl border border-gray-200 px-3 text-sm bg-white">
              <option value="">Choose a template…</option>
              {templates.map((t) => <option key={`${t.name}|${t.language}`} value={`${t.name}|${t.language}`}>{t.name} ({t.language}) · {t.category?.toLowerCase()}</option>)}
            </select>
            {tpl && params.map((p, i) => (
              <input
                key={i}
                value={p}
                onChange={(e) => setParams((prev) => prev.map((x, j) => (j === i ? e.target.value : x)))}
                placeholder={`Value for {{${i + 1}}}`}
                className="w-full h-10 rounded-xl border border-gray-200 px-3 text-sm"
                maxLength={1000}
              />
            ))}
            {tpl && <div className="rounded-2xl bg-[#D9FDD3] p-3 text-sm whitespace-pre-wrap">{preview}</div>}
            <button
              onClick={send}
              disabled={!tpl || sending || params.some((p) => !p.trim())}
              className="w-full h-11 rounded-xl bg-[#E83D6E] text-white text-sm font-bold disabled:opacity-40 inline-flex items-center justify-center gap-2"
            >
              {sending ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Send template
            </button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default function WaInbox({ onCounts, openChat }) {
  const [convs, setConvs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [busy, setBusy] = useState('');
  const [showOrders, setShowOrders] = useState(false);
  const [templateOpen, setTemplateOpen] = useState(false);
  const [live, setLive] = useState(false);
  const selectedRef = useRef(null);
  const threadRef = useRef(null);

  useEffect(() => { selectedRef.current = selectedId; }, [selectedId]);

  const loadList = useCallback(async () => {
    try {
      const list = await waApi('/conversations?filter=all');
      setConvs(list.sort(byRecent));
    } catch (e) {
      notifyError(e);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadDetail = useCallback(async (waId, { quiet = false } = {}) => {
    if (!quiet) setDetailLoading(true);
    try {
      const d = await waApi(`/conversations/${waId}`);
      if (selectedRef.current !== waId) return;
      setDetail(d);
      if (d.conversation.unread > 0) {
        waApi(`/conversations/${waId}/read`, { method: 'POST' }).catch(() => {});
        setConvs((prev) => prev.map((c) => (c.waId === waId ? { ...c, unread: 0 } : c)));
      }
    } catch (e) {
      notifyError(e);
    } finally {
      if (!quiet) setDetailLoading(false);
    }
  }, []);

  useEffect(() => { loadList(); }, [loadList]);

  // Counts for the page header.
  useEffect(() => {
    onCounts?.({
      needsHuman: convs.filter((c) => c.needsHuman && c.status !== 'closed').length,
      unread: convs.reduce((s, c) => s + (c.unread || 0), 0),
      open: convs.filter((c) => c.status !== 'closed').length,
    });
  }, [convs, onCounts]);

  const upsertConv = useCallback((c) => {
    setConvs((prev) => {
      const exists = prev.some((x) => x.waId === c.waId);
      const next = exists ? prev.map((x) => (x.waId === c.waId ? { ...x, ...c } : x)) : [c, ...prev];
      return [...next].sort(byRecent);
    });
    setDetail((d) => (d && d.conversation.waId === c.waId ? { ...d, conversation: { ...d.conversation, ...c }, window: windowOf({ ...d.conversation, ...c }) } : d));
  }, []);

  const appendMessage = useCallback((m) => {
    setDetail((d) => {
      if (!d) return d;
      const i = d.messages.findIndex((x) => x.id === m.id || (m.wamid && x.wamid === m.wamid));
      const messages = i >= 0 ? d.messages.map((x, j) => (j === i ? { ...x, ...m } : x)) : [...d.messages, m];
      return { ...d, messages };
    });
  }, []);

  // Live updates (staff sockets join the "staff" room on the API).
  useEffect(() => {
    const socket = io(SOCKET_URL, { auth: { token: localStorage.getItem('token') }, withCredentials: true });
    socket.on('connect', () => setLive(true));
    socket.on('disconnect', () => setLive(false));
    socket.on('connect_error', () => setLive(false));
    socket.on('wa:conversation', (c) => {
      if (c.waId === selectedRef.current && c.unread > 0 && document.visibilityState === 'visible') {
        waApi(`/conversations/${c.waId}/read`, { method: 'POST' }).catch(() => {});
        upsertConv({ ...c, unread: 0 });
      } else {
        upsertConv(c);
      }
    });
    socket.on('wa:message', ({ waId, message }) => { if (waId === selectedRef.current) appendMessage(message); });
    socket.on('wa:status', ({ waId, wamid, status, error }) => {
      if (waId !== selectedRef.current) return;
      setDetail((d) => (d ? { ...d, messages: d.messages.map((m) => (m.wamid === wamid ? { ...m, status, error } : m)) } : d));
    });
    return () => socket.disconnect();
  }, [upsertConv, appendMessage]);

  // Polling safety net (faster while the live connection is down).
  useEffect(() => {
    const t = setInterval(() => {
      loadList();
      if (!live && selectedRef.current) loadDetail(selectedRef.current, { quiet: true });
    }, live ? 60000 : 15000);
    return () => clearInterval(t);
  }, [live, loadList, loadDetail]);

  // Keep the thread pinned to the newest message (scrolls only the message pane, never the page).
  const toBottom = useCallback(() => {
    const el = threadRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, []);
  useEffect(() => { toBottom(); }, [detail?.messages?.length, selectedId, toBottom]);

  const open = useCallback((waId) => {
    setSelectedId(waId);
    setDetail(null);
    setText('');
    setShowOrders(false);
    loadDetail(waId);
  }, [loadDetail]);

  // A chat picked elsewhere on the page (Overview → "Waiting for a reply").
  useEffect(() => {
    if (openChat && openChat !== selectedRef.current) {
      setFilter('all');
      open(openChat);
    }
  }, [openChat, open]);

  const conv = detail?.conversation;
  const win = detail?.window;

  const send = async (e) => {
    e?.preventDefault();
    const body = text.trim();
    if (!body || !selectedId || sending) return;
    setSending(true);
    try {
      const m = await waApi(`/conversations/${selectedId}/messages`, { method: 'POST', body: { text: body } });
      appendMessage(m);
      setText('');
      // Mirror what the server just did (the live event may lag or be offline).
      upsertConv({
        waId: selectedId, mode: 'human', needsHuman: false, status: 'open', unread: 0,
        assignedTo: m.staff || null, lastPreview: body.slice(0, 120), lastDirection: 'out', lastFrom: 'staff', lastMessageAt: m.timestamp,
      });
    } catch (err) {
      if (err.code === 'window_closed') {
        setDetail((d) => (d ? { ...d, window: { ...d.window, open: false } } : d));
        setTemplateOpen(true);
      }
      notifyError(err);
    } finally {
      setSending(false);
    }
  };

  const action = async (kind) => {
    if (!selectedId) return;
    setBusy(kind);
    try {
      const c = await waApi(`/conversations/${selectedId}/${kind}`, { method: 'POST' });
      upsertConv(c);
      toast.success(kind === 'takeover' ? "You've taken over — the bot won't reply to this customer" : 'Resolved — the bot handles this customer again');
    } catch (err) {
      notifyError(err);
    } finally {
      setBusy('');
    }
  };

  const counts = useMemo(() => Object.fromEntries(FILTERS.map((f) => [f.key, convs.filter(f.test).length])), [convs]);
  const visible = useMemo(() => {
    const f = FILTERS.find((x) => x.key === filter) || FILTERS[0];
    const needle = q.trim().toLowerCase();
    const digits = needle.replace(/\D/g, '');
    return convs.filter(f.test).filter((c) => !needle || (c.name || '').toLowerCase().includes(needle) || (digits && c.waId.includes(digits)));
  }, [convs, filter, q]);

  const groups = useMemo(() => {
    const out = [];
    for (const m of detail?.messages || []) {
      const label = dayLabel(m.timestamp);
      const last = out[out.length - 1];
      if (last && last.label === label) last.items.push(m); else out.push({ label, items: [m] });
    }
    return out;
  }, [detail?.messages]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 lg:gap-6 h-[calc(100vh-260px)] min-h-[600px]">
      {/* ── conversation list ── */}
      <section className={`lg:col-span-1 bg-white rounded-2xl border border-gray-200/60 shadow-sm flex-col overflow-hidden ${selectedId ? 'hidden lg:flex' : 'flex'}`}>
        <div className="p-4 border-b border-gray-100 space-y-3">
          <div className="flex items-center gap-2">
            <span className="flex flex-1 items-center gap-2 h-10 px-3 rounded-xl border border-gray-200 focus-within:border-[#C41E6B]">
              <Search className="w-4 h-4 text-gray-400 shrink-0" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or number" className="flex-1 min-w-0 bg-transparent outline-none text-sm" />
            </span>
            <button onClick={loadList} title="Refresh" className="h-10 w-10 shrink-0 rounded-xl border border-gray-200 text-gray-500 hover:text-[#C41E6B] hover:border-[#C41E6B] flex items-center justify-center">
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar -mx-1 px-1">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                onClick={() => setFilter(f.key)}
                className={`h-8 px-3 rounded-full text-[11px] font-bold whitespace-nowrap inline-flex items-center gap-1.5 transition-colors ${filter === f.key ? 'bg-[#221B1F] text-white' : 'bg-gray-50 text-gray-500 hover:bg-gray-100'}`}
              >
                {f.label}
                <span className={`text-[10px] ${filter === f.key ? 'text-white/70' : f.key === 'needs_human' && counts[f.key] ? 'text-amber-600' : 'text-gray-400'}`}>{counts[f.key] || 0}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="flex-1 overflow-y-auto divide-y divide-gray-50 no-scrollbar">
          {loading ? (
            <div className="flex items-center justify-center h-40 text-xs font-semibold text-gray-400 gap-2"><LoaderCircle className="h-4 w-4 animate-spin" /> Loading chats…</div>
          ) : !visible.length ? (
            <div className="flex flex-col items-center justify-center h-48 text-gray-400 px-6 text-center">
              <MessageCircle className="h-8 w-8 mb-2 opacity-25" />
              <p className="text-sm font-semibold">{convs.length ? 'No chats match this filter.' : 'No WhatsApp chats yet.'}</p>
              {!convs.length && <p className="text-xs mt-1">Messages to your business number will appear here once the webhook is connected (see the Connection tab).</p>}
            </div>
          ) : visible.map((c) => {
            const sel = c.waId === selectedId;
            return (
              <button key={c.waId} onClick={() => open(c.waId)} className={`w-full text-left p-3.5 flex gap-3 items-start border-l-4 transition-colors ${sel ? 'border-[#E83D6E] bg-rose-50/40' : 'border-transparent hover:bg-gray-50'}`}>
                <span className={`h-10 w-10 shrink-0 rounded-full flex items-center justify-center text-xs font-bold border ${c.needsHuman && c.status !== 'closed' ? 'bg-amber-50 text-amber-700 border-amber-200' : 'bg-emerald-50 text-emerald-700 border-emerald-100'}`}>
                  {initials(c.name, c.waId)}
                </span>
                <span className="flex-1 min-w-0">
                  <span className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm text-gray-900 truncate">{c.name || prettyNumber(c.waId)}</span>
                    <span className={`text-[10px] font-semibold shrink-0 ${c.unread ? 'text-emerald-600' : 'text-gray-400'}`}>{fmtListTime(c.lastMessageAt)}</span>
                  </span>
                  <span className="flex items-center justify-between gap-2 mt-0.5">
                    <span className="text-xs text-gray-500 truncate">
                      {c.lastDirection === 'out' && <span className="text-gray-400">{c.lastFrom === 'staff' ? 'You: ' : c.lastFrom === 'bot' ? 'Bot: ' : ''}</span>}
                      {c.lastPreview}
                    </span>
                    {c.unread > 0 && <span className="min-w-5 h-5 px-1.5 rounded-full bg-emerald-500 text-white text-[10px] font-bold flex items-center justify-center shrink-0">{c.unread}</span>}
                  </span>
                  <span className="flex gap-1 mt-1.5">
                    {c.needsHuman && c.status !== 'closed' && <span className="px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-700 text-[9px] font-bold uppercase tracking-wider">Needs reply</span>}
                    {c.mode === 'human' && c.status !== 'closed' && <span className="px-1.5 py-0.5 rounded-md bg-indigo-50 text-indigo-600 text-[9px] font-bold uppercase tracking-wider">{c.assignedTo?.name ? c.assignedTo.name : 'Team'}</span>}
                    {c.status === 'closed' && <span className="px-1.5 py-0.5 rounded-md bg-gray-100 text-gray-500 text-[9px] font-bold uppercase tracking-wider">Resolved</span>}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
        <p className="px-4 py-2 border-t border-gray-50 text-[10px] font-semibold text-gray-400 flex items-center gap-1.5">
          <span className={`h-1.5 w-1.5 rounded-full ${live ? 'bg-emerald-500' : 'bg-gray-300'}`} /> {live ? 'Live updates on' : 'Refreshing every 15 seconds'}
        </p>
      </section>

      {/* ── thread ── */}
      <section className={`lg:col-span-2 bg-white rounded-2xl border border-gray-200/60 shadow-sm flex-col overflow-hidden ${selectedId ? 'flex' : 'hidden lg:flex'}`}>
        {!selectedId ? (
          <div className="flex-1 flex flex-col items-center justify-center text-gray-400 bg-gray-50/30 px-6 text-center">
            <span className="h-20 w-20 rounded-full bg-emerald-50 border border-emerald-100 flex items-center justify-center mb-4"><MessageCircle className="h-8 w-8 text-emerald-500" /></span>
            <p className="font-semibold text-gray-500">Select a chat to read and reply</p>
            <p className="text-xs mt-1 max-w-sm">Chats marked <b className="text-amber-600">Needs reply</b> are waiting for a person. The bot answers everything else.</p>
          </div>
        ) : !detail ? (
          <div className="flex-1 flex items-center justify-center text-xs font-semibold text-gray-400 gap-2">{detailLoading && <LoaderCircle className="h-4 w-4 animate-spin" />} Loading chat…</div>
        ) : (
          <>
            {/* header */}
            <div className="p-3.5 sm:p-4 border-b border-gray-100 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <button onClick={() => setSelectedId(null)} className="lg:hidden h-9 w-9 rounded-xl border border-gray-200 flex items-center justify-center text-gray-500" aria-label="Back to chats"><ArrowLeft className="h-4 w-4" /></button>
                <span className="h-10 w-10 shrink-0 rounded-full bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-700 text-xs font-bold">{initials(conv.name, conv.waId)}</span>
                <div className="min-w-0">
                  <h3 className="font-bold text-gray-900 text-sm truncate">{conv.name || prettyNumber(conv.waId)}</h3>
                  <a href={`tel:+${conv.waId}`} className="text-[11px] font-semibold text-gray-400 hover:text-[#C41E6B] inline-flex items-center gap-1"><Phone className="h-3 w-3" /> {prettyNumber(conv.waId)}</a>
                </div>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className={`px-2 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider ${conv.mode === 'human' ? 'bg-indigo-50 text-indigo-600' : 'bg-emerald-50 text-emerald-700'}`}>
                  {conv.mode === 'human' ? `With ${conv.assignedTo?.name || 'team'}` : 'Bot answering'}
                </span>
                <button onClick={() => setShowOrders((s) => !s)} className={`h-9 px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 ${showOrders ? 'border-[#C41E6B] text-[#C41E6B]' : 'border-gray-200 text-gray-600 hover:border-[#C41E6B]'}`}>
                  <ShoppingBag className="h-4 w-4" /> Orders{detail.orders?.length ? ` (${detail.orders.length})` : ''}
                </button>
                {conv.mode !== 'human' && conv.status !== 'closed' && (
                  <button onClick={() => action('takeover')} disabled={!!busy} className="h-9 px-3 rounded-xl border border-indigo-100 text-indigo-600 hover:bg-indigo-50 text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50" title="Stop the bot for this customer and reply yourself">
                    <Hand className="h-4 w-4" /> Take over
                  </button>
                )}
                {(conv.mode === 'human' || conv.needsHuman || conv.status !== 'closed') && (
                  <button onClick={() => action('resolve')} disabled={!!busy} className="h-9 px-3 rounded-xl border border-emerald-100 text-emerald-700 hover:bg-emerald-50 text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50" title="Mark done and let the bot answer this customer again">
                    <CircleCheck className="h-4 w-4" /> Resolve
                  </button>
                )}
              </div>
              {conv.needsHuman && conv.status !== 'closed' && (
                <p className="basis-full text-[11px] font-semibold text-amber-700 bg-amber-50 rounded-xl px-3 py-2">
                  Waiting for a person — {REASONS[conv.handoffReason] || 'needs help'}{conv.handoffAt ? ` · since ${fmtWhen(conv.handoffAt)}` : ''}
                </p>
              )}
            </div>

            <div className="flex-1 flex min-h-0">
              {/* messages */}
              <div className="flex-1 flex flex-col min-w-0">
                <div ref={threadRef} className="flex-1 overflow-y-auto p-3 sm:p-5 flex flex-col" style={{ backgroundColor: '#EFEAE2', backgroundImage: 'radial-gradient(rgba(0,0,0,0.045) 1px, transparent 1px)', backgroundSize: '18px 18px' }}>
                  {groups.map((g) => (
                    <React.Fragment key={g.label}>
                      <div className="flex justify-center my-3 sticky top-0 z-[1]">
                        <span className="bg-white/85 backdrop-blur-sm text-gray-500 text-[10px] font-bold uppercase tracking-wider px-3 py-1 rounded-full shadow-sm">{g.label}</span>
                      </div>
                      {g.items.map((m, i) => {
                        const prev = g.items[i - 1];
                        const grouped = !!prev && prev.direction === m.direction && prev.from === m.from;
                        return <Bubble key={m.id || m.wamid || i} m={m} grouped={grouped} onMediaLoad={toBottom} />;
                      })}
                    </React.Fragment>
                  ))}
                </div>

                {/* composer */}
                <div className="border-t border-gray-100 bg-white p-3 space-y-2">
                  {win?.open ? (
                    <p className="text-[10px] font-semibold text-gray-400 flex items-center gap-1.5"><Clock className="h-3 w-3" /> Free replies until {fmtWhen(win.closesAt)}{conv.mode !== 'human' ? ' · replying takes the chat over from the bot' : ''}</p>
                  ) : (
                    <p className="text-[11px] font-semibold text-gray-500 flex items-center gap-1.5"><Lock className="h-3.5 w-3.5" /> More than 24 hours since the customer last wrote — WhatsApp only allows an approved template.</p>
                  )}
                  <form onSubmit={send} className="flex gap-2 items-end">
                    <button type="button" onClick={() => setTemplateOpen(true)} title="Send an approved template" className="h-11 w-11 shrink-0 rounded-full border border-gray-200 text-gray-500 hover:text-[#C41E6B] hover:border-[#C41E6B] flex items-center justify-center">
                      <LayoutTemplate className="h-4 w-4" />
                    </button>
                    <textarea
                      value={text}
                      onChange={(e) => setText(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
                      disabled={!win?.open}
                      rows={Math.min(5, Math.max(1, text.split('\n').length))}
                      maxLength={4096}
                      placeholder={win?.open ? 'Reply as Alimenture…' : 'Use a template to message this customer'}
                      title="Enter to send · Shift+Enter for a new line"
                      className="flex-1 min-h-11 max-h-36 resize-none rounded-2xl bg-gray-100 border border-transparent focus:bg-white focus:border-gray-200 outline-none px-4 py-2.5 text-sm disabled:opacity-60"
                    />
                    <button type="submit" disabled={!text.trim() || sending || !win?.open} className="h-11 w-11 shrink-0 rounded-full bg-[#E83D6E] hover:bg-[#c72f5a] disabled:opacity-40 text-white flex items-center justify-center" aria-label="Send">
                      {sending ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    </button>
                  </form>
                </div>
              </div>

              {/* orders side panel */}
              {showOrders && (
                <aside className="w-72 shrink-0 border-l border-gray-100 bg-gray-50/60 p-3 overflow-y-auto hidden md:block">
                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-2.5 flex items-center gap-1.5"><ShoppingBag className="h-3 w-3" /> Orders from this number</p>
                  <OrdersPanel orders={detail.orders} />
                </aside>
              )}
            </div>
            {showOrders && (
              <div className="md:hidden border-t border-gray-100 bg-gray-50/60 p-3 max-h-64 overflow-y-auto">
                <OrdersPanel orders={detail.orders} />
              </div>
            )}
          </>
        )}
      </section>

      {selectedId && (
        <TemplateDialog open={templateOpen} onOpenChange={setTemplateOpen} waId={selectedId} onSent={appendMessage} />
      )}
    </div>
  );
}
