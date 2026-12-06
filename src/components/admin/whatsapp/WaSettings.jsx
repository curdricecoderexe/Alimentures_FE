import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Save, Plus, Trash2, Power, CalendarClock, BookOpen, LoaderCircle, Hand } from 'lucide-react';
import { waApi, notifyError } from '../../../lib/whatsappApi';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const FIELDS = ['botEnabled', 'handoffMessage', 'awayMessage', 'businessHours', 'faqs', 'humanTimeoutHours', 'catalogueEnabled'];
const pick = (s) => Object.fromEntries(FIELDS.map((k) => [k, s?.[k]]));

function Toggle({ checked, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${checked ? 'bg-emerald-500' : 'bg-gray-300'}`}
    >
      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? 'left-[22px]' : 'left-0.5'}`} />
    </button>
  );
}

function Section({ icon: Icon, title, hint, children, right }) {
  return (
    <section className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 sm:p-6 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <span className="w-9 h-9 rounded-xl bg-[#C41E6B]/10 text-[#C41E6B] flex items-center justify-center shrink-0"><Icon className="w-4 h-4" /></span>
          <div className="min-w-0">
            <h3 className="font-bold text-gray-900 text-sm">{title}</h3>
            {hint && <p className="text-xs text-gray-400 mt-0.5">{hint}</p>}
          </div>
        </div>
        {right}
      </div>
      {children}
    </section>
  );
}

const area = 'w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm outline-none focus:border-[#C41E6B] resize-y';

