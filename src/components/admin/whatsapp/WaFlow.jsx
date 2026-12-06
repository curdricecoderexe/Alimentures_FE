import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  Save, Plus, Trash2, ArrowUp, ArrowDown, LoaderCircle, MessageSquareText, ListTree, Workflow, KeyRound, RotateCcw, Hand, Link2, List,
  ChevronRight, CornerDownRight, ExternalLink, CornerUpLeft, Menu as MenuIcon, Puzzle, Info, Repeat,
} from 'lucide-react';
import { waApi, notifyError } from '../../../lib/whatsappApi';
import { Card, Loading, WaText } from './waUi';

const BUILTIN_ICON = { products: '🛍️', search: '🔎', cart: '🧺', track: '📦', catalogue: '📄', delivery: '🚚', human: '💬' };
const THEN = [
  { key: 'none', label: 'Just the message', icon: MessageSquareText },
  { key: 'options', label: 'Show options', icon: List },
  { key: 'link', label: 'Website button', icon: Link2 },
  { key: 'handoff', label: 'Hand to team', icon: Hand },
];
const NEW_STEP = '__new_step__';

const uid = () => Math.random().toString(36).slice(2, 8);
const len = (s) => [...String(s || '')].length;
const input = 'w-full h-10 rounded-xl border border-gray-200 px-3 text-sm outline-none focus:border-[#C41E6B] bg-white disabled:bg-gray-50';
const area = 'w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm outline-none focus:border-[#C41E6B] resize-y bg-white disabled:bg-gray-50';

/** Server flow → what the form edits (keyword words as one comma list). */
const toDraft = (f) => ({ ...f, keywords: (f.keywords || []).map((k) => ({ ...k, words: (k.words || []).join(', ') })) });
const toBody = (d) => {
  const { updatedAt, updatedBy, ...rest } = d; // eslint-disable-line no-unused-vars
  return rest;
};

function Count({ value, max }) {
  const n = len(value);
  return <span className={`text-[10px] font-semibold tabular-nums ${n > max ? 'text-red-600' : 'text-gray-400'}`}>{n}/{max}</span>;
}

/** "Goes to" picker shared by menu options, step options and keywords. */
function TargetSelect({ value, onChange, steps, builtins, allowMenu = true, disabled, exclude }) {
  return (
    <select value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} className={`${input} pr-8`}>
      {!value && <option value="">Goes to…</option>}
      <optgroup label="Ready-made">
        {Object.entries(builtins).map(([k, b]) => <option key={k} value={`builtin:${k}`}>{BUILTIN_ICON[k]} {b.label}</option>)}
        {allowMenu && <option value="menu">↩ Main menu</option>}
      </optgroup>
      {steps.length > 0 && (
        <optgroup label="Your steps">
          {steps.filter((s) => s.id !== exclude).map((s) => <option key={s.id} value={`step:${s.id}`}>{s.name || 'Untitled step'}</option>)}
        </optgroup>
      )}
      {!disabled && <option value={NEW_STEP}>＋ New step…</option>}
    </select>
  );
}

// ─── phone preview ───────────────────────────────────────────────────────────

