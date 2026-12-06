import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  Plus, ArrowLeft, Megaphone, LoaderCircle, Send, Users, CalendarClock, ShieldCheck, TriangleAlert, Search, RefreshCw, Play, Ban, Check, Info, MessageSquare,
} from 'lucide-react';
import { waApi, notifyError, prettyNumber, fmtWhen } from '../../../lib/whatsappApi';
import { Card, Loading, Pill, TemplatePreview } from './waUi';
import { CAMPAIGN_STATUS, LANGUAGE_LABEL, CATEGORY_LABEL, pct } from './waMeta';

const SOURCES = [
  { key: 'chats', title: 'WhatsApp chats', text: 'Everyone who has messaged your WhatsApp number.' },
  { key: 'customers', title: 'Customers', text: 'Everyone who placed an order on the website.' },
  { key: 'leads', title: 'Catalogue leads', text: 'People who downloaded the catalogue or FSSAI certificate.' },
  { key: 'manual', title: 'Paste numbers', text: 'Your own list — one per line, optionally “Name, number”.' },
];

const RECIPIENT_STATUS = {
  pending: { label: 'Not sent', cls: 'bg-gray-100 text-gray-500' },
  sending: { label: 'Sending', cls: 'bg-amber-50 text-amber-700' },
  sent: { label: 'Sent', cls: 'bg-gray-100 text-gray-700' },
  delivered: { label: 'Delivered', cls: 'bg-sky-50 text-sky-700' },
  read: { label: 'Read', cls: 'bg-emerald-50 text-emerald-700' },
  failed: { label: 'Failed', cls: 'bg-red-50 text-red-700' },
  skipped: { label: 'Skipped', cls: 'bg-gray-100 text-gray-500' },
};

const ACTIVE = ['preparing', 'sending'];
const input = 'w-full h-10 rounded-xl border border-gray-200 px-3 text-sm outline-none focus:border-[#C41E6B] bg-white';
const label = 'text-xs font-bold text-gray-600';

/** "TIER_1K" → 1000 (new conversations this number may start per 24 h). */
const tierLimit = (tier) => {
  const m = String(tier || '').match(/TIER_(\d+)(K)?/);
  return m ? Number(m[1]) * (m[2] ? 1000 : 1) : null;
};

function ValueInput({ spec, onChange, what }) {
  return (
    <div className="flex flex-col sm:flex-row gap-2">
      <select value={spec.type} onChange={(e) => onChange({ ...spec, type: e.target.value })} className={`${input} sm:w-56 shrink-0`}>
        <option value="name">Customer’s first name</option>
        <option value="text">Same text for everyone</option>
      </select>
      {spec.type === 'name' ? (
        <input value={spec.fallback} onChange={(e) => onChange({ ...spec, fallback: e.target.value })} maxLength={60} placeholder="If we don’t know their name, e.g. there" className={input} aria-label={`Fallback for ${what}`} />
      ) : (
        <input value={spec.value} onChange={(e) => onChange({ ...spec, value: e.target.value })} maxLength={1000} placeholder={`Text for ${what}`} className={input} aria-label={`Text for ${what}`} />
      )}
    </div>
  );
}

// ─── create ──────────────────────────────────────────────────────────────────

