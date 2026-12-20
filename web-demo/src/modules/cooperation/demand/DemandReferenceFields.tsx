import { useEffect, useId, useRef, useState } from 'react';
import { api } from '../../../api';
import { Notice } from '../../../components';
import { academicTermLabel } from '../../../ui/academicTerms';
import type { DemandPage } from '../types';
import type { FormData } from './form';
import { failureMessage } from './errors';
import { readSkillCatalog } from './skillCatalog';

export type DemandSchool = { schoolOrgId: string; name: string };
type Term = { termId: string; termCode: string; startDate: string; endDate: string };
type Academic = { schoolOrgId: string; termId: string; academicCatalogVersion: string };
type Choice = { value: string; label: string };
const base = '/enterprise/demand-references';

function termChoices(terms: Term[]): Choice[] {
  const labels = terms.map(academicTermLabel);
  return terms.map((term, index) => ({
    value: term.termId,
    label: labels.indexOf(labels[index]) === labels.lastIndexOf(labels[index])
      ? labels[index] : `${labels[index]} (${term.termCode})`,
  }));
}

async function readPages<T>(org: string, path: string, signal: AbortSignal): Promise<T[]> {
  const read = (page: number) => api<Omit<DemandPage, 'content'> & { content: T[] }>(
    `${base}/${path}${path.includes('?') ? '&' : '?'}page=${page}&size=100`, { signal, headers: { 'X-Organization-Id': org } });
  const first = await read(0), items = [...first.content];
  for (let page = 1; page < first.totalPages; page++) items.push(...(await read(page)).content);
  return items;
}

function useChoices<T>(key: string, revision: number, read: (signal: AbortSignal) => Promise<T>) {
  const request = useRef(read);request.current = read;
  const [state, setState] = useState<{ key: string; value?: T; error?: string }>({ key: '' });
  useEffect(() => {
    if (!key) return;
    const c = new AbortController();setState({ key });
    void request.current(c.signal).then(value => { if (!c.signal.aborted) setState({ key, value }); })
      .catch(error => { if (!c.signal.aborted) setState({ key, error: failureMessage(error) }); });
    return () => c.abort();
  }, [key, revision]);
  const current = key && state.key === key ? state : null;
  return { value: current?.value, error: current?.error, loading: !!key && !current?.value && !current?.error };
}

