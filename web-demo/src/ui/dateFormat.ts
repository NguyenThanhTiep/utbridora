const DATE_PREFIX_RE = /^(\d{4})-(\d{2})-(\d{2})(?:$|[T\s])/;
const DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DATETIME_LOCAL_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;
const MONTH_ONLY_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;
const HAS_TZ_RE = /(?:Z|[+-]\d{2}:?\d{2})$/i;

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function isValidCalendarDate(year: string, month: string, day: string): boolean {
  const y = Number(year);
  const m = Number(month);
  const d = Number(day);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const probe = new Date(Date.UTC(y, m - 1, d));
  return probe.getUTCFullYear() === y && probe.getUTCMonth() === m - 1 && probe.getUTCDate() === d;
}

function isValidTimeParts(hour: string, minute: string, second?: string): boolean {
  const h = Number(hour);
  const min = Number(minute);
  const s = second === undefined ? 0 : Number(second);
  return h >= 0 && h <= 23 && min >= 0 && min <= 59 && s >= 0 && s <= 59;
}

/** Display a timestamp in local time, with the same day-first order as date fields. */
export function formatDateTimeDMY(value: string | number): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '—';
  return `${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}/${date.getFullYear()} · ${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`;
}

/**
 * Formats an ISO date (`YYYY-MM-DD`) or timestamp to day-first `DD/MM/YYYY`.
 * Pure date strings avoid timezone conversion so dates never shift by UTC offset.
 */
export function formatDateDMY(value: string | null | undefined, fallback = '—'): string {
  const trimmed = value?.trim();
  if (!trimmed) return fallback;

  const prefix = DATE_PREFIX_RE.exec(trimmed);
  if (prefix) {
    if (!isValidCalendarDate(prefix[1], prefix[2], prefix[3])) return fallback;
    if (!HAS_TZ_RE.test(trimmed)) return `${prefix[3]}/${prefix[2]}/${prefix[1]}`;
  }

  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    return `${pad2(parsed.getDate())}/${pad2(parsed.getMonth() + 1)}/${parsed.getFullYear()}`;
  }

  return prefix ? `${prefix[3]}/${prefix[2]}/${prefix[1]}` : trimmed;
}

/**
 * Formats native date/datetime values into day-first labels and `YYYY-MM` into
 * a Vietnamese month label without changing the value sent to the API.
 */
export function formatDateInputDMY(value: string, type: 'date' | 'datetime-local' | 'month'): string {
  const trimmed = value.trim();
  if (!trimmed) return '';

  if (type === 'month') {
    const match = MONTH_ONLY_RE.exec(trimmed);
    return match ? `Tháng ${Number(match[2])}/${match[1]}` : '';
  }

  if (type === 'date') {
    const match = DATE_ONLY_RE.exec(trimmed) ?? DATE_PREFIX_RE.exec(trimmed);
    return match && isValidCalendarDate(match[1], match[2], match[3]) ? `${match[3]}/${match[2]}/${match[1]}` : '';
  }

  const match = DATETIME_LOCAL_RE.exec(trimmed);
  if (!match || !isValidCalendarDate(match[1], match[2], match[3]) || !isValidTimeParts(match[4], match[5], match[6])) return '';
  const base = `${match[3]}/${match[2]}/${match[1]} · ${match[4]}:${match[5]}`;
  return match[6] ? `${base}:${match[6]}` : base;
}
