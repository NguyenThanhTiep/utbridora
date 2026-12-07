import { useId } from 'react';
import { academicTermCode, parseAcademicTerm, type Semester } from '../../ui/academicTerms';

type TermKind = Semester | 'CUSTOM' | '';
export type SchoolTermDraft = { kind: TermKind; startYear: string; customCode: string };

export function schoolTermDraft(code = ''): SchoolTermDraft {
  const term = parseAcademicTerm(code);
  return {
    kind: term?.semester || (code ? 'CUSTOM' : ''),
    startYear: term?.startYear || String(new Date().getFullYear()),
    customCode: term ? '' : code,
  };
}

export function schoolTermCode(draft: SchoolTermDraft): string {
  return draft.kind === 'CUSTOM' ? draft.customCode : draft.kind ? academicTermCode(draft.startYear, draft.kind) : '';
}

export function SchoolTermFields({ value, change }: { value: SchoolTermDraft; change: (value: SchoolTermDraft) => void }) {
  const id = useId(), code = schoolTermCode(value);
  return <div className="org-term-fields">
    <div className="org-grid">
      <label>Loại kỳ<select required aria-label="Loại kỳ" value={value.kind} onChange={event => change({ ...value, kind: event.target.value as TermKind })}>
        <option value="">Chọn học kỳ…</option>
        <option value="HK1">Học kỳ 1</option>
        <option value="HK2">Học kỳ 2</option>
        <option value="HE">Học kỳ hè</option>
        <option value="CUSTOM">Kỳ khác (nhập mã riêng)</option>
      </select></label>
      {value.kind !== 'CUSTOM' && <label>Năm bắt đầu năm học<input required aria-label="Năm bắt đầu năm học" type="number" min={1000} max={9998} step={1}
        value={value.startYear} aria-describedby={id + '-year'} onChange={event => change({ ...value, startYear: event.target.value })} />
        <small id={id + '-year'}>{academicTermCode(value.startYear, 'HK1')
          ? `Năm học ${value.startYear}–${Number(value.startYear) + 1}` : 'Nhập năm bắt đầu gồm 4 chữ số.'}</small>
      </label>}
    </div>
    <label>Mã kỳ<input required aria-label="Mã kỳ" pattern={'[A-Z0-9][A-Z0-9._:\\/\\-]{1,63}'} maxLength={64}
      value={code} readOnly={value.kind !== 'CUSTOM'} aria-describedby={id + '-code'}
      placeholder={value.kind === 'CUSTOM' ? 'VD: DOT-THUC-TAP-2027' : 'Tự tạo sau khi chọn học kỳ và năm học'}
      onChange={event => change({ ...value, customCode: event.target.value })} />
      <small id={id + '-code'}>{value.kind === 'CUSTOM'
        ? 'Dùng chữ in hoa không dấu, số hoặc dấu . _ : / -; không có khoảng trắng.'
        : 'Mã được tạo tự động theo học kỳ và năm học.'}</small>
    </label>
  </div>;
}
