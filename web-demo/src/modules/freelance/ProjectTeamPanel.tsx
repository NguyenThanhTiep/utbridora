import { useEffect, useState } from 'react';
import { GuideSummary } from '../../ui/GuideSummary';
import { api } from '../../api';
import { ConfirmAction, Notice, Loading, dateTime } from '../workspace-ui';
import { root, reason, type Command } from './types';
import { PagerNav } from '../../ui/PagerNav';
import '../permissions/permission-grant-editors.css';

type Member = { id: string; label: string; displayName?: string; email?: string };
type Context = { validFrom: string; validUntil: string; enterpriseName?: string; schoolName?: string; termCode?: string;
  members: Member[]; memberPage?: number; memberSize?: number; memberTotal?: number; memberTotalPages?: number;
  content: { id: string; version: number; active: boolean; userId: string; label: string; displayName?: string; email?: string; effectiveFrom: string; effectiveUntil: string }[] };
const local = (value: string) => { const date = new Date(value); return new Date(date.valueOf() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16); };
const name = (member: Member) => member.displayName || member.label;

export function ProjectTeam({ projectId, locked, command, denied }: { projectId: string; locked: boolean; command: Command; denied: (error: unknown) => boolean }) {
  const [source, setSource] = useState<{ projectId: string; value: Context } | null>(null), [user, setUser] = useState(''), [until, setUntil] = useState('');
  const data = source?.projectId === projectId ? source.value : null;
  const [reference, setReference] = useState(''), [search, setSearch] = useState(''), [error, setError] = useState(''), [serial, setSerial] = useState(0);
  const [memberQuery, setMemberQuery] = useState(''), [memberPage, setMemberPage] = useState(0), [loading, setLoading] = useState(true), [readFailed, setReadFailed] = useState(false);
  useEffect(() => { if (search.trim() === memberQuery) return; const timer = window.setTimeout(() => { setMemberQuery(search.trim()); setMemberPage(0); setUser(''); }, 300); return () => window.clearTimeout(timer); }, [search, memberQuery]);
  useEffect(() => { setUser(''); setSearch(''); setMemberQuery(''); setMemberPage(0); setUntil(''); setReference(''); }, [projectId]);
  useEffect(() => {
    let live = true; setLoading(true); setError(''); setReadFailed(false);
    const parameters = new URLSearchParams({ ...(memberQuery ? { memberSearch: memberQuery } : {}), ...(memberPage > 0 ? { memberPage: String(memberPage) } : {}) });
    void api<Context>(`${root}/projects/${projectId}/assignments` + (parameters.size ? '?' + parameters : '')).then(result => {
      if (live) { setSource({ projectId, value: result }); setUntil(old => old || local(result.validUntil)); }
    }).catch(reason => { if (live) { setReadFailed(true); if (!denied(reason)) setError('Chưa tải được quyền nguồn và thành viên. Chưa thể cấp phân công.'); } })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [projectId, serial, memberQuery, memberPage]);
  const selected = data?.members.find(member => member.id === user);
  const members = data?.members || [];
  const periodValid = !!data && Date.parse(until) > Math.max(Date.now(), Date.parse(data.validFrom)) && Date.parse(until) <= Date.parse(data.validUntil);
  const canGrant = !locked && !loading && !readFailed && !!selected && periodValid && !!reference.trim();
  return <details className="permission-native-editor guide-toggle"><summary><GuideSummary icon="users" title="Phân công quản lý dự án" /></summary>
    {error && <Notice tone="danger">{error}</Notice>}
    {!data ? !error && <Loading/> : <>
      <p className="permission-native-scope">{[data.enterpriseName, data.schoolName, data.termCode].filter(Boolean).join(' · ') || 'Trong dự án đang mở'}</p>
      <p className="permission-native-hint">Phân công phụ thuộc quyền nguồn hiện hành, tối đa đến {dateTime(data.validUntil)}. Người nhận chỉ quản lý dự án này.</p>
      <fieldset disabled={locked}><legend>Giao nhiệm vụ quản lý dự án</legend>
        <div className="permission-native-grid"><label>Tìm thành viên theo tên hoặc email<input type="search" maxLength={150} value={search} placeholder="Nhập tên hoặc email…" onChange={event => { setSearch(event.target.value); setUser(''); }}/></label>
          <label>Thành viên nhận phân công<select aria-label="Thành viên nhận phân công" disabled={loading || readFailed} value={user} onChange={event => setUser(event.target.value)}><option value="">Chọn thành viên doanh nghiệp</option>
            {members.map(member => <option key={member.id} value={member.id}>{name(member)}{member.email ? ' · ' + member.email : ''}</option>)}</select></label></div>
        {loading ? <p role="status">Đang tìm thành viên trong doanh nghiệp…</p> : !readFailed && <p className="permission-native-hint">Tìm thấy {data.memberTotal ?? data.members.length} thành viên phù hợp trong doanh nghiệp.</p>}
        {(data.memberTotalPages || 0) > 1 && <PagerNav ariaLabel="Phân trang thành viên dự án" page={data.memberPage ?? memberPage} totalPages={data.memberTotalPages!} totalElements={data.memberTotal} unitLabel="thành viên" busy={loading || locked || readFailed} onChange={next => { setUser(''); setMemberPage(next); }}/>}
        {selected && <div className="permission-recipient-card"><strong>{name(selected)}</strong><span>{selected.email || 'Chưa có email trong dữ liệu nguồn'}</span><span>{data.enterpriseName || 'Doanh nghiệp của dự án'}</span></div>}
        <div className="permission-readonly-task"><strong>Quản lý dự án Freelance</strong><p>Giao nhiệm vụ quản lý cho riêng dự án này. Phân công không tự cấp quyền phân công tiếp, duyệt dự án thay nhà trường hoặc giải quyết hủy độc lập.</p></div>
        <div className="permission-native-grid"><label>Hiệu lực đến<input aria-label="Hiệu lực đến" type="datetime-local" max={local(data.validUntil)} value={until} onChange={event => setUntil(event.target.value)}/></label>
          <label>Căn cứ phân công / thu hồi<input maxLength={120} value={reference} placeholder="Ví dụ: QĐ quản lý dự án số 05/2026" onChange={event => setReference(event.target.value)}/></label></div>
        {!!until && !periodValid && <p role="alert">Thời hạn phải sau thời điểm hiện tại, nằm trong quyền nguồn và trước hạn cho phép.</p>}
        <ConfirmAction disabled={!canGrant} title="Phân công quản lý dự án?" description={<><p><strong>{selected ? name(selected) : ''}</strong>{selected?.email ? ' · ' + selected.email : ''}</p>
          <p>{data.enterpriseName} · đến {dateTime(until)}</p><p>Thành viên quản lý riêng dự án này; không được phân công tiếp. Căn cứ: {reference}</p></>}
          onConfirm={async () => { if (canGrant && await command(`${root}/projects/${projectId}/assignments`, { userId: user, effectiveFrom: new Date().toISOString(), effectiveUntil: new Date(until).toISOString(), decisionRef: reference })) { setSerial(value => value + 1); setUser(''); } }}>Cấp phân công</ConfirmAction>
      </fieldset>
      {!readFailed && <section className="permission-native-existing"><h4>Người đã được phân công</h4>{data.content.length === 0 && <p>Chưa có phân công quản lý trong dự án này.</p>}
        {data.content.map(assignment => <div className="fl-notice-row" key={assignment.id}><span><strong>{assignment.displayName || assignment.label}</strong>
          {assignment.email && <small>{assignment.email}</small>}<small>{data.enterpriseName || 'Doanh nghiệp của dự án'}</small><small>{assignment.active ? 'Còn phân công' : 'Đã thu hồi'} · đến {dateTime(assignment.effectiveUntil)}</small></span>
          {assignment.active && <ConfirmAction danger disabled={locked || loading || !reference.trim()} title="Thu hồi phân công?" description={<><p>{assignment.displayName || assignment.label}{assignment.email ? ' · ' + assignment.email : ''}</p><p>Thành viên mất quyền quản lý dự án qua phân công này sau khi thu hồi thành công. Các quyền độc lập khác vẫn được kiểm tra riêng.</p><p>Căn cứ: {reference}</p></>}
            onConfirm={async () => { if (await command(`${root}/assignments/${assignment.id}/revoke`, reason(assignment.version, 'ASSIGNMENT_REVOKED', reference))) setSerial(value => value + 1); }}>Thu hồi phân công</ConfirmAction>}
        </div>)}<a href="/workspace/permissions">Quản lý thời hạn, điều chỉnh và lịch sử tập trung →</a>
      </section>}
    </>}
  </details>;
}
