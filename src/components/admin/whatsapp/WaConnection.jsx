import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  CircleCheck, CircleX, Copy, RefreshCw, Smartphone, Webhook, KeyRound, LayoutTemplate, Send, LoaderCircle, TriangleAlert, Info,
} from 'lucide-react';
import { waApi, notifyError, fmtWhen } from '../../../lib/whatsappApi';

function Row({ ok, label, envVar, note, optional }) {
  return (
    <li className="flex items-start gap-3 py-2.5">
      {ok ? <CircleCheck className="h-5 w-5 text-emerald-500 shrink-0" /> : optional ? <Info className="h-5 w-5 text-gray-300 shrink-0" /> : <CircleX className="h-5 w-5 text-red-400 shrink-0" />}
      <div className="min-w-0">
        <p className="text-sm font-semibold text-gray-800">{label}</p>
        <p className="text-[11px] text-gray-400"><code className="font-mono text-gray-500">{envVar}</code>{note ? ` · ${note}` : ''}</p>
      </div>
    </li>
  );
}

function Card({ icon: Icon, title, children, right }) {
  return (
    <section className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 sm:p-6">
      <div className="flex items-center justify-between gap-3 mb-3">
        <h3 className="font-bold text-gray-900 text-sm flex items-center gap-2"><Icon className="h-4 w-4 text-[#C41E6B]" /> {title}</h3>
        {right}
      </div>
      {children}
    </section>
  );
}

const QUALITY = { GREEN: 'bg-emerald-50 text-emerald-700', YELLOW: 'bg-amber-50 text-amber-700', RED: 'bg-red-50 text-red-700' };

