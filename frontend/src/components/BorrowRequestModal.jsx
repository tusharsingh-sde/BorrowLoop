import React, { useEffect, useState } from 'react';
import { Calendar, EyeOff, MapPin, ShieldAlert, X } from 'lucide-react';
import { extractErrorMessage, requestBorrow, resolveImageUrl } from '../api';
import { addDaysISO, getTodayISO } from '../utils/format';
import { CategoryBadge, KarmaBadge } from './Badges';

export default function BorrowRequestModal({
  item,
  currentUser,
  onClose,
  onSuccess,
  onError,
}) {
  const [startDate, setStartDate] = useState(getTodayISO());
  const [endDate, setEndDate] = useState(addDaysISO(2));
  const [purpose, setPurpose] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [inlineError, setInlineError] = useState('');
  const [thumbFailed, setThumbFailed] = useState(false);

  useEffect(() => {
    if (item) {
      setStartDate(getTodayISO());
      setEndDate(addDaysISO(2));
      setPurpose('');
      setInlineError('');
      setThumbFailed(false);
    }
  }, [item]);

  useEffect(() => {
    if (!item) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [item, submitting, onClose]);

  if (!item) return null;

  const isLowKarma = Number(currentUser?.karma_score ?? 0) < 40;
  const resolvedThumb = resolveImageUrl(item.image_url);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setInlineError('');
    setSubmitting(true);

    try {
      const created = await requestBorrow(item.id, {
        start_date: startDate,
        end_date: endDate,
        purpose: purpose.trim(),
      });
      onSuccess(created, item);
      onClose();
    } catch (err) {
      const msg = extractErrorMessage(err, 'Borrow request could not be submitted');
      setInlineError(msg);
      if (onError) onError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 p-0 sm:p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="borrow-modal-title"
    >
      <div className="animate-modal-in w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 sm:px-6">
          <div>
            <h2 id="borrow-modal-title" className="font-display text-lg font-bold text-slate-900">
              Request to Borrow
            </h2>
            <p className="text-xs text-slate-500">
              Owner approval reserves the item &amp; generates your 4-digit pickup OTP
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-5 py-5 sm:px-6">
          {/* Selected Item Summary */}
          <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5">
            {resolvedThumb && !thumbFailed && (
              <div className="h-14 w-20 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-white">
                <img
                  src={resolvedThumb}
                  alt={item.title}
                  onError={() => setThumbFailed(true)}
                  className="h-full w-full object-cover"
                />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-sm font-bold text-slate-900">{item.title}</h3>
                <CategoryBadge category={item.category} />
              </div>
              {item.owner && (
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                  <span>
                    Owner: <strong className="text-slate-900">{item.owner.name}</strong>
                  </span>
                  <span className="inline-flex items-center gap-1 text-slate-500">
                    <MapPin className="h-3 w-3" />
                    {item.owner.hostel_block}
                  </span>
                  {item.owner.show_karma === false && item.owner.karma_score == null ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                      <EyeOff className="h-3 w-3 text-slate-400" />
                      <span>Karma Private</span>
                    </span>
                  ) : (
                    <KarmaBadge score={item.owner.karma_score} />
                  )}
                </div>
              )}
            </div>
          </div>

          {isLowKarma && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <div>
                <p className="font-bold">Low Karma Warning ({currentUser?.karma_score} Karma)</p>
                <p className="mt-0.5">
                  Borrowing requires 40+ Karma. List an item (+5 Karma) to rebuild your trust
                  score.
                </p>
              </div>
            </div>
          )}

          {inlineError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-semibold text-rose-800"
            >
              {inlineError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600">
                <Calendar className="h-3.5 w-3.5 text-blue-600" />
                Start Date
              </label>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 tabular-nums transition focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
            </div>

            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600">
                <Calendar className="h-3.5 w-3.5 text-blue-600" />
                Return By
              </label>
              <input
                type="date"
                required
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 tabular-nums transition focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Purpose / Notes for Owner
            </label>
            <textarea
              required
              rows={3}
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              placeholder="e.g. Need for tomorrow's Signals & Systems midterm exam"
              className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
            />
          </div>

          <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:items-center sm:justify-end">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-600/25 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? 'Sending Request…' : 'Send Borrow Request'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