function NewCampaign({ initialTemplate, onCancel, onCreated }) {
  const [templates, setTemplates] = useState(null);
  const [tplError, setTplError] = useState('');
  const [tier, setTier] = useState(null);
  const [name, setName] = useState('');
  const [tplKey, setTplKey] = useState(initialTemplate || '');
  const [params, setParams] = useState([]);
  const [header, setHeader] = useState({ type: 'name', fallback: 'there', value: '' });
  const [headerLink, setHeaderLink] = useState('');
  const [urlParams, setUrlParams] = useState({});
  const [sources, setSources] = useState(['chats', 'customers']);
  const [manual, setManual] = useState('');
  const [audience, setAudience] = useState(null);
  const [checking, setChecking] = useState(false);
  const [when, setWhen] = useState('now');
  const [at, setAt] = useState('');
  const [testTo, setTestTo] = useState('');
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    waApi('/templates').then((t) => setTemplates(t.filter((x) => x.status === 'APPROVED'))).catch((e) => setTplError(e.message));
    waApi('/overview').then((o) => setTier(o?.phone?.ok ? o.phone.messaging_limit_tier : null)).catch(() => {});
  }, []);

  const tpl = templates?.find((t) => `${t.name}|${t.language}` === tplKey) || null;
  // Set up the variable fields once the chosen template is loaded (also when it
  // arrives pre-selected from the Templates tab).
  const loadedKey = tpl ? tplKey : '';
  useEffect(() => {
    if (!tpl) return;
    setParams(Array.from({ length: tpl.params }, (_, i) => ({ type: i === 0 ? 'name' : 'text', fallback: 'there', value: '' })));
    setHeader({ type: 'name', fallback: 'there', value: '' });
    setHeaderLink('');
    setUrlParams({});
    if (!name) setName(`${tpl.name.replace(/_/g, ' ')} — ${new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`);
  }, [loadedKey]); // eslint-disable-line react-hooks/exhaustive-deps -- reset only when the template changes

  // Live audience size.
  useEffect(() => {
    if (!sources.length) { setAudience(null); return undefined; }
    setChecking(true);
    const t = setTimeout(() => {
      waApi('/campaigns/audience', { method: 'POST', body: { sources, manual: sources.includes('manual') ? manual : '' } })
        .then(setAudience).catch(notifyError).finally(() => setChecking(false));
    }, 450);
    return () => clearTimeout(t);
  }, [sources, manual]);

  const mediaHeader = ['IMAGE', 'VIDEO', 'DOCUMENT'].includes(tpl?.header?.format);
  const sampleName = audience?.sample?.find((s) => s.name)?.name?.split(/\s+/)[0] || 'Asha';
  const valueFor = (s) => (s.type === 'name' ? sampleName : s.value);
  const limit = tierLimit(tier);
  const total = audience?.total || 0;
  const missing = !tpl ? 'Pick a template'
    : params.some((p) => p.type === 'text' && !p.value.trim()) ? 'Fill in every variable'
      : tpl.header?.hasVar && header.type === 'text' && !header.value.trim() ? 'Fill in the header'
        : mediaHeader && !/^https:\/\//i.test(headerLink.trim()) ? 'Add the header link'
          : (tpl.buttons || []).some((b) => b.hasVar && !String(urlParams[b.index] || '').trim()) ? 'Fill in the button link'
            : null;

  const body = () => ({
    name,
    template: tpl ? { name: tpl.name, language: tpl.language } : null,
    params,
    header,
    headerLink,
    urlParams,
    audience: { sources, manual: sources.includes('manual') ? manual : '' },
    sendAt: when === 'later' && at ? new Date(at).toISOString() : null,
  });

  const sendTest = async () => {
    setTesting(true);
    try {
      await waApi('/campaigns/test', { method: 'POST', body: { ...body(), to: testTo } });
      toast.success('Test sent — check WhatsApp on that phone');
    } catch (e) {
      notifyError(e);
    } finally {
      setTesting(false);
    }
  };

  const create = async () => {
    const whenText = when === 'later' ? `on ${new Date(at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}` : 'now';
    if (!window.confirm(`Send “${tpl.name}” to ${total.toLocaleString('en-IN')} ${total === 1 ? 'person' : 'people'} ${whenText}?\n\nOnce sending starts, messages that have gone out can’t be recalled.`)) return;
    setSaving(true);
    try {
      const c = await waApi('/campaigns', { method: 'POST', body: body() });
      toast.success(c.status === 'scheduled' ? 'Campaign scheduled' : 'Campaign is sending');
      onCreated(c.id);
    } catch (e) {
      notifyError(e);
    } finally {
      setSaving(false);
    }
  };

  const toggleSource = (k) => setSources((s) => (s.includes(k) ? s.filter((x) => x !== k) : [...s, k]));

  return (
    <div className="space-y-4">
      <button onClick={onCancel} className="text-xs font-bold text-gray-500 hover:text-[#C41E6B] inline-flex items-center gap-1.5"><ArrowLeft className="h-4 w-4" /> Back to campaigns</button>
      <div className="grid grid-cols-1 xl:grid-cols-5 gap-4 sm:gap-5 items-start">
        <div className="xl:col-span-3 space-y-4 sm:space-y-5">
          <Card icon={Megaphone} title="1 · Message" hint="Campaigns send an approved template. Create new ones on the Templates tab.">
            {tplError ? <p className="text-sm text-red-600">{tplError}</p> : !templates ? (
              <p className="text-sm text-gray-400 flex items-center gap-2"><LoaderCircle className="h-4 w-4 animate-spin" /> Loading approved templates…</p>
            ) : !templates.length ? (
              <p className="text-sm text-gray-500">No approved templates yet — create one on the Templates tab first.</p>
            ) : (
              <div className="space-y-3">
                <select value={tplKey} onChange={(e) => setTplKey(e.target.value)} className={input}>
                  <option value="">Choose a template…</option>
                  {templates.map((t) => <option key={`${t.name}|${t.language}`} value={`${t.name}|${t.language}`}>{t.name} · {LANGUAGE_LABEL[t.language] || t.language} · {CATEGORY_LABEL[t.category] || t.category}</option>)}
                </select>
                {tpl?.header?.hasVar && (
                  <div className="space-y-1.5"><span className={label}>Header {'{{1}}'}</span><ValueInput spec={header} onChange={setHeader} what="the header" /></div>
                )}
                {mediaHeader && (
                  <label className="block space-y-1.5">
                    <span className={label}>{tpl.header.format.toLowerCase()} for the header <span className="font-medium text-gray-400">— a public https:// link, e.g. a product photo from the website</span></span>
                    <input value={headerLink} onChange={(e) => setHeaderLink(e.target.value)} placeholder="https://alimenture.in/…" className={input} />
                  </label>
                )}
                {params.map((p, i) => (
                  <div key={i} className="space-y-1.5">
                    <span className={label}>{`{{${i + 1}}}`}</span>
                    <ValueInput spec={p} onChange={(v) => setParams((ps) => ps.map((x, j) => (j === i ? v : x)))} what={`{{${i + 1}}}`} />
                  </div>
                ))}
                {(tpl?.buttons || []).filter((b) => b.hasVar).map((b) => (
                  <label key={b.index} className="block space-y-1.5">
                    <span className={label}>End of the “{b.text}” link <span className="font-medium text-gray-400">— {String(b.url || '').replace(/\{\{\s*1\s*\}\}$/, '')}<b>…</b></span></span>
                    <input value={urlParams[b.index] || ''} onChange={(e) => setUrlParams((u) => ({ ...u, [b.index]: e.target.value }))} placeholder="e.g. pongal-hampers" className={input} />
                  </label>
                ))}
              </div>
            )}
          </Card>

          <Card icon={Users} title="2 · Who gets it" hint="People in more than one list get it once. Anyone who replied STOP is always left out.">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {SOURCES.map((s) => {
                const on = sources.includes(s.key);
                return (
                  <button key={s.key} type="button" onClick={() => toggleSource(s.key)} className={`text-left rounded-2xl border p-3.5 flex gap-3 transition-colors ${on ? 'border-[#C41E6B] bg-rose-50/40 ring-1 ring-[#C41E6B]' : 'border-gray-200 hover:border-gray-300'}`} aria-pressed={on}>
                    <span className={`mt-0.5 h-5 w-5 rounded-md border flex items-center justify-center shrink-0 ${on ? 'bg-[#C41E6B] border-[#C41E6B] text-white' : 'border-gray-300'}`}>{on && <Check className="h-3.5 w-3.5" />}</span>
                    <span>
                      <span className="font-bold text-sm text-gray-900">{s.title}{audience && on && s.key !== 'manual' ? <span className="font-semibold text-gray-400"> · {audience[s.key]}</span> : null}</span>
                      <span className="block text-xs text-gray-500 mt-0.5 leading-relaxed">{s.text}</span>
                    </span>
                  </button>
                );
              })}
            </div>
            {sources.includes('manual') && (
              <textarea rows={5} value={manual} onChange={(e) => setManual(e.target.value)} placeholder={'Asha R, 98765 43210\nKarthik, +91 98400 12345\n9500011122'} className="mt-3 w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm font-mono outline-none focus:border-[#C41E6B]" />
            )}
            <div className="mt-3 rounded-2xl bg-gray-50 px-4 py-3 text-sm">
              {!sources.length ? <span className="text-gray-400">Choose at least one list.</span> : !audience || checking ? (
                <span className="text-gray-400 inline-flex items-center gap-2"><LoaderCircle className="h-4 w-4 animate-spin" /> Counting…</span>
              ) : (
                <div className="space-y-1">
                  <p className="font-bold text-gray-900">{total.toLocaleString('en-IN')} {total === 1 ? 'person' : 'people'} will get this</p>
                  <p className="text-xs text-gray-500">
                    {[audience.optedOut ? `${audience.optedOut} opted out (skipped)` : null, audience.invalid ? `${audience.invalid} line${audience.invalid === 1 ? '' : 's'} without a valid number` : null].filter(Boolean).join(' · ') || 'Duplicates removed.'}
                  </p>
                  {total > audience.max && <p className="text-xs font-semibold text-red-600">That’s over the {audience.max.toLocaleString('en-IN')} limit for one campaign — choose fewer lists.</p>}
                  {limit && total > limit && <p className="text-xs font-semibold text-amber-700 flex gap-1.5"><TriangleAlert className="h-3.5 w-3.5 shrink-0 mt-0.5" /> WhatsApp lets this number start about {limit.toLocaleString('en-IN')} new conversations a day. Messages beyond that will fail — schedule a second campaign for tomorrow.</p>}
                </div>
              )}
            </div>
          </Card>

          <Card icon={CalendarClock} title="3 · When">
            <div className="flex flex-col sm:flex-row gap-2.5">
              {[{ k: 'now', t: 'Send now' }, { k: 'later', t: 'Schedule' }].map((o) => (
                <button key={o.k} type="button" onClick={() => setWhen(o.k)} className={`h-10 px-4 rounded-xl text-sm font-bold border ${when === o.k ? 'border-[#C41E6B] text-[#C41E6B] bg-rose-50/40' : 'border-gray-200 text-gray-600'}`}>{o.t}</button>
              ))}
              {when === 'later' && <input type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} className={`${input} sm:w-64`} aria-label="Send at" />}
            </div>
            {when === 'later' && <p className="text-[11px] text-gray-400 mt-2">India time, up to 30 days ahead. You can cancel any time before it starts.</p>}
          </Card>
        </div>

        <div className="xl:col-span-2 xl:sticky xl:top-4 space-y-3">
          <Card title="Campaign name" hint="Only your team sees this.">
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="e.g. Pongal hampers — Jan" className={input} />
          </Card>
          {tpl && (
            <Card title="Preview" hint={`As ${sampleName} would see it.`}>
              <TemplatePreview tpl={tpl} values={params.map(valueFor)} headerValue={tpl.header?.hasVar ? valueFor(header) : undefined} />
              <div className="flex gap-2 mt-3">
                <input value={testTo} onChange={(e) => setTestTo(e.target.value)} placeholder="Your number, e.g. 98400 12345" inputMode="tel" className={input} />
                <button onClick={sendTest} disabled={testing || !!missing || !testTo.trim()} className="h-10 px-3 rounded-xl border border-gray-200 text-xs font-bold text-gray-700 disabled:opacity-40 inline-flex items-center gap-1.5 shrink-0">
                  {testing ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Test
                </button>
              </div>
            </Card>
          )}
          <div className="rounded-2xl bg-sky-50 text-sky-900 px-4 py-3 text-xs leading-relaxed flex gap-2">
            <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5" />
            <span>Only message people who agreed to hear from Alimenture on WhatsApp. Meta charges per marketing message delivered, and too many blocks or reports lower your number’s quality rating.</span>
          </div>
          <button
            type="button"
            onClick={create}
            disabled={saving || !!missing || !name.trim() || !total || total > (audience?.max || Infinity) || (when === 'later' && !at)}
            className="w-full h-12 rounded-2xl bg-[#C41E6B] text-white text-sm font-bold shadow-lg inline-flex items-center justify-center gap-2 disabled:opacity-40 disabled:shadow-none"
          >
            {saving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : when === 'later' ? <CalendarClock className="h-4 w-4" /> : <Send className="h-4 w-4" />}
            {when === 'later' ? 'Schedule campaign' : `Send to ${total.toLocaleString('en-IN')} ${total === 1 ? 'person' : 'people'}`}
          </button>
          {missing && tpl && <p className="text-[11px] text-gray-400 px-1">{missing}.</p>}
        </div>
      </div>
    </div>
  );
}

