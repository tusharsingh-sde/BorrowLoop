import React, { useEffect, useRef, useState } from 'react';
import { ImagePlus, PackagePlus, Sparkles, Trash2, X } from 'lucide-react';
import { createItem, extractErrorMessage, uploadItemImage } from '../api';
import { CATEGORIES, CONDITIONS } from '../utils/format';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function ListItemModal({ isOpen, onClose, onCreated, onError }) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [condition, setCondition] = useState(CONDITIONS[0]);
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [uploadStage, setUploadStage] = useState('');
  const [inlineError, setInlineError] = useState('');
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (!previewUrl) return undefined;
    return () => {
      URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    if (!isOpen) {
      setSelectedFile(null);
      setPreviewUrl(null);
      setIsDragging(false);
      setUploadStage('');
      setInlineError('');
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      return undefined;
    }

    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen, submitting, onClose]);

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
      setInlineError('Please choose a PNG, JPG, or WebP image.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    if (file.size > MAX_IMAGE_BYTES) {
      setInlineError(
        `Image is ${formatFileSize(file.size)}. Please choose an image under 5 MB.`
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
    setSubmitting(true);

    try {
      let imageUrl = null;
      if (selectedFile) {
        setUploadStage('uploading');
        const uploaded = await uploadItemImage(selectedFile);
        imageUrl = uploaded?.image_url ?? null;
      }

      setUploadStage('publishing');
      const created = await createItem({
        title: title.trim(),
        description: description.trim(),
        category,
        condition,
        image_url: imageUrl,
      });

      setTitle('');
      setDescription('');
      setCategory(CATEGORIES[0]);
      setCondition(CONDITIONS[0]);
      clearSelectedImage();
      onCreated(created);
      onClose();
    } catch (err) {
      const msg = extractErrorMessage(err, 'Failed to list item');
      setInlineError(msg);
      if (onError) onError(msg);
    } finally {
      setSubmitting(false);
      setUploadStage('');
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
      aria-labelledby="list-item-title"
    >
      <div className="animate-modal-in w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700">
              <PackagePlus className="h-5 w-5" />
            </div>
            <div>
              <h2 id="list-item-title" className="font-display text-lg font-bold text-slate-900">
                List a Campus Item
              </h2>
              <p className="flex items-center gap-1 text-xs font-semibold text-emerald-700">
                <Sparkles className="h-3.5 w-3.5 shrink-0" />
                <span>Earn +5 Karma on your first 3 listed items</span>
              </p>
            </div>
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
          {inlineError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-800"
            >
              {inlineError}
            </div>
          )}

          {/* Drag-and-Drop / Click-to-Upload Item Photo Zone */}
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Item Photo <span className="font-normal normal-case text-slate-400">(optional)</span>
              </label>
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
              aria-label="Upload item photo"
            />

            {previewUrl && selectedFile ? (
              <div className="flex items-center gap-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 p-3">
                <div className="h-20 w-28 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-white">
                  <img
                    src={previewUrl}
                    alt="Selected item preview"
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
                      className="text-xs font-semibold text-blue-600 transition hover:text-blue-700 disabled:opacity-50"
                    >
                      Replace
                    </button>
                    <span className="text-slate-300">&middot;</span>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={clearSelectedImage}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 transition hover:text-rose-700 disabled:opacity-50"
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
                  Drag &amp; drop a photo here, or <span className="text-blue-600">browse</span>
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  PNG, JPG, or WebP up to 5 MB &middot; Category photo used if omitted
                </p>
              </button>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Item Title
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Casio fx-991EX Scientific Calculator"
              className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 transition focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Condition
              </label>
              <select
                value={condition}
                onChange={(e) => setCondition(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 transition focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              >
                {CONDITIONS.map((cond) => (
                  <option key={cond} value={cond}>
                    {cond}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Description
            </label>
            <textarea
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Include pickup details, accessories included, or care notes..."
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
              className="min-h-[44px] rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-600/25 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting
                ? uploadStage === 'uploading'
                  ? 'Optimizing to WebP…'
                  : 'Publishing…'
                : 'Publish Item'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
