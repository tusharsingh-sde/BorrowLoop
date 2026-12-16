import React from 'react';
import {
  AlertTriangle,
  Award,
  BookOpen,
  Calculator,
  Cpu,
  Dumbbell,
  ShieldAlert,
  Wrench,
} from 'lucide-react';
import { getKarmaTier } from '../utils/format';

const ITEM_STATUS_STYLES = {
  AVAILABLE: {
    pill: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dot: 'bg-emerald-500',
    label: 'AVAILABLE',
  },
  RESERVED: {
    pill: 'bg-amber-50 text-amber-800 border-amber-200',
    dot: 'bg-amber-500',
    label: 'RESERVED',
  },
  BORROWED: {
    pill: 'bg-sky-50 text-sky-700 border-sky-200',
    dot: 'bg-sky-500',
    label: 'BORROWED',
  },
  MAINTENANCE: {
    pill: 'bg-orange-50 text-orange-800 border-orange-300',
    dot: 'bg-orange-500',
    label: 'MAINTENANCE',
  },
};

export function ItemStatusBadge({ status }) {
  const normalized = String(status || 'AVAILABLE').toUpperCase();
  const cfg = ITEM_STATUS_STYLES[normalized] || {
    pill: 'bg-slate-100 text-slate-700 border-slate-200',
    dot: 'bg-slate-400',
    label: normalized,
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide ${cfg.pill}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${cfg.dot}`} />
      {cfg.label}
    </span>
  );
}

const REQUEST_STATUS_STYLES = {
  PENDING: 'bg-amber-50 text-amber-800 border-amber-200',
  APPROVED: 'bg-blue-50 text-blue-700 border-blue-200',
  ACTIVE: 'bg-sky-50 text-sky-700 border-sky-200',
  REJECTED: 'bg-rose-50 text-rose-700 border-rose-200',
  CANCELLED: 'bg-rose-50 text-rose-700 border-rose-200',
  DISPUTED: 'bg-orange-50 text-orange-800 border-orange-300',
  RETURNED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

export function RequestStatusBadge({ status }) {
  const normalized = String(status || 'PENDING').toUpperCase();
  const style =
    REQUEST_STATUS_STYLES[normalized] || 'bg-slate-100 text-slate-700 border-slate-200';

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide ${style}`}
    >
      {normalized}
    </span>
  );
}

export function KarmaBadge({ score, showRestriction = false, size = 'sm' }) {
  const numericScore = Number(score ?? 0);
  const { tier, isRestricted } = getKarmaTier(numericScore);

  const colorClasses =
    tier === 'high'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
      : tier === 'medium'
        ? 'bg-amber-50 text-amber-800 border-amber-200'
        : 'bg-rose-50 text-rose-700 border-rose-200';

  const sizeClasses =
    size === 'md' ? 'px-3 py-1 text-sm gap-1.5' : 'px-2 py-0.5 text-xs gap-1';

  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span
        className={`inline-flex items-center rounded-full border font-semibold tabular-nums ${colorClasses} ${sizeClasses}`}
        title={
          isRestricted
            ? 'Karma below 40 — borrowing restricted'
            : `Karma score: ${numericScore}`
        }
      >
        {isRestricted ? (
          <AlertTriangle className={size === 'md' ? 'h-4 w-4' : 'h-3.5 w-3.5'} />
        ) : (
          <Award className={size === 'md' ? 'h-4 w-4' : 'h-3.5 w-3.5'} />
        )}
        <span>{numericScore} Karma</span>
      </span>

      {showRestriction && isRestricted && (
        <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
          <ShieldAlert className="h-3 w-3" />
          Restricted: &lt;40 Karma
        </span>
      )}
    </span>
  );
}

const CATEGORY_META = {
  Books: {
    icon: BookOpen,
    style: 'bg-blue-50 text-blue-700 border-blue-200',
    iconColor: 'text-blue-600',
  },
  Calculators: {
    icon: Calculator,
    style: 'bg-sky-50 text-sky-700 border-sky-200',
    iconColor: 'text-sky-600',
  },
  Sports: {
    icon: Dumbbell,
    style: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    iconColor: 'text-emerald-600',
  },
  Tools: {
    icon: Wrench,
    style: 'bg-amber-50 text-amber-800 border-amber-200',
    iconColor: 'text-amber-600',
  },
  Electronics: {
    icon: Cpu,
    style: 'bg-slate-100 text-slate-700 border-slate-200',
    iconColor: 'text-slate-600',
  },
};

export function CategoryBadge({ category }) {
  const meta = CATEGORY_META[category] || {
    icon: BookOpen,
    style: 'bg-slate-100 text-slate-700 border-slate-200',
    iconColor: 'text-slate-500',
  };
  const Icon = meta.icon;

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium ${meta.style}`}
    >
      <Icon className={`h-3 w-3 ${meta.iconColor}`} />
      {category}
    </span>
  );
}

export function ConditionBadge({ condition }) {
  return (
    <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-700">
      {condition}
    </span>
  );
}
