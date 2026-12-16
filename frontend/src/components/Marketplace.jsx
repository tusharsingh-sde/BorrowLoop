import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Building2,
  Calculator,
  CheckCircle,
  Cpu,
  Dumbbell,
  EyeOff,
  Filter,
  Flag,
  GraduationCap,
  Lock,
  MapPin,
  Package,
  PackageOpen,
  Phone,
  Plus,
  Search,
  ShieldAlert,
  Star,
  Wrench,
  X,
} from 'lucide-react';
import { extractErrorMessage, getPublicProfile, resolveImageUrl } from '../api';
import { CATEGORIES, ITEM_STATUSES } from '../utils/format';
import {
  ConditionBadge,
  ItemStatusBadge,
  KarmaBadge,
  RequestStatusBadge,
} from './Badges';

const CATEGORY_ICON_MAP = {
  Books: BookOpen,
  Calculators: Calculator,
  Sports: Dumbbell,
  Tools: Wrench,
  Electronics: Cpu,
};

function OwnerAvatar({ name, avatarUrl, size = 'sm' }) {
  const [failedUrl, setFailedUrl] = useState(null);
  const resolvedUrl = resolveImageUrl(avatarUrl);
  const initial = name?.trim()?.charAt(0)?.toUpperCase() || 'U';
  const isLarge = size === 'lg';
  const sizeClass = isLarge ? 'h-16 w-16 text-xl' : 'h-7 w-7 text-xs';

  if (resolvedUrl && failedUrl !== resolvedUrl) {
    return (
      <img
        src={resolvedUrl}
        alt={name || 'Owner avatar'}
        loading="lazy"
        onError={() => setFailedUrl(resolvedUrl)}
        className={`${sizeClass} shrink-0 rounded-full border border-slate-200 bg-slate-100 object-cover`}
      />
    );
  }

  return (
    <span
      className={`${sizeClass} flex shrink-0 items-center justify-center rounded-full font-bold ${
        isLarge
          ? 'border border-slate-200 bg-gradient-to-br from-blue-600 to-emerald-600 text-white shadow-sm'
          : 'bg-slate-100 text-slate-700 ring-1 ring-slate-200'
      }`}
    >
      {initial}
    </span>
  );
}

