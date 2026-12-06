import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  Plus, Search, RefreshCw, Trash2, Megaphone, ArrowLeft, LoaderCircle, Bold, Italic, Braces, X, CornerUpLeft, ExternalLink, Phone, Info, Globe, LayoutTemplate,
} from 'lucide-react';
import { waApi, notifyError } from '../../../lib/whatsappApi';
import { Card, Loading, Pill, TemplatePreview } from './waUi';
import { TEMPLATE_STATUS, LANGUAGE_LABEL, CATEGORY_LABEL } from './waMeta';

const FILTERS = [
  { key: 'all', label: 'All', test: () => true },
  { key: 'APPROVED', label: 'Approved', test: (t) => t.status === 'APPROVED' },
  { key: 'PENDING', label: 'In review', test: (t) => t.status === 'PENDING' },
  { key: 'REJECTED', label: 'Rejected', test: (t) => t.status === 'REJECTED' },
];

const SITE_USES = {
  customerOrder: 'Order confirmations to customers',
  customerStatus: 'Order status updates to customers',
  adminOrder: 'New-order alerts to your team',
  adminHandoff: '“Customer needs a person” alerts',
};

const VAR = /\{\{\s*(\d+)\s*\}\}/g;
const maxVar = (s) => Math.max(0, ...[...String(s || '').matchAll(VAR)].map((m) => Number(m[1])));
const normalizeName = (s) => String(s || '').toLowerCase().trim().replace(/[\s-]+/g, '_').replace(/[^a-z0-9_]/g, '').replace(/_+/g, '_').replace(/^_|_$/g, '');

const EMPTY = {
  name: '', category: 'MARKETING', language: 'en',
  headerType: 'none', headerText: '', headerExample: '',
  body: '', examples: [], footer: 'Reply STOP to unsubscribe', buttons: [],
};

const input = 'w-full h-10 rounded-xl border border-gray-200 px-3 text-sm outline-none focus:border-[#C41E6B] bg-white';
const label = 'text-xs font-bold text-gray-600';

function Counter({ value, max }) {
  const n = [...String(value || '')].length;
  return <span className={`text-[10px] font-semibold ${n > max ? 'text-red-600' : 'text-gray-400'}`}>{n}/{max}</span>;
}