export default function WaSettings({ isAdmin = true, onOpenFlow }) {
  const [saved, setSaved] = useState(null);
  const [form, setForm] = useState(null);
  const [meta, setMeta] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    waApi('/settings')
      .then((s) => { setSaved(pick(s)); setForm(pick(s)); setMeta({ openNow: s.openNow, hoursLabel: s.hoursLabel, updatedAt: s.updatedAt }); })
      .catch(notifyError);
  }, []);

  const dirty = useMemo(() => form && saved && JSON.stringify(form) !== JSON.stringify(saved), [form, saved]);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const setHours = (k, v) => setForm((f) => ({ ...f, businessHours: { ...f.businessHours, [k]: v } }));
  const toggleDay = (d) => setHours('days', form.businessHours.days.includes(d) ? form.businessHours.days.filter((x) => x !== d) : [...form.businessHours.days, d].sort());
  const setFaq = (i, k, v) => set('faqs', form.faqs.map((f, j) => (j === i ? { ...f, [k]: v } : f)));

  const save = async () => {
    setSaving(true);
    try {
      const s = await waApi('/settings', { method: 'PUT', body: form });
      setSaved(pick(s));
      setForm(pick(s));
      setMeta({ openNow: s.openNow, hoursLabel: s.hoursLabel, updatedAt: s.updatedAt });
      toast.success('WhatsApp bot settings saved');
    } catch (e) {
      notifyError(e);
    } finally {
      setSaving(false);
    }
  };

  if (!form) {
    return <div className="flex items-center justify-center h-48 text-xs font-semibold text-gray-400 gap-2"><LoaderCircle className="h-4 w-4 animate-spin" /> Loading settings…</div>;
  }

  const disabled = !isAdmin;

  return (
    <div className="space-y-4 sm:space-y-5 pb-24">
      {!isAdmin && <p className="text-xs font-semibold text-gray-500 bg-gray-50 rounded-xl px-4 py-3">Only admins can change these settings.</p>}

      <Section
        icon={Power}
        title="WhatsApp bot"
        hint={form.botEnabled ? 'The bot answers customers automatically and hands over to your team when needed.' : 'Bot is OFF — every message waits in the inbox for a person.'}
        right={<Toggle checked={form.botEnabled} onChange={(v) => !disabled && set('botEnabled', v)} label="Bot on or off" />}
      >
        <p className="text-xs text-gray-500 rounded-xl bg-gray-50 px-4 py-3">
          The welcome message, menu options, your own steps and keywords are on the{' '}
          <button type="button" onClick={onOpenFlow} className="font-bold text-[#C41E6B] hover:underline">Flow</button> tab.
        </p>
        <label className="flex items-center justify-between gap-4 rounded-xl bg-gray-50 px-4 py-3">
          <span className="text-xs font-semibold text-gray-600 flex items-center gap-2"><BookOpen className="h-4 w-4 text-gray-400" /> Send the catalogue PDF on WhatsApp (saves the customer as a lead)</span>
          <Toggle checked={form.catalogueEnabled} onChange={(v) => !disabled && set('catalogueEnabled', v)} label="Catalogue on WhatsApp" />
        </label>
      </Section>

      <Section icon={Hand} title="Handing over to your team" hint="When a customer asks for a person, sends a photo, has a complaint or payment issue, or the bot can’t answer.">
        <label className="block space-y-1.5">
          <span className="text-xs font-bold text-gray-600">Message during business hours</span>
          <textarea rows={2} maxLength={1000} disabled={disabled} value={form.handoffMessage} onChange={(e) => set('handoffMessage', e.target.value)} className={area} />
        </label>
        <label className="block space-y-1.5">
          <span className="text-xs font-bold text-gray-600">Away message <span className="font-medium text-gray-400">— outside business hours. {'{hours}'} = your hours</span></span>
          <textarea rows={3} maxLength={1000} disabled={disabled} value={form.awayMessage} onChange={(e) => set('awayMessage', e.target.value)} className={area} />
        </label>
        <label className="flex flex-wrap items-center gap-2 text-xs font-semibold text-gray-600">
          Give the chat back to the bot if nobody from the team replies for
          <input type="number" min={1} max={72} disabled={disabled} value={form.humanTimeoutHours} onChange={(e) => set('humanTimeoutHours', Number(e.target.value))} className="w-16 h-9 rounded-lg border border-gray-200 px-2 text-sm text-center" />
          hours
        </label>
      </Section>

      <Section
        icon={CalendarClock}
        title="Business hours (India time)"
        hint={form.businessHours.enabled ? `${meta.hoursLabel || ''}${meta.openNow !== undefined ? ` · ${meta.openNow ? 'open now' : 'closed now'}` : ''}` : 'Always treated as open.'}
        right={<Toggle checked={form.businessHours.enabled} onChange={(v) => !disabled && setHours('enabled', v)} label="Use business hours" />}
      >
        {form.businessHours.enabled && (
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex gap-1.5">
              {DAYS.map((d, i) => (
                <button key={d} type="button" disabled={disabled} onClick={() => toggleDay(i)} className={`h-9 w-11 rounded-lg text-[11px] font-bold ${form.businessHours.days.includes(i) ? 'bg-[#221B1F] text-white' : 'bg-gray-50 text-gray-400 hover:bg-gray-100'}`}>{d}</button>
              ))}
            </div>
            <span className="flex items-center gap-2 text-xs font-semibold text-gray-600">
              <input type="time" disabled={disabled} value={form.businessHours.start} onChange={(e) => setHours('start', e.target.value)} className="h-9 rounded-lg border border-gray-200 px-2 text-sm" />
              to
              <input type="time" disabled={disabled} value={form.businessHours.end} onChange={(e) => setHours('end', e.target.value)} className="h-9 rounded-lg border border-gray-200 px-2 text-sm" />
            </span>
          </div>
        )}
      </Section>

      <Section
        icon={BookOpen}
        title={`Shop FAQs (${form.faqs.length})`}
        hint="The bot answers these word-for-word when a customer’s question matches. Anything it can’t answer goes to your team."
        right={!disabled && form.faqs.length < 50 && (
          <button type="button" onClick={() => set('faqs', [...form.faqs, { question: '', answer: '' }])} className="h-9 px-3 rounded-xl border border-gray-200 text-xs font-bold text-gray-600 hover:border-[#C41E6B] hover:text-[#C41E6B] inline-flex items-center gap-1.5 shrink-0">
            <Plus className="h-4 w-4" /> Add FAQ
          </button>
        )}
      >
        {!form.faqs.length ? (
          <p className="text-xs text-gray-400">No FAQs yet. Add common questions — bulk orders, gift boxes, shelf life, store pickup…</p>
        ) : (
          <div className="space-y-3">
            {form.faqs.map((f, i) => (
              <div key={i} className="rounded-2xl border border-gray-100 p-3 space-y-2 bg-gray-50/40">
                <div className="flex gap-2">
                  <input value={f.question} disabled={disabled} maxLength={200} onChange={(e) => setFaq(i, 'question', e.target.value)} placeholder="Question, e.g. Do you do corporate gift boxes?" className="flex-1 min-w-0 h-10 rounded-xl border border-gray-200 px-3 text-sm font-semibold bg-white" />
                  {!disabled && (
                    <button type="button" onClick={() => set('faqs', form.faqs.filter((_, j) => j !== i))} aria-label="Remove FAQ" className="h-10 w-10 shrink-0 rounded-xl border border-gray-200 text-gray-400 hover:text-red-500 hover:border-red-300 flex items-center justify-center"><Trash2 className="h-4 w-4" /></button>
                  )}
                </div>
                <textarea rows={2} value={f.answer} disabled={disabled} maxLength={1000} onChange={(e) => setFaq(i, 'answer', e.target.value)} placeholder="Answer" className={`${area} bg-white`} />
              </div>
            ))}
          </div>
        )}
      </Section>

      {isAdmin && (
        <div className="sticky bottom-4 z-10 flex justify-end">
          <button
            type="button"
            onClick={save}
            disabled={!dirty || saving}
            className="h-12 px-6 rounded-2xl bg-[#C41E6B] text-white text-sm font-bold shadow-lg inline-flex items-center gap-2 disabled:opacity-40 disabled:shadow-none"
          >
            {saving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} {dirty ? 'Save changes' : 'Saved'}
          </button>
        </div>
      )}
    </div>
  );
}
