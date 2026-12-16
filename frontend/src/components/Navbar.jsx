import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Flag,
  LayoutDashboard,
  LogIn,
  LogOut,
  MapPin,
  Plus,
  Repeat,
  Store,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { DEMO_MODE_ENABLED, resolveImageUrl } from '../api';

function getKarmaPillStyle(score) {
  const n = Number(score ?? 0);
  if (n >= 100) {
    return {
      pill: 'border-emerald-200 bg-emerald-50 text-emerald-700',
      dot: 'bg-emerald-500',
    };
  }
  if (n >= 40) {
    return {
      pill: 'border-amber-200 bg-amber-50 text-amber-800',
      dot: 'bg-amber-500',
    };
  }
  return {
    pill: 'border-rose-200 bg-rose-50 text-rose-700',
    dot: 'bg-rose-500',
  };
}

function UserAvatar({ name, avatarUrl, size = 'sm' }) {
  const [failedUrl, setFailedUrl] = useState(null);
  const resolvedUrl = resolveImageUrl(avatarUrl);
  const initial = name?.trim()?.charAt(0)?.toUpperCase() || 'U';
  const sizeClasses = size === 'md' ? 'h-10 w-10 text-sm' : 'h-5 w-5 text-[10px]';

  if (resolvedUrl && failedUrl !== resolvedUrl) {
    return (
      <img
        src={resolvedUrl}
        alt={name || 'User avatar'}
        onError={() => setFailedUrl(resolvedUrl)}
        className={`${sizeClasses} shrink-0 rounded-full border border-slate-200 bg-slate-100 object-cover`}
      />
    );
  }

  return (
    <span
      className={`${sizeClasses} flex shrink-0 items-center justify-center rounded-full bg-blue-600 font-bold text-white`}
    >
      {initial}
    </span>
  );
}

