import { useId } from 'react';
import { academicTermCode, parseAcademicTerm, type Semester } from '../../ui/academicTerms';

type TermKind = Semester | 'CUSTOM' | '';
export type SchoolTermDraft = { kind: TermKind; startYear: string; customCode: string };

const TERM_CODE_REGEX = /^[A-Z0-9][A-Z0-9._:/-]{1,63}$/;

export function normalizeCustomTermCode(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[đĐ]/g, 'D')
    .toUpperCase()
    .replace(/\s+/g, '-')
    .replace(/[^A-Z0-9._:/-]/g, '')
    .replace(/-{2,}/g, '-')
    .replace(/^[^A-Z0-9]+/, '')
    .replace(/-+$/, '')
    .slice(0, 64);
}

export function schoolTermDraft(code = ''): SchoolTermDraft {
  const term = parseAcademicTerm(code);
  return {
    kind: term?.semester || (code ? 'CUSTOM' : ''),
    startYear: term?.startYear || String(new Date().getFullYear()),
    customCode: term ? '' : code,
  };
}

export function schoolTermCode(draft: SchoolTermDraft): string {
  return draft.kind === 'CUSTOM'
    ? normalizeCustomTermCode(draft.customCode)
    : draft.kind
    ? academicTermCode(draft.startYear, draft.kind)
    : '';
}

export function SchoolTermFields({ value, change }: { value: SchoolTermDraft; change: (value: SchoolTermDraft) => void }) {
  const id = useId(), code = schoolTermCode(value);
  const custom = value.kind === 'CUSTOM';
  const validCustom = !custom || TERM_CODE_REGEX.test(code);
  return <div className="org-term-fields">
    <div className="org-grid">
      <label>Loại kỳ<select required aria-label="Loại kỳ" value={value.kind} onChange={event => change({ ...value, kind: event.target.value as TermKind })}>
        <option value="">Chọn học kỳ…</option>
        <option value="HK1">Học kỳ 1</option>
        <option value="HK2">Học kỳ 2</option>
        <option value="HE">Học kỳ hè</option>
        <option value="CUSTOM">Kỳ khác (nhập mã riêng)</option>
      </select></label>
      {!custom && <label>Năm bắt đầu năm học<input required aria-label="Năm bắt đầu năm học" type="number" min={1000} max={9998} step={1}
        value={value.startYear} aria-describedby={id + '-year'} onChange={event => change({ ...value, startYear: event.target.value })} />
        <small id={id + '-year'}>{academicTermCode(value.startYear, 'HK1')
          ? `Năm học ${value.startYear}–${Number(value.startYear) + 1}` : 'Nhập năm bắt đầu gồm 4 chữ số.'}</small>
      </label>}
    </div>
    <label>Mã kỳ<input required aria-label="Mã kỳ"
      pattern={custom ? undefined : '[A-Z0-9][A-Z0-9._:\\/\\-]{1,63}'} maxLength={custom ? 100 : 64}
      value={custom ? value.customCode : code} readOnly={!custom} aria-describedby={id + '-code'}
      placeholder={custom ? 'VD: Đợt thực tập hè 2027 hoặc DOT-THUC-TAP-2027' : 'Tự tạo sau khi chọn học kỳ và năm học'}
      onInvalid={event => {
        if (custom && !validCustom) event.currentTarget.setCustomValidity('Mã kỳ cần ít nhất 2 ký tự chữ cái hoặc số.');
      }}
      onChange={event => {
        const nextRaw = event.target.value;
        const nextNormalized = normalizeCustomTermCode(nextRaw);
        event.currentTarget.setCustomValidity(
          custom && nextRaw.trim() && !TERM_CODE_REGEX.test(nextNormalized)
            ? 'Mã kỳ cần ít nhất 2 ký tự chữ cái hoặc số.'
            : '',
        );
        change({ ...value, customCode: nextRaw });
      }}
      onBlur={event => {
        if (custom && value.customCode.trim()) {
          const normalized = normalizeCustomTermCode(value.customCode);
          event.currentTarget.setCustomValidity(
            TERM_CODE_REGEX.test(normalized) ? '' : 'Mã kỳ cần ít nhất 2 ký tự chữ cái hoặc số.',
          );
          if (normalized && normalized !== value.customCode) change({ ...value, customCode: normalized });
        }
      }} />
      <small id={id + '-code'}>{custom
        ? (code
          ? (validCustom
            ? <>Mã kỳ chuẩn sẽ lưu: <strong>{code}</strong></>
            : 'Mã kỳ cần ít nhất 2 ký tự chữ cái hoặc số.')
          : 'Bạn có thể gõ tiếng Việt có dấu hoặc khoảng trắng, hệ thống sẽ tự chuyển sang mã chuẩn không dấu.')
        : 'Mã được tạo tự động theo học kỳ và năm học.'}</small>
    </label>
  </div>;
}
