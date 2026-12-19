import { useEffect, useId, useRef, useState } from 'react';
import { ApiError } from '../../../api';
import { Icon } from '../../../components';
import { scopedRead, workflowError } from './api';
import { useWorkflowCommand } from './useWorkflowCommand';
import { profileFieldLabels } from './ProfileFieldLabels';
import './sharing-policy.css';

type Policy = { schoolOrgId: string; termId: string; version: number; allowedFields: string[] };
const groups = [
  { name: 'Nhận diện sinh viên', hint: 'Giúp doanh nghiệp đối chiếu đúng ứng viên.', fields: ['displayName', 'studentCode', 'majorCode'] },
  { name: 'Năng lực và minh chứng', hint: 'Phục vụ đánh giá mức độ phù hợp với công việc.', fields: ['skills', 'projects', 'certificates', 'cv', 'evidence'] },
  { name: 'Liên hệ cá nhân', hint: 'Chỉ mở khi có nhu cầu nghiệp vụ; sinh viên vẫn tự quyết định.', fields: ['email', 'phone'] },
];
function GroupCheck({ fields, selected, name, change }: { fields: string[]; selected: string[]; name: string; change: (fields: string[]) => void }) {
  const ref = useRef<HTMLInputElement>(null), count = fields.filter(f => selected.includes(f)).length;
  useEffect(() => { if (ref.current) ref.current.indeterminate = count > 0 && count < fields.length; }, [count, fields.length]);
  return <label className="sharing-group-check"><input ref={ref} type="checkbox" checked={count === fields.length}
    onChange={e => change(e.target.checked ? [...new Set([...selected, ...fields])] : selected.filter(f => !fields.includes(f)))} />Chọn cả nhóm {name}</label>;
}