function TemplateForm({ onDone, onCancel }) {
  const [f, setF] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const bodyRef = useRef(null);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const vars = maxVar(f.body);
  const headerVar = f.headerType === 'text' && /\{\{\s*1\s*\}\}/.test(f.headerText);

  const wrap = (mark) => {
    const el = bodyRef.current;
    if (!el) return;
    const { selectionStart: a, selectionEnd: b } = el;
    const picked = f.body.slice(a, b) || 'text';
    set('body', `${f.body.slice(0, a)}${mark}${picked}${mark}${f.body.slice(b)}`);
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(a + 1, a + 1 + picked.length); });
  };
  const addVar = () => {
    const el = bodyRef.current;
    const at = el ? el.selectionEnd : f.body.length;
    const token = `{{${vars + 1}}}`;
    set('body', `${f.body.slice(0, at)}${token}${f.body.slice(at)}`);
    requestAnimationFrame(() => { if (el) { el.focus(); el.setSelectionRange(at + token.length, at + token.length); } });
  };
  const setExample = (i, v) => setF((x) => { const ex = [...x.examples]; ex[i] = v; return { ...x, examples: ex }; });
  const addButton = (type) => set('buttons', [...f.buttons, { type, text: type === 'quick_reply' ? '' : type === 'url' ? 'Shop now' : 'Call us', url: type === 'url' ? 'https://alimenture.in/shop' : '', example: '', phone: type === 'phone' ? '+91' : '' }]);
  const setButton = (i, k, v) => set('buttons', f.buttons.map((b, j) => (j === i ? { ...b, [k]: v } : b)));

  const preview = {
    header: f.headerType === 'text' && f.headerText ? { format: 'TEXT', text: f.headerText } : null,
    body: f.body,
    footer: f.footer,
    buttons: f.buttons.map((b) => ({ type: b.type, text: b.text })),
  };

  const submit = async () => {
    setSaving(true);
    try {
      const r = await waApi('/templates', {
        method: 'POST',
        body: {
          name: f.name,
          category: f.category,
          language: f.language,
          header: f.headerType === 'text' ? { type: 'text', text: f.headerText, example: f.headerExample } : { type: 'none' },
          body: { text: f.body, examples: f.examples.slice(0, vars) },
          footer: f.footer,
          buttons: f.buttons,
        },
      });
      toast.success(`“${r.name}” sent to Meta for review`, { description: 'Usually approved within a few minutes — sometimes up to 24 hours.' });
      onDone();
    } catch (e) {
      notifyError(e);
    } finally {
      setSaving(false);
    }
  };

  const urlButtons = f.buttons.filter((b) => b.type === 'url').length;
  const phoneButtons = f.buttons.filter((b) => b.type === 'phone').length;

  return (
    <div className="space-y-4">
      <button onClick={onCancel} className="text-xs font-bold text-gray-500 hover:text-[#C41E6B] inline-flex items-center gap-1.5"><ArrowLeft className="h-4 w-4" /> Back to templates</button>
      <div className="grid grid-cols-1 xl:grid-cols-5 gap-4 sm:gap-5 items-start">
        <div className="xl:col-span-3 space-y-4 sm:space-y-5">
          <Card icon={LayoutTemplate} title="New message template" hint="WhatsApp only lets businesses start a conversation with a template Meta has approved.">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1.5 sm:col-span-2">
                <span className={label}>Template name</span>
                <input value={f.name} onChange={(e) => set('name', e.target.value)} maxLength={120} placeholder="e.g. Pongal offer 2027" className={input} />
                {f.name && <span className="block text-[11px] text-gray-400">Saved as <code className="font-mono text-gray-600">{normalizeName(f.name) || '—'}</code> · can’t be changed later</span>}
              </label>
              <label className="block space-y-1.5">
                <span className={label}>Language</span>
                <select value={f.language} onChange={(e) => set('language', e.target.value)} className={input}>
                  {Object.entries(LANGUAGE_LABEL).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
                </select>
              </label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4">
              {[
                { key: 'MARKETING', title: 'Marketing', text: 'Offers, new products, festive greetings. Only for customers who agreed to hear from you.' },
                { key: 'UTILITY', title: 'Utility', text: 'Updates the customer expects — orders, deliveries, appointments. No promotions.' },
              ].map((c) => (
                <button key={c.key} type="button" onClick={() => { set('category', c.key); if (c.key === 'UTILITY' && f.footer === EMPTY.footer) set('footer', ''); }} className={`text-left rounded-2xl border p-3.5 transition-colors ${f.category === c.key ? 'border-[#C41E6B] bg-rose-50/40 ring-1 ring-[#C41E6B]' : 'border-gray-200 hover:border-gray-300'}`}>
                  <span className="font-bold text-sm text-gray-900">{c.title}</span>
                  <span className="block text-xs text-gray-500 mt-1 leading-relaxed">{c.text}</span>
                </button>
              ))}
            </div>
          </Card>

          <Card title="Header" hint="Optional bold first line. Photo or video headers can be added in WhatsApp Manager." right={(
            <div className="flex rounded-xl bg-gray-50 p-1 shrink-0">
              {['none', 'text'].map((h) => (
                <button key={h} type="button" onClick={() => set('headerType', h)} className={`h-7 px-3 rounded-lg text-[11px] font-bold ${f.headerType === h ? 'bg-white shadow-sm text-gray-900' : 'text-gray-500'}`}>{h === 'none' ? 'None' : 'Text'}</button>
              ))}
            </div>
          )}>
            {f.headerType === 'text' ? (
              <div className="space-y-2">
                <div className="flex gap-2">
                  <input value={f.headerText} onChange={(e) => set('headerText', e.target.value)} maxLength={60} placeholder="e.g. Pongal treats for you, {{1}}" className={input} />
                  {!headerVar && <button type="button" onClick={() => set('headerText', `${f.headerText}{{1}}`)} className="h-10 px-3 rounded-xl border border-gray-200 text-xs font-bold text-gray-600 shrink-0 inline-flex items-center gap-1"><Braces className="h-3.5 w-3.5" /> Name</button>}
                </div>
                <div className="flex justify-end"><Counter value={f.headerText} max={60} /></div>
                {headerVar && <input value={f.headerExample} onChange={(e) => set('headerExample', e.target.value)} placeholder="Example for {{1}}, e.g. Asha" className={input} />}
              </div>
            ) : <p className="text-xs text-gray-400">No header.</p>}
          </Card>

          <Card title="Message" hint="Use {{1}}, {{2}}… for details that change per customer, like their name or an offer.">
            <div className="flex items-center gap-1.5 mb-2">
              <button type="button" onClick={() => wrap('*')} className="h-8 w-8 rounded-lg border border-gray-200 text-gray-600 flex items-center justify-center" aria-label="Bold"><Bold className="h-3.5 w-3.5" /></button>
              <button type="button" onClick={() => wrap('_')} className="h-8 w-8 rounded-lg border border-gray-200 text-gray-600 flex items-center justify-center" aria-label="Italic"><Italic className="h-3.5 w-3.5" /></button>
              <button type="button" onClick={addVar} className="h-8 px-2.5 rounded-lg border border-gray-200 text-[11px] font-bold text-gray-600 inline-flex items-center gap-1"><Braces className="h-3.5 w-3.5" /> Add variable</button>
              <span className="ml-auto"><Counter value={f.body} max={1024} /></span>
            </div>
            <textarea ref={bodyRef} rows={6} value={f.body} onChange={(e) => set('body', e.target.value)} placeholder={'Vanakkam {{1}}! 🎉 Our Pongal millet hampers are here — {{2}} off till Sunday.\n\nTap below to shop.'} className="w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm outline-none focus:border-[#C41E6B] resize-y" />
            {vars > 0 && (
              <div className="mt-3 space-y-2">
                <p className="text-[11px] text-gray-500 flex items-center gap-1.5"><Info className="h-3.5 w-3.5" /> Meta reviews these examples — use realistic values.</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {Array.from({ length: vars }, (_, i) => (
                    <input key={i} value={f.examples[i] || ''} onChange={(e) => setExample(i, e.target.value)} placeholder={`Example for {{${i + 1}}}${i === 0 ? ', e.g. Asha' : ''}`} className={input} maxLength={200} />
                  ))}
                </div>
              </div>
            )}
          </Card>

          <Card title="Footer" hint="Optional small grey line at the bottom.">
            <div className="flex gap-2 items-center">
              <input value={f.footer} onChange={(e) => set('footer', e.target.value)} maxLength={60} placeholder={f.category === 'MARKETING' ? 'Reply STOP to unsubscribe' : 'Optional'} className={input} />
              <Counter value={f.footer} max={60} />
            </div>
          </Card>

          <Card title={`Buttons (${f.buttons.length})`} hint="Up to 10. Quick replies come back to your inbox; links open your site.">
            <div className="space-y-2">
              {f.buttons.map((b, i) => (
                <div key={i} className="rounded-2xl border border-gray-100 bg-gray-50/40 p-3 space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold text-gray-500 inline-flex items-center gap-1.5 w-24 shrink-0">
                      {b.type === 'url' ? <ExternalLink className="h-3.5 w-3.5" /> : b.type === 'phone' ? <Phone className="h-3.5 w-3.5" /> : <CornerUpLeft className="h-3.5 w-3.5" />}
                      {b.type === 'url' ? 'Website' : b.type === 'phone' ? 'Call' : 'Quick reply'}
                    </span>
                    <input value={b.text} onChange={(e) => setButton(i, 'text', e.target.value)} maxLength={25} placeholder="Button text" className={input} />
                    <button type="button" onClick={() => set('buttons', f.buttons.filter((_, j) => j !== i))} className="h-10 w-10 shrink-0 rounded-xl border border-gray-200 text-gray-400 hover:text-red-500 flex items-center justify-center" aria-label="Remove button"><X className="h-4 w-4" /></button>
                  </div>
                  {b.type === 'url' && (
                    <>
                      <input value={b.url} onChange={(e) => setButton(i, 'url', e.target.value)} placeholder="https://alimenture.in/shop" className={input} />
                      {/\{\{\s*1\s*\}\}$/.test(b.url) && <input value={b.example} onChange={(e) => setButton(i, 'example', e.target.value)} placeholder="Example full link, e.g. https://alimenture.in/shop/pongal" className={input} />}
                    </>
                  )}
                  {b.type === 'phone' && <input value={b.phone} onChange={(e) => setButton(i, 'phone', e.target.value)} placeholder="+919840012345" className={input} inputMode="tel" />}
                </div>
              ))}
            </div>
            {f.buttons.length < 10 && (
              <div className="flex flex-wrap gap-2 mt-3">
                <button type="button" onClick={() => addButton('quick_reply')} className="h-9 px-3 rounded-xl border border-gray-200 text-xs font-bold text-gray-600 hover:border-[#C41E6B] hover:text-[#C41E6B] inline-flex items-center gap-1.5"><Plus className="h-4 w-4" /> Quick reply</button>
                {urlButtons < 2 && <button type="button" onClick={() => addButton('url')} className="h-9 px-3 rounded-xl border border-gray-200 text-xs font-bold text-gray-600 hover:border-[#C41E6B] hover:text-[#C41E6B] inline-flex items-center gap-1.5"><Globe className="h-4 w-4" /> Website link</button>}
                {phoneButtons < 1 && <button type="button" onClick={() => addButton('phone')} className="h-9 px-3 rounded-xl border border-gray-200 text-xs font-bold text-gray-600 hover:border-[#C41E6B] hover:text-[#C41E6B] inline-flex items-center gap-1.5"><Phone className="h-4 w-4" /> Call button</button>}
              </div>
            )}
          </Card>
        </div>

        <div className="xl:col-span-2 xl:sticky xl:top-4 space-y-3">
          <Card title="Preview" hint="Examples are shown in green.">
            <TemplatePreview tpl={preview} values={f.examples} headerValue={f.headerExample} />
          </Card>
          <button
            type="button"
            onClick={submit}
            disabled={saving || !normalizeName(f.name) || !f.body.trim()}
            className="w-full h-12 rounded-2xl bg-[#C41E6B] text-white text-sm font-bold shadow-lg inline-flex items-center justify-center gap-2 disabled:opacity-40 disabled:shadow-none"
          >
            {saving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <LayoutTemplate className="h-4 w-4" />} Submit to Meta for review
          </button>
          <p className="text-[11px] text-gray-400 px-1">Meta checks every template. Clear, specific wording with realistic examples gets approved fastest.</p>
        </div>
      </div>
    </div>
  );
}

