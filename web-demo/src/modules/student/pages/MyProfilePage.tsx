import { canLeaveDemand } from '../../cooperation/navigation';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { ApiError, type Grant, type Me } from '../../../api';
import { EmptyState, Field, Icon, LoadingState, Notice, useAction } from '../../../components';
import { askConfirm } from '../../../confirm';
import { academicTermLabel } from '../../../ui/academicTerms';
import { getMyProfile, getMyAcademicIdentity, listMajors, listTerms, newIdempotencyKey, saveMyProfile, toProfileInput, type AcademicCatalogItem, type AcademicIdentity } from '../api';
import { AvailabilityEditor } from '../components/AvailabilityEditor';
import { SkillsEditor } from '../components/SkillsEditor';
import { CompletenessChecklist, CompletenessRing, StudentIcon, StudentToast } from '../components/StudentUI';
import type { DateRange, ProfileInput, SelfProfileView, TermReference } from '../types';
import '../styles.css';

// S02 dùng ngành từ BC12; kỹ năng/dự án/chứng chỉ/CV thuộc S03/S04.
type Draft = { phone: string; majorCode: string | null; availabilityDeclared: boolean; availablePeriods: DateRange[] };
type DraftErrors = { phone?: string; periods: Record<number, string> };
type ProfileState = { status: 'loading' } | { status: 'missing' } | { status: 'error'; message: string } | { status: 'ready'; view: SelfProfileView };

const draftOf = (view: SelfProfileView): Draft => ({
  phone: view.profile.phone ?? '', majorCode: view.profile.majorCode, availabilityDeclared: view.profile.availabilityDeclared,
  availablePeriods: view.profile.availablePeriods.map(({ startDate, endDate }) => ({ startDate, endDate }))
});
// PUT thay toàn bộ hồ sơ: các trường S02 không sửa được chép nguyên từ dữ liệu đã tải.
const inputOf = (view: SelfProfileView, draft: Draft): ProfileInput => ({
  ...toProfileInput(view), phone: draft.phone.trim() || null, majorCode: draft.majorCode, availabilityDeclared: draft.availabilityDeclared,
  availablePeriods: draft.availabilityDeclared ? draft.availablePeriods.map(({ startDate, endDate }) => ({ startDate, endDate })) : []
});
function validate(draft: Draft): DraftErrors {
  const errors: DraftErrors = { periods: {} };
  const phoneLength = [...draft.phone.trim()].length;
  if (phoneLength > 0 && (phoneLength < 8 || phoneLength > 20)) errors.phone = 'Số điện thoại cần từ 8 đến 20 ký tự.';
  else if (phoneLength > 0 && !/^\+?[\d\s().-]+$/.test(draft.phone.trim())) errors.phone = 'Số điện thoại chỉ gồm chữ số, dấu cách, dấu chấm, gạch ngang, ngoặc và dấu + ở đầu.';
  if (draft.availabilityDeclared) draft.availablePeriods.forEach((period, index) => {
    if (!period.startDate || !period.endDate) errors.periods[index] = 'Nhập đủ ngày bắt đầu và ngày kết thúc.';
    else if (period.startDate > period.endDate) errors.periods[index] = 'Ngày bắt đầu phải trước hoặc trùng ngày kết thúc.';
  });
  return errors;
}
const hasErrors = (errors: DraftErrors) => Boolean(errors.phone) || Object.keys(errors.periods).length > 0;
// Tạo lần đầu dùng version 0; PUT vẫn kiểm quan hệ student–school–term ở server.
const emptyInput = (termId: string): ProfileInput => ({
  expectedProfileVersion: 0, termId, majorCode: null, skillsDeclared: false, skills: [], customSkills: [],
  availabilityDeclared: false, availablePeriods: [], orientationCodes: [], subjectCodes: [], projects: [], certificates: [],
  cvFileId: null, phone: null
});
// Lỗi server chỉ gắn vào ô khi `field` trùng đúng tên trường ProfileInput; định dạng đường dẫn lồng chưa được contract quy định.
// Không hiển thị nguyên văn message của server: dùng câu cố định theo ô, lỗi khác kèm mã yêu cầu để tra cứu.
const PHONE_FIELDS = ['phone'], AVAILABILITY_FIELDS = ['availabilityDeclared', 'availablePeriods'];
type Rejected = { fields: string[]; requestId: string | null };

