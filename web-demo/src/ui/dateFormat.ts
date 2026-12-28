const DATE_PREFIX_RE = /^(\d{4})-(\d{2})-(\d{2})(?:$|[T\s])/;
const DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DATETIME_LOCAL_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/;
const MONTH_ONLY_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;
const HAS_TZ_RE = /(?:Z|[+-]\d{2}:?\d{2})$/i;

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

/** Display a timestamp in local time, with the same day-first order as date fields. */
export function formatDateTimeDMY(value: string | number, timeZone?: string): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '—';
  if(timeZone){
    const parts=new Intl.DateTimeFormat('vi-VN',{timeZone,day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(date);
    const get=(type:Intl.DateTimeFormatPartTypes)=>parts.find(p=>p.type===type)?.value||'';
    return `${get('day')}/${get('month')}/${get('year')} · ${get('hour')}:${get('minute')}:${get('second')}`;
  }
  return `${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}/${date.getFullYear()} · ${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`;
}

/**
 * Formats an ISO date (`YYYY-MM-DD`) or timestamp to day-first `DD/MM/YYYY`.
 * Pure date strings avoid timezone conversion so dates never shift by UTC offset.
 */
export function formatDateDMY(value: string | null | undefined, fallback = '—'): string {
  const trimmed = value?.trim();
  if (!trimmed) return fallback;

  if (!HAS_TZ_RE.test(trimmed)) {
    const match = DATE_PREFIX_RE.exec(trimmed);
    if (match) return `${match[3]}/${match[2]}/${match[1]}`;
  }

  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    return `${pad2(parsed.getDate())}/${pad2(parsed.getMonth() + 1)}/${parsed.getFullYear()}`;
  }

  const fallbackMatch = DATE_PREFIX_RE.exec(trimmed);
  return fallbackMatch ? `${fallbackMatch[3]}/${fallbackMatch[2]}/${fallbackMatch[1]}` : trimmed;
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
    return match ? `${match[3]}/${match[2]}/${match[1]}` : '';
  }

  const match = DATETIME_LOCAL_RE.exec(trimmed);
  if (!match) return '';
  const base = `${match[3]}/${match[2]}/${match[1]} · ${match[4]}:${match[5]}`;
  return match[6] ? `${base}:${match[6]}` : base;
}
