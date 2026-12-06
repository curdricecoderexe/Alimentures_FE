import React from 'react';
import { LoaderCircle, Image as ImageIcon, Video, FileText, ExternalLink, Phone, CornerUpLeft } from 'lucide-react';

/** Shared bits for Admin → WhatsApp: cards, status pills, the template preview. */

export function Card({ icon: Icon, title, hint, right, children, className = '' }) {
  return (
    <section className={`bg-white rounded-2xl border border-gray-100 shadow-sm p-4 sm:p-6 ${className}`}>
      {(title || right) && (
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-start gap-3 min-w-0">
            {Icon && <span className="w-9 h-9 rounded-xl bg-[#C41E6B]/10 text-[#C41E6B] flex items-center justify-center shrink-0"><Icon className="w-4 h-4" /></span>}
            <div className="min-w-0">
              <h3 className="font-bold text-gray-900 text-sm">{title}</h3>
              {hint && <p className="text-xs text-gray-400 mt-0.5">{hint}</p>}
            </div>
          </div>
          {right}
        </div>
      )}
      {children}
    </section>
  );
}

export const Loading = ({ label = 'Loading…' }) => (
  <div className="flex items-center justify-center h-48 text-xs font-semibold text-gray-400 gap-2"><LoaderCircle className="h-4 w-4 animate-spin" /> {label}</div>
);

export function Pill({ meta, fallback }) {
  const m = meta || { label: fallback, cls: 'bg-gray-100 text-gray-500' };
  return <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wide whitespace-nowrap ${m.cls}`}>{m.label}</span>;
}

/** WhatsApp *bold* _italic_ ~strike~, with {{n}} shown as a chip when it has no value. */
export function WaText({ text, values = [] }) {
  const filled = String(text || '').split(/(\{\{\s*\d+\s*\}\})/g);
  return filled.map((chunk, i) => {
    const v = chunk.match(/^\{\{\s*(\d+)\s*\}\}$/);
    if (v) {
      const value = values[Number(v[1]) - 1];
      return value
        ? <span key={i} className="bg-emerald-200/60 rounded px-0.5">{value}</span>
        : <span key={i} className="bg-sky-100 text-sky-700 rounded px-1 text-[11px] font-bold">{`{{${v[1]}}}`}</span>;
    }
    return chunk.split(/(\*[^*\n]+\*|_[^_\n]+_|~[^~\n]+~)/g).map((p, j) => {
      if (/^\*[^*\n]+\*$/.test(p)) return <strong key={`${i}.${j}`}>{p.slice(1, -1)}</strong>;
      if (/^_[^_\n]+_$/.test(p)) return <em key={`${i}.${j}`}>{p.slice(1, -1)}</em>;
      if (/^~[^~\n]+~$/.test(p)) return <s key={`${i}.${j}`}>{p.slice(1, -1)}</s>;
      return <React.Fragment key={`${i}.${j}`}>{p}</React.Fragment>;
    });
  });
}

const MEDIA_ICON = { IMAGE: ImageIcon, VIDEO: Video, DOCUMENT: FileText };

/**
 * How the template looks on a phone. `tpl` = { header, body, footer, buttons }
 * (header: { format, text }), values fill {{n}} in the body, headerValue {{1}} in the header.
 */
export function TemplatePreview({ tpl, values = [], headerValue, className = '' }) {
  if (!tpl) return null;
  const MediaIcon = MEDIA_ICON[tpl.header?.format];
  return (
    <div className={`rounded-2xl bg-[#EFE7DD] p-3 sm:p-4 ${className}`}>
      <div className="max-w-[300px]">
        <div className="bg-white rounded-xl rounded-tl-sm shadow-sm overflow-hidden">
          {MediaIcon && (
            <div className="h-28 bg-gray-100 flex items-center justify-center text-gray-400"><MediaIcon className="h-8 w-8" /></div>
          )}
          <div className="px-3 py-2 space-y-1">
            {tpl.header?.format === 'TEXT' && tpl.header.text && (
              <p className="font-bold text-[13px] text-gray-900"><WaText text={tpl.header.text} values={[headerValue]} /></p>
            )}
            <p className="text-[13px] text-gray-800 whitespace-pre-wrap break-words leading-snug"><WaText text={tpl.body || ' '} values={values} /></p>
            {tpl.footer && <p className="text-[11px] text-gray-400">{tpl.footer}</p>}
            <p className="text-[10px] text-gray-300 text-right">12:00</p>
          </div>
        </div>
        {(tpl.buttons || []).map((b, i) => (
          <div key={i} className="mt-1 bg-white rounded-xl shadow-sm py-2 text-center text-[13px] font-semibold text-sky-600 flex items-center justify-center gap-1.5">
            {b.type === 'url' ? <ExternalLink className="h-3.5 w-3.5" /> : b.type === 'phone' || b.type === 'phone_number' ? <Phone className="h-3.5 w-3.5" /> : <CornerUpLeft className="h-3.5 w-3.5" />}
            {b.text || 'Button'}
          </div>
        ))}
      </div>
    </div>
  );
}