function ReferenceSelect({ label, value, options, placeholder, disabled, error, change, previousLabel }: {
  label: string; value: string; options: Choice[]; placeholder: string; disabled?: boolean; error: string; change: (value: string) => void; previousLabel?: string;
}) {
  const id = useId();
  const previousText = previousLabel || `${value} (đã chọn trước đó)`;
  return <div className="demand-required-field"><label htmlFor={id}>{label}</label><select id={id} required value={value} disabled={disabled} title={options.find(option => option.value === value)?.label || (value ? previousText : placeholder)}
    aria-invalid={!!error} aria-describedby={error ? id + '-error' : undefined} onChange={e => change(e.target.value)}>
    <option value="">{placeholder}</option>
    {value && !options.some(option => option.value === value) && <option value={value} disabled>{previousText}</option>}
    {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
  </select>{error && <p className="field-error" id={id + '-error'}>{error}</p>}</div>;
}

export function useDemandSchools(org: string, revision: number, existing: boolean) {
  return useChoices(org, revision, signal => readPages<DemandSchool>(org, existing ? 'schools' : 'schools?approvedOnly=true', signal));
}

export function readDemandTerms(org: string, schoolOrgId: string, signal: AbortSignal) {
  return readPages<Term>(org, 'terms?' + new URLSearchParams({ schoolOrgId }), signal);
}

export function readDemandAcademic(org: string, schoolOrgId: string, termId: string, signal: AbortSignal) {
  return api<Academic>(base + '/academic-catalog?' + new URLSearchParams({ schoolOrgId, termId }),
    { signal, headers: { 'X-Organization-Id': org } });
}

export function useDemandAcademic(org: string, schoolOrgId: string, termId: string, revision: number) {
  return useChoices(schoolOrgId && termId ? org + ':' + schoolOrgId + ':' + termId : '', revision,
    signal => readDemandAcademic(org, schoolOrgId, termId, signal));
}

export function useDemandTaxonomy(org: string, revision: number) {
  return useChoices(org, revision, signal => readSkillCatalog('', 0, signal));
}

export function DemandReferenceFields({ org, form, existing, change, fieldError, schools, academic, taxonomy, selectedSchool, revision, reload, schoolScope = '', termScope = '' }: {
  org: string; form: FormData; existing: boolean; change: (values: Partial<FormData>) => void; fieldError: (field: string) => string;
  schools: ReturnType<typeof useDemandSchools>; selectedSchool: string; revision: number; reload: () => void; schoolScope?: string; termScope?: string;
  academic: ReturnType<typeof useDemandAcademic>;
  taxonomy: ReturnType<typeof useDemandTaxonomy>;
}) {
  const schoolUnavailable = !existing && !!form.schoolOrgId && !!schools.value && !selectedSchool;
  const terms = useChoices(selectedSchool ? org + ':' + selectedSchool : '', revision,
    signal => readDemandTerms(org, selectedSchool, signal));
  const errors = [...new Set([schools.error, terms.error, academic.error, taxonomy.error].filter(Boolean))];
  return <div className="cooperation-reference-fields">
    <div className="cooperation-form-grid">
      <ReferenceSelect label="Trường nhận nhu cầu" value={selectedSchool} options={(schools.value || []).map(s => ({ value: s.schoolOrgId, label: s.name }))}
        placeholder={schools.loading ? 'Đang tải trường…' : 'Chọn trường'} disabled={existing || !!schoolScope || schools.loading || !schools.value?.length}
        error={fieldError('schoolOrgId')} change={schoolOrgId => change({ schoolOrgId, termId: '', academicCatalogVersion: '', majorCodes: '' })} />
      <ReferenceSelect label="Kỳ thực tập" value={selectedSchool ? form.termId : ''} options={termChoices(terms.value || [])}
        placeholder={!selectedSchool ? 'Chọn trường trước' : terms.loading ? 'Đang tải kỳ…' : 'Chọn kỳ thực tập'}
        disabled={existing || !!termScope || !selectedSchool || terms.loading || !terms.value?.length} error={fieldError('termId')}
        change={termId => change({ termId, academicCatalogVersion: '', majorCodes: '' })} />
      <ReferenceSelect label="Danh mục ngành của trường" value={form.academicCatalogVersion} previousLabel="Danh mục đã lưu cùng nhu cầu"
        options={academic.value ? [{ value: academic.value.academicCatalogVersion, label: 'Danh mục hiện hành' }] : []}
        placeholder={!form.termId ? 'Chọn kỳ trước' : academic.loading ? 'Đang tải danh mục…' : 'Chọn danh mục ngành'}
        disabled={!academic.value || academic.loading} error={fieldError('academicCatalogVersion')} change={academicCatalogVersion => change({ academicCatalogVersion })} />
      <ReferenceSelect label="Danh mục kỹ năng" value={form.taxonomyVersion} previousLabel="Danh mục đã lưu cùng nhu cầu"
        options={taxonomy.value ? [{ value: taxonomy.value.taxonomyVersion, label: 'Danh mục hiện hành' }] : []}
        placeholder={taxonomy.loading ? 'Đang tải danh mục…' : 'Chọn danh mục kỹ năng'} disabled={!taxonomy.value || taxonomy.loading}
        error={fieldError('taxonomyVersion')} change={taxonomyVersion => change({ taxonomyVersion })} />
    </div>
    {schoolUnavailable && <p role="status">Trường trong phạm vi hiện tại chưa duyệt xác minh doanh nghiệp. Đổi bộ lọc trường hoặc hoàn tất xác minh theo trường.</p>}
    {!existing && !schoolUnavailable && schools.value?.length === 0 && <p role="status">Chưa có trường nào duyệt xác minh doanh nghiệp. Vào Xác minh theo trường để gửi hồ sơ.</p>}
    {form.schoolOrgId && terms.value?.length === 0 && <p role="status">Trường này chưa có kỳ thực tập đang hoạt động.</p>}
    {errors.map(message => <Notice key={message} message={message!} tone="error" />)}
    <button type="button" className="secondary" onClick={reload}>Tải lại trường, kỳ và danh mục</button>
  </div>;
}
