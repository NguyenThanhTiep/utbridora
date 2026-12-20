import { useEffect, useId, useRef, useState } from 'react';
import { ApiError } from '../../../api';
import { Icon } from '../../../components';
import type { MajorOption } from '../referenceNames';
import type { DemandSchool } from './DemandReferenceFields';
import { draftFields, matchDraftMajor, mergeAiDemandDraft, previewDemandWithAi, suggestDemandDraft, suggestDraftScope, type DraftField, type DraftScope, type DraftSuggestion } from './draftSuggestion';
import type { FormData } from './form';

export type DraftText = Partial<Record<DraftField, string>>;

export function DemandDraftAssist({ organizationId, form, quantityIsDefault, assistedText, majorOptions, academicVersion, selectedMajorCodes,
  schools, schoolsLoading, scopeLocked, locked, onApply }: {
  organizationId: string;
  form: FormData;
  quantityIsDefault: boolean;
  assistedText: DraftText;
  majorOptions: MajorOption[];
  academicVersion: string | undefined;
  selectedMajorCodes: string[];
  schools: DemandSchool[];
  schoolsLoading: boolean;
  scopeLocked: boolean;
  locked: boolean;
  onApply: (suggestion: DraftSuggestion, replace: DraftText, majorCodes: string[], scope?: DraftScope) => void;
}) {
  const id = useId();
  const request = useRef<AbortController | null>(null);
  const [open, setOpen] = useState(false);
  const [source, setSource] = useState('');
  const [pending, setPending] = useState(false);
  const [suggestion, setSuggestion] = useState<DraftSuggestion>();
  const [scope, setScope] = useState<DraftScope>();
  const [excluded, setExcluded] = useState<string[]>([]);
  const [replacements, setReplacements] = useState<DraftField[]>([]);
  const [applied, setApplied] = useState(false);
  const [error, setError] = useState('');
  const [aiUsed, setAiUsed] = useState(false);
  const [aiRequested, setAiRequested] = useState(false);
  useEffect(() => () => request.current?.abort(), []);

  const fields = (Object.keys(draftFields) as DraftField[]).flatMap(key => {
    const value = suggestion?.fields[key];
    if (!value || value === form[key]) return [];
    const allowReplace = !aiRequested || aiUsed;
    const previous = allowReplace && assistedText[key] !== undefined && assistedText[key] === form[key] ? form[key] : '';
    return previous || !form[key].trim() || (key === 'quantity' && quantityIsDefault) ? [{ key, value, previous }] : [];
  });
  const codes = new Set<string>();
  const version = form.taxonomyVersion || suggestion?.skills[0]?.version;
  const skills = (suggestion?.skills || []).flatMap(skill => {
    if (!skill.code || codes.has(skill.code) || skill.version !== version) return [];
    codes.add(skill.code);
    const existing = form[skill.group].find(row => row.skillCode.trim() === skill.code);
    if (!existing) {
      const otherGroup = skill.group === 'required' ? 'preferred' : 'required';
      return form[otherGroup].some(row => row.skillCode.trim() === skill.code) ? [] : [skill];
    }
    const minLevel = existing.minLevel ? null : skill.minLevel;
    const minYearsPractice = existing.minYearsPractice ? null : skill.minYearsPractice;
    return minLevel === null && minYearsPractice === null ? [] : [{ ...skill, minLevel, minYearsPractice }];
  });
  const scopeChoice = scope && !scopeLocked && !form.termId && (!form.schoolOrgId || scope.school.schoolOrgId === form.schoolOrgId)
    && (!form.schoolOrgId || scope.term) ? scope : undefined;
  const chosenScope = excluded.includes('scope') ? undefined : scopeChoice;
  const effectiveVersion = chosenScope?.academicVersion ?? academicVersion;
  const majorNames = suggestion?.majorNames || [];
  const compatibleCatalog = effectiveVersion && (!form.academicCatalogVersion || form.academicCatalogVersion === effectiveVersion);
  const majorMatches = majorNames.map(name => ({ name, match: matchDraftMajor(name, chosenScope?.majors ?? majorOptions) }));
  const majors = compatibleCatalog ? [...new Map(majorMatches.flatMap(({ match }) => match && !selectedMajorCodes.includes(match.code)
    ? [[match.code, match] as const] : [])).values()] : [];
  const conflicts = suggestion?.skills.some(skill => skill.version !== version);
  const replacementFields = fields.filter(field => !!field.previous);
  const allReplacementsChosen = replacementFields.length > 0 && replacementFields.every(field => replacements.includes(field.key));
  const chosenFields = fields.filter(field => field.previous ? replacements.includes(field.key) : !excluded.includes(field.key));
  const chosenSkills = skills.filter(skill => !excluded.includes(`skill:${skill.code}`));
  const chosenMajors = majors.filter(major => !excluded.includes(`major:${major.code}`));
  const canApply = !!scopeChoice || fields.length > 0 || skills.length > 0 || majors.length > 0;
  const missingDates = (['deadline', 'startDate', 'endDate'] as const).filter(key =>
    !form[key] && !chosenFields.some(field => field.key === key));

  function toggle(key: string) {
    setExcluded(values => values.includes(key) ? values.filter(value => value !== key) : [...values, key]);
  }

  async function preview(useAi: boolean) {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setPending(true); setSuggestion(undefined); setScope(undefined); setExcluded([]); setReplacements([]); setApplied(false); setError('');
    setAiRequested(useAi);
    try {
      const signal = controller.signal;
      const aiPreview = useAi ? previewDemandWithAi(organizationId, source, signal).catch(error => {
        if (signal.aborted || (error instanceof ApiError && error.status < 500 && error.status !== 429)) throw error;
        return undefined;
      }) : Promise.resolve(undefined);
      const [draft, ai] = await Promise.all([suggestDemandDraft(source, signal), aiPreview]);
      const merged = await mergeAiDemandDraft(draft, ai, signal);
      const nextScope = scopeLocked ? undefined : await suggestDraftScope(organizationId, source, merged.fields, form, schools, signal);
      if (signal.aborted) return;
      setScope(nextScope);
      setAiUsed(!!ai);
      setSuggestion(merged);
    } catch (failure) {
      if (!controller.signal.aborted) {
        setError(failure instanceof ApiError && [401, 403].includes(failure.status)
          ? 'Bạn chưa có quyền soạn nhu cầu trong doanh nghiệp này.'
          : 'Chưa đọc được nội dung. Hãy kiểm tra mô tả và thử lại.');
      }
    } finally {
      if (!controller.signal.aborted) setPending(false);
    }
  }

  return <section className="demand-draft-assist" aria-label="Soạn nháp nhu cầu">
    <button type="button" className="secondary" aria-expanded={open} aria-controls={id} disabled={locked} onClick={() => setOpen(!open)}>
      <Icon name="edit" size={16} /> Soạn nháp nhanh
    </button>
    <div id={id} hidden={!open}>
      <div className="demand-draft-assist-body">
        <label htmlFor={id + '-input'}>Bạn cần tuyển vị trí nào?</label>
        <textarea id={id + '-input'} rows={4} maxLength={1500} value={source} disabled={locked} onChange={event => {
          request.current?.abort(); setSource(event.target.value); setSuggestion(undefined); setPending(false); setApplied(false); setError('');
        }} placeholder="Tuyển 3 thực tập sinh kiểm thử phần mềm tại Cần Thơ, biết SQL và ưu tiên Postman." />
        <p>Viết liền hoặc xuống dòng. Có thể ghi trường, kỳ, ngành, kỹ năng bắt buộc và ưu tiên, cấp độ, số năm và thời hạn.</p>
        <div className="demand-draft-actions">
          <button type="button" disabled={locked || pending || schoolsLoading || !source.trim()} onClick={() => void preview(false)}>Xem trước nội bộ</button>
          <button type="button" className="secondary" disabled={locked || pending || schoolsLoading || !source.trim()} onClick={() => void preview(true)}>Xem trước bằng AI</button>
        </div>
        <p>Chế độ nội bộ không gửi mô tả ra ngoài. Chọn Xem trước bằng AI để phân tích văn nói tự do, tách đầy đủ trường và biên tập lại mô tả công việc.</p>
        {pending && <p role="status">Đang chuẩn bị đề xuất…</p>}
        {error && <p role="alert">{error}</p>}
        {suggestion && <div className="demand-draft-preview">
          <p role="status">{aiUsed ? 'Đề xuất có hỗ trợ AI. Hãy kiểm tra nội dung trước khi điền.'
            : aiRequested ? 'AI chưa trả về đề xuất. Đang hiển thị kết quả nội bộ.' : 'Đề xuất nội bộ từ nội dung bạn nhập.'}</p>
          {canApply ? <fieldset disabled={locked}>
            <legend>Thông tin sẽ điền</legend>
            {scopeChoice && <label>
              <input type="checkbox" checked={!!chosenScope} onChange={() => toggle('scope')} />
              <span><strong>{scopeChoice.term ? 'Trường và kỳ thực tập' : 'Trường nhận nhu cầu'}</strong>
                <span>{scopeChoice.school.name}{scopeChoice.term && ` · ${scopeChoice.term.label}`}</span>
              </span>
            </label>}
            {fields.map(({ key, value, previous }) => <label key={key}>
              <input type="checkbox" checked={previous ? replacements.includes(key) : !excluded.includes(key)} onChange={() => {
                if (previous) setReplacements(keys => keys.includes(key) ? keys.filter(item => item !== key) : [...keys, key]);
                else toggle(key);
              }} />
              <span>
                <strong>{previous ? `Thay ${draftFields[key].toLocaleLowerCase('vi')}` : draftFields[key]}</strong>
                {previous && <span>Đang dùng: {previous}</span>}
                <span>{value}</span>
              </span>
            </label>)}
            {skills.map(skill => <label key={skill.code}><input type="checkbox" checked={!excluded.includes(`skill:${skill.code}`)} onChange={() => toggle(`skill:${skill.code}`)} />
              <span><strong>Kỹ năng {skill.group === 'required' ? 'bắt buộc' : 'ưu tiên'}</strong><span>
                {skill.name}{skill.minLevel !== null && ` · Cấp độ ${skill.minLevel}/5`}
                {skill.minYearsPractice !== null && ` · ${skill.minYearsPractice.toLocaleString('vi-VN')} năm tối thiểu`}
              </span></span>
            </label>)}
            {majors.map(major => <label key={`major:${major.code}`}>
              <input type="checkbox" checked={!excluded.includes(`major:${major.code}`)} onChange={() => toggle(`major:${major.code}`)} />
              <span><strong>Ngành học áp dụng</strong><span>{major.name}</span></span>
            </label>)}
          </fieldset> : <p>Chưa có nội dung mới để điền. Bạn có thể bổ sung mô tả rồi thử lại.</p>}
          {missingDates.length > 0 && <p>Bạn cần bổ sung {missingDates.map(key => draftFields[key].toLocaleLowerCase('vi')).join(', ')}.</p>}
          {!form.termId && !chosenScope?.term && <p>Chọn kỳ thực tập phù hợp để hoàn tất phạm vi.</p>}
          {suggestion.unresolved.length > 0 && <p>Kỹ năng cần chọn trong danh mục: {suggestion.unresolved.join(', ')}.</p>}
          {conflicts && <p>Một số kỹ năng thuộc phiên bản danh mục khác. Hãy kiểm tra trong mục Kỹ năng tuyển dụng.</p>}
          {majorNames.length > 0 && !compatibleCatalog && <p>Chọn trường, kỳ thực tập và danh mục hiện hành để đối chiếu ngành học.</p>}
          {compatibleCatalog && majorMatches.some(item => !item.match) && <p>Ngành cần kiểm tra trong danh mục: {majorMatches.filter(item => !item.match).map(item => item.name).join(', ')}.</p>}
          {canApply && <div className="demand-draft-actions">
            <button type="button" disabled={locked || !(chosenScope || chosenFields.length || chosenSkills.length || chosenMajors.length)} onClick={() => {
              onApply({ ...suggestion, fields: Object.fromEntries(chosenFields.map(({ key, value }) => [key, value])), skills: chosenSkills },
                Object.fromEntries(chosenFields.filter(field => field.previous).map(({ key, previous }) => [key, previous])),
                chosenMajors.map(major => major.code), chosenScope);
              setSuggestion(undefined); setApplied(true);
            }}>Điền vào bản nháp</button>
            {replacementFields.length >= 2 && <button type="button" className="secondary" disabled={locked} onClick={() => {
              setReplacements(allReplacementsChosen ? [] : replacementFields.map(field => field.key));
            }}>{allReplacementsChosen ? 'Bỏ chọn thay tất cả' : `Chọn thay tất cả (${replacementFields.length})`}</button>}
          </div>}
        </div>}
        {applied && <p role="status">Đã điền vào biểu mẫu. Hãy kiểm tra trước khi lưu bản nháp.</p>}
      </div>
    </div>
  </section>;
}
