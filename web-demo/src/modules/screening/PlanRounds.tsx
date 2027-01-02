import {ScreeningEditorSurface} from './ScreeningEditor';
import { useEffect, useState } from 'react';
import { api } from '../../api';
import { ConfirmAction } from '../workspace-ui';
import { useScreeningDirty } from './useScreeningDirty';
import type { Commands, DirtyChange } from './ScreeningWorkspace';
import type { Page, Plan, PlanRound, TemplateOption } from './types';

export function planRounds(plan: Plan): PlanRound[] { return plan.rounds || [{ roundNo: 1, title: 'Vòng 1', method: plan.method, rubric: plan.rubric, templateId: plan.templateId }]; }
export function PlanRounds({ plan, manage, commands, disabled, onDirty }: { plan: Plan; manage: boolean; commands: Commands; disabled: boolean; onDirty: DirtyChange }) {
  const rounds = planRounds(plan), [open, setOpen] = useState(false), [title, setTitle] = useState('');
  const [method, setMethod] = useState<'INTERVIEW' | 'WRITTEN'>('INTERVIEW'), [templateId, setTemplate] = useState(''), [rubric, setRubric] = useState('');
  const [ack, setAck] = useState(false), [templates, setTemplates] = useState<Page<TemplateOption>>({ content: [], nextCursor: null }), [error, setError] = useState('');
  const dirty = useScreeningDirty('plan:' + plan.id + ':rounds', onDirty, () => { setTitle(''); setRubric(''); setTemplate(''); setMethod('INTERVIEW'); setAck(false); });
  async function load(cursor?: string) {
    try { const r = await api<Page<TemplateOption>>('/screening/plans/' + plan.id + '/template-options' + (cursor ? '?' + new URLSearchParams({ cursor }) : '')); setTemplates(old => ({ content: cursor ? [...old.content, ...r.content] : r.content, nextCursor: r.nextCursor })); setError(''); }
    catch (e) { if (!commands.denied(e)) setError('Chưa tải được đề đã phát hành trong phạm vi kế hoạch.'); }
  }
  useEffect(() => { if (open) void load(); }, [open, plan.id]);
  useEffect(() => { if (commands.outcome?.path.startsWith('/screening/plans/' + plan.id + '/rounds')) { dirty.setDirty(false); setTitle(''); setRubric(''); setTemplate(''); setAck(false); setOpen(false); } }, [commands.outcome?.serial]);
  const lines = rubric.split('\n').map(x => x.trim()).filter(Boolean), valid = !!title.trim() && lines.length > 0 && lines.length <= 10 && lines.every(x => [...x].length <= 500) && (method === 'INTERVIEW' || !!templateId);
  return <section className="screening-rounds" aria-label="Các vòng bắt buộc của kế hoạch">
    <header><div><h3>Quy trình tuyển chọn · {rounds.length} vòng</h3><p>Thực hiện theo thứ tự. Đạt đủ các vòng bắt buộc mới được quyết định tiếp nhận.</p></div><span className="screening-round-count">{rounds.length} vòng đã tạo · Tối đa 5</span></header>
    <ol className="screening-round-list">{rounds.map(round => <li key={round.roundNo}><b className="screening-round-number">{round.roundNo}</b><div><strong>{round.title}</strong><p>{round.method === 'WRITTEN' ? 'Tự luận / thực hành' : 'Phỏng vấn'} · Bắt buộc{round.roundNo > 1 ? ' · Cần đạt các vòng trước' : ''}</p><ul>{round.rubric.map((line, i) => <li key={i}>{line}</li>)}</ul></div>
      {manage && plan.state === 'DRAFT' && round.roundNo > 1 && round.roundNo === rounds.length && <ConfirmAction className="secondary" danger disabled={disabled || dirty.dirty} title="Bỏ vòng cuối của bản nháp?" description="Chỉ bỏ được vòng cuối trước khi công bố kế hoạch. Kế hoạch đã công bố không được bỏ yêu cầu tuyển chọn." confirmText="Bỏ vòng nháp" onConfirm={() => void commands.command('/screening/plans/' + plan.id + '/rounds/' + round.roundNo + '/remove', { expectedVersion: plan.version, reasonCode: 'DRAFT_CHANGED', decisionRef: 'DRAFT_ROUND_' + round.roundNo })}>Bỏ vòng nháp</ConfirmAction>}
    </li>)}</ol>
    {manage && ['DRAFT', 'PUBLISHED'].includes(plan.state) && rounds.length < 5 && <>
      <button type="button" className="secondary" disabled={disabled || Date.parse(plan.activityClosesAt) <= Date.now()} aria-expanded={open} onClick={() => { if (!open || !dirty.dirty || window.confirm('Bỏ nội dung vòng chưa lưu?')) { if (open) { dirty.setDirty(false); setTitle(''); setRubric(''); setTemplate(''); setMethod('INTERVIEW'); setAck(false); } setOpen(!open); } }}>{open ? 'Đóng phần thêm vòng' : 'Thêm vòng tuyển chọn'}</button>
      <ScreeningEditorSurface title={'Thêm vòng tuyển chọn '+(rounds.length+1)} draftId={'plan:'+plan.id+':rounds'} open={open} onClose={()=>setOpen(false)}><form onSubmit={e => { e.preventDefault(); if (!disabled && valid && (plan.state !== 'PUBLISHED' || ack)) void commands.command('/screening/plans/' + plan.id + '/rounds', { expectedVersion: plan.version, title: title.trim(), method, templateId: method === 'WRITTEN' ? templateId : null, rubric: lines }); }}>
        <fieldset disabled={disabled}><legend>Thêm vòng {rounds.length + 1}</legend><div className="screening-round-form-grid">
          <label>Tên vòng tuyển chọn<input required maxLength={160} value={title} onChange={e => { setTitle(e.target.value); dirty.setDirty(true); }} placeholder="Ví dụ: Phỏng vấn chuyên môn" /></label>
          <label>Hình thức vòng mới<select aria-label="Hình thức vòng mới" value={method} onChange={e => { setMethod(e.target.value as typeof method); setTemplate(''); dirty.setDirty(true); }}><option value="INTERVIEW">Phỏng vấn</option><option value="WRITTEN">Tự luận/thực hành</option></select></label>
        </div>
        {method === 'WRITTEN' && <><label>Đề đã phát hành cho vòng mới<select aria-label="Đề đã phát hành cho vòng mới" required value={templateId} onChange={e => { setTemplate(e.target.value); dirty.setDirty(true); }}><option value="">Chọn đề trong phạm vi kế hoạch</option>{templates.content.map(t => <option value={t.id} key={t.id}>{t.title}</option>)}</select></label>{templates.nextCursor && <button type="button" className="secondary" onClick={() => void load(templates.nextCursor!)}>Xem thêm đề cho vòng mới</button>}</>}
        {error && <p role="alert">{error}</p>}
        <label>Tiêu chí của vòng mới · mỗi dòng một tiêu chí<textarea required maxLength={5000} value={rubric} onChange={e => { setRubric(e.target.value); dirty.setDirty(true); }} /></label>
        <aside className="screening-round-note"><p>Các vòng dùng chung hạn hoạt động và hạn quyết định của kế hoạch. Thêm vòng không gia hạn giữ chỗ, lời đồng ý chia sẻ hoặc bản chia sẻ hồ sơ.</p><p>Phân công quản lý, phỏng vấn và chấm của kế hoạch áp dụng theo nhiệm vụ tương ứng ở từng vòng; không cấp thêm vai trò.</p>
          {plan.state === 'PUBLISHED' && <><strong>Kế hoạch đang công bố</strong><p>{plan.progressionMode&&plan.progressionMode!=='EACH_ROUND'?'Sinh viên phải xác nhận lại yêu cầu mới trước khi tiếp tục. ':''}Vòng mới trở thành điều kiện bắt buộc cho các ứng viên chưa được tiếp nhận. Kết quả vòng trước được giữ; đạt vòng trước chưa đủ để tiếp nhận sau khi thêm vòng. Không thêm được nếu hợp tác đã có ứng viên được doanh nghiệp đồng ý hoặc đã chốt thực tập.</p><label><input type="checkbox" checked={ack} onChange={e => setAck(e.target.checked)} />Tôi xác nhận bổ sung vòng bắt buộc và đã kiểm tra thời hạn còn lại.</label></>}
        </aside><div className="screening-editor-save-actions"><button disabled={!valid || plan.state === 'PUBLISHED' && !ack}>Lưu vòng bắt buộc</button></div>
        </fieldset>
      </form></ScreeningEditorSurface>
    </>}
  </section>;
}
