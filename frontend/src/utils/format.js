export const CATEGORIES = ['Books', 'Calculators', 'Sports', 'Tools', 'Electronics'];

export const CONDITIONS = ['Like New', 'Good', 'Fair'];

export const ITEM_STATUSES = ['AVAILABLE', 'RESERVED', 'BORROWED', 'MAINTENANCE'];

export const KARMA_RESTRICTED_THRESHOLD = 40;

/**
 * Returns local calendar date in YYYY-MM-DD format.
 */
export function getTodayISO() {
  const now = new Date();
  return toLocalISODate(now);
}

/**
 * Returns local calendar date offset by `days` in YYYY-MM-DD format.
 */
export function addDaysISO(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return toLocalISODate(d);
}

function toLocalISODate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Checks whether an ACTIVE borrow request has passed its end_date (today > end_date).
 */
export function isOverdue(endDateStr) {
  if (!endDateStr) return false;
  return getTodayISO() > String(endDateStr).slice(0, 10);
}

/**
 * Computes a due-date urgency badge for ACTIVE borrow requests.
 * Returns null if status is not ACTIVE or endDate is invalid.
 */
export function getDueBadge(endDate, status) {
  if (String(status || '').toUpperCase() !== 'ACTIVE' || !endDate) {
    return null;
  }

  let endLocalMidnight = null;
  if (endDate instanceof Date) {
    if (Number.isNaN(endDate.getTime())) return null;
    endLocalMidnight = new Date(
      endDate.getFullYear(),
      endDate.getMonth(),
      endDate.getDate()
    );
  } else {
    const raw = String(endDate).trim();
    const isoMatch = /^(\d{4})-(\d{2})-(\d{2})(?:[T\s].*)?$/.exec(raw);
    if (isoMatch) {
      const y = Number(isoMatch[1]);
      const m = Number(isoMatch[2]);
      const d = Number(isoMatch[3]);
      const candidate = new Date(y, m - 1, d);
      if (
        Number.isNaN(candidate.getTime()) ||
        candidate.getFullYear() !== y ||
        candidate.getMonth() !== m - 1 ||
        candidate.getDate() !== d
      ) {
        return null;
      }
      endLocalMidnight = candidate;
    } else {
      const parsed = new Date(raw);
      if (Number.isNaN(parsed.getTime())) return null;
      endLocalMidnight = new Date(
        parsed.getFullYear(),
        parsed.getMonth(),
        parsed.getDate()
      );
    }
  }

  const now = new Date();
  const todayLocalMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  );

  const diffDays = Math.round(
    (endLocalMidnight.getTime() - todayLocalMidnight.getTime()) / 86400000
  );

  if (diffDays < 0) {
    return { label: `Overdue by ${Math.abs(diffDays)}d`, tone: 'rose' };
  }
  if (diffDays === 0) {
    return { label: 'Due today', tone: 'amber' };
  }
  return { label: `Due in ${diffDays}d`, tone: 'zinc' };
}

/**
 * Formats YYYY-MM-DD cleanly for display (e.g., "Dec 18, 2026").
 */
export function formatDate(dateStr) {
  if (!dateStr) return '—';
  const clean = String(dateStr).slice(0, 10);
  const [y, m, d] = clean.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  const dateObj = new Date(y, m - 1, d);
  return dateObj.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

/**
 * Formats an ISO timestamp for logs and ledger entries.
 */
export function formatDateTime(isoStr) {
  if (!isoStr) return '—';
  let normalized = isoStr;
  if (typeof isoStr === 'string') {
    const trimmed = isoStr.trim();
    if (
      /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(trimmed) &&
      !/(?:Z|[+-]\d{2}:?\d{2})$/i.test(trimmed)
    ) {
      normalized = `${trimmed.replace(' ', 'T')}Z`;
    } else {
      normalized = trimmed;
    }
  }
  const dateObj = new Date(normalized);
  if (Number.isNaN(dateObj.getTime())) return String(isoStr);
  return dateObj.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

/**
 * Determines visual tier for Karma score.
 */
export function getKarmaTier(score) {
  const numericScore = Number(score ?? 0);
  if (numericScore >= 100) {
    return {
      tier: 'high',
      label: 'Trusted',
      isRestricted: false,
    };
  }
  if (numericScore >= KARMA_RESTRICTED_THRESHOLD) {
    return {
      tier: 'medium',
      label: 'Standard',
      isRestricted: false,
    };
  }
  return {
    tier: 'low',
    label: 'Restricted: <40 Karma',
    isRestricted: true,
  };
}
