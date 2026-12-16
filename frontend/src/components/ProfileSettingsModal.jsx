import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  AtSign,
  Building2,
  Camera,
  Eye,
  EyeOff,
  GraduationCap,
  Loader2,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Trash2,
  User,
  X,
} from 'lucide-react';
import {
  extractErrorMessage,
  getMyProfile,
  resolveImageUrl,
  updateMyProfile,
  uploadItemImage,
} from '../api';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const USERNAME_REGEX = /^[a-z0-9_]{3,24}$/;
const KARMA_PRIVACY_LOCK_THRESHOLD = 40;

function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function ToggleSwitch({ id, checked, disabled = false, onChange, label, helperText }) {
  return (
    <div className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-3">
      <div className="min-w-0">
        <label
          htmlFor={id}
          className={`block text-xs font-semibold ${
            disabled ? 'text-slate-500' : 'cursor-pointer text-slate-900'
          }`}
        >
          {label}
        </label>
        {helperText && (
          <p className="mt-0.5 text-[11px] leading-snug text-slate-500">{helperText}</p>
        )}
      </div>

      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => {
          if (!disabled) onChange(!checked);
        }}
        className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition focus:outline-none focus:ring-2 focus:ring-blue-600/25 ${
          checked
            ? 'border-emerald-600 bg-emerald-600'
            : 'border-slate-300 bg-slate-200'
        } ${disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition ${
            checked ? 'translate-x-5' : 'translate-x-1'
          }`}
        />
      </button>
    </div>
  );
}

export default function ProfileSettingsModal({
  isOpen,
  onClose,
  currentUser,
  onUpdated,
  onError,
}) {
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [showPhone, setShowPhone] = useState(false);
  const [college, setCollege] = useState('');
  const [hostelBlock, setHostelBlock] = useState('');
  const [address, setAddress] = useState('');
  const [bio, setBio] = useState('');
  const [avatarUrl, setAvatarUrl] = useState(null);
  const [showKarma, setShowKarma] = useState(true);
  const [karmaScore, setKarmaScore] = useState(100);

  const [loadingProfile, setLoadingProfile] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [inlineError, setInlineError] = useState('');
  const [avatarLoadError, setAvatarLoadError] = useState(false);
  const fileInputRef = useRef(null);

  const applyProfileState = (profile) => {
    if (!profile) return;
    const score = Number(profile.karma_score ?? currentUser?.karma_score ?? 0);
    setKarmaScore(score);
    setName(profile.name ?? '');
    setUsername(profile.username ?? '');
    setEmail(profile.email ?? '');
    setPhone(profile.phone ?? '');
    setShowPhone(Boolean(profile.show_phone));
    setCollege(profile.college ?? '');
    setHostelBlock(profile.hostel_block ?? '');
    setAddress(profile.address ?? '');
    setBio((profile.bio ?? '').slice(0, 300));
    setAvatarUrl(profile.avatar_url || null);
    setShowKarma(score < KARMA_PRIVACY_LOCK_THRESHOLD ? true : profile.show_karma !== false);
    setAvatarLoadError(false);
  };

  useEffect(() => {
    if (!isOpen) {
      setInlineError('');
      setUploadingPhoto(false);
      setSubmitting(false);
      setLoadingProfile(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      return undefined;
    }

    let active = true;
    setInlineError('');
    if (currentUser) {
      applyProfileState(currentUser);
    }

    setLoadingProfile(true);
    getMyProfile()
      .then((profile) => {
        if (!active) return;
        applyProfileState(profile);
      })
      .catch((err) => {
        if (!active) return;
        const msg = extractErrorMessage(err, 'Failed to load profile details');
        setInlineError(msg);
        onError?.(msg);
      })
      .finally(() => {
        if (active) setLoadingProfile(false);
      });

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !submitting && !uploadingPhoto) {
        onClose();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen, submitting, uploadingPhoto, onClose]);

  useEffect(() => {
    setAvatarLoadError(false);
  }, [avatarUrl]);

  if (!isOpen) return null;

  const isLowKarmaLocked = Number(karmaScore ?? 0) < KARMA_PRIVACY_LOCK_THRESHOLD;
  const resolvedAvatarUrl = resolveImageUrl(avatarUrl);
  const showAvatarImage = Boolean(resolvedAvatarUrl) && !avatarLoadError;
  const initialLetter = (name || currentUser?.name || 'U').trim().charAt(0).toUpperCase() || 'U';
  const busy = submitting || uploadingPhoto;

  const handlePhotoChange = async (e) => {
    const file = e.target.files?.[0];
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    if (!file) return;

    setInlineError('');

    const isAllowedType =
      ALLOWED_IMAGE_TYPES.includes(file.type) ||
      (!file.type && /\.(png|jpe?g|webp)$/i.test(file.name || ''));

    if (!isAllowedType) {
      setInlineError('Please choose a PNG, JPG, or WebP image for your profile photo.');
      return;
    }

    if (file.size > MAX_IMAGE_BYTES) {
      setInlineError(
        `Photo is ${formatFileSize(file.size)}. Please choose an image under 5 MB.`
      );
      return;
    }

    setUploadingPhoto(true);
    try {
      const uploaded = await uploadItemImage(file);
      if (uploaded?.image_url) {
        setAvatarUrl(uploaded.image_url);
        setAvatarLoadError(false);
      } else {
        throw new Error('Upload succeeded without an image URL');
      }
    } catch (err) {
      const msg = extractErrorMessage(err, 'Failed to upload profile photo');
      setInlineError(msg);
      onError?.(msg);
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleRemovePhoto = () => {
    setAvatarUrl(null);
    setAvatarLoadError(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setInlineError('');

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    const trimmedHostel = hostelBlock.trim();
    const trimmedUsername = username.trim().replace(/^@+/, '').toLowerCase();

    if (!trimmedName) {
      setInlineError('Full name is required.');
      return;
    }
    if (!trimmedUsername) {
      setInlineError('Username is required.');
      return;
    }
    if (!trimmedEmail) {
      setInlineError('Email is required.');
      return;
    }
    if (!trimmedHostel) {
      setInlineError('Hostel block is required.');
      return;
    }
    if (!USERNAME_REGEX.test(trimmedUsername)) {
      setInlineError('Username must be 3-24 characters using a-z, 0-9, or _.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name: trimmedName,
        username: trimmedUsername,
        email: trimmedEmail,
        phone: phone.trim() || null,
        show_phone: Boolean(showPhone),
        college: college.trim() || null,
        hostel_block: trimmedHostel,
        address: address.trim() || null,
        bio: bio.trim() || null,
        avatar_url: avatarUrl || null,
        show_karma: isLowKarmaLocked ? true : Boolean(showKarma),
      };

      const updatedUser = await updateMyProfile(payload);
      onUpdated?.(updatedUser);
      onClose();
    } catch (err) {
      const msg = extractErrorMessage(err, 'Failed to update profile settings');
      setInlineError(msg);
      onError?.(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 p-0 sm:p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-settings-title"
    >
      <div className="animate-modal-in w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 bg-white/95 px-5 py-4 backdrop-blur-sm sm:px-6">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2
                id="profile-settings-title"
                className="font-display text-lg font-bold text-slate-900"
              >
                Profile Settings
              </h2>
              {loadingProfile && (
                <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Syncing…
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500">
              Manage your campus identity, contact details, and privacy controls
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
            aria-label="Close profile settings"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 px-5 py-5 sm:px-6">
          {inlineError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-800"
            >
              {inlineError}
            </div>
          )}

          {/* Profile Photo (DP) */}
          <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:flex-row sm:items-center">
            <div className="relative shrink-0 self-start sm:self-center">
              {showAvatarImage ? (
                <img
                  src={resolvedAvatarUrl}
                  alt={name || 'Profile photo'}
                  onError={() => setAvatarLoadError(true)}
                  className="h-20 w-20 rounded-full border border-slate-200 bg-white object-cover shadow-sm"
                />
              ) : (
                <div className="flex h-20 w-20 items-center justify-center rounded-full border border-slate-200 bg-gradient-to-br from-blue-600 to-emerald-600 text-2xl font-bold text-white shadow-sm">
                  {initialLetter}
                </div>
              )}
              {uploadingPhoto && (
                <div className="absolute inset-0 flex items-center justify-center rounded-full bg-slate-950/55 text-white">
                  <Loader2 className="h-5 w-5 animate-spin" />
                </div>
              )}
            </div>

            <div className="min-w-0 flex-1 space-y-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-700">
                  Profile Photo (DP)
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  PNG, JPG, or WebP up to 5 MB &middot; Auto-optimized to WebP
                </p>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                disabled={busy}
                onChange={handlePhotoChange}
                className="sr-only"
                aria-label="Upload profile photo"
              />

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-blue-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-blue-700 shadow-sm transition hover:border-blue-300 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {uploadingPhoto ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Optimizing WebP…</span>
                    </>
                  ) : (
                    <>
                      <Camera className="h-3.5 w-3.5" />
                      <span>{avatarUrl ? 'Change Photo' : 'Upload Photo'}</span>
                    </>
                  )}
                </button>

                {avatarUrl && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleRemovePhoto}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Remove Photo</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Identity Fields */}
          <div className="space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Identity &amp; Contact
            </h3>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="profile-name"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600"
                >
                  Full Name <span className="text-rose-600">*</span>
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="profile-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Aarav Sharma"
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="profile-username"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600"
                >
                  Username <span className="text-rose-600">*</span>
                </label>
                <div className="relative">
                  <AtSign className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="profile-username"
                    type="text"
                    required
                    maxLength={24}
                    value={username}
                    onChange={(e) =>
                      setUsername(e.target.value.replace(/^@+/, '').toLowerCase())
                    }
                    placeholder="aarav_sharma"
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                  />
                </div>
                <p className="mt-1 text-[11px] text-slate-500">Required &middot; 3-24 chars: a-z, 0-9, _</p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="profile-email"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600"
                >
                  Email <span className="text-rose-600">*</span>
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="profile-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="aarav@campus.edu"
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="profile-phone"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600"
                >
                  Phone Number
                </label>
                <div className="relative">
                  <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="profile-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                  />
                </div>
              </div>
            </div>

            <ToggleSwitch
              id="profile-show-phone"
              checked={showPhone}
              disabled={busy || loadingProfile}
              onChange={setShowPhone}
              label="Make phone number publicly visible"
              helperText={
                showPhone ? 'Shown on your public profile' : 'Kept private'
              }
            />
          </div>

          {/* Campus & Bio Fields */}
          <div className="space-y-4 border-t border-slate-100 pt-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Campus &amp; Bio
            </h3>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="profile-college"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600"
                >
                  College
                </label>
                <div className="relative">
                  <GraduationCap className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="profile-college"
                    type="text"
                    value={college}
                    onChange={(e) => setCollege(e.target.value)}
                    placeholder="e.g. MIET Meerut"
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="profile-hostel"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600"
                >
                  Hostel Block <span className="text-rose-600">*</span>
                </label>
                <div className="relative">
                  <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="profile-hostel"
                    type="text"
                    required
                    value={hostelBlock}
                    onChange={(e) => setHostelBlock(e.target.value)}
                    placeholder="e.g. Block A"
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                  />
                </div>
              </div>
            </div>

            <div>
              <label
                htmlFor="profile-address"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600"
              >
                Address
              </label>
              <div className="relative">
                <Building2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="profile-address"
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Room / block / residential address"
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                />
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label
                  htmlFor="profile-bio"
                  className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
                >
                  Bio
                </label>
                <span className="text-[11px] font-medium text-slate-500 tabular-nums">
                  {bio.length}/300
                </span>
              </div>
              <textarea
                id="profile-bio"
                rows={3}
                maxLength={300}
                value={bio}
                onChange={(e) => setBio(e.target.value.slice(0, 300))}
                placeholder="Share your branch, preferred pickup timings, or study interests..."
                className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
            </div>
          </div>

          {/* Karma Visibility Toggle */}
          <div className="space-y-2.5 border-t border-slate-100 pt-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Trust &amp; Karma Privacy
              </h3>
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                  isLowKarmaLocked
                    ? 'border-rose-200 bg-rose-50 text-rose-700'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                }`}
              >
                {isLowKarmaLocked ? (
                  <Eye className="h-3 w-3" />
                ) : showKarma ? (
                  <ShieldCheck className="h-3 w-3" />
                ) : (
                  <EyeOff className="h-3 w-3" />
                )}
                {karmaScore} Karma
              </span>
            </div>

            <ToggleSwitch
              id="profile-show-karma"
              checked={isLowKarmaLocked ? true : showKarma}
              disabled={isLowKarmaLocked || busy || loadingProfile}
              onChange={setShowKarma}
              label="Show Karma Score on public profile"
              helperText={
                isLowKarmaLocked
                  ? 'Required to stay visible while below 40 Karma'
                  : showKarma
                    ? 'Your Karma score is visible on listings and your public profile'
                    : 'Other students see "Karma Private" instead of your numeric score'
              }
            />

            {isLowKarmaLocked && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-800">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <span>
                  Accounts below 40 Karma cannot hide their score until trust is rebuilt.
                </span>
              </div>
            )}
          </div>

          {/* Footer Actions */}
          <div className="flex flex-col-reverse gap-2.5 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-end">
            <button
              type="button"
              disabled={busy}
              onClick={onClose}
              className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy || loadingProfile}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-600/25 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Saving Changes…</span>
                </>
              ) : (
                <span>Save Profile</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
