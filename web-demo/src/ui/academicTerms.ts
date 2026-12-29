import { formatDateDMY } from './dateFormat';

export type Semester = 'HK1' | 'HK2' | 'HE';

const semesterNames: Record<Semester, string> = {
  HK1: 'Học kỳ 1',
  HK2: 'Học kỳ 2',
  HE: 'Học kỳ hè',
};

export function academicTermCode(startYear: string, semester: Semester): string {
  if (!/^[1-9]\d{3}$/.test(startYear) || Number(startYear) >= 9999) return '';
  return `${startYear}-${Number(startYear) + 1}-${semester}`;
}

export function parseAcademicTerm(code: string): { startYear: string; semester: Semester } | null {
  const match = /^([1-9]\d{3})-([1-9]\d{3})-(HK1|HK2|HE)$/.exec(code);
  if (!match || Number(match[2]) !== Number(match[1]) + 1) return null;
  return { startYear: match[1], semester: match[3] as Semester };
}

export function academicTermName(code: string): string | null {
  const term = parseAcademicTerm(code);
  return term ? `${semesterNames[term.semester]} · Năm học ${term.startYear}–${Number(term.startYear) + 1}` : null;
}

export type AcademicTermReference = { termCode: string; startDate?: string; endDate?: string };

function isCalendarDate(value: string | null | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** Display real term dates without inferring a semester from a demo identifier. */
export function academicTermDisplay(term: AcademicTermReference): { name: string; period: string } {
  const demo = /^(?:utb-synth-|demo(?:[-_\s]|$))/i.test(term.termCode);
  const start = term.startDate;
  const end = term.endDate;
  const valid = isCalendarDate(start) && isCalendarDate(end) && start <= end;
  const years = valid ? (start.slice(0, 4) === end.slice(0, 4) ? start.slice(0, 4) : `${start.slice(0, 4)}–${end.slice(0, 4)}`) : '';
  return {
    name: academicTermName(term.termCode) || (demo ? `Kỳ thực tập${years ? ' ' + years : ' (dữ liệu mẫu)'}` : term.termCode),
    period: valid ? `${formatDateDMY(start)} – ${formatDateDMY(end)}` : '',
  };
}

export function academicTermLabel(term: AcademicTermReference): string {
  const { name, period } = academicTermDisplay(term);
  return period ? `${name} · ${period}` : name;
}

export function academicTermScopeLabel(termCode: string): string {
  const years = /^utb-synth-.*-(\d{4})-(\d{4})$/i.exec(termCode);
  if (years && Number(years[2]) === Number(years[1]) + 1) return `Kỳ thực tập ${years[1]}–${years[2]}`;
  const { name } = academicTermDisplay({ termCode });
  return name === termCode ? 'Kỳ thực tập' : name;
}