export default function WaConnection({ isAdmin = true }) {
  const [data, setData] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [to, setTo] = useState('');
  const [testing, setTesting] = useState('');
  const [subscribing, setSubscribing] = useState(false);

  const load = useCallback(async (refresh = false) => {
    setRefreshing(true);
    try {
      setData(await waApi(`/overview${refresh ? '?refresh=1' : ''}`));
    } catch (e) {
      notifyError(e);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const copy = async (value) => {
    try { await navigator.clipboard.writeText(value); toast.success('Copied'); } catch { toast.error('Copy failed — select and copy it manually'); }
  };

  const test = async (mode) => {
    setTesting(mode);
    try {
      await waApi('/test-message', { method: 'POST', body: { to, mode } });
      toast.success(mode === 'text' ? 'Text sent — check WhatsApp' : 'hello_world template sent — check WhatsApp');
    } catch (e) {
      notifyError(e);
    } finally {
      setTesting('');
    }
  };

  const subscribe = async () => {
    setSubscribing(true);
    try {
      await waApi('/subscribe', { method: 'POST' });
      toast.success('Subscribed — Meta will now deliver messages to the webhook');
      load(true);
    } catch (e) {
      notifyError(e);
    } finally {
      setSubscribing(false);
    }
  };

  if (!data) {
    return <div className="flex items-center justify-center h-48 text-xs font-semibold text-gray-400 gap-2"><LoaderCircle className="h-4 w-4 animate-spin" /> Checking the connection…</div>;
  }
  const c = data.configured;
  const sendReady = c.token && c.phoneNumberId;
  const receiveReady = sendReady && c.appSecret && c.verifyToken;

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className={`rounded-2xl px-4 py-3.5 text-sm font-semibold flex items-start gap-2.5 ${receiveReady ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'}`}>
        {receiveReady ? <CircleCheck className="h-5 w-5 shrink-0" /> : <TriangleAlert className="h-5 w-5 shrink-0" />}
        <span>
          {receiveReady
            ? 'WhatsApp is connected: the bot can send and receive messages.'
            : sendReady
              ? 'Order alerts can be sent, but incoming messages are OFF until the app secret and verify token are set.'
              : 'WhatsApp is not connected yet. Follow docs/WHATSAPP_SETUP.md in the backend repo, then fill in the server .env.'}
        </span>
        <button onClick={() => load(true)} className="ml-auto h-8 px-3 rounded-lg bg-white/70 text-xs font-bold inline-flex items-center gap-1.5 shrink-0" title="Re-check with Meta">
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} /> Re-check
        </button>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 sm:gap-5">
        <Card icon={KeyRound} title="Server settings (.env)">
          <ul className="divide-y divide-gray-50">
            <Row ok={c.token} label="Access token" envVar="WHATSAPP_TOKEN" note="System User permanent token" />
            <Row ok={c.phoneNumberId} label="Phone number ID" envVar="WHATSAPP_PHONE_NUMBER_ID" />
            <Row ok={c.appSecret} label="App secret (verifies incoming webhooks)" envVar="WHATSAPP_APP_SECRET" />
            <Row ok={c.verifyToken} label="Webhook verify token" envVar="WHATSAPP_VERIFY_TOKEN" />
            <Row ok={c.businessAccountId} label="WhatsApp Business Account ID" envVar="WHATSAPP_BUSINESS_ACCOUNT_ID" note="needed for templates, campaigns and the subscription check" />
            <Row ok={c.adminNumbers > 0} optional label={`Team numbers for alerts${c.adminNumbers ? ` (${c.adminNumbers})` : ''}`} envVar="WHATSAPP_ADMIN_NUMBERS" />
          </ul>
        </Card>

        <Card icon={Smartphone} title="Business phone number">
          {!data.phone ? (
            <p className="text-sm text-gray-400">Set the access token and phone number ID to see the number’s status.</p>
          ) : !data.phone.ok ? (
            <p className="text-sm text-red-600 font-semibold">Meta rejected the credentials: {data.phone.error}</p>
          ) : (
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div><dt className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Number</dt><dd className="font-bold text-gray-900 mt-0.5">{data.phone.display_phone_number}</dd></div>
              <div><dt className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Display name</dt><dd className="font-bold text-gray-900 mt-0.5">{data.phone.verified_name}</dd></div>
              <div><dt className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Quality</dt><dd className="mt-1"><span className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${QUALITY[data.phone.quality_rating] || 'bg-gray-100 text-gray-500'}`}>{data.phone.quality_rating || 'Unknown'}</span></dd></div>
              <div><dt className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Messaging limit</dt><dd className="font-semibold text-gray-700 mt-0.5">{String(data.phone.messaging_limit_tier || '—').replace('TIER_', '').replace(/_/g, ' ')}</dd></div>
            </dl>
          )}
        </Card>

        <Card icon={Webhook} title="Webhook (incoming messages)">
          <p className="text-xs text-gray-500 mb-2">Paste this as the <b>Callback URL</b> in Meta → your app → WhatsApp → Configuration, with your verify token, and subscribe to the <b>messages</b> field.</p>
          {data.webhookUrl ? (
            <div className="flex gap-2">
              <code className="flex-1 min-w-0 truncate rounded-xl bg-gray-50 border border-gray-100 px-3 py-2.5 text-xs font-mono text-gray-700">{data.webhookUrl}</code>
              <button onClick={() => copy(data.webhookUrl)} className="h-10 w-10 shrink-0 rounded-xl border border-gray-200 text-gray-500 hover:text-[#C41E6B] hover:border-[#C41E6B] flex items-center justify-center" aria-label="Copy webhook URL"><Copy className="h-4 w-4" /></button>
            </div>
          ) : <p className="text-sm text-amber-700">Set API_PUBLIC_URL on the server to show the webhook URL.</p>}
          <ul className="mt-3 space-y-2 text-sm">
            <li className="flex items-center gap-2">
              {data.lastWebhookAt ? <CircleCheck className="h-4 w-4 text-emerald-500" /> : <Info className="h-4 w-4 text-gray-300" />}
              <span className="text-gray-700">{data.lastWebhookAt ? `Last event from Meta: ${fmtWhen(data.lastWebhookAt)}` : 'No events received from Meta yet'}</span>
            </li>
            {data.subscription && (
              <li className="flex items-center gap-2 flex-wrap">
                {data.subscription.ok && data.subscription.subscribed ? <CircleCheck className="h-4 w-4 text-emerald-500" /> : <CircleX className="h-4 w-4 text-red-400" />}
                <span className="text-gray-700">
                  {!data.subscription.ok ? `Couldn’t check the subscription: ${data.subscription.error}`
                    : data.subscription.subscribed ? `App subscribed to the WhatsApp account${data.subscription.apps.length ? ` (${data.subscription.apps.join(', ')})` : ''}`
                      : 'App is NOT subscribed — Meta won’t deliver messages'}
                </span>
                {isAdmin && data.subscription.ok && !data.subscription.subscribed && (
                  <button onClick={subscribe} disabled={subscribing} className="h-8 px-3 rounded-lg bg-[#221B1F] text-white text-xs font-bold disabled:opacity-50">{subscribing ? 'Subscribing…' : 'Subscribe now'}</button>
                )}
              </li>
            )}
          </ul>
        </Card>

        <Card icon={Send} title="Send a test message">
          <p className="text-xs text-gray-500 mb-3">The <b>hello_world</b> template works for any number. A plain text only arrives if that number messaged the business in the last 24 hours.</p>
          <div className="flex flex-col sm:flex-row gap-2">
            <input value={to} onChange={(e) => setTo(e.target.value)} placeholder="91 98765 43210" inputMode="tel" className="flex-1 min-w-0 h-10 rounded-xl border border-gray-200 px-3 text-sm" disabled={!isAdmin || !sendReady} />
            <button onClick={() => test('template')} disabled={!isAdmin || !sendReady || !to.trim() || !!testing} className="h-10 px-4 rounded-xl bg-[#C41E6B] text-white text-xs font-bold disabled:opacity-40 inline-flex items-center justify-center gap-1.5">
              {testing === 'template' ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <LayoutTemplate className="h-4 w-4" />} Template
            </button>
            <button onClick={() => test('text')} disabled={!isAdmin || !sendReady || !to.trim() || !!testing} className="h-10 px-4 rounded-xl border border-gray-200 text-gray-700 text-xs font-bold disabled:opacity-40 inline-flex items-center justify-center gap-1.5">
              {testing === 'text' ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Text
            </button>
          </div>
        </Card>
      </div>
    </div>
  );
}
