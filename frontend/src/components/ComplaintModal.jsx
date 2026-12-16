import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  Flag,
  ImagePlus,
  MapPin,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  createComplaint,
  extractErrorMessage,
  resolveImageUrl,
  uploadItemImage,
} from '../api';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const DEFAULT_RATING = 3;

const COMPLAINT_CATEGORIES = [
  'Damaged Item',
  'Late Return',
  'No-Show',
  'Misbehavior',
  'Other',
];

const RATING_OPTIONS = [
  { value: 1, label: '1 - Severe Issue', pill: 'border-rose-200 bg-rose-50 text-rose-700' },
  { value: 2, label: '2 - Poor', pill: 'border-rose-200 bg-rose-50 text-rose-700' },
  { value: 3, label: '3 - Average', pill: 'border-amber-200 bg-amber-50 text-amber-800' },
  { value: 4, label: '4 - Good', pill: 'border-emerald-200 bg-emerald-50 text-emerald-700' },
  { value: 5, label: '5 - Great', pill: 'border-emerald-200 bg-emerald-50 text-emerald-700' },
];

function stripLeadingAt(value) {
  return String(value || '').replace(/^@+/, '');
}

function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function PeerAvatar({ user, size = 'md' }) {
  const [imgErrored, setImgErrored] = useState(false);
  const resolvedSrc = resolveImageUrl(user?.avatar_url);

  useEffect(() => {
    setImgErrored(false);
  }, [user?.avatar_url]);

  const sizeClass = size === 'sm' ? 'h-7 w-7 text-[11px]' : 'h-9 w-9 text-xs';
  const initial =
    (user?.name || user?.username || 'U').trim().charAt(0).toUpperCase() || 'U';

  if (resolvedSrc && !imgErrored) {
    return (
      <img
        src={resolvedSrc}
        alt={user?.name || user?.username || 'Peer avatar'}
        onError={() => setImgErrored(true)}
        className={`${sizeClass} shrink-0 rounded-full border border-slate-200 bg-slate-100 object-cover`}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`${sizeClass} flex shrink-0 items-center justify-center rounded-full border border-blue-200 bg-blue-600 font-bold text-white`}
    >
      {initial}
    </span>
  );
}