export default function WaTemplates({ isAdmin = true, onUseTemplate }) {
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  const [siteTemplates, setSiteTemplates] = useState({});
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (fresh = false) => {
    setRefreshing(true);
    try {
      const [t, o] = await Promise.all([waApi(`/templates${fresh ? '?refresh=1' : ''}`), waApi('/overview').catch(() => null)]);
      setList(t);
      setError('');
      setSiteTemplates(o?.configured?.templates || {});
    } catch (e) {
      setError(e.message);
      setList([]);
    } finally {
      setRefreshing(false);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const usedBy = useMemo(() => {
    const m = {};
    for (const [k, name] of Object.entries(siteTemplates)) if (name) m[name] = SITE_USES[k];
    return m;
  }, [siteTemplates]);

  const counts = useMemo(() => Object.fromEntries(FILTERS.map((f) => [f.key, (list || []).filter(f.test).length])), [list]);
  const shown = useMemo(() => {
    const f = FILTERS.find((x) => x.key === filter) || FILTERS[0];
    const needle = q.trim().toLowerCase();
    return (list || []).filter(f.test).filter((t) => !needle || t.name.includes(needle) || t.body.toLowerCase().includes(needle));
  }, [list, filter, q]);

  const remove = async (t) => {
    if (!window.confirm(`Delete the template “${t.name}” (${LANGUAGE_LABEL[t.language] || t.language})?\n\nThis removes it from your WhatsApp account. A template with the same name can only be created again after 30 days.`)) return;
    setBusy(`${t.name}|${t.language}`);
    try {
      await waApi(`/templates/${encodeURIComponent(t.name)}${t.id ? `?id=${encodeURIComponent(t.id)}` : ''}`, { method: 'DELETE' });
      toast.success('Template deleted');
      load(true);
    } catch (e) {
      notifyError(e);
    } finally {
      setBusy('');
    }
  };

  if (creating) return <TemplateForm onCancel={() => setCreating(false)} onDone={() => { setCreating(false); load(true); }} />;
  if (!list) return <Loading label="Loading templates from WhatsApp…" />;

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
        <div className="relative flex-1 min-w-0">
          <Search className="h-4 w-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search templates" className="w-full h-10 rounded-xl border border-gray-200 pl-9 pr-3 text-sm bg-white" />
        </div>
        <div className="flex gap-2 shrink-0">
          <button onClick={() => load(true)} className="h-10 w-10 rounded-xl border border-gray-200 bg-white text-gray-500 hover:text-[#C41E6B] flex items-center justify-center" aria-label="Refresh from Meta"><RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} /></button>
          {isAdmin && (
            <button onClick={() => setCreating(true)} className="h-10 px-4 rounded-xl bg-[#C41E6B] text-white text-xs font-bold inline-flex items-center gap-1.5"><Plus className="h-4 w-4" /> New template</button>
          )}
        </div>
      </div>

      <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
        {FILTERS.map((f) => (
          <button key={f.key} onClick={() => setFilter(f.key)} className={`h-8 px-3 rounded-full text-[11px] font-bold whitespace-nowrap inline-flex items-center gap-1.5 ${filter === f.key ? 'bg-[#221B1F] text-white' : 'bg-white border border-gray-200 text-gray-500 hover:bg-gray-50'}`}>
            {f.label} <span className={filter === f.key ? 'text-white/70' : 'text-gray-400'}>{counts[f.key] || 0}</span>
          </button>
        ))}
      </div>

      {error ? (
        <Card><p className="text-sm text-red-600 font-semibold">{error}</p><p className="text-xs text-gray-400 mt-1">Templates need WHATSAPP_TOKEN and WHATSAPP_BUSINESS_ACCOUNT_ID on the server — see the Connection tab.</p></Card>
      ) : !shown.length ? (
        <Card>
          <p className="text-sm text-gray-500">{list.length ? 'No templates match.' : 'No templates yet.'}</p>
          {!list.length && isAdmin && <p className="text-xs text-gray-400 mt-1">Create your first one — for example a festive offer for your customers.</p>}
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-4">
          {shown.map((t) => {
            const key = `${t.name}|${t.language}`;
            const site = usedBy[t.name];
            return (
              <section key={key} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 flex flex-col gap-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-mono text-sm font-bold text-gray-900 break-all">{t.name}</p>
                    <p className="text-[11px] text-gray-400 mt-0.5">{LANGUAGE_LABEL[t.language] || t.language} · {CATEGORY_LABEL[t.category] || t.category}{t.quality ? ` · quality ${String(t.quality).toLowerCase()}` : ''}</p>
                  </div>
                  <Pill meta={TEMPLATE_STATUS[t.status]} fallback={t.status} />
                </div>
                {t.rejectedReason && <p className="text-xs text-red-600 bg-red-50 rounded-xl px-3 py-2">Rejected: {String(t.rejectedReason).replace(/_/g, ' ').toLowerCase()}</p>}
                {site && <p className="text-[11px] font-semibold text-sky-700 bg-sky-50 rounded-xl px-3 py-2">Used by the website: {site}</p>}
                <TemplatePreview tpl={t} className="flex-1" />
                <div className="flex gap-2">
                  {t.status === 'APPROVED' && onUseTemplate && isAdmin && (
                    <button onClick={() => onUseTemplate(t)} className="flex-1 h-9 rounded-xl bg-[#221B1F] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"><Megaphone className="h-3.5 w-3.5" /> Use in campaign</button>
                  )}
                  {isAdmin && !site && (
                    <button onClick={() => remove(t)} disabled={busy === key} className="h-9 w-9 shrink-0 rounded-xl border border-gray-200 text-gray-400 hover:text-red-500 hover:border-red-300 flex items-center justify-center disabled:opacity-40" aria-label={`Delete ${t.name}`}>
                      {busy === key ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                    </button>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
