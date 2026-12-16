import React from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

const VARIANT_STYLES = {
  error: {
    container: 'border-rose-200 bg-white text-slate-900 shadow-[0_10px_28px_rgba(15,23,42,0.10)]',
    iconWrap: 'border border-rose-200/80 bg-rose-50 text-rose-600',
    titleColor: 'text-rose-700',
    bodyColor: 'text-slate-800',
    closeBtn: 'text-slate-400 hover:bg-slate-100 hover:text-slate-700',
    title: 'Action Blocked',
    Icon: AlertCircle,
  },
  success: {
    container: 'border-emerald-200 bg-white text-slate-900 shadow-[0_10px_28px_rgba(15,23,42,0.10)]',
    iconWrap: 'border border-emerald-200/80 bg-emerald-50 text-emerald-600',
    titleColor: 'text-emerald-700',
    bodyColor: 'text-slate-800',
    closeBtn: 'text-slate-400 hover:bg-slate-100 hover:text-slate-700',
    title: 'Success',
    Icon: CheckCircle2,
  },
  info: {
    container: 'border-blue-200 bg-blue-50 text-blue-950 shadow-[0_10px_28px_rgba(37,99,235,0.12)]',
    iconWrap: 'border border-blue-200 bg-white text-blue-600',
    titleColor: 'text-blue-700',
    bodyColor: 'text-blue-950',
    closeBtn: 'text-blue-500 hover:bg-blue-100 hover:text-blue-800',
    title: 'Notice',
    Icon: Info,
  },
};

export default function Toast({ toasts, onDismiss }) {
  if (!toasts || toasts.length === 0) return null;

  return (
    <div
      className="pointer-events-none fixed top-16 inset-x-3 md:top-auto md:inset-x-auto md:bottom-5 md:right-5 z-[60] flex flex-col gap-2.5 md:w-full md:max-w-sm"
      aria-live="assertive"
    >
      {toasts.map((toast) => {
        const variant = VARIANT_STYLES[toast.type] || VARIANT_STYLES.info;
        const Icon = variant.Icon;
        return (
          <div
            key={toast.id}
            role="alert"
            className={`pointer-events-auto animate-toast-in flex items-start gap-3 rounded-xl border p-3.5 ${variant.container}`}
          >
            <div className={`mt-0.5 rounded-lg p-1.5 ${variant.iconWrap}`}>
              <Icon className="h-4 w-4 shrink-0" />
            </div>
            <div className="min-w-0 flex-1">
              <p className={`text-[11px] font-bold uppercase tracking-wider ${variant.titleColor}`}>
                {toast.title || variant.title}
              </p>
              <p className={`mt-0.5 break-words text-sm font-medium leading-snug ${variant.bodyColor}`}>
                {toast.message}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className={`rounded-lg p-1 transition ${variant.closeBtn}`}
              aria-label="Dismiss notification"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