export default function Navbar({
  activeTab,
  onTabChange,
  currentUser,
  users = [],
  switchingUserId,
  onDemoSwitch,
  onOpenListModal,
  onOpenAuthModal,
  onLogout,
  onOpenProfile,
  onOpenComplaint,
  dashboardBadgeCount = 0,
}) {
  const [demoOpen, setDemoOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const demoContainerRef = useRef(null);
  const userMenuContainerRef = useRef(null);

  useEffect(() => {
    if (!currentUser) {
      setUserMenuOpen(false);
    }
  }, [currentUser]);

  useEffect(() => {
    if (!demoOpen) return undefined;

    const handleClickOutside = (event) => {
      if (demoContainerRef.current && !demoContainerRef.current.contains(event.target)) {
        setDemoOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setDemoOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [demoOpen]);

  useEffect(() => {
    if (!userMenuOpen) return undefined;

    const handleClickOutside = (event) => {
      if (
        userMenuContainerRef.current &&
        !userMenuContainerRef.current.contains(event.target)
      ) {
        setUserMenuOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setUserMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [userMenuOpen]);

  const currentScore = Number(currentUser?.karma_score ?? 0);
  const currentKarmaStyle = getKarmaPillStyle(currentScore);
  const firstName = currentUser?.name?.split(' ')[0] || 'Guest';
  const karmaStatusLabel =
    currentScore < 40
      ? 'Borrowing restricted'
      : currentScore >= 100
        ? 'Trusted member'
        : 'Eligible to borrow';

  return (
    <>
      {/* Single-Row Sticky Header */}
      <header
        className={`sticky top-0 h-14 border-b border-slate-200/90 bg-white/95 backdrop-blur-md ${
          userMenuOpen ? 'z-[45]' : 'z-30'
        }`}
      >
        <div className="mx-auto flex h-full w-full max-w-[1680px] items-center justify-between gap-2 px-4 sm:px-6 lg:px-8">
          {/* Left: Emerald-to-Blue Brand Mark + Wordmark */}
          <button
            type="button"
            onClick={() => onTabChange('marketplace')}
            className="group flex shrink-0 items-center gap-2 text-left focus:outline-none"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-blue-600 text-white shadow-sm transition-transform group-hover:scale-105">
              <Repeat className="h-4 w-4 stroke-[2.25]" />
            </div>
            <span className="font-display text-[15px] font-bold tracking-tight text-slate-900 sm:text-base">
              BorrowLoop
            </span>
          </button>

          {/* Center (Desktop): Segmented Switcher */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-1 rounded-xl border border-slate-200/90 bg-slate-100/80 p-1"
          >
            <button
              type="button"
              onClick={() => onTabChange('marketplace')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                activeTab === 'marketplace'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-white/70 hover:text-slate-900'
              }`}
            >
              <Store className="h-3.5 w-3.5" />
              <span>Marketplace</span>
            </button>

            <button
              type="button"
              onClick={() => onTabChange('dashboard')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                activeTab === 'dashboard'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-white/70 hover:text-slate-900'
              }`}
            >
              <LayoutDashboard className="h-3.5 w-3.5" />
              <span>Dashboard</span>
              {dashboardBadgeCount > 0 && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                    activeTab === 'dashboard'
                      ? 'bg-white/20 text-white'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      activeTab === 'dashboard' ? 'bg-emerald-300' : 'bg-amber-500'
                    }`}
                  />
                  {dashboardBadgeCount}
                </span>
              )}
            </button>
          </nav>

          {/* Right: Compact Karma Pill + List Item (desktop) + Account/Login Trigger */}
          <div className="flex items-center gap-2">
            {currentUser ? (
              <div
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold tabular-nums ${currentKarmaStyle.pill}`}
                title={`${currentUser.name} (${currentUser.hostel_block || 'Campus'}) — ${currentScore} Karma`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${currentKarmaStyle.dot}`} />
                <span>{currentScore}</span>
                <span className="text-[11px] font-medium opacity-80">Karma</span>
              </div>
            ) : (
              <span className="hidden sm:inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800">
                Not signed in
              </span>
            )}

            <button
              type="button"
              onClick={onOpenListModal}
              disabled={!currentUser}
              className="hidden md:inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-600/25 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>List Item</span>
            </button>

            {currentUser ? (
              <div ref={userMenuContainerRef} className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setUserMenuOpen((prev) => !prev);
                    setDemoOpen(false);
                  }}
                  aria-haspopup="menu"
                  aria-expanded={userMenuOpen}
                  aria-label="Open account menu"
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2 sm:px-3 text-xs font-semibold text-slate-700 shadow-sm transition hover:border-blue-300 hover:bg-slate-50 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                  title={`Account menu: ${currentUser.name}`}
                >
                  <UserAvatar
                    name={currentUser.name}
                    avatarUrl={currentUser.avatar_url}
                    size="sm"
                  />
                  <span className="max-w-[58px] truncate sm:max-w-[110px]">
                    {firstName}
                  </span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform ${
                      userMenuOpen ? 'rotate-180 text-blue-600' : ''
                    }`}
                  />
                </button>

                {userMenuOpen && (
                  <div
                    role="menu"
                    aria-label="Account actions"
                    className="animate-modal-in absolute right-0 top-full z-50 mt-2 w-64 max-w-[calc(100vw-24px)] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
                  >
                    {/* Menu Header */}
                    <div className="border-b border-slate-100 bg-slate-50/70 px-3.5 py-3">
                      <div className="flex items-center gap-3">
                        <UserAvatar
                          name={currentUser.name}
                          avatarUrl={currentUser.avatar_url}
                          size="md"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold text-slate-900">
                            {currentUser.name}
                          </p>
                          {currentUser.username && (
                            <p className="truncate text-xs font-medium text-slate-500">
                              @{currentUser.username}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold tabular-nums ${currentKarmaStyle.pill}`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${currentKarmaStyle.dot}`}
                          />
                          <span>{currentScore} Karma</span>
                        </span>
                        <span className="text-[11px] font-medium text-slate-500">
                          {karmaStatusLabel}
                        </span>
                      </div>
                    </div>

                    {/* Menu Options */}
                    <div className="p-1.5">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setUserMenuOpen(false);
                          onOpenProfile?.();
                        }}
                        className="flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-700 transition hover:bg-blue-50 hover:text-blue-700 focus:bg-blue-50 focus:text-blue-700 focus:outline-none"
                      >
                        <UserCog className="h-4 w-4 shrink-0 text-blue-600" />
                        <span>Profile Settings</span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setUserMenuOpen(false);
                          onOpenComplaint?.('');
                        }}
                        className="flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-700 transition hover:bg-rose-50 hover:text-rose-700 focus:bg-rose-50 focus:text-rose-700 focus:outline-none"
                      >
                        <Flag className="h-4 w-4 shrink-0 text-rose-600" />
                        <span>Complaint / Report Box</span>
                      </button>

                      <div className="my-1 border-t border-slate-100" />

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setUserMenuOpen(false);
                          onLogout?.();
                        }}
                        className="flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-rose-700 transition hover:bg-rose-50 focus:bg-rose-50 focus:outline-none"
                      >
                        <LogOut className="h-4 w-4 shrink-0 text-rose-600" />
                        <span>Sign Out</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={onOpenAuthModal}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 sm:px-3 text-xs font-semibold text-slate-700 shadow-sm transition hover:border-blue-300 hover:bg-slate-50 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                title="Login or Register"
              >
                <LogIn className="h-3.5 w-3.5 text-blue-600" />
                <span>Login</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Bottom Nav Bar */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 grid grid-cols-3 border-t border-slate-200 bg-white/95 backdrop-blur-md"
      >
        <button
          type="button"
          onClick={() => onTabChange('marketplace')}
          className={`flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition ${
            activeTab === 'marketplace'
              ? 'text-blue-600'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <Store
            className={`h-5 w-5 ${activeTab === 'marketplace' ? 'stroke-[2.25]' : 'stroke-[1.75]'}`}
          />
          <span>Explore</span>
        </button>

        <button
          type="button"
          onClick={onOpenListModal}
          disabled={!currentUser}
          className="flex min-h-[56px] items-center justify-center px-2 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
        >
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700">
            <Plus className="h-3.5 w-3.5 stroke-[2.25]" />
            <span>List Item</span>
          </span>
        </button>

        <button
          type="button"
          onClick={() => onTabChange('dashboard')}
          className={`flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition ${
            activeTab === 'dashboard'
              ? 'text-blue-600'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <span className="relative">
            <LayoutDashboard
              className={`h-5 w-5 ${activeTab === 'dashboard' ? 'stroke-[2.25]' : 'stroke-[1.75]'}`}
            />
            {dashboardBadgeCount > 0 && (
              <span
                aria-label={`${dashboardBadgeCount} actions needing attention`}
                className="absolute -right-1.5 -top-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-amber-500"
              />
            )}
          </span>
          <span className="inline-flex items-center gap-1">
            <span>Dashboard</span>
            {dashboardBadgeCount > 0 && (
              <span className="rounded-full bg-amber-100 px-1.5 text-[10px] font-bold text-amber-800 tabular-nums">
                {dashboardBadgeCount}
              </span>
            )}
          </span>
        </button>
      </nav>

      {/* Collapsible Floating Demo Persona Switcher */}
      {DEMO_MODE_ENABLED && (
        <div
          ref={demoContainerRef}
          className="fixed bottom-[72px] left-3 md:bottom-4 md:left-4 z-40 flex flex-col items-start"
        >
          {demoOpen && (
            <div
              role="dialog"
              aria-label="Demo Persona Switcher"
              className="animate-modal-in mb-2 w-[calc(100vw-24px)] max-w-[calc(100vw-24px)] rounded-2xl border border-slate-200 bg-white p-2 shadow-xl sm:w-72 sm:max-w-[296px]"
            >
              <div className="flex items-center justify-between border-b border-slate-100 px-2 pb-2 pt-1">
                <div className="flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-blue-600" />
                  <span className="text-xs font-bold text-slate-900">Demo Persona</span>
                  <span className="rounded-md bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700">
                    1-Click
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setDemoOpen(false)}
                  className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                  aria-label="Collapse demo persona switcher"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="mt-1.5 max-h-64 space-y-1 overflow-y-auto">
                {users.length === 0 ? (
                  <p className="px-2 py-3 text-center text-xs text-slate-400">
                    Loading demo accounts…
                  </p>
                ) : (
                  users.map((u) => {
                    const isActive = currentUser?.id === u.id;
                    const isSwitching = switchingUserId === u.id;
                    const hasKarma = u.karma_score != null;
                    const score = hasKarma ? Number(u.karma_score) : null;
                    const style = hasKarma ? getKarmaPillStyle(score) : null;

                    return (
                      <button
                        key={u.id}
                        type="button"
                        disabled={Boolean(switchingUserId)}
                        onClick={() => {
                          onDemoSwitch(u.id);
                          setDemoOpen(false);
                        }}
                        className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition ${
                          isActive
                            ? 'bg-blue-600 text-white shadow-sm'
                            : 'text-slate-800 hover:bg-slate-50'
                        } disabled:opacity-60`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-xs font-semibold">{u.name}</span>
                            {isActive && <Check className="h-3.5 w-3.5 shrink-0 text-emerald-300" />}
                          </div>
                          <p
                            className={`flex items-center gap-1 text-[11px] ${
                              isActive ? 'text-blue-100' : 'text-slate-500'
                            }`}
                          >
                            <MapPin className="h-2.5 w-2.5 shrink-0" />
                            <span className="truncate">{u.hostel_block || 'Campus'}</span>
                          </p>
                        </div>

                        <span
                          className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                            !hasKarma
                              ? 'border-slate-200 bg-slate-100 text-slate-600'
                              : isActive
                                ? 'border-emerald-300/40 bg-emerald-500/20 text-white'
                                : style.pill
                          }`}
                        >
                          {isSwitching ? '…' : hasKarma ? score : 'Private'}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>

              <p className="mt-1.5 border-t border-slate-100 px-2 pt-1.5 text-[10px] font-medium text-slate-500">
                Karma &ge;40 required to borrow &middot; 4-digit OTP pickup
              </p>
            </div>
          )}

          <button
            type="button"
            onClick={() => setDemoOpen((prev) => !prev)}
            aria-expanded={demoOpen}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-slate-700 bg-slate-900 px-3.5 text-xs font-semibold text-white shadow-lg transition hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
          >
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${
                currentUser ? currentKarmaStyle.dot : 'bg-slate-400'
              }`}
            />
            <span className="tabular-nums">
              {currentUser
                ? `Demo: ${firstName} (${currentScore})`
                : 'Demo Persona'}
            </span>
            <ChevronUp
              className={`h-3.5 w-3.5 text-slate-300 transition-transform ${
                demoOpen ? 'rotate-180' : ''
              }`}
            />
          </button>
        </div>
      )}
    </>
  );
}
