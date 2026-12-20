import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { ApiError, type ApiFieldError } from '../../../api';
import { Field, Icon, Notice } from '../../../components';
import { prepareSave, saveDemand, type SaveAttempt } from '../api';
import type { Demand } from '../types';
import { demandInput, initialForm, skillRow, validateDemandForm, type FormData } from './form';
import { failureMessage } from './errors';
import { SkillCatalogPicker } from './SkillCatalogPicker';
import { DemandReferenceFields, useDemandAcademic, useDemandSchools, useDemandTaxonomy } from './DemandReferenceFields';
import { DemandDraftAssist, type DraftText } from './DemandDraftAssist';
import { draftFields, type DraftField, type DraftScope, type DraftSuggestion } from './draftSuggestion';
import { useMajorNames } from '../referenceNames';
import './demands.css';

export function DemandEditor({ organizationId, existing, onBusy, onUnconfirmed, onClose, onSaved, schoolOrgId = '', termId = '' }: {
  organizationId: string; existing: Demand | null; onBusy: (value: boolean) => void;
  onUnconfirmed: (value: boolean) => void; onClose: () => void; onSaved: (record: Demand) => void; schoolOrgId?: string; termId?: string;
}) {
  const [form, setForm] = useState(() => ({ ...initialForm(existing), ...(!existing && schoolOrgId ? { schoolOrgId, termId } : {}) }));
  const [referenceRevision, setReferenceRevision] = useState(0);
  const [quantityEdited, setQuantityEdited] = useState(false);
  const [assistedText, setAssistedText] = useState<DraftText>({});
  const [skillNames, setSkillNames] = useState<Record<string, string>>({});
  const schools = useDemandSchools(organizationId, referenceRevision, !!existing);
  const selectedSchool = existing || schools.value?.some(school => school.schoolOrgId === form.schoolOrgId) ? form.schoolOrgId : '';
  const canSaveForSchool = !!existing || !!selectedSchool;
  const [busy, setBusy] = useState(false), [retry, setRetry] = useState(false), [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<string[]>([]);
  const [details, setDetails] = useState<ApiFieldError[]>([]);
  const formRef = useRef<HTMLFormElement>(null);
  const fieldError = (name: string) => details.filter(item => item.field === name || item.field.startsWith(name + '.')).map(item => item.message).join(' ');
  const { majors } = useMajorNames({ side: 'enterprise', org: organizationId, schoolOrgId: selectedSchool, termId: form.termId });
  const academic = useDemandAcademic(organizationId, selectedSchool, form.termId, referenceRevision);
  const taxonomy = useDemandTaxonomy(organizationId, referenceRevision);
  const academicVersion = academic.value?.academicCatalogVersion;
  const activeMajors = majors.filter(item => !item.status || item.status === 'ACTIVE');
  const selectedMajorCodes = form.majorCodes.split(/[,;]+/).map(code => code.trim()).filter(Boolean);
  const toggleMajorCode = (code: string) => {
    const next = selectedMajorCodes.includes(code)
      ? selectedMajorCodes.filter(item => item !== code)
      : [...selectedMajorCodes, code];
    set('majorCodes', next.join(', '));
  };
  useEffect(() => {
    if (details.length) formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [details]);
  const attempt = useRef<SaveAttempt | null>(null), submitting = useRef(false), mounted = useRef(true);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const prefix = useId();
  const initial = useRef(JSON.stringify(form));
  const guard = useRef({ dirty: false, blocked: false });
  guard.current = { dirty: JSON.stringify(form) !== initial.current, blocked: busy || retry };
  useEffect(() => {
    const leave = (event: Event) => {
      if (guard.current.blocked) {
        event.preventDefault();
        setError('Đang lưu hoặc chưa xác nhận được kết quả. Hãy hoàn tất lần lưu trước khi rời bản nhập.');
      } else if (guard.current.dirty && !window.confirm('Bạn có thay đổi chưa lưu. Rời bản nhập và bỏ các thay đổi?')) event.preventDefault();
    };
    const unload = (event: BeforeUnloadEvent) => {
      if (guard.current.dirty || guard.current.blocked) { event.preventDefault(); event.returnValue = ''; }
    };
    window.addEventListener('demand-before-leave', leave);
    window.addEventListener('beforeunload', unload);
    return () => { window.removeEventListener('demand-before-leave', leave); window.removeEventListener('beforeunload', unload); };
  }, []);
  useEffect(() => {
    mounted.current = true;
    titleRef.current?.focus({ preventScroll: true });
    titleRef.current?.closest('section')?.scrollIntoView({ block: 'start',
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    return () => { mounted.current = false; };
  }, []);
  const set = <K extends keyof FormData>(key: K, value: FormData[K]) => {
    if (key === 'quantity') setQuantityEdited(true);
    if (key in draftFields) setAssistedText(current => ({ ...current, [key]: undefined }));
    setForm(previous => ({ ...previous, [key]: value }));
    if (details.length) setDetails(current => current.filter(item => item.field !== key && !item.field.endsWith('.' + String(key))));
  };
  const quantityIsDefault = !existing && !quantityEdited;
  const applyDraft = ({ fields, skills }: DraftSuggestion, replace: DraftText, majorCodes: string[], scope?: DraftScope) => {
    setForm(previous => {
      const next = { ...previous, required: [...previous.required], preferred: [...previous.preferred] };
      for (const [key, value] of Object.entries(fields) as [DraftField, string][]) {
        const acceptedReplacement = replace[key] !== undefined && previous[key] === replace[key];
        if (acceptedReplacement || !previous[key].trim() || (key === 'quantity' && quantityIsDefault)) next[key] = value;
      }
      const useScope = scope && !existing && !previous.termId && (!previous.schoolOrgId || previous.schoolOrgId === scope.school.schoolOrgId)
        && schools.value?.some(school => school.schoolOrgId === scope.school.schoolOrgId);
      if (useScope) {
        next.schoolOrgId = scope.school.schoolOrgId;
        if (scope.term) next.termId = scope.term.termId;
      }
      const suggestedVersion = useScope ? scope.academicVersion : academicVersion;
      if ((useScope || majorCodes.length) && suggestedVersion
          && (!previous.academicCatalogVersion || previous.academicCatalogVersion === suggestedVersion)) {
        const validCodes = new Set((useScope ? scope.majors : activeMajors).map(major => major.code));
        next.majorCodes = [...new Set([...selectedMajorCodes, ...majorCodes.filter(code => validCodes.has(code))])].join(', ');
        next.academicCatalogVersion = suggestedVersion;
      }
      for (const skill of skills) {
        if (next.taxonomyVersion && next.taxonomyVersion !== skill.version) continue;
        const otherGroup = skill.group === 'required' ? 'preferred' : 'required';
        if (next[otherGroup].some(row => row.skillCode.trim() === skill.code)) continue;
        const index = next[skill.group].findIndex(row => row.skillCode.trim() === skill.code);
        const entry = skillRow({ skillCode: skill.code, minLevel: skill.minLevel, minYearsPractice: skill.minYearsPractice });
        if (index < 0) next[skill.group].push(entry);
        else {
          const current = next[skill.group][index];
          next[skill.group][index] = { ...current, minLevel: current.minLevel || entry.minLevel,
            minYearsPractice: current.minYearsPractice || entry.minYearsPractice };
        }
        next.taxonomyVersion = skill.version;
      }
      if (!next.taxonomyVersion && taxonomy.value) next.taxonomyVersion = taxonomy.value.taxonomyVersion;
      return next;
    });
    setAssistedText(current => {
      const next = { ...current };
      for (const [key, value] of Object.entries(fields) as [DraftField, string][]) next[key] = value;
      return next;
    });
    if (skills.length) {
      setSkillNames(current => {
        const next = { ...current };
        for (const skill of skills) next[skill.code] = skill.name;
        return next;
      });
    }
    if (fields.quantity) setQuantityEdited(true);
    setDetails(current => current.filter(item => !Object.keys(fields).includes(item.field)));
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting.current || (!retry && !canSaveForSchool)) return;
    setError(''); setFieldErrors([]); setDetails([]);
    if (!retry) {
      const clientErrors = validateDemandForm(form);
      if (clientErrors.length) {
        setDetails(clientErrors);
        setError('Vui lòng kiểm tra các trường được đánh dấu bên trên trước khi lưu bản nháp.');
        return;
      }
    }
    try {
      if (!retry) {
        const next = prepareSave(demandInput(form, existing), existing);
        // A known dependency rejection may be retried unchanged, or corrected with a new key.
        if (!attempt.current || attempt.current.body !== next.body) attempt.current = next;
      }
    }
    catch (failure) { setError(failureMessage(failure)); return; }
    submitting.current = true; setBusy(true); onBusy(true);
    try {
      const record = await saveDemand(organizationId, attempt.current!);
      if (!mounted.current) return;
      attempt.current = null; setRetry(false); onUnconfirmed(false); onSaved(record);
    } catch (failure) {
      if (!mounted.current) return;
      const rejectedDependency = failure instanceof ApiError && failure.status === 503
        && ['FEATURE_DISABLED', 'CONTRACT_PENDING_SIGNOFF', 'CONTRACT_NOT_APPROVED', 'CONTRACT_NOT_SIGNED_OFF', 'CONTRACT_NOT_ACCEPTED', 'DEPENDENCY_UNAVAILABLE'].includes(failure.errorCode || '');
      const uncertain = !(failure instanceof ApiError)
        || (!rejectedDependency && failure.status >= 500) || failure.errorCode === 'REQUEST_IN_PROGRESS';
      if (!uncertain && !rejectedDependency) attempt.current = null;
      setRetry(uncertain); onUnconfirmed(uncertain); setError(failureMessage(failure));
      if (failure instanceof ApiError) {
        setDetails(failure.fieldErrors);
        setFieldErrors(failure.fieldErrors.map(item => `${item.field}: ${item.message}`));
      }
    } finally {
      submitting.current = false;
      if (mounted.current) { setBusy(false); onBusy(false); }
    }
  };
  const locked = busy || retry;
  return <section className="panel cooperation-editor demand-editor" aria-labelledby={prefix + '-title'}>
    <div className="workflow-section-header demand-editor-heading">
      <span className="demand-position-icon" aria-hidden="true"><Icon name="briefcase" size={23} /></span>
      <div>
        <h2 id={prefix + '-title'} tabIndex={-1} ref={titleRef}>{existing ? 'Sửa bản nháp nhu cầu' : 'Tạo bản nháp nhu cầu'}</h2>
        <p className="demand-editor-subtitle">Điền lần lượt phạm vi trường/kỳ, thông tin vị trí, chỉ tiêu – thời gian và tiêu chí tuyển chọn. Các trường có dấu <span className="demand-required-asterisk" aria-hidden="true">*</span> là bắt buộc.</p>
      </div>
      <button type="button" className="secondary demand-editor-close" aria-label="Đóng biểu mẫu nhu cầu" disabled={locked} onClick={onClose}><Icon name="close" size={18} /></button>
    </div>
    <form ref={formRef} onSubmit={event => void submit(event)} aria-busy={busy}>
      <DemandDraftAssist organizationId={organizationId} form={form} quantityIsDefault={quantityIsDefault} assistedText={assistedText}
        majorOptions={activeMajors} academicVersion={academicVersion} selectedMajorCodes={selectedMajorCodes}
        schools={schools.value || []} schoolsLoading={schools.loading} scopeLocked={!!existing} locked={locked} onApply={applyDraft} />
      <div className="bm01-two-col-grid">
        <div className="bm01-col-left">
          <div className="demand-section-box">
            <fieldset disabled={locked} className="cooperation-fields">
              <legend className="demand-sr-legend">Thông tin nhu cầu</legend>
              <div className="demand-section-heading" aria-hidden="true">
                <span className="demand-section-title"><Icon name="briefcase" size={17} /><span>Thông tin nhu cầu</span></span>
              </div>
              <div className="cooperation-form-grid demand-basic-fields">
                <Field error={fieldError('title')} label="Tên nhu cầu" value={form.title} onChange={value => set('title', value)} maxLength={200} />
                <Field error={fieldError('quantity')} label="Số lượng vị trí" value={form.quantity} onChange={value => set('quantity', value)} type="number" min={1} max={5000} step={1} />
                <Field error={fieldError('deadline')} label="Hạn tuyển" value={form.deadline} onChange={value => set('deadline', value)} type="datetime-local" step={1} />
                <Field error={fieldError('location')} label="Địa điểm (không bắt buộc)" value={form.location} onChange={value => set('location', value)} required={false} maxLength={500} />
              </div>
              <div className="demand-textarea-field">
                <div className="demand-textarea-label"><label htmlFor={prefix + '-description'}>Mô tả công việc</label><span aria-hidden="true">{form.description.length.toLocaleString('vi-VN')}/10.000</span></div>
                <textarea className="demand-description-input" aria-invalid={!!fieldError('description')} aria-describedby={prefix + '-description-error'} id={prefix + '-description'} value={form.description} onChange={event => set('description', event.target.value)} required maxLength={10000} rows={5} />
                <p id={prefix + '-description-error'} className="field-error">{fieldError('description')}</p>
              </div>
              <div className="demand-textarea-field">
                <label htmlFor={prefix + '-benefits'}>Quyền lợi (không bắt buộc)</label>
                <textarea className="demand-benefits-input" aria-invalid={!!fieldError('benefits')} aria-describedby={prefix + '-benefits-error'} id={prefix + '-benefits'} value={form.benefits} onChange={event => set('benefits', event.target.value)} maxLength={2000} rows={3} />
                <p id={prefix + '-benefits-error'} className="field-error">{fieldError('benefits')}</p>
              </div>
            </fieldset>
          </div>
        </div>
        <div className="bm01-col-right">
          <div className="demand-section-box demand-reference-box">
            <fieldset disabled={locked} className="cooperation-fields demand-reference-section">
              <legend className="demand-sr-legend">Trường và kỳ thực tập</legend>
              <div className="demand-section-heading" aria-hidden="true">
                <span className="demand-section-title"><Icon name="university" size={17} /><span>Trường và kỳ thực tập</span></span>
              </div>
              <DemandReferenceFields org={organizationId} form={form} existing={!!existing} schoolScope={schoolOrgId} termScope={termId} fieldError={fieldError}
                schools={schools} academic={academic} taxonomy={taxonomy} selectedSchool={selectedSchool} revision={referenceRevision} reload={() => setReferenceRevision(value => value + 1)}
                change={values => setForm(previous => ({ ...previous, ...values }))} />
            </fieldset>
          </div>
          <div className="demand-section-box">
            <fieldset disabled={locked} className="cooperation-fields">
              <legend className="demand-sr-legend">Ngành học và thời gian thực tập</legend>
              <div className="demand-section-heading" aria-hidden="true">
                <span className="demand-section-title"><Icon name="calendar" size={17} /><span>Ngành học và thời gian thực tập</span></span>
              </div>
              {activeMajors.length > 0 ? (
                <div className="demand-major-selector">
                  <div className="demand-major-header">
                    <span className="demand-major-label">Ngành học áp dụng (không bắt buộc)</span>
                    {selectedMajorCodes.length > 0 && (
                      <button type="button" className="secondary demand-major-clear" onClick={() => set('majorCodes', '')}>
                        Bỏ chọn ({selectedMajorCodes.length})
                      </button>
                    )}
                  </div>
                  <div className="demand-major-chips" role="group" aria-label="Ngành học áp dụng">
                    {activeMajors.map(major => {
                      const picked = selectedMajorCodes.includes(major.code);
                      return (
                        <button
                          key={major.code}
                          type="button"
                          className={'demand-major-chip' + (picked ? ' is-selected' : '')}
                          aria-pressed={picked}
                          onClick={() => toggleMajorCode(major.code)}
                        >
                          <Icon name={picked ? 'check' : 'plus'} size={13} />
                          <span>{major.name}</span>
                        </button>
                      );
                    })}
                  </div>
                  <p className="field-hint">Chọn một hoặc nhiều ngành; để trống nếu không giới hạn ngành.</p>
                  {fieldError('required.majorCodes') && <p className="field-error">{fieldError('required.majorCodes')}</p>}
                </div>
              ) : (
                <div className="demand-major-selector">
                  <div className="demand-major-header">
                    <span className="demand-major-label">Ngành học áp dụng (không bắt buộc)</span>
                    {selectedMajorCodes.length > 0 && (
                      <button type="button" className="secondary demand-major-clear" onClick={() => set('majorCodes', '')}>
                        Bỏ chọn ({selectedMajorCodes.length})
                      </button>
                    )}
                  </div>
                  {selectedMajorCodes.length > 0 ? (
                    <div className="demand-major-chips" role="group" aria-label="Ngành học áp dụng">
                      {selectedMajorCodes.map(code => (
                        <button
                          key={code}
                          type="button"
                          className="demand-major-chip is-selected"
                          aria-pressed={true}
                          onClick={() => toggleMajorCode(code)}
                        >
                          <Icon name="check" size={13} />
                          <span>{code}</span>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="demand-major-empty">
                      {!selectedSchool || !form.termId
                        ? 'Chọn Trường nhận nhu cầu và Kỳ thực tập ở khung trên để hiển thị danh sách tên ngành học của trường.'
                        : 'Trường chưa công bố danh mục tên ngành cho kỳ này. Có thể để trống nếu không giới hạn ngành.'}
                    </p>
                  )}
                  {fieldError('required.majorCodes') && <p className="field-error">{fieldError('required.majorCodes')}</p>}
                </div>
              )}
            <div className="cooperation-form-grid">
              <Field error={fieldError('required.dateRange')} label="Ngày bắt đầu thực tập" value={form.startDate} onChange={value => set('startDate', value)} type="date"
                dateRange={{
                  startValue: form.startDate,
                  endValue: form.endDate,
                  activeEndpoint: 'start',
                  startLabel: 'Bắt đầu thực tập',
                  endLabel: 'Kết thúc thực tập',
                  onApplyRange: (startDate, endDate) => {
                    setAssistedText(current => ({ ...current, startDate: undefined, endDate: undefined }));
                    setForm(previous => ({ ...previous, startDate, endDate }));
                  },
                }} />
              <Field error={fieldError('required.dateRange.endDate')} label="Ngày kết thúc thực tập" value={form.endDate} onChange={value => set('endDate', value)} type="date" min={form.startDate || undefined}
                dateRange={{
                  startValue: form.startDate,
                  endValue: form.endDate,
                  activeEndpoint: 'end',
                  startLabel: 'Bắt đầu thực tập',
                  endLabel: 'Kết thúc thực tập',
                  onApplyRange: (startDate, endDate) => {
                    setAssistedText(current => ({ ...current, startDate: undefined, endDate: undefined }));
                    setForm(previous => ({ ...previous, startDate, endDate }));
                  },
                }} />
            </div>
            </fieldset>
          </div>
        </div>
      </div>
      <div className="demand-section-box demand-skills-card">
            <fieldset disabled={locked} className="cooperation-fields">
              <legend className="demand-sr-legend">Kỹ năng tuyển dụng</legend>
              <div className="demand-section-heading" aria-hidden="true">
                <span className="demand-section-title"><Icon name="layers" size={17} /><span>Kỹ năng tuyển dụng</span></span>
                <span className="demand-section-counts">
                  <span className="demand-section-count">Bắt buộc: {form.required.length}</span>
                  <span className="demand-section-count is-preferred">Ưu tiên: {form.preferred.length}</span>
                </span>
              </div>
              <SkillCatalogPicker
                selected={[...form.required, ...form.preferred].map(row => row.skillCode.trim())}
                requiredRows={form.required}
                preferredRows={form.preferred}
                taxonomyVersion={form.taxonomyVersion}
                extraSkillNames={skillNames}
                onVersion={version => set('taxonomyVersion', version)}
                onChangeRequired={rows => set('required', rows)}
                onChangePreferred={rows => set('preferred', rows)}
                onPick={(skill, group, version) =>
                  setForm(previous => {
                    if ([...previous.required, ...previous.preferred].some(row => row.skillCode.trim() === skill.skillCode)) return previous;
                    return {
                      ...previous,
                      taxonomyVersion: version || previous.taxonomyVersion,
                      [group]: [...previous[group], skillRow({ skillCode: skill.skillCode, minLevel: null, minYearsPractice: null })],
                    };
                  })
                }
              />
              {fieldError('required.skills') && <p className="field-error">{fieldError('required.skills')}</p>}
              {fieldError('preferred') && <p className="field-error">{fieldError('preferred')}</p>}
              <p className="demand-criteria-note"><Icon name="info" size={16} /><span>Bấm vào ô tìm kiếm ở mỗi cột để xem toàn bộ danh mục hoặc gõ tên, mã kỹ năng để chọn nhanh. Có thể để trống cấp độ và số năm.</span></p>
            </fieldset>
          </div>
      <Notice message={error} tone="error" />
      {fieldErrors.length > 0 && <ul className="cooperation-field-errors" aria-label="Chi tiết thông tin chưa hợp lệ">{fieldErrors.map((message, index) => <li key={index}>{message}</li>)}</ul>}
      {retry && <Notice message="Chưa xác nhận được kết quả lưu. Thử lưu lại với cùng nội dung để tránh tạo trùng; nội dung tạm khóa trong lúc chờ xác nhận." />}
      <div className="demand-editor-footer"><p><Icon name="info" size={16} />Bản nháp chưa được gửi tới nhà trường.</p><div className="button-row cooperation-actions">
        <button className="t5-btn-teal" disabled={busy || (!retry && !canSaveForSchool)}>{busy ? <><span className="spinner spinner-light" />Đang lưu…</> : retry ? 'Thử lưu lại' : 'Lưu bản nháp'}</button>
        <button className="secondary" type="button" disabled={locked} onClick={onClose}>Đóng bản nhập</button>
      </div></div>
    </form>
  </section>;
}
