import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Award,
  Ban,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Flag,
  HelpCircle,
  History,
  Inbox,
  KeyRound,
  Lock,
  MapPin,
  Package,
  Pencil,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  Wrench,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  approveRequest,
  cancelRequest,
  confirmHandover,
  confirmReturn,
  deleteItem,
  disputeRequest,
  extractErrorMessage,
  getComplaints,
  markItemAvailable,
  rejectRequest,
  resolveImageUrl,
} from '../api';
import {
  formatDate,
  formatDateTime,
  getDueBadge,
  KARMA_RESTRICTED_THRESHOLD,
} from '../utils/format';
import {
  CategoryBadge,
  ConditionBadge,
  ItemStatusBadge,
  KarmaBadge,
  RequestStatusBadge,
} from './Badges';

const INCOMING_PRIORITY = {
  APPROVED: 0,
  ACTIVE: 1,
  PENDING: 2,
  RETURNED: 3,
  REJECTED: 4,
  CANCELLED: 5,
};

const DUE_TONE_STYLES = {
  rose: 'border-rose-200 bg-rose-50 text-rose-700',
  amber: 'border-amber-200 bg-amber-50 text-amber-800',
  zinc: 'border-slate-200 bg-slate-100 text-slate-700',
};

const COMPLAINT_STATUS_STYLES = {
  OPEN: 'border-amber-200 bg-amber-50 text-amber-800',
  UNDER_REVIEW: 'border-blue-200 bg-blue-50 text-blue-700',
  RESOLVED: 'border-emerald-200 bg-emerald-50 text-emerald-700',
};

const KARMA_RULES = [
  {
    delta: '+5',
    tone: 'emerald',
    text: 'list an item (capped at first 3 items)',
  },
  {
    delta: '+15',
    tone: 'emerald',
    text: 'completed lend',
  },
  {
    delta: '+10',
    tone: 'emerald',
    text: 'on-time return',
  },
  {
    delta: '-20',
    tone: 'rose',
    text: 'late return or post-approval cancellation',
  },
  {
    delta: '-30',
    tone: 'rose',
    text: 'damaged return',
  },
  {
    delta: '<40',
    tone: 'amber',
    text: 'Karma locks borrowing',
  },
];

function DueUrgencyPill({ badge }) {
  if (!badge) return null;
  const style = DUE_TONE_STYLES[badge.tone] || DUE_TONE_STYLES.zinc;
  const Icon = badge.tone === 'rose' ? AlertTriangle : Clock;

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold tabular-nums ${style}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" />
      <span>{badge.label}</span>
    </span>
  );
}

function ItemThumbnail({ imageUrl, title }) {
  const [errored, setErrored] = useState(false);
  const resolvedSrc = resolveImageUrl(imageUrl);

  useEffect(() => {
    setErrored(false);
  }, [imageUrl]);

  if (!resolvedSrc || errored) {
    return (
      <div
        aria-hidden="true"
        className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-slate-200/80 bg-slate-100 text-slate-400 sm:h-16 sm:w-16"
      >
        <Package className="h-6 w-6" />
      </div>
    );
  }

  return (
    <img
      src={resolvedSrc}
      alt={title || 'Item thumbnail'}
      loading="lazy"
      onError={() => setErrored(true)}
      className="h-14 w-14 shrink-0 rounded-xl border border-slate-200/80 bg-slate-100 object-cover sm:h-16 sm:w-16"
    />
  );
}

function UserAvatar({ avatarUrl, name, username, size = 'md' }) {
  const [errored, setErrored] = useState(false);
  const resolvedSrc = resolveImageUrl(avatarUrl);

  useEffect(() => {
    setErrored(false);
  }, [avatarUrl]);

  const sizeClass =
    size === 'lg'
      ? 'h-12 w-12 text-base'
      : size === 'sm'
        ? 'h-8 w-8 text-xs'
        : 'h-10 w-10 text-sm';

  const initial = (name || username || 'U').trim().charAt(0).toUpperCase() || 'U';

  if (resolvedSrc && !errored) {
    return (
      <img
        src={resolvedSrc}
        alt={name || username || 'User avatar'}
        onError={() => setErrored(true)}
        className={`${sizeClass} shrink-0 rounded-full border border-slate-200 bg-slate-100 object-cover shadow-sm`}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`${sizeClass} flex shrink-0 items-center justify-center rounded-full border border-blue-200 bg-blue-600 font-bold text-white shadow-sm`}
    >
      {initial}
    </span>
  );
}

function ComplaintProofThumbnail({ imageUrl, label, onInspect }) {
  const [errored, setErrored] = useState(false);
  const resolvedSrc = resolveImageUrl(imageUrl);

  useEffect(() => {
    setErrored(false);
  }, [imageUrl]);

  if (!resolvedSrc) return null;

  return (
    <button
      type="button"
      onClick={() => onInspect(resolvedSrc)}
      className="group inline-flex min-h-[44px] items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-2 pr-3.5 text-left transition hover:border-blue-300 hover:bg-blue-50/40 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
    >
      <div className="relative h-14 w-20 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-white">
        {errored ? (
          <div className="flex h-full w-full items-center justify-center bg-slate-100 text-[10px] font-medium text-slate-400">
            Proof
          </div>
        ) : (
          <img
            src={resolvedSrc}
            alt={label || 'Screenshot proof'}
            loading="lazy"
            onError={() => setErrored(true)}
            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
          />
        )}
      </div>
      <div className="min-w-0">
        <p className="text-xs font-semibold text-slate-800 group-hover:text-blue-700">
          Screenshot Proof
        </p>
        <p className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600">
          <ZoomIn className="h-3 w-3 shrink-0" />
          <span>Click to inspect</span>
        </p>
      </div>
    </button>
  );
}