function PublicProfileModal({ userId, currentUser, onClose, onOpenComplaint }) {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [retryToken, setRetryToken] = useState(0);

  useEffect(() => {
    if (userId == null) {
      setProfile(null);
      setError('');
      setLoading(false);
      return undefined;
    }

    let active = true;
    setLoading(true);
    setError('');
    setProfile(null);

    getPublicProfile(userId)
      .then((data) => {
        if (!active) return;
        setProfile(data);
      })
      .catch((err) => {
        if (!active) return;
        setError(extractErrorMessage(err, 'Failed to load public profile'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [userId, retryToken]);

  useEffect(() => {
    if (userId == null) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [userId, onClose]);

  if (userId == null) return null;

  const listedItemsCount =
    profile?.listed_items_count ??
    profile?.items_count ??
    profile?.listings_count ??
    (Array.isArray(profile?.items) ? profile.items.length : 0);

  const ratingLabel =
    profile?.avg_rating != null ? `${profile.avg_rating} / 5` : 'No ratings yet';
  const complaintsCount = Number(profile?.complaints_count ?? 0);
  const canShowPhone = Boolean(profile?.show_phone && profile?.phone);
  const isOwnProfile = Boolean(currentUser && profile && currentUser.id === profile.id);

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 p-0 sm:p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="public-profile-title"
    >
      <div className="animate-modal-in w-full max-w-md max-h-[90vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h2
            id="public-profile-title"
            className="font-display text-base font-bold text-slate-900"
          >
            Peer Public Profile
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close public profile"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 px-5 py-5">
          {loading ? (
            <div className="space-y-4" aria-label="Loading public profile">
              <div className="flex items-center gap-3.5">
                <div className="skeleton-shimmer h-16 w-16 shrink-0 rounded-full" />
                <div className="flex-1 space-y-2">
                  <div className="skeleton-shimmer h-5 w-40 rounded" />
                  <div className="skeleton-shimmer h-3.5 w-24 rounded" />
                  <div className="skeleton-shimmer h-5 w-28 rounded-full" />
                </div>
              </div>
              <div className="skeleton-shimmer h-16 w-full rounded-xl" />
              <div className="space-y-2">
                <div className="skeleton-shimmer h-10 w-full rounded-xl" />
                <div className="skeleton-shimmer h-10 w-full rounded-xl" />
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div className="skeleton-shimmer h-16 rounded-xl" />
                <div className="skeleton-shimmer h-16 rounded-xl" />
                <div className="skeleton-shimmer h-16 rounded-xl" />
              </div>
            </div>
          ) : error ? (
            <div className="space-y-4">
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm font-medium text-rose-800"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>{error}</span>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => setRetryToken((t) => t + 1)}
                  className="min-h-[40px] rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  Retry
                </button>
              </div>
            </div>
          ) : profile ? (
            <>
              {/* Identity Header */}
              <div className="flex items-start gap-3.5">
                <OwnerAvatar
                  name={profile.name}
                  avatarUrl={profile.avatar_url}
                  size="lg"
                />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div>
                    <h3 className="truncate font-display text-lg font-bold text-slate-900">
                      {profile.name}
                    </h3>
                    {profile.username && (
                      <p className="truncate text-xs font-semibold text-blue-600">
                        @{profile.username}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {profile.karma_score == null ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                        <EyeOff className="h-3.5 w-3.5 text-slate-400" />
                        <span>Hidden by user</span>
                      </span>
                    ) : (
                      <KarmaBadge score={profile.karma_score} showRestriction />
                    )}
                  </div>
                </div>
              </div>

              {/* Bio */}
              {profile.bio && (
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 px-3.5 py-2.5">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Bio
                  </p>
                  <p className="mt-1 break-words text-sm leading-relaxed text-slate-700">
                    {profile.bio}
                  </p>
                </div>
              )}

              {/* Campus & Contact Info */}
              <div className="space-y-2 rounded-xl border border-slate-200/90 bg-white p-3.5 text-xs">
                {profile.college && (
                  <div className="flex items-start gap-2.5 text-slate-700">
                    <GraduationCap className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                    <div>
                      <span className="font-semibold text-slate-900">College: </span>
                      <span>{profile.college}</span>
                    </div>
                  </div>
                )}

                {(profile.hostel_block || profile.address) && (
                  <div className="flex items-start gap-2.5 text-slate-700">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <div className="min-w-0">
                      {profile.hostel_block && (
                        <p>
                          <span className="font-semibold text-slate-900">Hostel Block: </span>
                          <span>{profile.hostel_block}</span>
                        </p>
                      )}
                      {profile.address && (
                        <p className="mt-0.5 flex items-start gap-1 text-slate-600">
                          <Building2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span className="break-words">{profile.address}</span>
                        </p>
                      )}
                    </div>
                  </div>
                )}

                <div className="flex items-center gap-2.5 text-slate-700">
                  {canShowPhone ? (
                    <>
                      <Phone className="h-4 w-4 shrink-0 text-emerald-600" />
                      <div>
                        <span className="font-semibold text-slate-900">Phone: </span>
                        <a
                          href={`tel:${profile.phone}`}
                          className="font-semibold text-blue-600 hover:underline tabular-nums"
                        >
                          {profile.phone}
                        </a>
                      </div>
                    </>
                  ) : (
                    <>
                      <Lock className="h-4 w-4 shrink-0 text-slate-400" />
                      <span className="font-medium text-slate-500">Phone private</span>
                    </>
                  )}
                </div>
              </div>

              {/* Trust & Activity Stats */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 text-center">
                  <div className="flex items-center justify-center gap-1 text-[11px] font-semibold text-slate-500">
                    <Package className="h-3.5 w-3.5 text-blue-600" />
                    <span>Listings</span>
                  </div>
                  <p className="mt-1 text-base font-bold text-slate-900 tabular-nums">
                    {listedItemsCount}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 text-center">
                  <div className="flex items-center justify-center gap-1 text-[11px] font-semibold text-slate-500">
                    <Star className="h-3.5 w-3.5 text-amber-500" />
                    <span>Rating</span>
                  </div>
                  <p className="mt-1 text-xs font-bold text-slate-900 tabular-nums sm:text-sm">
                    {ratingLabel}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 text-center">
                  <div className="flex items-center justify-center gap-1 text-[11px] font-semibold text-slate-500">
                    <Flag className="h-3.5 w-3.5 text-rose-500" />
                    <span>Reports</span>
                  </div>
                  <p className="mt-1 text-base font-bold text-slate-900 tabular-nums">
                    {complaintsCount}
                  </p>
                </div>
              </div>

              {/* Footer Actions */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                {!isOwnProfile ? (
                  <button
                    type="button"
                    onClick={() => {
                      const targetUsername = profile.username || '';
                      onClose();
                      onOpenComplaint?.(targetUsername);
                    }}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 focus:outline-none focus:ring-2 focus:ring-rose-500/20"
                  >
                    <Flag className="h-3.5 w-3.5 shrink-0" />
                    <span>Report / Rate User</span>
                  </button>
                ) : (
                  <span className="text-xs font-medium text-slate-400">Your public preview</span>
                )}

                <button
                  type="button"
                  onClick={onClose}
                  className="ml-auto min-h-[40px] rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  Close
                </button>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function ItemCardMedia({ item }) {
  const resolvedUrl = resolveImageUrl(item.image_url);
  const [failedUrl, setFailedUrl] = useState(null);
  const showFallback = !resolvedUrl || failedUrl === resolvedUrl;
  const CategoryIcon = CATEGORY_ICON_MAP[item.category] || PackageOpen;

  return (
    <div className="relative aspect-[16/9] w-full overflow-hidden bg-slate-100">
      {showFallback ? (
        <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-gradient-to-br from-slate-100 via-blue-50/70 to-emerald-50/70">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-white/90 bg-white/90 text-blue-600 shadow-sm">
            <CategoryIcon className="h-5 w-5" />
          </div>
          <span className="text-[11px] font-semibold text-slate-500">{item.category}</span>
        </div>
      ) : (
        <img
          src={resolvedUrl}
          alt={item.title}
          loading="lazy"
          onError={() => setFailedUrl(resolvedUrl)}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
        />
      )}

      {/* Top-left frosted Category pill */}
      <div className="absolute left-2.5 top-2.5">
        <span className="inline-flex items-center gap-1 rounded-full border border-white/60 bg-white/95 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 shadow-sm backdrop-blur-sm">
          <CategoryIcon className="h-3 w-3 text-blue-600" />
          <span>{item.category}</span>
        </span>
      </div>

      {/* Top-right frosted Status badge */}
      <div className="absolute right-2.5 top-2.5 rounded-full bg-white/95 shadow-sm backdrop-blur-sm">
        <ItemStatusBadge status={item.status} />
      </div>
    </div>
  );
}

export default function Marketplace({
  items,
  loading,
  currentUser,
  myRequests = [],
  searchQuery,
  onSearchChange,
  selectedCategory,
  onCategoryChange,
  selectedStatus,
  onStatusChange,
  onResetFilters,
  onSelectBorrowItem,
  onOpenListModal,
  onOpenAuthModal,
  onOpenComplaint,
}) {
  const [publicProfileUserId, setPublicProfileUserId] = useState(null);
  const activeRequestByItemId = new Map();
  myRequests.forEach((req) => {
    const status = String(req.status || '').toUpperCase();
    if (status === 'PENDING' || status === 'APPROVED' || status === 'ACTIVE') {
      const itemId = req.item_id ?? req.item?.id;
      if (itemId != null) {
        activeRequestByItemId.set(itemId, req);
      }
    }
  });

  const availableCount = items.filter(
    (item) => String(item.status).toUpperCase() === 'AVAILABLE'
  ).length;

  const hasActiveFilters =
    Boolean(searchQuery.trim()) || selectedCategory !== 'All' || selectedStatus !== 'All';

  return (
    <div className="space-y-4">
      {/* Header & Filter Surface */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-3 shadow-sm sm:p-4">
        <div className="flex flex-col justify-between gap-2 lg:flex-row lg:items-center">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
                Campus Resource Marketplace
              </h1>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-600 tabular-nums">
                <span>
                  {items.length} {items.length === 1 ? 'listing' : 'listings'}
                </span>
                <span aria-hidden="true">&middot;</span>
                <span className="font-semibold text-emerald-700">
                  {availableCount} available
                </span>
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
              Borrow calculators, textbooks, tools, and sports gear from hostel peers — on-time returns boost your Karma.
            </p>
          </div>

          {currentUser && Number(currentUser.karma_score) < 40 && (
            <div className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-800">
              <ShieldAlert className="h-4 w-4 shrink-0 text-rose-600" />
              <span>
                Restricted (&lt;40 Karma): List items or resolve returns to rebuild Karma
              </span>
            </div>
          )}
        </div>

        {/* Search & Filters */}
        <div className="mt-3 space-y-2.5 border-t border-slate-100 pt-3">
          <div className="flex flex-col gap-2 md:flex-row md:items-center">
            {/* Search Input */}
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search items by title or description (e.g. calculator, racket)..."
                className="min-h-[40px] w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2 pl-10 pr-10 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700"
                  aria-label="Clear search"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {/* Status Filter */}
            <div className="flex items-center gap-2">
              <div className="relative flex flex-1 items-center sm:flex-none">
                <Filter className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400" />
                <select
                  aria-label="Filter by availability status"
                  value={selectedStatus}
                  onChange={(e) => onStatusChange(e.target.value)}
                  className="min-h-[40px] w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-8 text-sm font-medium text-slate-700 transition focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 sm:w-auto"
                >
                  <option value="All">All Statuses</option>
                  {ITEM_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={onResetFilters}
                  className="min-h-[40px] shrink-0 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:border-blue-200 hover:bg-blue-50/40 hover:text-blue-700"
                >
                  Reset
                </button>
              )}
            </div>
          </div>

          {/* Horizontal Scrollable Category Filter Bar */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar whitespace-nowrap pb-0.5">
            {['All', ...CATEGORIES].map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => onCategoryChange(cat)}
                  className={`min-h-[34px] shrink-0 rounded-full border px-3.5 py-1 text-xs font-semibold transition ${
                    active
                      ? 'border-blue-600 bg-blue-600 text-white shadow-sm'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-blue-200 hover:bg-blue-50/40 hover:text-blue-700'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Items Grid */}
      {loading && items.length === 0 ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
            <div
              key={n}
              className="flex min-w-0 flex-col justify-between overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm"
            >
              <div className="skeleton-shimmer aspect-[16/9] w-full" />
              <div className="flex flex-1 flex-col justify-between p-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="skeleton-shimmer h-5 w-3/4 rounded" />
                    <div className="skeleton-shimmer h-5 w-14 rounded-md" />
                  </div>
                  <div className="skeleton-shimmer mt-2.5 h-3.5 w-full rounded" />
                  <div className="skeleton-shimmer mt-1.5 h-3.5 w-2/3 rounded" />
                </div>
                <div className="mt-4 space-y-3 border-t border-slate-100 pt-3.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="skeleton-shimmer h-7 w-7 rounded-full" />
                      <div className="space-y-1">
                        <div className="skeleton-shimmer h-3.5 w-20 rounded" />
                        <div className="skeleton-shimmer h-3 w-14 rounded" />
                      </div>
                    </div>
                    <div className="skeleton-shimmer h-5 w-20 rounded-full" />
                  </div>
                  <div className="skeleton-shimmer h-11 w-full rounded-xl" />
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center shadow-sm">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 text-blue-600">
            <PackageOpen className="h-6 w-6" />
          </div>
          <h3 className="mt-3 text-base font-bold text-slate-900">No items match your filters</h3>
          <p className="mt-1 max-w-sm text-sm text-slate-500">
            Try clearing your search or category filter, or list a resource from your room for
            others to borrow.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={onResetFilters}
                className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:border-blue-200 hover:bg-slate-50"
              >
                Clear Filters
              </button>
            )}
            <button
              type="button"
              onClick={onOpenListModal}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-600/25"
            >
              <Plus className="h-4 w-4" />
              <span>List an Item</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4">
          {items.map((item) => {
            const ownerId = item.owner?.id ?? item.owner_id;
            const isOwnItem = Boolean(currentUser && ownerId === currentUser.id);
            const statusUpper = String(item.status || 'AVAILABLE').toUpperCase();
            const isAvailable = statusUpper === 'AVAILABLE';
            const existingReq = activeRequestByItemId.get(item.id);

            let buttonStyle =
              'bg-blue-600 text-white shadow-sm hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-600/25 focus:ring-offset-1';
            if (!currentUser) {
              buttonStyle =
                'border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 focus:outline-none focus:ring-2 focus:ring-blue-600/20';
            } else if (isOwnItem) {
              buttonStyle =
                'cursor-not-allowed border border-slate-200 bg-slate-100 text-slate-500';
            } else if (!isAvailable) {
              if (statusUpper === 'RESERVED') {
                buttonStyle =
                  'cursor-not-allowed border border-amber-200 bg-amber-50/80 text-amber-800';
              } else if (statusUpper === 'MAINTENANCE') {
                buttonStyle =
                  'cursor-not-allowed border border-orange-200 bg-orange-50/80 text-orange-800';
              } else {
                buttonStyle =
                  'cursor-not-allowed border border-slate-200 bg-slate-50 text-slate-500';
              }
            }

            return (
              <article
                key={item.id}
                className="group flex min-w-0 flex-col justify-between overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm transition-all hover:border-blue-200 hover:shadow-md"
              >
                <ItemCardMedia item={item} />

                <div className="flex min-w-0 flex-1 flex-col justify-between p-4">
                  <div className="min-w-0">
                    {/* Crisp Title + Subtle Condition & Own Tags */}
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="min-w-0 flex-1 break-words font-display text-base font-bold leading-snug tracking-tight text-slate-900">
                        {item.title}
                      </h2>
                      <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                        {isOwnItem && (
                          <span className="rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700">
                            Your Listing
                          </span>
                        )}
                        <ConditionBadge condition={item.condition} />
                      </div>
                    </div>

                    {/* Concise Description */}
                    <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-slate-600">
                      {item.description}
                    </p>
                  </div>

                  {/* Footer: Owner + Action */}
                  <div className="mt-4 space-y-3 border-t border-slate-100 pt-3.5">
                    {item.owner && (
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setPublicProfileUserId(item.owner.id ?? ownerId)}
                          className="group/owner -m-1 flex min-w-0 flex-1 items-center gap-2.5 rounded-xl p-1 text-left transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                          title={`View ${item.owner.name}'s public profile`}
                        >
                          <OwnerAvatar
                            name={item.owner.name}
                            avatarUrl={item.owner.avatar_url}
                            size="sm"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-semibold text-slate-800 transition-colors group-hover/owner:text-blue-600">
                              {item.owner.name}
                              {item.owner.username && (
                                <span className="ml-1 font-normal text-slate-500">
                                  @{item.owner.username}
                                </span>
                              )}
                            </p>
                            <p className="flex items-center gap-1 text-[11px] text-slate-500">
                              <MapPin className="h-3 w-3 shrink-0 text-slate-400" />
                              <span className="truncate">{item.owner.hostel_block}</span>
                            </p>
                          </div>
                        </button>
                        {item.owner.show_karma === false && item.owner.karma_score == null ? (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
                            <EyeOff className="h-3 w-3 text-slate-400" />
                            <span>Karma Private</span>
                          </span>
                        ) : (
                          <KarmaBadge score={item.owner.karma_score} />
                        )}
                      </div>
                    )}

                    {existingReq && (
                      <div className="flex items-center justify-between rounded-xl border border-blue-200/80 bg-blue-50/50 px-2.5 py-1.5 text-xs">
                        <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                          <CheckCircle className="h-3.5 w-3.5 text-blue-600" />
                          Your request:
                        </span>
                        <RequestStatusBadge status={existingReq.status} />
                      </div>
                    )}

                    <button
                      type="button"
                      disabled={Boolean(currentUser) && (isOwnItem || !isAvailable)}
                      onClick={() => {
                        if (!currentUser) {
                          onOpenAuthModal?.();
                          return;
                        }
                        onSelectBorrowItem(item);
                      }}
                      className={`flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${buttonStyle}`}
                    >
                      {!currentUser ? (
                        <span>Sign in to Borrow</span>
                      ) : isOwnItem ? (
                        <span>Your Listing</span>
                      ) : !isAvailable ? (
                        <span>
                          {statusUpper === 'RESERVED'
                            ? 'Reserved (Awaiting Pickup)'
                            : statusUpper === 'MAINTENANCE'
                              ? 'Under Maintenance'
                              : 'Currently Borrowed'}
                        </span>
                      ) : (
                        <>
                          <span>Request to Borrow</span>
                          <ArrowRight className="h-4 w-4" />
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <PublicProfileModal
        userId={publicProfileUserId}
        currentUser={currentUser}
        onClose={() => setPublicProfileUserId(null)}
        onOpenComplaint={onOpenComplaint}
      />
    </div>
  );
}