// ─── detail ──────────────────────────────────────────────────────────────────

const R_FILTERS = ['all', 'read', 'delivered', 'sent', 'failed', 'skipped', 'pending'];

function Stat({ title, value, sub, tone }) {
  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
      <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">{title}</p>
      <p className={`text-2xl font-bold mt-1.5 tabular-nums ${tone === 'bad' ? 'text-red-600' : 'text-gray-900'}`}>{value}</p>
      {sub && <p className="text-xs text-gray-500 mt-0.5">{sub}</p>}
    </div>
  );
}

function CampaignDetail({ id, isAdmin, onBack }) {
  const [data, setData] = useState(null);
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    try {
      setData(await waApi(`/campaigns/${id}${filter !== 'all' ? `?status=${filter}` : ''}`));
    } catch (e) {
      notifyError(e);
    }
  }, [id, filter]);
  useEffect(() => { load(); }, [load]);
  const status = data?.campaign?.status;
  useEffect(() => {
    if (!ACTIVE.includes(status)) return undefined;
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, [status, load]);

  const act = async (kind) => {
    if (kind === 'cancel' && !window.confirm('Cancel this campaign? People who haven’t been messaged yet won’t get it.')) return;
    setBusy(kind);
    try {
      await waApi(`/campaigns/${id}/${kind}`, { method: 'POST' });
      toast.success(kind === 'cancel' ? 'Campaign cancelled' : 'Campaign resumed');
      load();
    } catch (e) {
      notifyError(e);
    } finally {
      setBusy('');
    }
  };

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const digits = needle.replace(/\D/g, '');
    return (data?.recipients || []).filter((r) => !needle || (r.name || '').toLowerCase().includes(needle) || (digits && r.waId.includes(digits)));
  }, [data, q]);

  if (!data) return <Loading label="Loading campaign…" />;
  const c = data.campaign;
  const k = c.counts;
  const processed = Math.min(k.total, k.sent + k.failed + k.skipped);
  const tplView = { header: c.template.header, body: c.template.body, footer: c.template.footer, buttons: c.template.buttons || [] };
  const shownValue = (s) => (!s ? undefined : s.type === 'name' ? '[first name]' : s.value);

  return (
    <div className="space-y-4 sm:space-y-5">
      <button onClick={onBack} className="text-xs font-bold text-gray-500 hover:text-[#C41E6B] inline-flex items-center gap-1.5"><ArrowLeft className="h-4 w-4" /> Back to campaigns</button>

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-xl font-bold text-gray-900 truncate">{c.name}</h2>
            <Pill meta={CAMPAIGN_STATUS[c.status]} fallback={c.status} />
          </div>
          <p className="text-xs text-gray-500 mt-1">
            <span className="font-mono">{c.template.name}</span> · {LANGUAGE_LABEL[c.template.language] || c.template.language}
            {c.status === 'scheduled' && c.scheduledAt ? ` · goes out ${fmtWhen(c.scheduledAt)}` : c.startedAt ? ` · started ${fmtWhen(c.startedAt)}` : ''}
            {c.finishedAt && c.status === 'done' ? ` · finished ${fmtWhen(c.finishedAt)}` : ''}
            {c.createdBy?.name ? ` · by ${c.createdBy.name}` : ''}
          </p>
        </div>
        <div className="flex gap-2 shrink-0">
          <button onClick={load} className="h-10 w-10 rounded-xl border border-gray-200 bg-white text-gray-500 hover:text-[#C41E6B] flex items-center justify-center" aria-label="Refresh"><RefreshCw className="h-4 w-4" /></button>
          {isAdmin && c.status === 'paused' && (
            <button onClick={() => act('resume')} disabled={!!busy} className="h-10 px-4 rounded-xl bg-[#221B1F] text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-40">{busy === 'resume' ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />} Resume</button>
          )}
          {isAdmin && ['preparing', 'scheduled', 'sending', 'paused'].includes(c.status) && (
            <button onClick={() => act('cancel')} disabled={!!busy} className="h-10 px-4 rounded-xl border border-gray-200 bg-white text-gray-600 text-xs font-bold inline-flex items-center gap-1.5 hover:text-red-600 hover:border-red-300 disabled:opacity-40">{busy === 'cancel' ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Ban className="h-4 w-4" />} Cancel</button>
          )}
        </div>
      </div>

      {c.lastError && <p className="rounded-2xl bg-red-50 text-red-700 px-4 py-3 text-sm font-semibold flex gap-2"><TriangleAlert className="h-4 w-4 shrink-0 mt-0.5" /> {c.lastError}</p>}
      {ACTIVE.includes(c.status) && (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
          <div className="flex justify-between text-xs font-bold text-gray-600 mb-2"><span>Sending…</span><span className="tabular-nums">{processed.toLocaleString('en-IN')} / {k.total.toLocaleString('en-IN')}</span></div>
          <div className="h-2 rounded-full bg-gray-100 overflow-hidden"><div className="h-full rounded-full bg-[#C41E6B] transition-all" style={{ width: `${k.total ? (processed / k.total) * 100 : 0}%` }} /></div>
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <Stat title="Recipients" value={k.total.toLocaleString('en-IN')} />
        <Stat title="Sent" value={k.sent.toLocaleString('en-IN')} sub="accepted by WhatsApp" />
        <Stat title="Delivered" value={pct(k.delivered, k.sent)} sub={`${k.delivered.toLocaleString('en-IN')} people`} />
        <Stat title="Read" value={pct(k.read, k.sent)} sub={`${k.read.toLocaleString('en-IN')} people`} />
        <Stat title="Replied" value={k.replied.toLocaleString('en-IN')} sub="within 3 days" />
        <Stat title="Failed" value={k.failed.toLocaleString('en-IN')} sub={k.skipped ? `${k.skipped} skipped (opted out)` : 'not delivered'} tone={k.failed ? 'bad' : undefined} />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 sm:gap-5 items-start">
        <Card
          className="xl:col-span-2"
          icon={Users}
          title="Recipients"
          hint={data.recipients.length >= 1000 ? 'Showing the first 1,000.' : undefined}
          right={(
            <div className="relative w-44 sm:w-56 shrink-0">
              <Search className="h-4 w-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name or number" className="w-full h-9 rounded-xl border border-gray-200 pl-9 pr-3 text-xs" />
            </div>
          )}
        >
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar mb-3">
            {R_FILTERS.map((f) => (
              <button key={f} onClick={() => setFilter(f)} className={`h-8 px-3 rounded-full text-[11px] font-bold whitespace-nowrap ${filter === f ? 'bg-[#221B1F] text-white' : 'bg-gray-50 text-gray-500 hover:bg-gray-100'}`}>
                {f === 'all' ? 'All' : RECIPIENT_STATUS[f].label}
              </button>
            ))}
          </div>
          {!shown.length ? <p className="text-sm text-gray-400">Nobody here.</p> : (
            <div className="overflow-x-auto -mx-1">
              <table className="w-full text-sm min-w-[520px]">
                <thead><tr className="text-left text-[11px] uppercase tracking-wider text-gray-400"><th className="px-1 py-1.5 font-bold">Customer</th><th className="font-bold">Status</th><th className="font-bold">Details</th><th className="font-bold text-right px-1">Sent</th></tr></thead>
                <tbody>
                  {shown.map((r) => (
                    <tr key={r.waId} className="border-t border-gray-50 align-top">
                      <td className="px-1 py-2"><span className="font-semibold text-gray-900 block truncate max-w-[200px]">{r.name || '—'}</span><span className="text-[11px] text-gray-400 tabular-nums">{prettyNumber(r.waId)}</span></td>
                      <td className="py-2"><Pill meta={RECIPIENT_STATUS[r.status]} fallback={r.status} /></td>
                      <td className="py-2 text-xs text-gray-500 max-w-[260px]">
                        {r.repliedAt ? <span className="text-emerald-700 font-semibold inline-flex items-center gap-1"><MessageSquare className="h-3.5 w-3.5" /> Replied {fmtWhen(r.repliedAt)}</span> : r.error || ''}
                      </td>
                      <td className="py-2 text-right text-[11px] text-gray-400 px-1 whitespace-nowrap">{fmtWhen(r.sentAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <div className="space-y-4">
          <Card title="Message" hint="[first name] is filled in for each customer.">
            <TemplatePreview tpl={tplView} values={(c.fill?.params || []).map(shownValue)} headerValue={c.fill?.header?.kind === 'text' ? shownValue(c.fill.header) : undefined} />
          </Card>
          {c.audience?.stats && (
            <Card title="Audience">
              <ul className="text-xs text-gray-600 space-y-1.5">
                {SOURCES.filter((s) => c.audience.sources?.includes(s.key)).map((s) => (
                  <li key={s.key} className="flex justify-between"><span>{s.title}</span><span className="font-bold tabular-nums">{c.audience.stats[s.key] ?? 0}</span></li>
                ))}
                {c.audience.stats.optedOut > 0 && <li className="flex justify-between text-gray-400"><span>Opted out (skipped)</span><span className="font-bold tabular-nums">{c.audience.stats.optedOut}</span></li>}
                <li className="flex justify-between border-t border-gray-100 pt-1.5 font-bold text-gray-900"><span>After removing duplicates</span><span className="tabular-nums">{c.counts.total}</span></li>
              </ul>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── list ────────────────────────────────────────────────────────────────────

export default function WaCampaigns({ isAdmin = true, campaignId, newTemplate, onRoute }) {
  const [list, setList] = useState(null);
  const view = campaignId ? 'detail' : newTemplate !== undefined ? 'new' : 'list';

  const load = useCallback(() => waApi('/campaigns').then(setList).catch((e) => { notifyError(e); setList([]); }), []);
  useEffect(() => { if (view === 'list') load(); }, [view, load]);
  const anyActive = (list || []).some((c) => ACTIVE.includes(c.status));
  useEffect(() => {
    if (view !== 'list' || !anyActive) return undefined;
    const t = setInterval(load, 8000);
    return () => clearInterval(t);
  }, [view, anyActive, load]);

  if (view === 'new') return <NewCampaign initialTemplate={newTemplate || ''} onCancel={() => onRoute({})} onCreated={(id) => onRoute({ campaign: id })} />;
  if (view === 'detail') return <CampaignDetail id={campaignId} isAdmin={isAdmin} onBack={() => onRoute({})} />;
  if (!list) return <Loading label="Loading campaigns…" />;

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-sm text-gray-500 flex items-start gap-2"><Info className="h-4 w-4 shrink-0 mt-0.5 text-gray-400" /> Send an approved template to your customers, chats or leads — now or on a schedule.</p>
        {isAdmin && (
          <button onClick={() => onRoute({ new: '' })} className="h-10 px-4 rounded-xl bg-[#C41E6B] text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0 self-start sm:self-auto"><Plus className="h-4 w-4" /> New campaign</button>
        )}
      </div>

      {!list.length ? (
        <Card>
          <div className="text-center py-8">
            <Megaphone className="h-8 w-8 text-gray-300 mx-auto" />
            <p className="text-sm font-semibold text-gray-600 mt-3">No campaigns yet</p>
            <p className="text-xs text-gray-400 mt-1 max-w-sm mx-auto">Festive offers, new launches, restock alerts — pick an approved template and who should get it.</p>
          </div>
        </Card>
      ) : (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-x-auto">
          <table className="w-full text-sm min-w-[720px]">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-wider text-gray-400 border-b border-gray-50">
                <th className="px-4 py-3 font-bold">Campaign</th><th className="font-bold">Status</th><th className="font-bold text-right">People</th><th className="font-bold text-right">Sent</th><th className="font-bold text-right">Delivered</th><th className="font-bold text-right">Read</th><th className="font-bold text-right">Replied</th><th className="font-bold text-right px-4">Failed</th>
              </tr>
            </thead>
            <tbody>
              {list.map((c) => (
                <tr key={c.id} onClick={() => onRoute({ campaign: c.id })} className="border-t border-gray-50 cursor-pointer hover:bg-gray-50/60">
                  <td className="px-4 py-3">
                    <span className="font-bold text-gray-900 block truncate max-w-[260px]">{c.name}</span>
                    <span className="text-[11px] text-gray-400"><span className="font-mono">{c.template.name}</span> · {c.status === 'scheduled' ? `goes out ${fmtWhen(c.scheduledAt)}` : fmtWhen(c.startedAt || c.createdAt)}</span>
                  </td>
                  <td><Pill meta={CAMPAIGN_STATUS[c.status]} fallback={c.status} /></td>
                  <td className="text-right tabular-nums">{c.counts.total.toLocaleString('en-IN')}</td>
                  <td className="text-right tabular-nums">{c.counts.sent.toLocaleString('en-IN')}</td>
                  <td className="text-right tabular-nums">{pct(c.counts.delivered, c.counts.sent)}</td>
                  <td className="text-right tabular-nums">{pct(c.counts.read, c.counts.sent)}</td>
                  <td className="text-right tabular-nums">{c.counts.replied.toLocaleString('en-IN')}</td>
                  <td className={`text-right tabular-nums px-4 ${c.counts.failed ? 'text-red-600 font-semibold' : ''}`}>{c.counts.failed.toLocaleString('en-IN')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