export function MyProfilePage({ me, schools, onIdentityTermChange }: { me: Me; schools: Grant[]; onIdentityTermChange?: (termId: string) => void }) {
  const [terms, setTerms] = useState<TermReference[] | null>(null);
  const [termsFailed, setTermsFailed] = useState(false);
  const [termsAttempt, setTermsAttempt] = useState(0);
  const [termId, setTermId] = useState('');
  useEffect(() => { onIdentityTermChange?.(termId); }, [termId, onIdentityTermChange]);
  const [identity,setIdentity]=useState<AcademicIdentity|null>(null),[identityFailed,setIdentityFailed]=useState(false);
  const [majors, setMajors] = useState<AcademicCatalogItem[] | null>(null);
  const [majorsFailed, setMajorsFailed] = useState(false);
  const [profile, setProfile] = useState<ProfileState>({ status: 'loading' });
  const [profileAttempt, setProfileAttempt] = useState(0);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [errors, setErrors] = useState<DraftErrors>({ periods: {} });
  const [conflict, setConflict] = useState(false);
  const [rejected, setRejected] = useState<Rejected | null>(null);
  const save = useAction();
  const create = useAction();
  const pending = useRef<{ body: string; key: string } | null>(null);
  const saving = useRef(false);
  const generation = useRef(0);
  const phoneErrorId = useId();
  const majorInputId = useId();
  const schoolIds = schools.flatMap(school => school.organizationId ? [school.organizationId] : []).join(',');
  const term = terms?.find(item => item.termId === termId) ?? null;
  useEffect(()=>{
    const controller=new AbortController();setIdentity(null);setIdentityFailed(false);
    if(termId)void getMyAcademicIdentity(termId,controller.signal).then(value=>{
      if(controller.signal.aborted)return;
      const selected=terms?.find(t=>t.termId===termId);
      if(value.studentUserId!==me.userId || value.termId!==termId || value.schoolOrgId!==selected?.schoolOrgId || !value.fullName?.trim() || !value.studentCode?.trim()) {setIdentityFailed(true);return;}
      setIdentity(value);
    }).catch(()=>{if(!controller.signal.aborted)setIdentityFailed(true);});
    return()=>controller.abort();
  },[termId,profileAttempt,me.userId,terms]);
  const academicIdentity=identity?.termId===termId && identity.studentUserId===me.userId?identity:null;

  useEffect(() => {
    let active = true;
    setTerms(null); setTermsFailed(false); setTermId('');
    void Promise.all(schoolIds.split(',').filter(Boolean).map(listTerms)).then(pages => {
      if (!active) return;
      const open = [...new Map(pages.flat().filter(term => term.status === 'ACTIVE').map(term => [term.termId, term])).values()];
      setTerms(open); setTermId(open.length === 1 ? open[0].termId : '');
    }, () => { if (active) { setTerms([]); setTermsFailed(true); } });
    return () => { active = false; };
  }, [schoolIds, termsAttempt]);

  useEffect(() => {
    let active = true;
    setMajors(null); setMajorsFailed(false);
    if (termId) void listMajors(termId).then(items => { if (active) setMajors(items); }, () => {
      if (active) { setMajors([]); setMajorsFailed(true); }
    });
    return () => { active = false; };
  }, [termId, profileAttempt]);

  useEffect(() => {
    if (!termId) return;
    const current = ++generation.current;
    setProfile({ status: 'loading' }); setDraft(null); setErrors({ periods: {} }); setRejected(null); setConflict(false);
    save.setMessage(''); create.setMessage(''); pending.current = null;
    getMyProfile(termId).then(view => {
      if (generation.current !== current) return;
      if (view.profile.termId !== termId || view.schoolOrgId !== term?.schoolOrgId) {
        setProfile({ status: 'error', message: 'Hồ sơ trả về không khớp với học kỳ đang chọn. Hãy tải lại dữ liệu.' });
        return;
      }
      setProfile({ status: 'ready', view }); setDraft(draftOf(view));
    }, (failure: unknown) => {
      if (generation.current !== current) return;
      // BC11 không nêu trường hợp chưa có hồ sơ; 404 theo C.0 là không tồn tại hoặc ngoài phạm vi.
      if (failure instanceof ApiError && failure.status === 404) setProfile({ status: 'missing' });
      else setProfile({ status: 'error', message: failure instanceof Error ? failure.message : 'Không thể tải hồ sơ. Vui lòng thử lại.' });
    });
    return () => { generation.current += 1; };
  }, [termId, term?.schoolOrgId, profileAttempt, save.setMessage, create.setMessage]);

  const view = profile.status === 'ready' && profile.view.profile.termId === termId ? profile.view : null;
  const dirty = Boolean(view && draft && JSON.stringify(inputOf(view, draft)) !== JSON.stringify(inputOf(view, draftOf(view))));
  useEffect(() => {
    const leave=(event:Event)=>{
      if(event.defaultPrevented)return;
      if(saving.current || dirty&&!window.confirm('Hồ sơ chưa được lưu. Bạn muốn rời trang và giữ bản nháp trong tab này?'))event.preventDefault();
    };
    const unload=(event:BeforeUnloadEvent)=>{if(dirty||saving.current){event.preventDefault();event.returnValue='';}};
    window.addEventListener('demand-before-leave',leave);window.addEventListener('beforeunload',unload);
    return()=>{window.removeEventListener('demand-before-leave',leave);window.removeEventListener('beforeunload',unload);};
  },[dirty]);
  const change = (next: Draft) => { setDraft(next); setRejected(null); setErrors(previous => hasErrors(previous) ? validate(next) : previous); };
  const rejectedFields = rejected?.fields || [];
  const phoneError = errors.phone || (rejectedFields.some(field => PHONE_FIELDS.includes(field)) ? 'Số điện thoại chưa được hệ thống chấp nhận.' : '');
  const availabilityError = rejectedFields.some(field => AVAILABILITY_FIELDS.includes(field)) ? 'Thời gian có thể tham gia chưa được hệ thống chấp nhận.' : '';
  const otherRejected = rejectedFields.some(field => !PHONE_FIELDS.includes(field) && !AVAILABILITY_FIELDS.includes(field));
  const reload = async () => {
    if ((dirty || conflict) && !await askConfirm({ title: 'Tải lại dữ liệu mới nhất?', message: 'Thay đổi chưa lưu sẽ được thay bằng dữ liệu mới nhất. Tiếp tục?',
      confirmLabel: 'Tải lại và bỏ thay đổi', tone: 'danger' })) return;
    setProfileAttempt(previous => previous + 1);
  };
  const createProfile = () => {
    if (saving.current || !termId) return;
    const input = emptyInput(termId), body = JSON.stringify(input);
    if (pending.current?.body !== body) pending.current = { body, key: newIdempotencyKey() };
    const key = pending.current.key, current = generation.current;
    saving.current = true;
    void create.run(async () => {
      try {
        const created = await saveMyProfile(input, key);
        if (generation.current !== current) return;
        pending.current = null;
        setProfile({ status: 'ready', view: created }); setDraft(draftOf(created));
        save.setMessage('Đã tạo hồ sơ. Bạn có thể khai thông tin chung bên dưới.');
      } catch (failure) {
        if (generation.current !== current) return;
        if (failure instanceof ApiError && failure.status === 409) {
          if (failure.errorCode === 'REQUEST_IN_PROGRESS') throw new Error('Yêu cầu tạo hồ sơ vẫn đang được xử lý. Vui lòng thử lại sau giây lát.');
          // Hồ sơ vừa được tạo ở nơi khác: tải lại để dùng đúng phiên bản đang có.
          setProfileAttempt(previous => previous + 1);
          return;
        }
        throw failure;
      } finally { saving.current = false; }
    });
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (saving.current || !view || !draft || conflict) return;
    const found = validate(draft);
    setErrors(found); setRejected(null);
    if (hasErrors(found)) { save.setMessage(''); return; }
    const input = inputOf(view, draft), body = JSON.stringify(input);
    // Cùng nội dung dùng lại key (thử lại sau lỗi mạng/503); nội dung khác phải dùng key mới (C.0 v1.0 dòng 92-94).
    if (pending.current?.body !== body) pending.current = { body, key: newIdempotencyKey() };
    const key = pending.current.key, current = generation.current;
    saving.current = true;
    void save.run(async () => {
      try {
        const saved = await saveMyProfile(input, key);
        if (generation.current !== current) return;
        pending.current = null;
        setProfile({ status: 'ready', view: saved }); setDraft(draftOf(saved));
        save.setMessage('Đã lưu thông tin chung.');
      } catch (failure) {
        if (generation.current !== current) return;
        if (failure instanceof ApiError && failure.status === 409) {
          // REQUEST_IN_PROGRESS được thử lại với cùng key (C.0 v1.0 dòng 93); các mã 409 khác cần tải lại dữ liệu.
          // Chỉ báo hồ sơ đã đổi khi đúng mã PROFILE_STALE; không suy ra từ riêng HTTP 409.
          if (failure.errorCode === 'REQUEST_IN_PROGRESS') throw new Error('Yêu cầu lưu trước đó vẫn đang được xử lý. Vui lòng thử lại sau giây lát.');
          setConflict(true);
          throw new Error(failure.errorCode === 'PROFILE_STALE'
            ? 'Hồ sơ đã thay đổi ở nơi khác. Bản nháp của bạn vẫn được giữ; hãy tải lại dữ liệu mới nhất trước khi lưu.'
            : 'Chưa thể lưu do xung đột với yêu cầu hoặc dữ liệu hiện tại. Bản nháp của bạn vẫn được giữ; hãy tải lại dữ liệu mới nhất.');
        }
        // Thiếu trường/sai định dạng trả 400, lỗi nghiệp vụ trả 422 (C.0 v1.0 dòng 123); cả hai có thể kèm fieldErrors.
        if (failure instanceof ApiError && (failure.status === 400 || failure.status === 422)) {
          if (failure.fieldErrors.length > 0) {
            setRejected({ fields: failure.fieldErrors.map(item => item.field), requestId: failure.requestId });
            throw new Error('Một số thông tin chưa hợp lệ. Kiểm tra lại các ô được đánh dấu rồi lưu lại.');
          }
          if (failure.status === 422) throw new Error('Một số thông tin chưa hợp lệ. Kiểm tra lại dữ liệu rồi lưu lại.');
        }
        throw failure;
      } finally { saving.current = false; }
    });
  };

  const content = terms === null ? <LoadingState label="Đang tải học kỳ…" />
    : terms.length === 0 ? <EmptyState icon="calendar" title="Chưa xác định học kỳ"
      description={(termsFailed ? 'Chưa tải được danh sách học kỳ của trường. ' : 'Trường chưa có học kỳ đang mở. ') + 'Hồ sơ sinh viên được lưu theo từng học kỳ nên chưa thể tải hoặc cập nhật hồ sơ.'}>
      <button type="button" className="secondary" onClick={() => setTermsAttempt(previous => previous + 1)}><Icon name="refresh" size={16} />Thử lại</button></EmptyState>
    : !termId ? <EmptyState icon="calendar" title="Chọn học kỳ" description="Trường có nhiều học kỳ đang mở. Chọn học kỳ để xem hồ sơ tương ứng." />
    : profile.status === 'loading' || profile.status === 'ready' && !view ? <LoadingState label="Đang tải hồ sơ…" />
    : profile.status === 'missing' ? <EmptyState icon="user" title="Chưa thể đọc hồ sơ trong học kỳ này"
      description="Hồ sơ có thể chưa được tạo hoặc bạn chưa có quyền trong học kỳ này. Nếu đây là lần khai đầu, chọn Tạo hồ sơ; hệ thống sẽ kiểm tra liên kết sinh viên–trường–kỳ trước khi tạo.">
      <Notice message={create.message} tone="error" />
      <button type="button" disabled={create.busy} onClick={createProfile}>
        {create.busy ? <span className="spinner spinner-light" /> : <Icon name="plus" size={16} />}Tạo hồ sơ</button></EmptyState>
    : profile.status === 'error' ? <EmptyState icon="alert" title="Không tải được hồ sơ" description={profile.message}>
      <button type="button" className="secondary" onClick={() => setProfileAttempt(previous => previous + 1)}><Icon name="refresh" size={16} />Thử lại</button></EmptyState>
    : view && draft && <form data-draft-id="student-profile" data-draft-scope={JSON.stringify([me.userId,term?.schoolOrgId,termId])} className="student-profile-form" noValidate aria-busy={save.busy} onSubmit={submit}>
      <div className="student-form-block tone-blue"><h3 className="student-block-title"><Icon name="user" size={17} />Thông tin cơ bản</h3>
      <div className="student-form-grid"><div><div className="field"><label htmlFor={majorInputId}>Ngành đào tạo</label><select id={majorInputId} value={draft.majorCode ?? ''} disabled={save.busy || majors === null || majorsFailed}
        onChange={event => change({ ...draft, majorCode: event.target.value || null })}>
        <option value="">Chưa khai báo</option>
        {draft.majorCode && !majors?.some(item => item.code === draft.majorCode) && <option value={draft.majorCode}>{draft.majorCode} (đã lưu)</option>}
        {majors?.map(item => <option key={item.code} value={item.code}>{item.name} ({item.code})</option>)}
      </select></div>
      {majorsFailed && <p className="field-hint">Chưa tải được danh mục ngành. Bạn có thể sửa thông tin khác và tải lại danh mục.</p>}
      {rejectedFields.includes('majorCode') && <p className="student-field-error">Ngành đã chọn không còn hợp lệ. Tải lại danh mục rồi chọn lại.</p>}</div>
      <div><Field label="Số điện thoại" type="tel" autoComplete="tel" placeholder="Nhập số điện thoại" required={false} value={draft.phone} disabled={save.busy}
        onChange={phone => change({ ...draft, phone })} {...(phoneError ? { 'aria-invalid': true, 'aria-describedby': phoneErrorId } : {})} />
      {phoneError && <p className="student-field-error" id={phoneErrorId}>{phoneError}</p>}</div></div></div>
      <AvailabilityEditor key={termId+':'+view.profileVersion} declared={draft.availabilityDeclared} periods={draft.availablePeriods} errors={errors.periods} groupError={availabilityError} disabled={save.busy}
        setDeclared={availabilityDeclared => change({ ...draft, availabilityDeclared })} setPeriods={availablePeriods => change({ ...draft, availablePeriods })} />
      <div className="student-form-block student-kept tone-purple"><h3 className="student-block-title"><Icon name="lock" size={17} />Dữ liệu được giữ nguyên khi lưu</h3>
        <ul>
          <li className="tone-green"><span className="student-kept-icon"><Icon name="layers" size={17} /></span><span>Kỹ năng</span>
            <b>{view.profile.skillsDeclared ? `${view.profile.skills.length} chuẩn · ${view.profile.customSkills.length} tự khai` : 'Chưa khai báo'}</b></li>
          <li className="tone-blue"><span className="student-kept-icon"><StudentIcon name="folder" size={17} /></span><span>Dự án</span><b>{view.profile.projects.length}</b></li>
          <li className="tone-purple"><span className="student-kept-icon"><StudentIcon name="award" size={17} /></span><span>Chứng chỉ</span><b>{view.profile.certificates.length}</b></li>
          <li className="tone-amber"><span className="student-kept-icon"><StudentIcon name="file" size={17} /></span><span>CV</span><b>{view.profile.cvFileId ? 'Đã có' : 'Chưa có'}</b></li>
        </ul>
        <p className="field-hint">Các mục này được chỉnh ở màn kỹ năng và năng lực; lưu thông tin chung không thay đổi chúng.</p>
      </div>
      {save.error ? <Notice message={save.message} tone="error" /> : <StudentToast message={save.message} onClose={() => save.setMessage('')} />}
      {otherRejected && <p className="student-error-note">Một số dữ liệu khác trong hồ sơ chưa hợp lệ{rejected?.requestId ? ' (mã yêu cầu: ' + rejected.requestId + ')' : ''}.</p>}
      <div className="button-row student-form-actions">
        <p className={'student-save-state' + (dirty ? ' dirty' : '')}>{dirty ? 'Bạn có thay đổi chưa lưu' : 'Chưa có thay đổi'}</p>
        <button type="button" className="secondary" disabled={save.busy} onClick={reload}><Icon name="refresh" size={16} />Tải lại dữ liệu mới nhất</button>
        <button type="submit" disabled={save.busy || conflict || !dirty}>{save.busy ? <span className="spinner spinner-light" /> : <Icon name="check" size={17} />}Lưu thông tin chung</button>
      </div>
    </form>;

  const major = view?.profile.majorCode ? majors?.find(item => item.code === view.profile.majorCode)?.name ?? view.profile.majorCode : null;
  return <div className="student-page" data-draft-scope={JSON.stringify([me.userId,term?.schoolOrgId,termId])}>
    <section className="panel student-profile-hero" aria-label="Hồ sơ sinh viên">
      <div className="student-profile-hero-top">
        <div className="student-profile-hero-text">
          <h2>{academicIdentity?.fullName || me.displayName}</h2>
          <p className="student-identity-email">{me.email}</p>
          {(term || view) && <ul className="student-profile-chips" aria-label="Thông tin đã lưu">
            {term && <li><Icon name="calendar" size={15} /><span>{academicTermLabel(term)}</span></li>}
            {view && <li><Icon name="graduation" size={15} /><span>{major ?? 'Chưa khai ngành'}</span></li>}
            {view?.profile.phone && <li><StudentIcon name="phone" size={15} /><span>{view.profile.phone}</span></li>}
          </ul>}
          {terms && terms.length > 1 && <label className="student-term-select">Học kỳ<select value={termId} disabled={save.busy||create.busy} onChange={event => {if(canLeaveDemand())setTermId(event.target.value);}}>
            <option value="" disabled>Chọn học kỳ</option>
            {terms.map(item => <option key={item.termId} value={item.termId}>{academicTermLabel(item)}</option>)}</select></label>}
        </div>
        {view && <CompletenessRing result={view.completeness} />}
      </div>
      <section className="student-academic-identity" aria-label="Thông tin định danh sinh viên">
        <dl>
          <div><dt>Họ tên theo danh sách trường</dt><dd>{academicIdentity?.fullName || (identityFailed ? 'Chưa tải được thông tin' : termId ? 'Đang tải…' : 'Chọn học kỳ để xem')}</dd></div>
          <div><dt>Mã sinh viên</dt><dd>{academicIdentity?.studentCode || '—'}</dd></div>
          <div><dt>Tên hiển thị tài khoản</dt><dd>{me.displayName}</dd></div>
        </dl>
        <p>Nếu họ tên hoặc mã sinh viên có sai sót, hãy liên hệ cán bộ trường để được kiểm tra.</p>
      </section>
      {view && <details key={termId} className="student-profile-criteria" open={!view.completeness.complete}>
        <summary><Icon name="chevron-down" size={16} />Tiêu chí hoàn thiện hồ sơ</summary>
        <CompletenessChecklist result={view.completeness} />
      </details>}
    </section>
    {view && draft ? content : <section className="panel student-term-panel">{content}</section>}
    {view && <SkillsEditor key={termId + ':' + view.profileVersion} view={view}
      disabled={dirty || save.busy || conflict} onSaved={view => { setProfile({ status: 'ready', view }); setDraft(draftOf(view)); }} />}
  </div>;
}