export default function ComplaintModal({
  isOpen,
  onClose,
  users = [],
  currentUser,
  defaultTargetUsername = '',
  onSuccess,
  onNotify,
}) {
  const [targetUsername, setTargetUsername] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [rating, setRating] = useState(DEFAULT_RATING);
  const [hoverRating, setHoverRating] = useState(0);
  const [category, setCategory] = useState(COMPLAINT_CATEGORIES[0]);
  const [description, setDescription] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [uploadStage, setUploadStage] = useState('');
  const [inlineError, setInlineError] = useState('');

  const fileInputRef = useRef(null);
  const autocompleteRef = useRef(null);

  const resetForm = (nextTarget = '') => {
    setTargetUsername(stripLeadingAt(String(nextTarget || '').trim()));
    setDropdownOpen(false);
    setRating(DEFAULT_RATING);
    setHoverRating(0);
    setCategory(COMPLAINT_CATEGORIES[0]);
    setDescription('');
    setSelectedFile(null);
    setPreviewUrl(null);
    setIsDragging(false);
    setUploadStage('');
    setInlineError('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  useEffect(() => {
    if (!previewUrl) return undefined;
    return () => {
      URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    if (isOpen) {
      setTargetUsername(stripLeadingAt(String(defaultTargetUsername || '').trim()));
      setDropdownOpen(false);
      setInlineError('');
    } else {
      resetForm('');
    }
  }, [isOpen, defaultTargetUsername]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (dropdownOpen) {
          setDropdownOpen(false);
          return;
        }
        if (!submitting) onClose?.();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen, dropdownOpen, submitting, onClose]);

  useEffect(() => {
    if (!dropdownOpen) return undefined;
    const handleClickOutside = (e) => {
      if (autocompleteRef.current && !autocompleteRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [dropdownOpen]);

  const communityMembers = useMemo(
    () => (Array.isArray(users) ? users : []).filter((u) => u && u.id !== currentUser?.id),
    [users, currentUser?.id]
  );

  const normalizedQuery = stripLeadingAt(targetUsername.trim()).toLowerCase();

  const matchedMember = useMemo(() => {
    if (!normalizedQuery) return null;
    return (
      communityMembers.find(
        (u) => String(u.username || '').toLowerCase() === normalizedQuery
      ) || null
    );
  }, [communityMembers, normalizedQuery]);

  const filteredMembers = useMemo(() => {
    if (!normalizedQuery) return communityMembers;
    return communityMembers.filter((u) => {
      const uname = String(u.username || '').toLowerCase();
      const name = String(u.name || '').toLowerCase();
      const block = String(u.hostel_block || '').toLowerCase();
      return (
        uname.includes(normalizedQuery) ||
        name.includes(normalizedQuery) ||
        block.includes(normalizedQuery)
      );
    });
  }, [communityMembers, normalizedQuery]);

  if (!isOpen) return null;

  const clearSelectedImage = () => {
    setSelectedFile(null);
    setPreviewUrl(null);
    setIsDragging(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleFileSelection = (file) => {
    if (!file) return;
    setInlineError('');

    const isAllowedType =
      ALLOWED_IMAGE_TYPES.includes(file.type) ||
      (!file.type && /\.(png|jpe?g|webp)$/i.test(file.name || ''));

    if (!isAllowedType) {
      setInlineError('Please choose a PNG, JPG, or WebP screenshot.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    if (file.size > MAX_IMAGE_BYTES) {
      setInlineError(
        `Screenshot is ${formatFileSize(file.size)}. Please choose an image under 5 MB.`
      );
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (submitting) return;
    const file = e.dataTransfer?.files?.[0];
    if (file) handleFileSelection(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setInlineError('');

    const cleanedTargetUsername = stripLeadingAt(targetUsername.trim());
    const trimmedDescription = description.trim();

    if (!cleanedTargetUsername) {
      setInlineError('Please enter or select a @username to report or rate.');
      return;
    }

    if (trimmedDescription.length < 10) {
      setInlineError('Please write at least 10 characters explaining what happened.');
      return;
    }

    setSubmitting(true);
    try {
      let proofImageUrl = null;
      if (selectedFile) {
        setUploadStage('uploading');
        const uploaded = await uploadItemImage(selectedFile);
        proofImageUrl = uploaded?.image_url ?? null;
      }

      setUploadStage('submitting');
      const created = await createComplaint({
        target_username: cleanedTargetUsername,
        rating,
        category,
        description: trimmedDescription,
        proof_image_url: proofImageUrl,
      });

      resetForm('');
      onSuccess?.(created);
      onNotify?.('success', 'Complaint & rating submitted');
      onClose?.();
    } catch (err) {
      const msg = extractErrorMessage(err, 'Failed to submit complaint');
      setInlineError(msg);
      onNotify?.('error', msg);
    } finally {
      setSubmitting(false);
      setUploadStage('');
    }
  };

  const activeRatingValue = hoverRating || rating;
  const activeRatingMeta =
    RATING_OPTIONS.find((opt) => opt.value === activeRatingValue) || RATING_OPTIONS[2];
  const trimmedDescLen = description.trim().length;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose?.();
      }}
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="complaint-modal-title"
    >
      <div className="animate-modal-in max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-slate-200 bg-white shadow-2xl sm:rounded-2xl">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-600">
              <Flag className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="complaint-modal-title"
                className="font-display truncate text-lg font-bold text-slate-900"
              >
                Complaint &amp; Rating Box
              </h2>
              <p className="truncate text-xs text-slate-500">
                Report an issue or rate a peer — verified against borrow history
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={() => onClose?.()}
            className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
            aria-label="Close complaint modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4 px-5 py-5 sm:px-6">
          {inlineError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{inlineError}</span>
            </div>
          )}

          {/* Tag User (@username) with Live Autocomplete */}
          <div ref={autocompleteRef} className="relative">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label
                htmlFor="complaint-target-username"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
              >
                Tag Community Member
              </label>
              {matchedMember && (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                  <Check className="h-3 w-3 shrink-0" />
                  <span>{matchedMember.name}</span>
                </span>
              )}
            </div>

            <div className="flex min-h-[44px] items-center overflow-hidden rounded-xl border border-slate-300 bg-white transition focus-within:border-blue-600 focus-within:ring-2 focus-within:ring-blue-600/15">
              <span className="flex min-h-[44px] items-center border-r border-slate-200 bg-slate-50 px-3 text-sm font-bold text-slate-500 select-none">
                @
              </span>
              <input
                id="complaint-target-username"
                type="text"
                autoComplete="off"
                disabled={submitting}
                value={targetUsername}
                onFocus={() => setDropdownOpen(true)}
                onChange={(e) => {
                  setTargetUsername(stripLeadingAt(e.target.value));
                  setDropdownOpen(true);
                  if (inlineError) setInlineError('');
                }}
                placeholder="Type @username or search member name…"
                className="min-h-[44px] min-w-0 flex-1 bg-transparent px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none disabled:opacity-60"
              />
              {targetUsername && !submitting && (
                <button
                  type="button"
                  onClick={() => {
                    setTargetUsername('');
                    setDropdownOpen(true);
                  }}
                  aria-label="Clear tagged user"
                  className="flex min-h-[44px] min-w-[38px] items-center justify-center text-slate-400 transition hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                disabled={submitting}
                onClick={() => setDropdownOpen((prev) => !prev)}
                aria-label="Toggle member suggestions"
                aria-expanded={dropdownOpen}
                className="flex min-h-[44px] min-w-[40px] items-center justify-center border-l border-slate-200 bg-slate-50/70 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 disabled:opacity-50"
              >
                <ChevronDown
                  className={`h-4 w-4 transition-transform ${dropdownOpen ? 'rotate-180' : ''}`}
                />
              </button>
            </div>

            {/* Filtered Autocomplete Dropdown */}
            {dropdownOpen && (
              <div
                role="listbox"
                aria-label="Community members"
                className="absolute left-0 right-0 z-20 mt-1.5 max-h-56 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl"
              >
                {filteredMembers.length === 0 ? (
                  <p className="px-3 py-3 text-center text-xs text-slate-500">
                    {communityMembers.length === 0
                      ? 'No other community members loaded yet.'
                      : `No members matching "${stripLeadingAt(targetUsername)}". You can still submit an exact @username.`}
                  </p>
                ) : (
                  filteredMembers.map((member) => {
                    const memberUsername = stripLeadingAt(member.username || '');
                    const isSelected =
                      memberUsername &&
                      memberUsername.toLowerCase() === normalizedQuery;
                    return (
                      <button
                        key={member.id}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => {
                          setTargetUsername(memberUsername || member.name || '');
                          setDropdownOpen(false);
                          if (inlineError) setInlineError('');
                        }}
                        className={`flex min-h-[44px] w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left transition ${
                          isSelected
                            ? 'bg-blue-50 text-blue-900'
                            : 'text-slate-800 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <PeerAvatar user={member} size="md" />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-900">
                              {member.name}
                            </p>
                            <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                              {memberUsername && (
                                <span className="font-mono font-medium text-blue-600">
                                  @{memberUsername}
                                </span>
                              )}
                              {member.hostel_block && (
                                <span className="inline-flex items-center gap-0.5 text-slate-500">
                                  <span>&middot;</span>
                                  <MapPin className="h-3 w-3 shrink-0 text-slate-400" />
                                  <span>{member.hostel_block}</span>
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {isSelected && (
                          <Check className="h-4 w-4 shrink-0 text-blue-600" />
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>

          {/* Interactive Star Rating (1 to 5 Stars) */}
          <div>
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                Experience Rating
              </span>
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${activeRatingMeta.pill}`}
              >
                {activeRatingMeta.label}
              </span>
            </div>

            <div
              className="flex items-center justify-between gap-1 rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 py-1.5 sm:justify-start sm:gap-2"
              onMouseLeave={() => setHoverRating(0)}
            >
              {RATING_OPTIONS.map((opt) => {
                const filled = opt.value <= activeRatingValue;
                const isSelected = rating === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={submitting}
                    onClick={() => setRating(opt.value)}
                    onMouseEnter={() => setHoverRating(opt.value)}
                    aria-label={opt.label}
                    aria-pressed={isSelected}
                    title={opt.label}
                    className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl transition focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:opacity-50 ${
                      isSelected
                        ? 'bg-white shadow-sm ring-1 ring-amber-300'
                        : 'hover:bg-white/80'
                    }`}
                  >
                    <Star
                      className={`h-6 w-6 transition-transform ${
                        filled
                          ? 'scale-105 fill-amber-400 text-amber-500'
                          : 'text-slate-300'
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Issue Category Pills */}
          <div>
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Issue Category
            </span>
            <div className="flex flex-wrap gap-2">
              {COMPLAINT_CATEGORIES.map((cat) => {
                const active = category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    disabled={submitting}
                    onClick={() => setCategory(cat)}
                    aria-pressed={active}
                    className={`inline-flex min-h-[44px] items-center justify-center rounded-xl border px-3.5 py-2 text-xs font-semibold transition focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:opacity-60 ${
                      active
                        ? 'border-blue-600 bg-blue-600 text-white shadow-sm'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-300 hover:bg-blue-50/40'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Complaint Details */}
          <div>
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="complaint-details-textarea"
                className="text-xs font-semibold uppercase tracking-wide text-slate-600"
              >
                Complaint / Rating Details
              </label>
              <span
                className={`text-[11px] font-semibold tabular-nums ${
                  trimmedDescLen < 10 ? 'text-rose-700' : 'text-emerald-700'
                }`}
              >
                {trimmedDescLen}/10 min chars
              </span>
            </div>
            <textarea
              id="complaint-details-textarea"
              rows={3}
              required
              minLength={10}
              maxLength={1000}
              disabled={submitting}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                if (inlineError) setInlineError('');
              }}
              placeholder="Describe the incident, item condition, communication, or handover details..."
              className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:opacity-60"
            />
            <div className="mt-1 flex items-center justify-between text-[11px] text-slate-400">
              <span>Cross-checked automatically against your borrow history</span>
              <span className="tabular-nums">{description.length}/1000</span>
            </div>
          </div>

          {/* Screenshot Proof Upload (Auto-WebP) */}
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Screenshot Proof{' '}
                <span className="font-normal normal-case text-slate-400">(optional)</span>
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                <Sparkles className="h-3 w-3 shrink-0" />
                Auto-optimized to WebP
              </span>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              disabled={submitting}
              onChange={(e) => handleFileSelection(e.target.files?.[0])}
              className="sr-only"
              aria-label="Upload screenshot proof"
            />

            {previewUrl && selectedFile ? (
              <div className="flex items-center gap-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 p-3">
                <div className="h-20 w-28 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-white">
                  <img
                    src={previewUrl}
                    alt="Screenshot proof preview"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <p className="truncate text-xs font-semibold text-slate-900">
                    {selectedFile.name}
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 tabular-nums">
                      {formatFileSize(selectedFile.size)}
                    </span>
                    <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                      Auto-optimized to WebP
                    </span>
                  </div>
                  <div className="flex items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => fileInputRef.current?.click()}
                      className="min-h-[32px] text-xs font-semibold text-blue-600 transition hover:text-blue-700 disabled:opacity-50"
                    >
                      Replace
                    </button>
                    <span className="text-slate-300">&middot;</span>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={clearSelectedImage}
                      className="inline-flex min-h-[32px] items-center gap-1 text-xs font-semibold text-rose-600 transition hover:text-rose-700 disabled:opacity-50"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>Remove</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={() => fileInputRef.current?.click()}
                onDragEnter={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (!submitting) setIsDragging(true);
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (!submitting) setIsDragging(true);
                }}
                onDragLeave={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsDragging(false);
                }}
                onDrop={handleDrop}
                className={`flex w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-5 text-center transition focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:cursor-not-allowed disabled:opacity-60 ${
                  isDragging
                    ? 'border-blue-500 bg-blue-50/70'
                    : 'border-slate-300 bg-slate-50/60 hover:border-blue-400 hover:bg-blue-50/30'
                }`}
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-blue-600 shadow-sm">
                  <ImagePlus className="h-5 w-5" />
                </div>
                <p className="mt-2 text-xs font-semibold text-slate-800">
                  Drag &amp; drop screenshot proof here, or{' '}
                  <span className="text-blue-600">browse</span>
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  PNG, JPG, or WebP up to 5 MB &middot; Converted to WebP on upload
                </p>
              </button>
            )}
          </div>

          {/* Actions */}
          <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:items-center sm:justify-end">
            <button
              type="button"
              disabled={submitting}
              onClick={() => onClose?.()}
              className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-rose-700 focus:outline-none focus:ring-2 focus:ring-rose-600/25 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting
                ? uploadStage === 'uploading'
                  ? 'Optimizing WebP…'
                  : 'Submitting…'
                : 'Submit Complaint & Rating'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