function Phone({ children }) {
  return <div className="rounded-2xl bg-[#EFE7DD] p-3 sm:p-4 min-h-[180px]"><div className="max-w-[300px] space-y-1">{children}</div></div>;
}
function Bubble({ text, footer }) {
  return (
    <div className="bg-white rounded-xl rounded-tl-sm shadow-sm px-3 py-2">
      <p className="text-[13px] text-gray-800 whitespace-pre-wrap break-words leading-snug"><WaText text={String(text || ' ').replace(/\{name\}/g, 'Asha')} /></p>
      {footer && <p className="text-[11px] text-gray-400 mt-1">{footer}</p>}
      <p className="text-[10px] text-gray-300 text-right">12:00</p>
    </div>
  );
}
const Btn = ({ icon: Icon = CornerUpLeft, children }) => (
  <div className="bg-white rounded-xl shadow-sm py-2 text-center text-[13px] font-semibold text-sky-600 flex items-center justify-center gap-1.5"><Icon className="h-3.5 w-3.5" /> {children}</div>
);
function ListSheet({ title, rows }) {
  return (
    <div className="mt-2 rounded-xl bg-white/80 border border-white shadow-sm p-2">
      {title && <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 px-1 pb-1">{title}</p>}
      {rows.map((r, i) => (
        <div key={i} className="px-1 py-1.5 border-t border-gray-100 first:border-0">
          <p className="text-[12px] font-semibold text-gray-800">{r.title || '—'}</p>
          {r.description && <p className="text-[11px] text-gray-400">{r.description}</p>}
        </div>
      ))}
    </div>
  );
}

function Preview({ focus, draft, builtins, catalogueEnabled }) {
  if (focus.kind === 'builtin') {
    const b = builtins[focus.key];
    return <Phone><div className="bg-white/80 rounded-xl p-3 text-xs text-gray-600"><p className="font-bold text-gray-900 mb-1">{BUILTIN_ICON[focus.key]} {b?.label}</p>{b?.text}<p className="mt-2 text-gray-400">Ready-made — it always uses live data from your shop.</p></div></Phone>;
  }
  const step = focus.kind === 'step' ? draft.steps.find((s) => s.id === focus.id) : null;
  if (step) {
    return (
      <Phone>
        <Bubble text={step.text} footer={step.then === 'link' ? 'Reply menu for more options' : step.then === 'options' && step.options.length > 3 ? 'Reply menu to go back' : null} />
        {step.then === 'options' && step.options.length <= 3 && step.options.map((o) => <Btn key={o.id}>{o.title || 'Option'}</Btn>)}
        {step.then === 'options' && step.options.length > 3 && <><Btn icon={List}>Options</Btn><ListSheet title={step.name} rows={step.options} /></>}
        {step.then === 'link' && <Btn icon={ExternalLink}>{step.link?.label || 'Open'}</Btn>}
        {step.then === 'none' && <p className="text-[11px] text-gray-500 px-1">+ “Reply *menu* anytime for options.”</p>}
        {step.then === 'handoff' && <p className="text-[11px] font-semibold text-amber-800 bg-amber-50 rounded-lg px-2 py-1.5 mt-1 flex gap-1.5"><Hand className="h-3.5 w-3.5 shrink-0" /> Then the chat goes to your team (Inbox → Needs reply). Outside business hours the away message is added.</p>}
      </Phone>
    );
  }
  const rows = draft.menu.filter((m) => catalogueEnabled || m.goto !== 'builtin:catalogue');
  return (
    <Phone>
      <Bubble text={draft.welcome} footer={draft.menuFooter} />
      <Btn icon={MenuIcon}>{draft.menuButton || 'Menu'}</Btn>
      <ListSheet title={draft.menuTitle} rows={rows} />
    </Phone>
  );
}

// ─── flow map ────────────────────────────────────────────────────────────────

function MapNode({ goto, draft, builtins, onFocus, focus, path, depth }) {
  if (goto === 'menu') return <span className="text-gray-400 inline-flex items-center gap-1"><Repeat className="h-3 w-3" /> main menu</span>;
  if (goto.startsWith('builtin:')) {
    const k = goto.slice(8);
    return (
      <button type="button" onClick={() => onFocus({ kind: 'builtin', key: k })} className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-gray-600 hover:bg-gray-100 ${focus.kind === 'builtin' && focus.key === k ? 'bg-gray-100' : ''}`}>
        <Puzzle className="h-3 w-3 text-gray-400" /> {BUILTIN_ICON[k]} {builtins[k]?.label || k}
      </button>
    );
  }
  const step = draft.steps.find((s) => `step:${s.id}` === goto);
  if (!step) return <span className="text-red-600 font-semibold">⚠ missing step</span>;
  const repeat = path.includes(step.id);
  const active = focus.kind === 'step' && focus.id === step.id;
  const tag = { none: 'message', options: `${step.options.length} option${step.options.length === 1 ? '' : 's'}`, link: 'website button', handoff: '→ team' }[step.then];
  return (
    <span className="inline-block">
      <button type="button" onClick={() => onFocus({ kind: 'step', id: step.id })} className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-semibold text-[#C41E6B] hover:bg-rose-50 ${active ? 'bg-rose-50 ring-1 ring-[#C41E6B]/40' : ''}`}>
        <MessageSquareText className="h-3 w-3" /> {step.name || 'Untitled step'} <span className="font-normal text-gray-400">· {tag}</span>
      </button>
      {repeat ? <span className="text-gray-400"> (goes back)</span> : step.then === 'options' && depth < 4 && (
        <ul className="ml-3 border-l border-gray-200 pl-3 mt-0.5 space-y-0.5">
          {step.options.map((o) => (
            <li key={o.id} className="flex flex-wrap items-center gap-1">
              <CornerDownRight className="h-3 w-3 text-gray-300 shrink-0" />
              <span className="text-gray-700">“{o.title || '…'}”</span>
              <ChevronRight className="h-3 w-3 text-gray-300" />
              {o.goto ? <MapNode goto={o.goto} draft={draft} builtins={builtins} onFocus={onFocus} focus={focus} path={[...path, step.id]} depth={depth + 1} /> : <span className="text-red-600">choose where it goes</span>}
            </li>
          ))}
        </ul>
      )}
    </span>
  );
}

function FlowMap({ draft, builtins, focus, onFocus, catalogueEnabled }) {
  const used = new Set();
  const walk = (goto, seen = []) => {
    if (!goto?.startsWith('step:')) return;
    const id = goto.slice(5);
    if (seen.includes(id)) return;
    used.add(id);
    draft.steps.find((s) => s.id === id)?.options?.forEach((o) => walk(o.goto, [...seen, id]));
  };
  draft.menu.forEach((m) => walk(m.goto));
  draft.keywords.forEach((k) => walk(k.goto));
  const unused = draft.steps.filter((s) => !used.has(s.id));

  return (
    <div className="text-xs space-y-3">
      <button type="button" onClick={() => onFocus({ kind: 'welcome' })} className={`w-full text-left rounded-xl px-3 py-2 font-bold text-gray-900 flex items-center gap-2 ${focus.kind === 'welcome' ? 'bg-emerald-50 ring-1 ring-emerald-200' : 'bg-gray-50 hover:bg-gray-100'}`}>
        <span className="h-6 w-6 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center">👋</span> Customer says hi → Welcome + main menu
      </button>
      <ul className="ml-3 border-l-2 border-emerald-100 pl-3 space-y-1.5">
        {draft.menu.map((m) => (
          <li key={m.id} className={`flex flex-wrap items-start gap-1 ${!catalogueEnabled && m.goto === 'builtin:catalogue' ? 'opacity-40' : ''}`}>
            <button type="button" onClick={() => onFocus({ kind: 'welcome' })} className="font-semibold text-gray-800 hover:underline">{m.title || 'Untitled option'}</button>
            <ChevronRight className="h-3.5 w-3.5 text-gray-300 mt-0.5" />
            {m.goto ? <MapNode goto={m.goto} draft={draft} builtins={builtins} onFocus={onFocus} focus={focus} path={[]} depth={0} /> : <span className="text-red-600">choose where it goes</span>}
          </li>
        ))}
      </ul>
      {draft.keywords.length > 0 && (
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-1">Keywords</p>
          <ul className="space-y-1">
            {draft.keywords.map((k) => (
              <li key={k.id} className="flex flex-wrap items-center gap-1">
                <span className="text-gray-700">“{k.words || '…'}”</span>
                <ChevronRight className="h-3.5 w-3.5 text-gray-300" />
                {k.goto ? <MapNode goto={k.goto} draft={draft} builtins={builtins} onFocus={onFocus} focus={focus} path={[]} depth={3} /> : <span className="text-red-600">choose where it goes</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="text-[11px] text-gray-400 border-t border-gray-50 pt-2">Anything else a customer types → your FAQs and the built-in answers → otherwise your team.</p>
      {unused.length > 0 && (
        <p className="text-[11px] text-amber-700 bg-amber-50 rounded-lg px-2.5 py-1.5">Not used anywhere yet: {unused.map((s) => s.name || 'Untitled').join(', ')} — link them from the menu, another step or a keyword.</p>
      )}
    </div>
  );
}

// ─── editor ──────────────────────────────────────────────────────────────────

export default function WaFlow({ isAdmin = true }) {
  const [meta, setMeta] = useState(null);
  const [saved, setSaved] = useState(null);
  const [draft, setDraft] = useState(null);
  const [focus, setFocus] = useState({ kind: 'welcome' });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    waApi('/flow').then((d) => {
      setMeta({ builtins: d.builtins, limits: d.limits, defaults: d.defaults, catalogueEnabled: d.catalogueEnabled, updatedAt: d.flow.updatedAt });
      setSaved(toDraft(d.flow));
      setDraft(toDraft(d.flow));
    }).catch(notifyError);
  }, []);

  const dirty = useMemo(() => draft && saved && JSON.stringify(toBody(draft)) !== JSON.stringify(toBody(saved)), [draft, saved]);
  const disabled = !isAdmin;
  const L = meta?.limits || {};

  const patch = (p) => setDraft((d) => ({ ...d, ...p }));
  const setMenu = (i, p) => setDraft((d) => ({ ...d, menu: d.menu.map((m, j) => (j === i ? { ...m, ...p } : m)) }));
  const moveMenu = (i, dir) => setDraft((d) => {
    const menu = [...d.menu];
    const j = i + dir;
    if (j < 0 || j >= menu.length) return d;
    [menu[i], menu[j]] = [menu[j], menu[i]];
    return { ...d, menu };
  });
  const setStep = useCallback((id, p) => setDraft((d) => ({ ...d, steps: d.steps.map((s) => (s.id === id ? { ...s, ...p } : s)) })), []);
  const setOption = (stepId, i, p) => setDraft((d) => ({ ...d, steps: d.steps.map((s) => (s.id === stepId ? { ...s, options: s.options.map((o, j) => (j === i ? { ...o, ...p } : o)) } : s)) }));
  const setKeyword = (i, p) => setDraft((d) => ({ ...d, keywords: d.keywords.map((k, j) => (j === i ? { ...k, ...p } : k)) }));

  /** Create a step (optionally named after the option that leads to it) and focus it. */
  const newStep = (name = '') => {
    const id = uid();
    setDraft((d) => ({ ...d, steps: [...d.steps, { id, name: name || `New step ${d.steps.length + 1}`, text: '', then: 'none', options: [], link: null }] }));
    setFocus({ kind: 'step', id });
    setTimeout(() => document.getElementById(`flow-step-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
    return `step:${id}`;
  };
  const pickTarget = (value, label, apply) => apply(value === NEW_STEP ? newStep(label) : value);

  const usesOf = (id) => {
    const t = `step:${id}`;
    const where = [];
    draft.menu.forEach((m) => { if (m.goto === t) where.push(`menu option “${m.title}”`); });
    draft.steps.forEach((s) => s.options?.forEach((o) => { if (o.goto === t && s.id !== id) where.push(`“${o.title}” in ${s.name}`); }));
    draft.keywords.forEach((k) => { if (k.goto === t) where.push(`keyword “${k.words}”`); });
    return where;
  };
  const deleteStep = (s) => {
    const where = usesOf(s.id);
    if (where.length) { toast.error(`“${s.name}” is still used by ${where.join(', ')} — point those somewhere else first.`); return; }
    if (!window.confirm(`Delete the step “${s.name}”?`)) return;
    setDraft((d) => ({ ...d, steps: d.steps.filter((x) => x.id !== s.id) }));
    setFocus({ kind: 'welcome' });
  };

  const save = async () => {
    setSaving(true);
    try {
      const r = await waApi('/flow', { method: 'PUT', body: toBody(draft) });
      setSaved(toDraft(r.flow));
      setDraft(toDraft(r.flow));
      setMeta((m) => ({ ...m, updatedAt: r.flow.updatedAt }));
      toast.success('Flow saved — customers get it from their next message');
    } catch (e) {
      notifyError(e);
    } finally {
      setSaving(false);
    }
  };

  const reset = () => {
    if (!window.confirm('Go back to the original menu? Your own steps and keywords will be removed when you save.')) return;
    setDraft(toDraft(meta.defaults));
    setFocus({ kind: 'welcome' });
  };

  if (!draft || !meta) return <Loading label="Loading the flow…" />;

  return (
    <div className="space-y-4 sm:space-y-5 pb-24">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-sm text-gray-500 flex items-start gap-2"><Info className="h-4 w-4 shrink-0 mt-0.5 text-gray-400" /> What the bot sends, step by step. Click anything on the map to edit it; saved changes apply to the next message a customer sends.</p>
        {isAdmin && <button onClick={reset} className="h-9 px-3 rounded-xl border border-gray-200 bg-white text-xs font-bold text-gray-500 hover:text-[#C41E6B] inline-flex items-center gap-1.5 shrink-0 self-start"><RotateCcw className="h-3.5 w-3.5" /> Original menu</button>}
      </div>
      {!isAdmin && <p className="text-xs font-semibold text-gray-500 bg-gray-50 rounded-xl px-4 py-3">Only admins can change the flow.</p>}

      <div className="grid grid-cols-1 xl:grid-cols-5 gap-4 sm:gap-5 items-start">
        <div className="xl:col-span-3 space-y-4 sm:space-y-5 order-2 xl:order-1">
          <Card icon={ListTree} title="Welcome & main menu" hint="Sent when a customer says hi or types menu. {name} = their first name.">
            <div onFocusCapture={() => setFocus({ kind: 'welcome' })} className="space-y-4">
              <label className="block space-y-1.5">
                <span className="flex justify-between text-xs font-bold text-gray-600">Welcome message <Count value={draft.welcome} max={L.welcome} /></span>
                <textarea rows={4} disabled={disabled} value={draft.welcome} onChange={(e) => patch({ welcome: e.target.value })} className={area} />
              </label>

              <div className="space-y-2">
                <p className="text-xs font-bold text-gray-600">Menu options <span className="font-medium text-gray-400">— up to {L.menuItems}, in this order</span></p>
                {draft.menu.map((m, i) => (
                  <div key={m.id} className="rounded-2xl border border-gray-100 bg-gray-50/50 p-3 space-y-2">
                    <div className="flex gap-2 items-center">
                      <div className="flex flex-col shrink-0">
                        <button type="button" disabled={disabled || i === 0} onClick={() => moveMenu(i, -1)} className="h-5 w-6 text-gray-400 hover:text-gray-700 disabled:opacity-30" aria-label="Move up"><ArrowUp className="h-3.5 w-3.5 mx-auto" /></button>
                        <button type="button" disabled={disabled || i === draft.menu.length - 1} onClick={() => moveMenu(i, 1)} className="h-5 w-6 text-gray-400 hover:text-gray-700 disabled:opacity-30" aria-label="Move down"><ArrowDown className="h-3.5 w-3.5 mx-auto" /></button>
                      </div>
                      <div className="flex-1 min-w-0 relative">
                        <input value={m.title} disabled={disabled} onChange={(e) => setMenu(i, { title: e.target.value })} maxLength={40} placeholder="Option text, e.g. 🎁 Gift hampers" className={`${input} pr-12 font-semibold`} />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2"><Count value={m.title} max={L.title} /></span>
                      </div>
                      {!disabled && <button type="button" onClick={() => setDraft((d) => ({ ...d, menu: d.menu.filter((_, j) => j !== i) }))} disabled={draft.menu.length <= 1} className="h-10 w-10 shrink-0 rounded-xl border border-gray-200 text-gray-400 hover:text-red-500 hover:border-red-300 flex items-center justify-center disabled:opacity-30" aria-label="Remove option"><Trash2 className="h-4 w-4" /></button>}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:pl-8">
                      <input value={m.description} disabled={disabled} onChange={(e) => setMenu(i, { description: e.target.value })} maxLength={L.description} placeholder="Small line under it (optional)" className={input} />
                      <TargetSelect value={m.goto} allowMenu={false} disabled={disabled} steps={draft.steps} builtins={meta.builtins} onChange={(v) => pickTarget(v, m.title.replace(/^\W+/u, ''), (g) => setMenu(i, { goto: g }))} />
                    </div>
                    {!meta.catalogueEnabled && m.goto === 'builtin:catalogue' && <p className="text-[11px] text-amber-700 sm:pl-8">Hidden — the catalogue is switched off in Bot settings.</p>}
                  </div>
                ))}
                {!disabled && draft.menu.length < L.menuItems && (
                  <button type="button" onClick={() => setDraft((d) => ({ ...d, menu: [...d.menu, { id: uid(), title: '', description: '', goto: '' }] }))} className="h-9 px-3 rounded-xl border border-dashed border-gray-300 text-xs font-bold text-gray-600 hover:border-[#C41E6B] hover:text-[#C41E6B] inline-flex items-center gap-1.5"><Plus className="h-4 w-4" /> Add menu option</button>
                )}
              </div>

              <details className="rounded-xl bg-gray-50/60 px-3 py-2">
                <summary className="text-xs font-bold text-gray-500 cursor-pointer">More menu wording</summary>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-3">
                  <label className="space-y-1"><span className="text-[11px] font-bold text-gray-500">Button</span><input value={draft.menuButton} disabled={disabled} maxLength={L.menuButton} onChange={(e) => patch({ menuButton: e.target.value })} className={input} /></label>
                  <label className="space-y-1"><span className="text-[11px] font-bold text-gray-500">Heading inside the list</span><input value={draft.menuTitle} disabled={disabled} maxLength={L.menuTitle} onChange={(e) => patch({ menuTitle: e.target.value })} className={input} /></label>
                  <label className="space-y-1"><span className="text-[11px] font-bold text-gray-500">Footer</span><input value={draft.menuFooter} disabled={disabled} maxLength={L.menuFooter} onChange={(e) => patch({ menuFooter: e.target.value })} className={input} /></label>
                </div>
                <label className="block space-y-1 mt-2"><span className="text-[11px] font-bold text-gray-500">After answering a new customer’s question</span><input value={draft.moreText} disabled={disabled} onChange={(e) => patch({ moreText: e.target.value })} className={input} /></label>
              </details>
            </div>
          </Card>

          <Card
            icon={Workflow}
            title={`Your steps (${draft.steps.length})`}
            hint="A step sends a message, then can show options, a website button, or pass the chat to your team."
            right={!disabled && draft.steps.length < L.steps && <button type="button" onClick={() => newStep()} className="h-9 px-3 rounded-xl border border-gray-200 text-xs font-bold text-gray-600 hover:border-[#C41E6B] hover:text-[#C41E6B] inline-flex items-center gap-1.5 shrink-0"><Plus className="h-4 w-4" /> New step</button>}
          >
            {!draft.steps.length ? (
              <p className="text-xs text-gray-400">No steps yet. Add a menu option and choose <b>＋ New step…</b> as where it goes — e.g. “Gift hampers” with options for corporate orders and a link to the hampers page.</p>
            ) : (
              <div className="space-y-3">
                {draft.steps.map((s) => {
                  const active = focus.kind === 'step' && focus.id === s.id;
                  return (
                    <div key={s.id} id={`flow-step-${s.id}`} onFocusCapture={() => setFocus({ kind: 'step', id: s.id })} onClick={() => setFocus({ kind: 'step', id: s.id })} className={`rounded-2xl border p-3 sm:p-4 space-y-3 transition-colors ${active ? 'border-[#C41E6B]/50 bg-rose-50/30 ring-1 ring-[#C41E6B]/30' : 'border-gray-100 bg-gray-50/40'}`}>
                      <div className="flex gap-2">
                        <input value={s.name} disabled={disabled} maxLength={L.stepName} onChange={(e) => setStep(s.id, { name: e.target.value })} placeholder="Step name (only your team sees it)" className={`${input} font-bold`} />
                        {!disabled && <button type="button" onClick={(e) => { e.stopPropagation(); deleteStep(s); }} className="h-10 w-10 shrink-0 rounded-xl border border-gray-200 text-gray-400 hover:text-red-500 hover:border-red-300 flex items-center justify-center" aria-label={`Delete ${s.name}`}><Trash2 className="h-4 w-4" /></button>}
                      </div>
                      <label className="block space-y-1.5">
                        <span className="flex justify-between text-xs font-bold text-gray-600">Bot sends <Count value={s.text} max={L.stepText} /></span>
                        <textarea rows={3} disabled={disabled} value={s.text} onChange={(e) => setStep(s.id, { text: e.target.value })} placeholder="e.g. Our hampers start at ₹999, {name}. What are you looking for?" className={area} />
                      </label>
                      <div>
                        <p className="text-xs font-bold text-gray-600 mb-1.5">Then</p>
                        <div className="flex flex-wrap gap-1.5">
                          {THEN.map((t) => (
                            <button key={t.key} type="button" disabled={disabled} onClick={() => setStep(s.id, { then: t.key, options: t.key === 'options' && !s.options?.length ? [{ id: uid(), title: '', description: '', goto: '' }] : s.options, link: t.key === 'link' ? s.link || { label: 'Open', url: 'https://alimenture.in/' } : s.link })} className={`h-8 px-3 rounded-lg text-[11px] font-bold inline-flex items-center gap-1.5 ${s.then === t.key ? 'bg-[#221B1F] text-white' : 'bg-white border border-gray-200 text-gray-500 hover:text-gray-800'}`}>
                              <t.icon className="h-3.5 w-3.5" /> {t.label}
                            </button>
                          ))}
                        </div>
                      </div>
                      {s.then === 'options' && (
                        <div className="space-y-2">
                          <p className="text-[11px] text-gray-400">{s.options.length <= 3 ? 'Up to 3 options show as buttons.' : 'More than 3 options show as a list (with an optional line under each).'}</p>
                          {s.options.map((o, i) => (
                            <div key={o.id} className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2">
                              <div className="relative">
                                <input value={o.title} disabled={disabled} maxLength={30} onChange={(e) => setOption(s.id, i, { title: e.target.value })} placeholder={`Option ${i + 1}`} className={`${input} pr-12`} />
                                <span className="absolute right-3 top-1/2 -translate-y-1/2"><Count value={o.title} max={L.optionTitle} /></span>
                              </div>
                              <TargetSelect value={o.goto} disabled={disabled} steps={draft.steps} builtins={meta.builtins} exclude={s.id} onChange={(v) => pickTarget(v, o.title, (g) => setOption(s.id, i, { goto: g }))} />
                              {!disabled && <button type="button" onClick={() => setStep(s.id, { options: s.options.filter((_, j) => j !== i) })} className="h-10 w-10 rounded-xl border border-gray-200 text-gray-400 hover:text-red-500 flex items-center justify-center" aria-label="Remove option"><Trash2 className="h-4 w-4" /></button>}
                              {s.options.length > 3 && <input value={o.description || ''} disabled={disabled} maxLength={L.description} onChange={(e) => setOption(s.id, i, { description: e.target.value })} placeholder="Line under it (optional)" className={`${input} sm:col-span-3`} />}
                            </div>
                          ))}
                          {!disabled && s.options.length < L.options && <button type="button" onClick={() => setStep(s.id, { options: [...s.options, { id: uid(), title: '', description: '', goto: '' }] })} className="h-8 px-3 rounded-lg border border-dashed border-gray-300 text-[11px] font-bold text-gray-600 hover:border-[#C41E6B] hover:text-[#C41E6B] inline-flex items-center gap-1"><Plus className="h-3.5 w-3.5" /> Add option</button>}
                        </div>
                      )}
                      {s.then === 'link' && (
                        <div className="grid grid-cols-1 sm:grid-cols-[180px_1fr] gap-2">
                          <input value={s.link?.label || ''} disabled={disabled} maxLength={L.linkLabel} onChange={(e) => setStep(s.id, { link: { ...s.link, label: e.target.value } })} placeholder="Button text" className={input} />
                          <input value={s.link?.url || ''} disabled={disabled} onChange={(e) => setStep(s.id, { link: { ...s.link, url: e.target.value } })} placeholder="https://alimenture.in/…" className={input} />
                        </div>
                      )}
                      {s.then === 'handoff' && <p className="text-[11px] text-amber-800 bg-amber-50 rounded-lg px-3 py-2">After this message the chat shows under <b>Needs reply</b> and your team is emailed. The bot stays quiet until someone resolves it.</p>}
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          <Card
            icon={KeyRound}
            title={`Keywords (${draft.keywords.length})`}
            hint="When a customer types one of these words, jump straight to a step. Checked before the built-in answers."
            right={!disabled && draft.keywords.length < L.keywords && <button type="button" onClick={() => setDraft((d) => ({ ...d, keywords: [...d.keywords, { id: uid(), words: '', goto: '' }] }))} className="h-9 px-3 rounded-xl border border-gray-200 text-xs font-bold text-gray-600 hover:border-[#C41E6B] hover:text-[#C41E6B] inline-flex items-center gap-1.5 shrink-0"><Plus className="h-4 w-4" /> Add keyword</button>}
          >
            {!draft.keywords.length ? <p className="text-xs text-gray-400">No keywords. Example: <i>hamper, gift box, corporate gift</i> → your “Gift hampers” step.</p> : (
              <div className="space-y-2">
                {draft.keywords.map((k, i) => (
                  <div key={k.id} className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2">
                    <input value={k.words} disabled={disabled} onChange={(e) => setKeyword(i, { words: e.target.value })} placeholder="hamper, gift box, corporate gift" className={input} />
                    <TargetSelect value={k.goto} disabled={disabled} steps={draft.steps} builtins={meta.builtins} onChange={(v) => pickTarget(v, k.words.split(',')[0]?.trim(), (g) => setKeyword(i, { goto: g }))} />
                    {!disabled && <button type="button" onClick={() => setDraft((d) => ({ ...d, keywords: d.keywords.filter((_, j) => j !== i) }))} className="h-10 w-10 rounded-xl border border-gray-200 text-gray-400 hover:text-red-500 flex items-center justify-center" aria-label="Remove keyword"><Trash2 className="h-4 w-4" /></button>}
                  </div>
                ))}
                <p className="text-[11px] text-gray-400">Separate words with commas. Whole words only — “hamper” won’t match “hampering”. English letters and numbers.</p>
              </div>
            )}
          </Card>
        </div>

        <div className="xl:col-span-2 xl:sticky xl:top-4 space-y-4 order-1 xl:order-2">
          <Card icon={Workflow} title="Flow map" hint={meta.updatedAt ? 'Saved flow plus your unsaved changes.' : 'The original menu — nothing changed yet.'}>
            <FlowMap draft={draft} builtins={meta.builtins} focus={focus} onFocus={(f) => { setFocus(f); if (f.kind === 'step') document.getElementById(`flow-step-${f.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }} catalogueEnabled={meta.catalogueEnabled} />
          </Card>
          <Card title="Preview" hint={focus.kind === 'step' ? draft.steps.find((s) => s.id === focus.id)?.name : focus.kind === 'builtin' ? 'Ready-made block' : 'Welcome + main menu'}>
            <Preview focus={focus} draft={draft} builtins={meta.builtins} catalogueEnabled={meta.catalogueEnabled} />
          </Card>
        </div>
      </div>

      {isAdmin && (
        <div className="sticky bottom-4 z-10 flex justify-end">
          <button type="button" onClick={save} disabled={!dirty || saving} className="h-12 px-6 rounded-2xl bg-[#C41E6B] text-white text-sm font-bold shadow-lg inline-flex items-center gap-2 disabled:opacity-40 disabled:shadow-none">
            {saving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} {dirty ? 'Save flow' : 'Saved'}
          </button>
        </div>
      )}
    </div>
  );
}
