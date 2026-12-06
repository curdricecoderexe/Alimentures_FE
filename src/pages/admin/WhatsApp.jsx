import React, { useCallback, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { MessageCircle, Inbox, Settings2, Webhook, LayoutDashboard, LayoutTemplate, Megaphone, Workflow } from 'lucide-react';
import WaOverview from '../../components/admin/whatsapp/WaOverview';
import WaInbox from '../../components/admin/whatsapp/WaInbox';
import WaTemplates from '../../components/admin/whatsapp/WaTemplates';
import WaCampaigns from '../../components/admin/whatsapp/WaCampaigns';
import WaFlow from '../../components/admin/whatsapp/WaFlow';
import WaSettings from '../../components/admin/whatsapp/WaSettings';
import WaConnection from '../../components/admin/whatsapp/WaConnection';

const TABS = [
  { key: 'overview', label: 'Overview', icon: LayoutDashboard },
  { key: 'inbox', label: 'Inbox', icon: Inbox },
  { key: 'templates', label: 'Templates', icon: LayoutTemplate },
  { key: 'campaigns', label: 'Campaigns', icon: Megaphone },
  { key: 'flow', label: 'Flow', icon: Workflow },
  { key: 'settings', label: 'Bot settings', icon: Settings2 },
  { key: 'connection', label: 'Connection', icon: Webhook },
];

/**
 * Admin → WhatsApp: overview, the bot's inbox (with human takeover), message
 * templates, broadcast campaigns, bot settings and the Meta connection.
 * Backend: /api/whatsapp/admin/* (Alimentures_BE controllers/whatsappController.js).
 * URL: ?tab=…  plus &chat=<number> (inbox), &campaign=<id> / &new=<template> (campaigns).
 */
export default function AdminWhatsApp() {
  const [params, setParams] = useSearchParams();
  const tab = TABS.some((t) => t.key === params.get('tab')) ? params.get('tab') : 'overview';
  const [counts, setCounts] = useState(null);
  const onCounts = useCallback((c) => setCounts(c), []);
  const isAdmin = (localStorage.getItem('role') || '').toLowerCase() === 'admin';

  const go = useCallback((key, extra = {}) => {
    setParams(key === 'overview' ? { ...extra } : { tab: key, ...extra });
  }, [setParams]);

  return (
    // Extra bottom padding on phones keeps the reply box clear of the floating theme button.
    <div className="p-3 pb-24 sm:p-6 sm:pb-24 lg:p-10 space-y-5 sm:space-y-6 bg-transparent min-h-screen font-sans">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <span className="w-11 h-11 rounded-2xl bg-emerald-50 flex items-center justify-center text-emerald-600 shrink-0">
            <MessageCircle className="w-5 h-5" />
          </span>
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight">WhatsApp</h1>
            <p className="text-xs sm:text-sm text-gray-400 font-medium mt-0.5">Customer chats, templates, campaigns and the WhatsApp bot.</p>
          </div>
        </div>
        {counts && (
          <div className="flex gap-2 flex-wrap">
            <span className={`px-3 py-2 rounded-xl text-xs font-bold ${counts.needsHuman ? 'bg-amber-50 text-amber-700' : 'bg-gray-50 text-gray-400'}`}>{counts.needsHuman} {counts.needsHuman === 1 ? 'needs' : 'need'} a reply</span>
            <span className="px-3 py-2 rounded-xl text-xs font-bold bg-emerald-50 text-emerald-700">{counts.unread} unread</span>
            <span className="px-3 py-2 rounded-xl text-xs font-bold bg-gray-50 text-gray-500">{counts.open} open chats</span>
          </div>
        )}
      </div>

      <div className="flex gap-1.5 overflow-x-auto no-scrollbar -mx-1 px-1" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.key}
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => go(t.key)}
            className={`h-10 px-4 rounded-xl text-xs font-bold whitespace-nowrap inline-flex items-center gap-2 transition-colors ${tab === t.key ? 'bg-[#221B1F] text-white' : 'bg-white border border-gray-200 text-gray-500 hover:text-[#C41E6B] hover:border-[#C41E6B]'}`}
          >
            <t.icon className="h-4 w-4" /> {t.label}
            {t.key === 'inbox' && counts?.needsHuman > 0 && (
              <span className={`min-w-5 h-5 px-1.5 rounded-full text-[10px] font-bold flex items-center justify-center ${tab === t.key ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-700'}`}>{counts.needsHuman}</span>
            )}
          </button>
        ))}
      </div>

      {tab === 'overview' && <WaOverview onOpenChat={(waId) => go('inbox', { chat: waId })} onOpenTab={go} />}
      {/* The inbox stays mounted so its live connection and counts survive tab switches. */}
      <div className={tab === 'inbox' ? '' : 'hidden'}><WaInbox onCounts={onCounts} openChat={params.get('chat') || null} /></div>
      {tab === 'templates' && <WaTemplates isAdmin={isAdmin} onUseTemplate={(t) => go('campaigns', { new: `${t.name}|${t.language}` })} />}
      {tab === 'campaigns' && (
        <WaCampaigns
          isAdmin={isAdmin}
          campaignId={params.get('campaign') || null}
          newTemplate={params.has('new') ? params.get('new') : undefined}
          onRoute={(extra) => go('campaigns', extra)}
        />
      )}
      {tab === 'flow' && <WaFlow isAdmin={isAdmin} />}
      {tab === 'settings' && <WaSettings isAdmin={isAdmin} onOpenFlow={() => go('flow')} />}
      {tab === 'connection' && <WaConnection isAdmin={isAdmin} />}
    </div>
  );
}