/** A policy is a ceiling; editing it never grants student consent or a recipient share. */
export function SchoolSharingPolicyPanel({ org, termId, termLabel }: { org: string; termId: string; termLabel?: string }) {
  const id = useId(), [open, setOpen] = useState(false), [policy, setPolicy] = useState<Policy | null>(null);
  const [selected, setSelected] = useState<string[]>([]), [loading, setLoading] = useState(false), [error, setError] = useState('');
  const [ack, setAck] = useState(false), [review, setReview] = useState(false), [saved, setSaved] = useState(''), [revision, setRevision] = useState(0);
  const dirty = !!policy && (selected.length !== policy.allowedFields.length || selected.some(f => !policy.allowedFields.includes(f)));
  const command = useWorkflowCommand<Policy>(org, value => {
    if (value.schoolOrgId !== org || value.termId !== termId) { setError('Phạm vi phản hồi không khớp. Hãy tải lại.'); return; }
    setPolicy(value); setSelected(value.allowedFields); setAck(false); setReview(false);
    setSaved('Đã lưu chính sách của kỳ. Sinh viên cần tải lại lời mời và tự chọn thông tin; trường cấp bản chia sẻ sau đó.');
  }, e => { setError(workflowError(e)); setReview(false); });
  useEffect(() => {
    if (!open) return;
    const c = new AbortController(); setLoading(true); setError('');
    void scopedRead<Policy>(org, '/school/terms/' + encodeURIComponent(termId) + '/profile-sharing-policy', c.signal).then(value => {
      if (c.signal.aborted) return;
      if (value.schoolOrgId !== org || value.termId !== termId) throw new Error('Scope mismatch');
      setPolicy(value); setSelected(value.allowedFields); setAck(false); setReview(false);
    }).catch(e => {
      if (c.signal.aborted) return;
      setPolicy(null);
      setError(e instanceof ApiError && [403, 404].includes(e.status)
        ? 'Bạn chưa có quyền Quản lý chia sẻ hồ sơ sinh viên trong trường/kỳ này, hoặc phạm vi đã hết hiệu lực. Mở Quản lý quyền và phân công → Thiếu quyền: tìm nơi cấp.' : workflowError(e));
    }).finally(() => { if (!c.signal.aborted) setLoading(false); });
    return () => c.abort();
  }, [org, termId, open, revision]);
  useEffect(() => {
    const leave = (e: Event) => { if (dirty && !e.defaultPrevented && !window.confirm('Bỏ thay đổi chính sách chia sẻ chưa lưu?')) e.preventDefault(); };
    const unload = (e: BeforeUnloadEvent) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('demand-before-leave', leave); window.addEventListener('beforeunload', unload);
    return () => { window.removeEventListener('demand-before-leave', leave); window.removeEventListener('beforeunload', unload); };
  }, [dirty]);
  const added = selected.filter(f => !policy?.allowedFields.includes(f)), removed = policy?.allowedFields.filter(f => !selected.includes(f)) || [];
  const change = (fields: string[]) => { setSelected(fields); setReview(false); setAck(false); setSaved(''); };
  return <section className="sharing-policy-panel" aria-labelledby={id}>
    <header className="sharing-policy-header"><span className="sharing-policy-symbol"><Icon name="shield" size={23} /></span><div>
      <span className="sharing-policy-kicker">CHIA SẺ HỒ SƠ · THEO TRƯỜNG / KỲ</span><h3 id={id}>Chính sách chia sẻ hồ sơ sinh viên</h3>
      <p>Cho phép những mục sinh viên có thể chọn chia sẻ với doanh nghiệp.</p>
    </div><button type="button" className="secondary" aria-expanded={open} aria-controls={id + '-body'} disabled={command.blocked}
      onClick={() => { if (!open || !dirty || window.confirm('Bỏ thay đổi chính sách chia sẻ chưa lưu?')) { if (open && policy) { setSelected(policy.allowedFields); setAck(false); setReview(false); } setOpen(!open); } }}>{open ? 'Thu gọn chính sách' : 'Thiết lập chính sách chia sẻ'}</button></header>
    {open && <div id={id + '-body'} className="sharing-policy-body">
      <ol className="sharing-policy-steps"><li><b>1</b> Trường mở phạm vi</li><li><b>2</b> Sinh viên tự đồng ý</li><li><b>3</b> Trường cấp bản chia sẻ</li></ol>
      <p className="sharing-policy-scope"><strong>Kỳ đang cấu hình:</strong> {termLabel || termId}{policy && <span>{policy.version === 0 ? 'Mặc định · chưa thiết lập riêng' : 'Phiên bản ' + policy.version}</span>}</p>
      {loading && <p role="status">Đang tải chính sách…</p>}
      {(error || command.message) && <div className="sharing-policy-warning" role="alert"><p>{error || command.message}</p><a href="/workspace/permissions">Mở Quản lý quyền và phân công</a></div>}
      {saved && <p className="sharing-policy-success" role="status">{saved}</p>}
      <button type="button" className="secondary" disabled={loading || command.blocked} onClick={() => { if (!dirty || window.confirm('Tải chính sách mới và bỏ thay đổi chưa lưu?')) setRevision(v => v + 1); }}>Tải lại chính sách</button>
      {policy && !loading && <form onSubmit={e => { e.preventDefault(); if (review && ack && dirty && !command.blocked) void command.submit('/school/terms/' + termId + '/profile-sharing-policy', 'PUT', { expectedVersion: policy.version, allowedFields: selected }); }}>
        <fieldset disabled={command.blocked} className="sharing-policy-editor"><legend>Thông tin được phép đề nghị sinh viên chia sẻ</legend>
          <div className="sharing-policy-presets"><button type="button" className="secondary" onClick={() => change(['displayName', 'studentCode', 'majorCode', 'skills', 'projects'])}>Gợi ý: nhận diện và năng lực cơ bản</button>
            <span>{selected.length} / 10 mục được phép</span><button type="button" className="text-button" onClick={() => change([])}>Bỏ chọn tất cả</button></div>
          <div className="sharing-policy-groups">{groups.map(group => <fieldset key={group.name}><legend>{group.name}</legend><p>{group.hint}</p>
            <GroupCheck fields={group.fields} selected={selected} name={group.name} change={change} />
            {group.fields.map(f => <label key={f}><input type="checkbox" checked={selected.includes(f)} onChange={e => change(e.target.checked ? [...selected, f] : selected.filter(x => x !== f))} />{profileFieldLabels[f]}</label>)}
          </fieldset>)}</div>
          <aside className="sharing-policy-warning"><strong>Lưu chính sách không tự mở dữ liệu cá nhân</strong><p>Họ tên/Mã sinh viên chỉ hiện với doanh nghiệp khi sinh viên đồng ý và nhà trường đã cấp đúng bản chia sẻ. Không cần cấp thêm vai trò cho sinh viên.</p>
            <p>Giữ nguyên lời đồng ý của sinh viên và bản chia sẻ của hồ sơ đang tuyển chọn nếu chưa chủ động thay đổi nguồn. Thay lời đồng ý hoặc bản chia sẻ có thể làm kết quả tuyển chọn không còn dùng để tiếp nhận. Bỏ một mục khỏi chính sách sẽ chặn các lần đọc tiếp theo của mục đó.</p></aside>
          {review && <section className="sharing-policy-review" aria-label="Xem lại thay đổi chính sách"><h4>Kiểm tra trước khi lưu</h4>
            <p><strong>Mở thêm:</strong> {added.map(f => profileFieldLabels[f]).join(', ') || 'Không có'}</p><p><strong>Ngừng cho phép:</strong> {removed.map(f => profileFieldLabels[f]).join(', ') || 'Không có'}</p>
            {!selected.length && <p role="alert">Không mục nào được phép: các bản chia sẻ sẽ không còn thông tin có thể đọc trong phạm vi kỳ này.</p>}
            <label><input type="checkbox" checked={ack} onChange={e => setAck(e.target.checked)} />Tôi đã kiểm tra đúng trường/kỳ và tác động lên quyền đọc hiện có.</label>
          </section>}
          <div className="sharing-policy-actions">{!review ? <button type="button" disabled={!dirty} onClick={() => setReview(true)}>Xem lại thay đổi</button> : <button disabled={!ack || !dirty}>Xác nhận lưu chính sách</button>}
            {dirty && <button type="button" className="secondary" onClick={() => change(policy.allowedFields)}>Bỏ thay đổi</button>}</div>
        </fieldset>
        {command.retryable && <button type="button" disabled={command.busy} onClick={() => void command.retry()}>Kiểm tra lại lần lưu đã gửi</button>}
      </form>}
    </div>}
  </section>;
}