function ComplaintCard({ complaint, direction, userById, onInspectProof }) {
  const isFiledByMe = direction === 'filed';
  const nestedPerson = isFiledByMe
    ? complaint.reported_user || complaint.target || complaint.target_user
    : complaint.reporter || complaint.reporter_user;
  const personId = isFiledByMe
    ? complaint.reported_user_id ??
      complaint.target_id ??
      complaint.target_user_id ??
      nestedPerson?.id
    : complaint.reporter_id ?? complaint.reporter_user_id ?? nestedPerson?.id;
  const lookupUser = personId != null ? userById.get(personId) : null;

  const personName =
    nestedPerson?.name ||
    (isFiledByMe ? complaint.target_name : complaint.reporter_name) ||
    lookupUser?.name ||
    'Community Member';
  const personUsername = String(
    nestedPerson?.username ||
      (isFiledByMe ? complaint.target_username : complaint.reporter_username) ||
      lookupUser?.username ||
      ''
  ).replace(/^@+/, '');
  const personAvatarUrl =
    nestedPerson?.avatar_url ||
    (isFiledByMe ? complaint.target_avatar_url : complaint.reporter_avatar_url) ||
    lookupUser?.avatar_url ||
    null;
  const personBlock =
    nestedPerson?.hostel_block ||
    (isFiledByMe ? complaint.target_hostel_block : complaint.reporter_hostel_block) ||
    lookupUser?.hostel_block ||
    '';

  const statusNormalized = String(complaint.status || 'OPEN').toUpperCase();
  const statusStyle =
    COMPLAINT_STATUS_STYLES[statusNormalized] ||
    'border-slate-200 bg-slate-100 text-slate-700';
  const ratingVal = Math.max(1, Math.min(5, Number(complaint.rating ?? 0) || 1));
  const isVerified = Boolean(complaint.has_prior_transaction);

  return (
    <article className="min-w-0 flex flex-col justify-between gap-3.5 rounded-xl border border-slate-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-5">
      <div className="space-y-3">
        {/* Top Row: Person + Status */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <UserAvatar
              avatarUrl={personAvatarUrl}
              name={personName}
              username={personUsername}
              size="md"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  {isFiledByMe ? 'Reported' : 'From'}
                </span>
                <h4 className="truncate text-sm font-bold text-slate-900">{personName}</h4>
              </div>
              {(personUsername || personBlock) && (
                <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                  {personUsername && (
                    <span className="truncate font-mono font-medium text-blue-600">
                      @{personUsername}
                    </span>
                  )}
                  {personUsername && personBlock && <span aria-hidden="true">&middot;</span>}
                  {personBlock && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3 w-3 shrink-0 text-slate-400" />
                      <span>{personBlock}</span>
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          <span
            className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold tracking-wide ${statusStyle}`}
          >
            {statusNormalized}
          </span>
        </div>

        {/* Rating + Category + Trust Verification Pills */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50/80 px-2.5 py-0.5"
            aria-label={`Rated ${ratingVal} out of 5 stars`}
          >
            <div className="flex items-center gap-0.5">
              {[1, 2, 3, 4, 5].map((starIndex) => (
                <Star
                  key={starIndex}
                  className={`h-3.5 w-3.5 ${
                    starIndex <= ratingVal
                      ? 'fill-amber-400 text-amber-500'
                      : 'text-slate-300'
                  }`}
                />
              ))}
            </div>
            <span className="ml-1 text-[11px] font-bold text-amber-900 tabular-nums">
              {ratingVal}/5
            </span>
          </div>

          {complaint.category && (
            <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
              {complaint.category}
            </span>
          )}

          {isVerified ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              <span>Verified Transaction</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
              <AlertCircle className="h-3.5 w-3.5 shrink-0 text-slate-500" />
              <span>Unverified Report</span>
            </span>
          )}
        </div>

        {/* Description */}
        {complaint.description && (
          <p className="break-words rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 text-sm leading-relaxed text-slate-700">
            {complaint.description}
          </p>
        )}

        {/* Optional Proof Screenshot Thumbnail */}
        {complaint.proof_image_url && (
          <div>
            <ComplaintProofThumbnail
              imageUrl={complaint.proof_image_url}
              label={`${complaint.category || 'Complaint'} proof`}
              onInspect={(src) =>
                onInspectProof({
                  src,
                  title: `${complaint.category || 'Complaint'} Proof`,
                  subtitle: `${isFiledByMe ? 'Reported' : 'From'} ${personName}${
                    personUsername ? ` (@${personUsername})` : ''
                  }`,
                })
              }
            />
          </div>
        )}
      </div>

      {/* Footer Timestamp */}
      <div className="flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs text-slate-500">
        <span className="inline-flex items-center gap-1.5 font-medium">
          <Clock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          <span>{formatDateTime(complaint.created_at)}</span>
        </span>
      </div>
    </article>
  );
}

export default function Dashboard({
  dashboardData,
  loading,
  users = [],
  allItems = [],
  onRefresh,
  onActionSuccess,
  onError,
  onOpenListModal,
  onOpenAuthModal,
  onOpenProfile,
  onOpenComplaint,
  complaintsRefreshKey = 0,
}) {
  const [activeSubTab, setActiveSubTab] = useState('incoming');
  const [otpInputs, setOtpInputs] = useState({});
  const [busyKey, setBusyKey] = useState('');
  const [returnModalReq, setReturnModalReq] = useState(null);
  const [returnCondition, setReturnCondition] = useState('GOOD');
  const [damageNote, setDamageNote] = useState('');
  const [disputingReqId, setDisputingReqId] = useState(null);
  const [disputeReason, setDisputeReason] = useState('');
  const [showKarmaRules, setShowKarmaRules] = useState(false);

  const [complaintsData, setComplaintsData] = useState({
    filed_by_me: [],
    against_me: [],
  });
  const [complaintsLoading, setComplaintsLoading] = useState(false);
  const [complaintsError, setComplaintsError] = useState('');
  const [complaintsReloadTick, setComplaintsReloadTick] = useState(0);
  const [lightboxProof, setLightboxProof] = useState(null);

  const userById = useMemo(() => {
    const map = new Map();
    users.forEach((u) => map.set(u.id, u));
    return map;
  }, [users]);

  const itemById = useMemo(() => {
    const map = new Map();
    allItems.forEach((it) => map.set(it.id, it));
    (dashboardData?.my_items || []).forEach((it) => map.set(it.id, it));
    return map;
  }, [allItems, dashboardData]);

  const user = dashboardData?.user;

  useEffect(() => {
    if (!user?.id) {
      setComplaintsData({ filed_by_me: [], against_me: [] });
      setComplaintsLoading(false);
      setComplaintsError('');
      return undefined;
    }

    let cancelled = false;
    setComplaintsLoading(true);
    setComplaintsError('');

    getComplaints()
      .then((data) => {
        if (cancelled) return;
        setComplaintsData({
          filed_by_me: Array.isArray(data?.filed_by_me) ? data.filed_by_me : [],
          against_me: Array.isArray(data?.against_me) ? data.against_me : [],
        });
      })
      .catch((err) => {
        if (cancelled) return;
        setComplaintsError(extractErrorMessage(err, 'Failed to load complaints'));
      })
      .finally(() => {
        if (!cancelled) {
          setComplaintsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [user?.id, dashboardData, complaintsRefreshKey, complaintsReloadTick]);

  useEffect(() => {
    if (!lightboxProof) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setLightboxProof(null);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [lightboxProof]);

  useEffect(() => {
    if (!returnModalReq || busyKey) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setReturnModalReq(null);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [returnModalReq, busyKey]);
  const karmaLogs = useMemo(() => {
    const logs = [...(dashboardData?.karma_logs || [])];
    return logs.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  }, [dashboardData]);

  const myItems = dashboardData?.my_items || [];

  const incomingRequests = useMemo(() => {
    const list = [...(dashboardData?.incoming_requests || [])];
    return list.sort((a, b) => {
      const sa = String(a.status || '').toUpperCase();
      const sb = String(b.status || '').toUpperCase();
      const pa = INCOMING_PRIORITY[sa] ?? 9;
      const pb = INCOMING_PRIORITY[sb] ?? 9;
      if (pa !== pb) return pa - pb;

      if (sa === 'PENDING' && sb === 'PENDING') {
        const ka =
          a.borrower?.karma_score ??
          a.borrower_karma ??
          userById.get(a.borrower_id)?.karma_score ??
          0;
        const kb =
          b.borrower?.karma_score ??
          b.borrower_karma ??
          userById.get(b.borrower_id)?.karma_score ??
          0;
        if (kb !== ka) return kb - ka;
      }
      return new Date(b.created_at) - new Date(a.created_at);
    });
  }, [dashboardData, userById]);

  const myRequests = useMemo(() => {
    const list = [...(dashboardData?.my_requests || [])];
    return list.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  }, [dashboardData]);

  const pendingIncomingCount = incomingRequests.filter((r) =>
    ['PENDING', 'APPROVED', 'ACTIVE'].includes(String(r.status).toUpperCase())
  ).length;
  const activeBorrowCount = myRequests.filter((r) =>
    ['PENDING', 'APPROVED', 'ACTIVE'].includes(String(r.status).toUpperCase())
  ).length;
  const readyPickupCount = myRequests.filter(
    (r) => String(r.status).toUpperCase() === 'APPROVED'
  ).length;
  const availableCount = myItems.filter(
    (i) => String(i.status).toUpperCase() === 'AVAILABLE'
  ).length;
  const maintenanceCount = myItems.filter(
    (i) => String(i.status).toUpperCase() === 'MAINTENANCE'
  ).length;

  const runAction = async (key, fn, successMessage) => {
    setBusyKey(key);
    try {
      const res = await fn();
      await onActionSuccess(
        typeof successMessage === 'function' ? successMessage(res) : successMessage
      );
      return true;
    } catch (err) {
      onError(extractErrorMessage(err));
      return false;
    } finally {
      setBusyKey('');
    }
  };

  if (!user && loading) {
    return (
      <div className="space-y-4">
        <div className="h-36 animate-pulse rounded-xl border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]" />
        <div className="h-64 animate-pulse rounded-xl border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="rounded-xl border border-slate-200/90 bg-white p-8 text-center shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-10">
        <p className="text-base font-bold text-slate-900">Sign in to view your dashboard</p>
        <p className="mt-1 text-sm text-slate-500">
          Sign in or register to manage your listings, requests, and Karma.
        </p>
        <div className="mt-5 flex justify-center">
          <button
            type="button"
            onClick={() => onOpenAuthModal?.()}
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-600/25"
          >
            Sign In / Register
          </button>
        </div>
      </div>
    );
  }

  const karmaScore = Number(user.karma_score ?? 0);
  const isRestricted = karmaScore < KARMA_RESTRICTED_THRESHOLD;
  const trimmedDamageNote = damageNote.trim();
  const isDamagedReturn = returnCondition === 'DAMAGED';
  const isDamageNoteValid = !isDamagedReturn || trimmedDamageNote.length >= 5;

  const filedByMe = complaintsData.filed_by_me || [];
  const againstMe = complaintsData.against_me || [];
  const totalComplaintsCount = filedByMe.length + againstMe.length;

  const subTabs = [
    {
      id: 'incoming',
      label: 'Incoming',
      icon: Inbox,
      count: incomingRequests.length,
      needsAction: pendingIncomingCount > 0,
    },
    {
      id: 'borrowing',
      label: 'My Requests',
      icon: ArrowUpRight,
      count: myRequests.length,
      needsAction: readyPickupCount > 0 || activeBorrowCount > 0,
    },
    {
      id: 'items',
      label: 'My Items',
      icon: Package,
      count: myItems.length,
      needsAction: false,
    },
    {
      id: 'karma',
      label: 'Karma History',
      icon: History,
      count: karmaLogs.length,
      needsAction: false,
    },
    {
      id: 'complaints',
      label: 'Complaints',
      icon: Flag,
      count: totalComplaintsCount,
      needsAction: false,
    },
  ];

  return (
    <div className="space-y-6">
      {/* User Karma & Eligibility Summary Header */}
      <section className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex min-w-0 items-start gap-3.5">
            {resolveImageUrl(user.avatar_url) && (
              <UserAvatar
                avatarUrl={user.avatar_url}
                name={user.name}
                username={user.username}
                size="lg"
              />
            )}
            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                  {user.name}&apos;s Dashboard
                </h1>
                {user.username && (
                  <span className="inline-flex items-center rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 font-mono text-xs font-semibold text-blue-700">
                    @{String(user.username).replace(/^@+/, '')}
                  </span>
                )}
                <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                  <MapPin className="h-3 w-3 shrink-0 text-slate-400" />
                  {user.hostel_block}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <KarmaBadge score={karmaScore} showRestriction size="md" />
                {isRestricted ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700">
                    <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      Borrowing Blocked — Need &ge;{KARMA_RESTRICTED_THRESHOLD} Karma (List items +5
                      or complete returns +15)
                    </span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                    <span>Eligible to Borrow</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 flex-col gap-2.5 sm:flex-row sm:items-center">
            <button
              type="button"
              onClick={() => onOpenProfile?.()}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:border-blue-300 hover:bg-slate-50 hover:text-slate-900 sm:w-auto"
            >
              <Pencil className="h-3.5 w-3.5 shrink-0 text-blue-600" />
              <span>Edit Profile</span>
            </button>

            <button
              type="button"
              onClick={onOpenListModal}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700 sm:w-auto"
            >
              <Plus className="h-4 w-4 shrink-0" />
              <span>List Item</span>
            </button>
          </div>
        </div>

        {/* Summary Stats */}
        <div className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 sm:gap-4 lg:grid-cols-4">
          <button
            type="button"
            onClick={() => setActiveSubTab('incoming')}
            className={`min-h-[44px] rounded-xl border p-3.5 text-left transition ${
              activeSubTab === 'incoming'
                ? 'border-blue-500 bg-blue-50/40 ring-1 ring-blue-500/20'
                : 'border-slate-200/90 bg-slate-50/70 hover:border-slate-300 hover:bg-slate-50'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Incoming
              </p>
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600 ring-1 ring-blue-100">
                <Inbox className="h-3.5 w-3.5" />
              </span>
            </div>
            <p className="mt-1 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
              {incomingRequests.length}
            </p>
            <p
              className={`mt-0.5 text-xs ${
                pendingIncomingCount > 0 ? 'font-semibold text-amber-700' : 'text-slate-500'
              }`}
            >
              {pendingIncomingCount} needing action
            </p>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('borrowing')}
            className={`min-h-[44px] rounded-xl border p-3.5 text-left transition ${
              activeSubTab === 'borrowing'
                ? 'border-blue-500 bg-blue-50/40 ring-1 ring-blue-500/20'
                : 'border-slate-200/90 bg-slate-50/70 hover:border-slate-300 hover:bg-slate-50'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                My Requests
              </p>
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-sky-600 ring-1 ring-sky-100">
                <ArrowUpRight className="h-3.5 w-3.5" />
              </span>
            </div>
            <p className="mt-1 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
              {myRequests.length}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">{activeBorrowCount} open / active</p>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('items')}
            className={`min-h-[44px] rounded-xl border p-3.5 text-left transition ${
              activeSubTab === 'items'
                ? 'border-blue-500 bg-blue-50/40 ring-1 ring-blue-500/20'
                : 'border-slate-200/90 bg-slate-50/70 hover:border-slate-300 hover:bg-slate-50'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                My Listings
              </p>
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">
                <Package className="h-3.5 w-3.5" />
              </span>
            </div>
            <p className="mt-1 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
              {myItems.length}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              <span>{availableCount} available</span>
              {maintenanceCount > 0 && (
                <span className="font-medium text-amber-700">
                  {' '}
                  &middot; {maintenanceCount} in maintenance
                </span>
              )}
            </p>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('karma')}
            className={`min-h-[44px] rounded-xl border p-3.5 text-left transition ${
              activeSubTab === 'karma'
                ? 'border-blue-500 bg-blue-50/40 ring-1 ring-blue-500/20'
                : 'border-slate-200/90 bg-slate-50/70 hover:border-slate-300 hover:bg-slate-50'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Karma Score
              </p>
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">
                <Award className="h-3.5 w-3.5" />
              </span>
            </div>
            <p className="mt-1 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
              {karmaScore}
            </p>
            <p
              className={`mt-0.5 text-xs font-medium ${
                isRestricted ? 'text-rose-700' : 'text-emerald-700'
              }`}
            >
              {isRestricted
                ? `Borrowing locked (<${KARMA_RESTRICTED_THRESHOLD})`
                : 'Eligible to borrow'}
            </p>
          </button>
        </div>
      </section>

      {/* Dashboard Sub-tabs Navigation */}
      <div className="no-scrollbar flex items-center gap-2 overflow-x-auto whitespace-nowrap border-b border-slate-200 pb-3 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
        {subTabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSubTab(tab.id)}
              className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border px-3.5 py-2 text-sm font-semibold transition ${
                active
                  ? 'border-blue-600 bg-blue-600 text-white shadow-sm'
                  : 'border-slate-200/90 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="tabular-nums">
                {tab.label} ({tab.count})
              </span>
              {tab.needsAction && (
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${
                    active ? 'bg-amber-300' : 'bg-amber-500'
                  }`}
                  aria-label="Action needed"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* SECTION 1: INCOMING REQUESTS (AS OWNER) */}
      {activeSubTab === 'incoming' && (
        <section className="space-y-3">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Incoming Requests for Your Items
              </h2>
              <p className="text-xs text-slate-500">
                Pending requests are sorted by borrower Karma priority. Approving reserves the
                item and automatically rejects competing pending requests.
              </p>
            </div>
          </div>

          {incomingRequests.length === 0 ? (
            <EmptyPanel
              icon={Inbox}
              title="No incoming borrow requests yet"
              subtitle="When peers request to borrow your listed items, you can approve, verify their 4-digit OTP at pickup, and confirm returns here."
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              {incomingRequests.map((req) => {
                const status = String(req.status || 'PENDING').toUpperCase();
                const catalogItem = itemById.get(req.item_id);
                const itemInfo = req.item || catalogItem || {};
                const itemTitle =
                  itemInfo.title || req.item_title || `Item #${req.item_id}`;
                const itemImageUrl =
                  req.item?.image_url ||
                  itemInfo.image_url ||
                  catalogItem?.image_url ||
                  null;
                const borrowerInfo = req.borrower || userById.get(req.borrower_id) || {};
                const borrowerName =
                  borrowerInfo.name || req.borrower_name || `User #${req.borrower_id}`;
                const borrowerBlock =
                  borrowerInfo.hostel_block || req.borrower_hostel_block || 'Campus';
                const isBorrowerKarmaPrivate =
                  borrowerInfo.show_karma === false &&
                  borrowerInfo.karma_score == null &&
                  req.borrower_karma == null;
                const borrowerKarma = isBorrowerKarmaPrivate
                  ? null
                  : Number(borrowerInfo.karma_score ?? req.borrower_karma ?? 0);
                const dueBadge = getDueBadge(req.end_date, status);
                const isOverdueReturn = dueBadge?.tone === 'rose';
                const otpValue = otpInputs[req.id] ?? '';

                return (
                  <div
                    key={req.id}
                    className={`min-w-0 rounded-xl border bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition sm:p-5 ${
                      isOverdueReturn
                        ? 'border-rose-300 bg-rose-50/20'
                        : 'border-slate-200/90'
                    }`}
                  >
                    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start xl:flex-col 2xl:flex-row">
                      <div className="flex min-w-0 flex-1 items-start gap-3.5">
                        <ItemThumbnail imageUrl={itemImageUrl} title={itemTitle} />

                        <div className="min-w-0 flex-1 space-y-2.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="break-words text-base font-bold text-slate-900">
                              {itemTitle}
                            </h3>
                            <RequestStatusBadge status={status} />
                            {!isBorrowerKarmaPrivate &&
                              status === 'PENDING' &&
                              borrowerKarma >= 100 && (
                                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                                  <Sparkles className="h-3 w-3 shrink-0" />
                                  High-Karma Priority
                                </span>
                              )}
                            {dueBadge && <DueUrgencyPill badge={dueBadge} />}
                          </div>

                          <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-600">
                            <span>
                              Requested by{' '}
                              <strong className="text-slate-900">{borrowerName}</strong>
                            </span>
                            <span className="inline-flex items-center gap-1 text-slate-500">
                              <MapPin className="h-3 w-3 shrink-0" />
                              {borrowerBlock}
                            </span>
                            {isBorrowerKarmaPrivate ? (
                              <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
                                <Lock className="h-3 w-3 shrink-0 text-slate-400" />
                                <span>Karma Private</span>
                              </span>
                            ) : (
                              <KarmaBadge score={borrowerKarma} showRestriction />
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                            <span className="inline-flex items-center gap-1.5 font-medium">
                              <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                              {formatDate(req.start_date)} &rarr; {formatDate(req.end_date)}
                            </span>
                            {req.returned_at && (
                              <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                                <Clock className="h-3.5 w-3.5 shrink-0" />
                                Returned {formatDateTime(req.returned_at)}
                              </span>
                            )}
                          </div>

                          {req.purpose && (
                            <p className="break-words rounded-xl border border-slate-200/80 bg-slate-50 px-3 py-2 text-sm text-slate-700">
                              <span className="font-semibold text-slate-900">Purpose: </span>
                              {req.purpose}
                            </p>
                          )}

                          {status === 'RETURNED' && req.return_condition && (
                            <div
                              className={`break-words rounded-xl border px-3 py-2 text-xs ${
                                String(req.return_condition).toUpperCase() === 'DAMAGED'
                                  ? 'border-rose-200 bg-rose-50/70 text-rose-900'
                                  : 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                              }`}
                            >
                              <span className="font-bold">
                                Returned Condition: {req.return_condition}
                              </span>
                              {req.damage_note && (
                                <span className="ml-1.5">— {req.damage_note}</span>
                              )}
                            </div>
                          )}

                          {req.is_disputed && (
                            <div className="space-y-1.5 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2.5 text-xs text-amber-950">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-100/90 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                                  <Flag className="h-3 w-3 shrink-0" />
                                  Borrower Disputed
                                </span>
                              </div>
                              {req.dispute_reason && (
                                <p className="break-words text-amber-900">
                                  <span className="font-semibold">Dispute reason:</span>{' '}
                                  {req.dispute_reason}
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Owner Actions */}
                      <div className="flex w-full shrink-0 flex-col items-stretch gap-2 sm:w-auto xl:w-full 2xl:w-auto 2xl:items-end">
                        {status === 'PENDING' && (
                          <div className="flex flex-col gap-2 sm:flex-row">
                            <button
                              type="button"
                              disabled={Boolean(busyKey)}
                              onClick={() =>
                                runAction(
                                  `approve-${req.id}`,
                                  () => approveRequest(req.id),
                                  `Approved ${borrowerName}'s request! Item reserved and 4-digit OTP generated.`
                                )
                              }
                              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
                            >
                              <Check className="h-4 w-4 shrink-0" />
                              <span>
                                {busyKey === `approve-${req.id}` ? 'Approving…' : 'Approve'}
                              </span>
                            </button>

                            <button
                              type="button"
                              disabled={Boolean(busyKey)}
                              onClick={() =>
                                runAction(
                                  `reject-${req.id}`,
                                  () => rejectRequest(req.id),
                                  `Rejected ${borrowerName}'s request.`
                                )
                              }
                              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-60"
                            >
                              <X className="h-4 w-4 shrink-0" />
                              <span>
                                {busyKey === `reject-${req.id}` ? 'Rejecting…' : 'Reject'}
                              </span>
                            </button>
                          </div>
                        )}

                        {status === 'APPROVED' && (
                          <div className="flex w-full flex-col gap-2 sm:min-w-[300px] lg:w-80 xl:w-full 2xl:w-80">
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                runAction(
                                  `handover-${req.id}`,
                                  () => confirmHandover(req.id, otpValue.trim()),
                                  `OTP verified! ${itemTitle} is now marked BORROWED.`
                                );
                              }}
                              className="flex flex-col gap-2 rounded-xl border border-blue-200/80 bg-blue-50/40 p-3"
                            >
                              <label
                                htmlFor={`otp-${req.id}`}
                                className="flex items-center gap-1.5 text-xs font-bold text-slate-900"
                              >
                                <KeyRound className="h-3.5 w-3.5 shrink-0 text-blue-600" />
                                Verify Pickup OTP
                              </label>
                              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                                <input
                                  id={`otp-${req.id}`}
                                  type="text"
                                  inputMode="numeric"
                                  maxLength={4}
                                  required
                                  value={otpValue}
                                  onChange={(e) =>
                                    setOtpInputs((prev) => ({
                                      ...prev,
                                      [req.id]: e.target.value.replace(/\s/g, ''),
                                    }))
                                  }
                                  placeholder="4-digit OTP"
                                  className="min-h-[44px] w-full min-w-[128px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-center font-mono text-sm font-bold tracking-widest text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 sm:w-36"
                                />
                                <button
                                  type="submit"
                                  disabled={Boolean(busyKey) || !otpValue.trim()}
                                  className="min-h-[44px] w-full rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 sm:flex-1"
                                >
                                  {busyKey === `handover-${req.id}`
                                    ? 'Verifying…'
                                    : 'Confirm Handover'}
                                </button>
                              </div>
                              <p className="text-[11px] text-slate-600">
                                Ask {borrowerName} for their 4-digit pickup code.
                              </p>
                            </form>

                            <div className="flex flex-col gap-2 rounded-xl border border-rose-200 bg-rose-50/70 px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-700">
                                <AlertTriangle className="h-3 w-3 shrink-0" />
                                -20 Karma penalty
                              </span>
                              <button
                                type="button"
                                disabled={Boolean(busyKey)}
                                onClick={() =>
                                  runAction(
                                    `cancel-${req.id}`,
                                    () => cancelRequest(req.id),
                                    `Cancelled approval for ${itemTitle}. Item is AVAILABLE again (-20 Karma applied).`
                                  )
                                }
                                className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-lg border border-rose-300 bg-white px-3 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-60"
                              >
                                <Ban className="h-3.5 w-3.5 shrink-0" />
                                <span>
                                  {busyKey === `cancel-${req.id}`
                                    ? 'Cancelling…'
                                    : 'Cancel Request'}
                                </span>
                              </button>
                            </div>
                          </div>
                        )}

                        {status === 'ACTIVE' && (
                          <div className="flex w-full flex-col items-stretch gap-1.5 sm:w-auto lg:items-end">
                            <button
                              type="button"
                              disabled={Boolean(busyKey)}
                              onClick={() => {
                                setReturnCondition('GOOD');
                                setDamageNote('');
                                setReturnModalReq({ ...req, _resolvedTitle: itemTitle });
                              }}
                              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:opacity-60"
                            >
                              <ArrowDownLeft className="h-4 w-4 shrink-0" />
                              <span>Confirm Return</span>
                            </button>
                            <span className="text-[11px] text-slate-500">
                              {isOverdueReturn
                                ? 'Late return (-20) or Damaged (-30)'
                                : 'Inspect condition: Good or Damaged'}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* SECTION 2: MY BORROW REQUESTS (AS BORROWER) */}
      {activeSubTab === 'borrowing' && (
        <section className="space-y-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">My Borrow Requests</h2>
            <p className="text-xs text-slate-500">
              Once an owner approves your request, show your 4-digit Pickup OTP when collecting
              the item.
            </p>
          </div>

          {myRequests.length === 0 ? (
            <EmptyPanel
              icon={ArrowUpRight}
              title="You haven't requested any items yet"
              subtitle="Browse the Marketplace to request textbooks, calculators, tools, or sports equipment."
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              {myRequests.map((req) => {
                const status = String(req.status || 'PENDING').toUpperCase();
                const catalogItem = itemById.get(req.item_id);
                const itemInfo = req.item || catalogItem || {};
                const itemTitle =
                  itemInfo.title || req.item_title || `Item #${req.item_id}`;
                const itemImageUrl =
                  req.item?.image_url ||
                  itemInfo.image_url ||
                  catalogItem?.image_url ||
                  null;
                const ownerInfo =
                  itemInfo.owner ||
                  req.owner ||
                  userById.get(itemInfo.owner_id) ||
                  {};
                const dueBadge = getDueBadge(req.end_date, status);
                const isOverdueReturn = dueBadge?.tone === 'rose';
                const isReturnedDamaged =
                  status === 'RETURNED' &&
                  String(req.return_condition || '').toUpperCase() === 'DAMAGED';

                return (
                  <div
                    key={req.id}
                    className={`min-w-0 rounded-xl border bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-5 ${
                      isOverdueReturn
                        ? 'border-rose-300 bg-rose-50/20'
                        : 'border-slate-200/90'
                    }`}
                  >
                    <div className="flex flex-col justify-between gap-4 md:flex-row md:items-start xl:flex-col 2xl:flex-row">
                      <div className="flex min-w-0 flex-1 items-start gap-3.5">
                        <ItemThumbnail imageUrl={itemImageUrl} title={itemTitle} />

                        <div className="min-w-0 flex-1 space-y-2.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="break-words text-base font-bold text-slate-900">
                              {itemTitle}
                            </h3>
                            {itemInfo.category && <CategoryBadge category={itemInfo.category} />}
                            <RequestStatusBadge status={status} />
                            {dueBadge && <DueUrgencyPill badge={dueBadge} />}
                          </div>

                          {ownerInfo.name && (
                            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                              <span>
                                Owner:{' '}
                                <strong className="text-slate-900">{ownerInfo.name}</strong>
                              </span>
                              {ownerInfo.hostel_block && (
                                <span className="inline-flex items-center gap-1 text-slate-500">
                                  <MapPin className="h-3 w-3 shrink-0" />
                                  {ownerInfo.hostel_block}
                                </span>
                              )}
                              {ownerInfo.show_karma === false && ownerInfo.karma_score == null ? (
                                <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
                                  <Lock className="h-3 w-3 shrink-0 text-slate-400" />
                                  <span>Karma Private</span>
                                </span>
                              ) : (
                                ownerInfo.karma_score != null && (
                                  <KarmaBadge score={ownerInfo.karma_score} />
                                )
                              )}
                            </div>
                          )}

                          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                            <span className="inline-flex items-center gap-1.5 font-medium">
                              <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                              {formatDate(req.start_date)} &rarr; {formatDate(req.end_date)}
                            </span>
                            {req.returned_at && (
                              <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                                <Clock className="h-3.5 w-3.5 shrink-0" />
                                Returned {formatDateTime(req.returned_at)}
                              </span>
                            )}
                          </div>

                          {isOverdueReturn && (
                            <p className="text-xs font-medium text-rose-700">
                              Return as soon as possible (-20 Karma late penalty applies).
                            </p>
                          )}

                          {req.purpose && (
                            <p className="break-words text-xs text-slate-600">
                              <span className="font-semibold text-slate-800">Your note:</span>{' '}
                              {req.purpose}
                            </p>
                          )}

                          {status === 'RETURNED' && isReturnedDamaged && (
                            <div className="space-y-2.5">
                              <div className="rounded-xl border border-rose-200 bg-rose-50/70 px-3.5 py-2.5 text-xs text-rose-900">
                                <p className="font-bold text-rose-950">
                                  Return Condition: DAMAGED (-30 Karma)
                                </p>
                                <p className="mt-1 break-words text-rose-800">
                                  <span className="font-semibold">Owner damage note:</span>{' '}
                                  {req.damage_note || 'No damage note provided.'}
                                </p>
                              </div>

                              {req.is_disputed ? (
                                <div className="space-y-1.5 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-950">
                                  <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-100/90 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                                    <Clock className="h-3 w-3 shrink-0" />
                                    Dispute Under Review
                                  </span>
                                  {req.dispute_reason && (
                                    <p className="break-words text-amber-900">
                                      <span className="font-semibold">Your dispute:</span>{' '}
                                      {req.dispute_reason}
                                    </p>
                                  )}
                                </div>
                              ) : disputingReqId === req.id ? (
                                <form
                                  onSubmit={async (e) => {
                                    e.preventDefault();
                                    const reason = disputeReason.trim();
                                    if (reason.length < 5) return;
                                    const ok = await runAction(
                                      `dispute-${req.id}`,
                                      () => disputeRequest(req.id, reason),
                                      'Dispute filed and flagged for community review'
                                    );
                                    if (ok) {
                                      setDisputingReqId(null);
                                      setDisputeReason('');
                                    }
                                  }}
                                  className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <label
                                      htmlFor={`dispute-reason-${req.id}`}
                                      className="text-xs font-semibold uppercase tracking-wide text-slate-700"
                                    >
                                      Dispute Reason (Required)
                                    </label>
                                    <span
                                      className={`text-[11px] font-medium tabular-nums ${
                                        disputeReason.trim().length < 5
                                          ? 'text-rose-700'
                                          : 'text-emerald-700'
                                      }`}
                                    >
                                      {disputeReason.trim().length}/5 min chars
                                    </span>
                                  </div>
                                  <textarea
                                    id={`dispute-reason-${req.id}`}
                                    rows={2}
                                    required
                                    minLength={5}
                                    value={disputeReason}
                                    onChange={(e) => setDisputeReason(e.target.value)}
                                    placeholder="Explain why this damage claim is inaccurate or pre-existing..."
                                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                                  />
                                  {disputeReason.trim().length < 5 && (
                                    <p className="text-[11px] text-rose-700">
                                      Enter at least 5 characters to submit your dispute.
                                    </p>
                                  )}
                                  <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
                                    <button
                                      type="button"
                                      disabled={Boolean(busyKey)}
                                      onClick={() => {
                                        setDisputingReqId(null);
                                        setDisputeReason('');
                                      }}
                                      className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
                                    >
                                      Cancel
                                    </button>
                                    <button
                                      type="submit"
                                      disabled={
                                        Boolean(busyKey) || disputeReason.trim().length < 5
                                      }
                                      className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                                    >
                                      {busyKey === `dispute-${req.id}`
                                        ? 'Submitting…'
                                        : 'Submit Dispute'}
                                    </button>
                                  </div>
                                </form>
                              ) : (
                                <div>
                                  <button
                                    type="button"
                                    disabled={Boolean(busyKey)}
                                    onClick={() => {
                                      setDisputingReqId(req.id);
                                      setDisputeReason('');
                                    }}
                                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3.5 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-50 disabled:opacity-60"
                                  >
                                    <Flag className="h-3.5 w-3.5 shrink-0" />
                                    <span>Dispute Claim</span>
                                  </button>
                                </div>
                              )}
                            </div>
                          )}

                          {status === 'RETURNED' && !isReturnedDamaged && req.return_condition && (
                            <div className="inline-flex flex-wrap items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-1.5 text-xs text-emerald-900">
                              <span className="font-bold">
                                Return Condition: {req.return_condition}
                              </span>
                              {req.damage_note && <span>— {req.damage_note}</span>}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Borrower Right Controls: OTP Box + Cancel Action */}
                      <div className="flex shrink-0 flex-col items-stretch gap-2.5 md:items-end">
                        {status === 'APPROVED' && req.handover_otp && (
                          <div className="shrink-0 rounded-xl border-2 border-amber-300 bg-amber-50/80 px-5 py-3.5 text-center shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
                            <p className="flex items-center justify-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-900">
                              <KeyRound className="h-3.5 w-3.5 shrink-0" />
                              4-Digit Pickup OTP
                            </p>
                            <p className="mt-1 font-mono text-3xl font-extrabold tracking-[0.25em] text-slate-950 tabular-nums">
                              {req.handover_otp}
                            </p>
                            <p className="mt-1 text-[11px] font-medium text-amber-900">
                              Show this 4-digit code to the owner at pickup
                            </p>
                          </div>
                        )}

                        {status === 'PENDING' && (
                          <button
                            type="button"
                            disabled={Boolean(busyKey)}
                            onClick={() =>
                              runAction(
                                `cancel-borrow-${req.id}`,
                                () => cancelRequest(req.id),
                                `Cancelled pending request for ${itemTitle} (0 Karma penalty).`
                              )
                            }
                            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3.5 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-50 disabled:opacity-60"
                          >
                            <Ban className="h-3.5 w-3.5 shrink-0" />
                            <span>
                              {busyKey === `cancel-borrow-${req.id}`
                                ? 'Cancelling…'
                                : 'Cancel Request (0 penalty)'}
                            </span>
                          </button>
                        )}

                        {status === 'APPROVED' && (
                          <div className="flex flex-col gap-2 rounded-xl border border-rose-200 bg-rose-50/70 px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-700">
                              <AlertTriangle className="h-3 w-3 shrink-0" />
                              -20 Karma penalty
                            </span>
                            <button
                              type="button"
                              disabled={Boolean(busyKey)}
                              onClick={() =>
                                runAction(
                                  `cancel-borrow-${req.id}`,
                                  () => cancelRequest(req.id),
                                  `Cancelled approved request for ${itemTitle}. Item unlocked (-20 Karma applied).`
                                )
                              }
                              className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-lg border border-rose-300 bg-white px-3 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-60"
                            >
                              <Ban className="h-3.5 w-3.5 shrink-0" />
                              <span>
                                {busyKey === `cancel-borrow-${req.id}`
                                  ? 'Cancelling…'
                                  : 'Cancel Request'}
                              </span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* SECTION 3: MY LISTED ITEMS */}
      {activeSubTab === 'items' && (
        <section className="space-y-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">My Listed Items</h2>
              <p className="text-xs text-slate-500">
                Items currently Reserved or Borrowed are protected and cannot be deleted until
                returned.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenListModal}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700 sm:w-auto"
            >
              <Plus className="h-4 w-4 shrink-0" />
              <span>Add Listing</span>
            </button>
          </div>

          {myItems.length === 0 ? (
            <EmptyPanel
              icon={Package}
              title="You haven't listed any items yet"
              subtitle="Share an item with your campus community and immediately earn +5 Karma."
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {myItems.map((item) => {
                const status = String(item.status || 'AVAILABLE').toUpperCase();
                const isMaintenance = status === 'MAINTENANCE';
                const canDelete = status === 'AVAILABLE' || isMaintenance;
                const isDeleting = busyKey === `delete-${item.id}`;
                const isMarking = busyKey === `fix-${item.id}`;

                return (
                  <div
                    key={item.id}
                    className={`flex min-w-0 flex-col justify-between rounded-xl border bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-5 ${
                      isMaintenance
                        ? 'border-amber-300 bg-amber-50/20'
                        : 'border-slate-200/90'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <CategoryBadge category={item.category} />
                          <ConditionBadge condition={item.condition} />
                        </div>
                        <ItemStatusBadge status={status} />
                      </div>

                      <div className="mt-3 flex items-start gap-3.5">
                        <ItemThumbnail imageUrl={item.image_url} title={item.title} />
                        <div className="min-w-0 flex-1">
                          <h3 className="break-words text-base font-bold text-slate-900">
                            {item.title}
                          </h3>
                          <p className="mt-1 break-words text-sm text-slate-600">
                            {item.description}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 flex flex-col gap-3 border-t border-slate-100 pt-3.5 sm:flex-row sm:items-center sm:justify-between">
                      {!canDelete ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700">
                          <Lock className="h-3.5 w-3.5 shrink-0" />
                          Cannot delete while {status.toLowerCase()}
                        </span>
                      ) : isMaintenance ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800">
                          <Wrench className="h-3.5 w-3.5 shrink-0" />
                          Blocked from new requests until fixed
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">
                          Listed {formatDateTime(item.created_at)}
                        </span>
                      )}

                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                        {isMaintenance && (
                          <button
                            type="button"
                            disabled={Boolean(busyKey)}
                            onClick={() =>
                              runAction(
                                `fix-${item.id}`,
                                () => markItemAvailable(item.id),
                                `"${item.title}" is repaired and AVAILABLE again!`
                              )
                            }
                            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                            <span>
                              {isMarking ? 'Updating…' : 'Mark Fixed & Available'}
                            </span>
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={!canDelete || Boolean(busyKey)}
                          title={
                            canDelete
                              ? 'Delete this listing'
                              : 'Cannot delete while Reserved or Borrowed'
                          }
                          onClick={() =>
                            runAction(
                              `delete-${item.id}`,
                              () => deleteItem(item.id),
                              `Deleted "${item.title}" from marketplace.`
                            )
                          }
                          className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                            canDelete
                              ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 disabled:opacity-60'
                              : 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400'
                          }`}
                        >
                          <Trash2 className="h-3.5 w-3.5 shrink-0" />
                          <span>{isDeleting ? 'Deleting…' : 'Delete'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* SECTION 4: KARMA HISTORY LEDGER */}
      {activeSubTab === 'karma' && (
        <section className="space-y-3">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">Karma History Ledger</h2>
              <p className="text-xs text-slate-500">
                Track every Karma credit and penalty recorded for your account.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-3 xl:items-start">
            {/* Collapsible "How Karma Works" Rule Sidebar / Strip */}
            <div className="overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] xl:order-last xl:col-span-1">
              <button
                type="button"
                onClick={() => setShowKarmaRules((prev) => !prev)}
                aria-expanded={showKarmaRules}
                className="flex min-h-[44px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-slate-50 xl:cursor-default xl:hover:bg-white"
              >
                <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 sm:text-sm">
                  <HelpCircle className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span>How Karma Works</span>
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 xl:hidden">
                  <span>{showKarmaRules ? 'Hide rules' : 'View rules'}</span>
                  {showKarmaRules ? (
                    <ChevronUp className="h-4 w-4 shrink-0" />
                  ) : (
                    <ChevronDown className="h-4 w-4 shrink-0" />
                  )}
                </span>
              </button>

              <div
                className={`${
                  showKarmaRules ? 'block' : 'hidden xl:block'
                } border-t border-slate-100 bg-slate-50 px-4 py-3.5`}
              >
                <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-1">
                  {KARMA_RULES.map((rule) => {
                    const pillStyle =
                      rule.tone === 'emerald'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                        : rule.tone === 'rose'
                          ? 'border-rose-200 bg-rose-50 text-rose-700'
                          : 'border-amber-200 bg-amber-50 text-amber-800';
                    return (
                      <li
                        key={`${rule.delta}-${rule.text}`}
                        className="flex items-center gap-2.5 rounded-lg border border-slate-200/80 bg-white px-3 py-2 text-xs text-slate-700"
                      >
                        <span
                          className={`inline-flex min-w-[2.75rem] shrink-0 items-center justify-center rounded-md border px-1.5 py-0.5 font-mono text-xs font-bold tabular-nums ${pillStyle}`}
                        >
                          {rule.delta}
                        </span>
                        <span className="leading-snug">{rule.text}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>

            <div className="min-w-0 xl:col-span-2">
              {karmaLogs.length === 0 ? (
                <EmptyPanel
                  icon={Award}
                  title="No Karma transactions recorded yet"
                  subtitle="Listing items, lending to peers, and returning items on time will appear here."
                />
              ) : (
                <div className="overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
                  <ul className="divide-y divide-slate-100">
                    {karmaLogs.map((log) => {
                      const delta = Number(log.delta ?? 0);
                      const isPositive = delta >= 0;
                      return (
                        <li
                          key={log.id}
                          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-5"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <span
                              className={`inline-flex h-9 w-14 shrink-0 items-center justify-center rounded-xl border font-mono text-sm font-bold tabular-nums ${
                                isPositive
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                  : 'border-rose-200 bg-rose-50 text-rose-700'
                              }`}
                            >
                              {isPositive ? `+${delta}` : delta}
                            </span>
                            <div className="min-w-0">
                              <p className="break-words text-sm font-semibold text-slate-900">
                                {log.reason}
                              </p>
                              <p className="text-xs text-slate-500">
                                {formatDateTime(log.created_at)}
                              </p>
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* SECTION 5: COMPLAINTS & RATINGS */}
      {activeSubTab === 'complaints' && (
        <section className="space-y-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Complaints &amp; Trust Log
              </h2>
              <p className="text-xs text-slate-500">
                Private trust &amp; incident log — verified against borrow history
              </p>
            </div>

            <button
              type="button"
              onClick={() => onOpenComplaint?.('')}
              className="inline-flex min-h-[44px] w-full shrink-0 items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-rose-700 focus:outline-none focus:ring-2 focus:ring-rose-600/25 sm:w-auto"
            >
              <Flag className="h-4 w-4 shrink-0" />
              <span>File a Complaint / Rate User</span>
            </button>
          </div>

          {complaintsError && (
            <div
              role="alert"
              className="flex flex-col items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 sm:flex-row sm:items-center"
            >
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                <span>{complaintsError}</span>
              </div>
              <button
                type="button"
                onClick={() => setComplaintsReloadTick((n) => n + 1)}
                className="inline-flex min-h-[36px] shrink-0 items-center justify-center rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
              >
                Retry
              </button>
            </div>
          )}

          {complaintsLoading && totalComplaintsCount === 0 ? (
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              <div className="h-44 animate-pulse rounded-xl border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]" />
              <div className="h-44 animate-pulse rounded-xl border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]" />
            </div>
          ) : (
            <div className="space-y-6">
              {/* Filed by Me */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-slate-900">Filed by Me</h3>
                    <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700 tabular-nums">
                      {filedByMe.length}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">
                    Incident reports &amp; peer ratings you submitted
                  </p>
                </div>

                {filedByMe.length === 0 ? (
                  <EmptyPanel
                    icon={Flag}
                    title="No complaints filed by you"
                    subtitle="Use File a Complaint / Rate User above if you need to report damaged items, late returns, or rate a peer."
                  />
                ) : (
                  <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                    {filedByMe.map((complaint) => (
                      <ComplaintCard
                        key={`filed-${complaint.id}`}
                        complaint={complaint}
                        direction="filed"
                        userById={userById}
                        onInspectProof={setLightboxProof}
                      />
                    ))}
                  </div>
                )}
              </div>

              {/* Logged Against Me */}
              <div className="space-y-3 border-t border-slate-200/80 pt-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-slate-900">Logged Against Me</h3>
                    <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700 tabular-nums">
                      {againstMe.length}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">
                    Feedback &amp; incident reports submitted by community peers
                  </p>
                </div>

                {againstMe.length === 0 ? (
                  <EmptyPanel
                    icon={ShieldCheck}
                    title="No complaints logged against you"
                    subtitle="Completing pickups cleanly and returning items on time keeps your community record spotless."
                  />
                ) : (
                  <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                    {againstMe.map((complaint) => (
                      <ComplaintCard
                        key={`against-${complaint.id}`}
                        complaint={complaint}
                        direction="against"
                        userById={userById}
                        onInspectProof={setLightboxProof}
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {/* SCREENSHOT PROOF LIGHTBOX MODAL */}
      {lightboxProof && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setLightboxProof(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="proof-lightbox-title"
        >
          <div className="animate-modal-in flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
              <div className="min-w-0">
                <h3
                  id="proof-lightbox-title"
                  className="truncate text-sm font-bold text-slate-900"
                >
                  {lightboxProof.title || 'Screenshot Proof'}
                </h3>
                {lightboxProof.subtitle && (
                  <p className="truncate text-xs text-slate-500">
                    {lightboxProof.subtitle}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setLightboxProof(null)}
                aria-label="Close proof preview"
                className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex flex-1 items-center justify-center overflow-auto bg-slate-100 p-4">
              <img
                src={lightboxProof.src}
                alt={lightboxProof.title || 'Complaint screenshot proof'}
                className="max-h-[72vh] w-auto max-w-full rounded-xl border border-slate-200 bg-white object-contain shadow-sm"
              />
            </div>
          </div>
        </div>
      )}

      {/* RETURN CONDITION INSPECTION MODAL */}
      {returnModalReq && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget && !busyKey) setReturnModalReq(null);
          }}
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="return-modal-title"
        >
          <div className="animate-modal-in max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-2xl border border-slate-200 bg-white shadow-2xl sm:rounded-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 sm:px-6">
              <div className="min-w-0 pr-2">
                <h2 id="return-modal-title" className="text-lg font-bold text-slate-900">
                  Confirm Item Return
                </h2>
                <p className="truncate text-xs text-slate-500">
                  Inspect condition for{' '}
                  <strong className="text-slate-800">{returnModalReq._resolvedTitle}</strong>
                </p>
              </div>
              <button
                type="button"
                disabled={Boolean(busyKey)}
                onClick={() => setReturnModalReq(null)}
                className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50"
                aria-label="Close return modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!isDamageNoteValid) return;
                const target = returnModalReq;
                const cond = returnCondition;
                const note = trimmedDamageNote || null;
                const ok = await runAction(
                  `return-${target.id}`,
                  () =>
                    confirmReturn(target.id, {
                      return_condition: cond,
                      damage_note: note,
                    }),
                  cond === 'DAMAGED'
                    ? `Damaged return logged for ${target._resolvedTitle}. Item moved to MAINTENANCE and borrower penalized -30 Karma.`
                    : `Return confirmed for ${target._resolvedTitle}! Item is AVAILABLE again and Karma updated.`
                );
                if (ok) {
                  setReturnModalReq(null);
                }
              }}
              className="space-y-4 px-5 py-5 sm:px-6"
            >
              <div className="grid grid-cols-1 gap-2.5">
                <label
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition ${
                    returnCondition === 'GOOD'
                      ? 'border-emerald-600 bg-emerald-50/70 ring-1 ring-emerald-600'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="return_condition"
                    value="GOOD"
                    checked={returnCondition === 'GOOD'}
                    onChange={() => setReturnCondition('GOOD')}
                    className="mt-1 accent-emerald-600"
                  />
                  <div>
                    <p className="text-sm font-bold text-slate-900">Good Condition</p>
                    <p className="text-xs text-slate-600">
                      Item becomes <strong>AVAILABLE</strong> immediately. You get +15 Karma;
                      borrower gets +10 (or -20 if late).
                    </p>
                  </div>
                </label>

                <label
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition ${
                    returnCondition === 'DAMAGED'
                      ? 'border-orange-500 bg-orange-50/80 ring-1 ring-orange-500'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="return_condition"
                    value="DAMAGED"
                    checked={returnCondition === 'DAMAGED'}
                    onChange={() => setReturnCondition('DAMAGED')}
                    className="mt-1 accent-orange-600"
                  />
                  <div>
                    <p className="text-sm font-bold text-orange-950">
                      Damaged (-30 Karma to borrower)
                    </p>
                    <p className="text-xs text-orange-900">
                      Item enters <strong>MAINTENANCE</strong> until you repair it. Borrower
                      receives -30 Karma penalty (overrides on-time bonus).
                    </p>
                  </div>
                </label>
              </div>

              <div>
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="damage-note-textarea"
                    className="text-xs font-semibold uppercase tracking-wide text-slate-600"
                  >
                    {isDamagedReturn ? (
                      <span>
                        Damage Note{' '}
                        <span className="font-bold text-rose-700">
                          (Required · min 5 characters)
                        </span>
                      </span>
                    ) : (
                      'Condition / Return Note (Optional)'
                    )}
                  </label>
                  {isDamagedReturn && (
                    <span
                      className={`text-[11px] font-medium tabular-nums ${
                        trimmedDamageNote.length < 5 ? 'text-rose-700' : 'text-emerald-700'
                      }`}
                    >
                      {trimmedDamageNote.length}/5 min chars
                    </span>
                  )}
                </div>
                <textarea
                  id="damage-note-textarea"
                  rows={3}
                  required={isDamagedReturn}
                  minLength={isDamagedReturn ? 5 : undefined}
                  value={damageNote}
                  onChange={(e) => setDamageNote(e.target.value)}
                  placeholder={
                    isDamagedReturn
                      ? 'e.g. Missing USB dongle / cracked calculator screen'
                      : 'Optional return notes...'
                  }
                  className={`min-h-[44px] w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                    isDamagedReturn && trimmedDamageNote.length < 5
                      ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/20'
                      : 'border-slate-300 focus:border-blue-600 focus:ring-blue-600/15'
                  }`}
                />
                {isDamagedReturn && trimmedDamageNote.length < 5 && (
                  <p className="mt-1.5 text-xs text-rose-700">
                    Please provide at least 5 characters describing the damage before
                    flagging for maintenance.
                  </p>
                )}
              </div>

              <div className="flex flex-col-reverse gap-2.5 pt-1 sm:flex-row sm:items-center sm:justify-end">
                <button
                  type="button"
                  disabled={Boolean(busyKey)}
                  onClick={() => setReturnModalReq(null)}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={Boolean(busyKey) || !isDamageNoteValid}
                  className={`inline-flex min-h-[44px] items-center justify-center rounded-xl px-4 py-2 text-sm font-semibold text-white shadow-sm transition disabled:cursor-not-allowed disabled:opacity-50 ${
                    isDamagedReturn
                      ? 'bg-orange-600 hover:bg-orange-700'
                      : 'bg-blue-600 hover:bg-blue-700'
                  }`}
                >
                  {busyKey === `return-${returnModalReq.id}`
                    ? 'Saving…'
                    : isDamagedReturn
                      ? 'Flag Damaged & Maintenance'
                      : 'Confirm Good Return'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function EmptyPanel({ icon: Icon, title, subtitle }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-500 ring-1 ring-blue-100">
        <Icon className="h-5 w-5" />
      </div>
      <h3 className="mt-3 text-sm font-bold text-slate-900">{title}</h3>
      <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-500">{subtitle}</p>
    </div>
  );
}
