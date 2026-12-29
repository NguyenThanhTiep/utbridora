import { useEffect, useState } from 'react';
import { ApiError, type Grant, type Me } from '../../../api';
import { Icon, Notice } from '../../../components';
import { academicTermScopeLabel } from '../../../ui/academicTerms';
import { readAll } from '../../cooperation/portal/data';
import { WorkflowDetailDialog } from '../../cooperation/ui/WorkflowDetailDialog';
import { useOrganizationNames } from '../../useOrganizationNames';
import type { ContextAssignment, WorkspacePage } from '../types';
import { accessLost } from '../workflow-api';
import { formatGroupTitle, invitationStateLabel } from '../displayLabels';
import { CommandFeedback, useWorkflowCommand } from '../useWorkflowCommand';
import { ManagementPager, dateLabel, managementBase, useManagementRead, type GroupOption } from './read';
import './assignment-management.css';
type Invitation = { invitationId: string; version: number; state: string; enterpriseOrgId: string; termId: string; groupIds: string[]; expiresAt: string | null };
type Sent = { invitation: Invitation; email: string; recipientUserId: string | null };
const revokeReasons = [
  ['MENTOR_CHANGED', 'Đổi người hướng dẫn'],
  ['ASSIGNMENT_CHANGED', 'Thay đổi kế hoạch hướng dẫn'],
  ['SENT_BY_MISTAKE', 'Gửi nhầm lời mời'],
  ['OTHER', 'Lý do khác'],
];
const deadline = (value: string) => dateLabel(value).replace(/:\d{2}$/, '');
const pendingAcceptance = (state: string) => ['NEW_IDENTITY_PENDING','ACCOUNT_PENDING','MEMBERSHIP_PENDING','PENDING'].includes(state);
const lost=(e:unknown)=>accessLost(e) || e instanceof ApiError && e.status===404;
function stateTone(state: string): 'accepted' | 'revoked' | 'pending' {
  if (state === 'ACCEPTED') return 'accepted';
  if (state === 'REVOKED') return 'revoked';
  return 'pending';
}
export function SentMentorInvitations({me,grants}:{me:Me;grants:Grant[]}) {
  const [revision,setRevision]=useState(0),[selected,setSelected]=useState(''),[locked,setLocked]=useState(false),[now,setNow]=useState(Date.now());
  const [schoolNames,setSchoolNames]=useState<Record<string,string>>({}),[termNames,setTermNames]=useState<Record<string,string>>({});
  const orgNames=useOrganizationNames();
  const assignments=useManagementRead<ContextAssignment[]>('/t3/context-assignments/me',undefined,revision);
  const usable=assignments.data?.filter(a=>a.kind==='HR' && a.userId===me.userId && a.active && !a.scope.groupId && !a.scope.caseId && Date.parse(a.validFrom)<=now && now<Date.parse(a.validUntil)
    && grants.some(g=>g.role==='ENTERPRISE' && g.organizationId===a.scope.enterpriseOrgId && g.permissions.includes('t3:mentor:invite'))) || [];
  const assignment=usable.find(a=>a.id===selected) || (usable.length===1 && !selected ? usable[0] : undefined);
  const scopePairsKey=usable.map(a=>`${a.scope.enterpriseOrgId||''}:${a.scope.schoolOrgId||''}`).sort().join('|');
  useEffect(()=>{const timer=window.setInterval(()=>setNow(Date.now()),1000);return ()=>window.clearInterval(timer);},[]);
  useEffect(()=>{
    if(!usable.length)return;
    const controller=new AbortController();
    const enterprises=[...new Set(usable.map(a=>a.scope.enterpriseOrgId).filter((v):v is string=>!!v))];
    const pairs=[...new Map(usable.filter(a=>a.scope.enterpriseOrgId && a.scope.schoolOrgId).map(a=>[`${a.scope.enterpriseOrgId}:${a.scope.schoolOrgId}`,{enterpriseOrgId:a.scope.enterpriseOrgId!,schoolOrgId:a.scope.schoolOrgId!}])).values()];
    void Promise.all([
      Promise.allSettled(enterprises.map(enterpriseOrgId=>readAll<{schoolOrgId:string;name:string}>(enterpriseOrgId,'/enterprise/demand-references/schools',controller.signal))),
      Promise.allSettled(pairs.map(p=>readAll<{termId:string;termCode:string}>(p.enterpriseOrgId,'/enterprise/demand-references/terms?'+new URLSearchParams({schoolOrgId:p.schoolOrgId}),controller.signal))),
    ]).then(([schoolResults,termResults])=>{
      if(controller.signal.aborted)return;
      const nextSchools:Record<string,string>={};
      schoolResults.forEach(r=>{if(r.status==='fulfilled')r.value.forEach(item=>{if(item.schoolOrgId && item.name)nextSchools[item.schoolOrgId]=item.name;});});
      const nextTerms:Record<string,string>={};
      termResults.forEach(r=>{if(r.status==='fulfilled')r.value.forEach(item=>{if(item.termId && item.termCode)nextTerms[item.termId]=academicTermScopeLabel(item.termCode);});});
      setSchoolNames(prev=>({...prev,...nextSchools}));
      setTermNames(prev=>({...prev,...nextTerms}));
    });
    return ()=>controller.abort();
  },[scopePairsKey]);
  const multipleEnterprises=new Set(usable.map(a=>a.scope.enterpriseOrgId).filter(Boolean)).size>1;
  const scopeOptionLabel=(a:ContextAssignment,index:number)=>{
    const school=(a.scope.schoolOrgId && (schoolNames[a.scope.schoolOrgId] || orgNames[a.scope.schoolOrgId])) || 'Nhà trường đối tác';
    const enterprise=(a.scope.enterpriseOrgId && orgNames[a.scope.enterpriseOrgId]) || 'Doanh nghiệp';
    const term=(a.scope.termId && termNames[a.scope.termId]) || 'Kỳ thực tập hiện hành';
    const parts=multipleEnterprises?[school,enterprise,term]:[school,term];
    return usable.length>1 && !termNames[a.scope.termId||''] && !schoolNames[a.scope.schoolOrgId||''] ? `${parts.join(' · ')} (${index+1})` : parts.join(' · ');
  };
  return <div className="stack assignment-management sent-mentor-workspace"><section className="panel stack t3-sent-scope">
    <div className="t3-sent-scope-head"><div><h2>Phạm vi lời mời</h2><p>Tra cứu và quản lý lời mời Mentor trong phạm vi phụ trách. Mentor cần tự chấp thuận trước khi nhận quyền.</p></div></div>
    <Notice message={assignments.error} tone="error" /><div className="t3-sent-scope-toolbar"><label>Phân công HR quản lý lời mời<select aria-label="Phân công HR quản lý lời mời" value={assignment?.id || ''} disabled={locked || assignments.loading} onChange={e=>setSelected(e.target.value)}>{usable.length!==1 && <option value="">Chọn phạm vi trường và kỳ thực tập…</option>}{usable.map((a,i)=><option key={a.id} value={a.id}>{scopeOptionLabel(a,i)}</option>)}</select></label>
    <button type="button" className="secondary" disabled={locked} onClick={()=>{setSelected('');setRevision(n=>n+1);}}><Icon name="refresh" size={15} />Tải lại phân công</button></div>
    {assignments.data && !usable.length && <p className="t3-sent-empty">Chưa có phân công HR toàn phạm vi còn hiệu lực và quyền mời Mentor.</p>}
  </section>{assignment && <InvitationScope key={assignment.id+':'+revision} assignment={assignment} lock={setLocked} denied={()=>{setSelected('');setRevision(n=>n+1);}} />}</div>;
}
function InvitationScope({assignment,lock,denied}:{assignment:ContextAssignment;lock:(v:boolean)=>void;denied:()=>void}) {
  const [page,setPage]=useState(0),[revision,setRevision]=useState(0),[selected,setSelected]=useState(''),[reason,setReason]=useState(''),[confirmed,setConfirmed]=useState(false),[notice,setNotice]=useState(''),[stale,setStale]=useState(false);
  const [email,setEmail]=useState(''),[decision,setDecision]=useState(''),[groupIds,setGroupIds]=useState<string[]>([]);
  const query=new URLSearchParams({enterpriseOrgId:assignment.scope.enterpriseOrgId!,termId:assignment.scope.termId!}).toString();
  const base='/t3/mentor-invitations/sent';
  const rows=useManagementRead<WorkspacePage<Sent>>(base+'?'+query+'&page='+page,assignment.id,revision);
  const detail=useManagementRead<Sent>(selected?base+'/'+selected+'?'+query:null,assignment.id,revision);
  const groups=useManagementRead<WorkspacePage<GroupOption>>(managementBase+'/groups?'+query+'&schoolOrgId='+assignment.scope.schoolOrgId+'&size=100',assignment.id,revision);
  const [groupPage,setGroupPage]=useState(0);
  const moreGroups=useManagementRead<WorkspacePage<GroupOption>>(groupPage?managementBase+'/groups?'+query+'&schoolOrgId='+assignment.scope.schoolOrgId+'&size=100&page='+groupPage:null,assignment.id,revision);
  const [options,setOptions]=useState<GroupOption[]>([]);
  useEffect(()=>{setOptions(groups.data?.content || []);},[groups.data]);
  useEffect(()=>{if(moreGroups.data)setOptions(old=>[...new Map([...old,...moreGroups.data!.content].map(g=>[g.groupId,g])).values()]);},[moreGroups.data]);
  const command=useWorkflowCommand(assignment.id,denied,lost),busy=command.busy || command.pending;
  useEffect(()=>{lock(busy);return ()=>lock(false);},[busy,lock]);
  useEffect(()=>{if([rows.status,detail.status,groups.status,moreGroups.status].some(s=>s===403 || s===404))denied();},[rows.status,detail.status,groups.status,moreGroups.status]);
  useEffect(()=>{if(command.failureStatus===409)setStale(true);},[command.failureStatus]);
  useEffect(()=>{if(detail.data)setStale(false);},[detail.data]);
  useEffect(()=>{const refresh=()=>{if(!document.hidden && !busy){setConfirmed(false);setRevision(n=>n+1);}};window.addEventListener('focus',refresh);return ()=>window.removeEventListener('focus',refresh);},[busy]);
  const invitation=detail.data?.invitation;
  const validDetail=detail.data && invitation?.invitationId===selected && invitation.enterpriseOrgId===assignment.scope.enterpriseOrgId && invitation.termId===assignment.scope.termId;
  const changed=(message:string)=>{setNotice(message);setConfirmed(false);setSelected('');setRevision(n=>n+1);setGroupPage(0);};
  const groupLabels=new Map(options.map((group,index)=>[group.groupId,
    formatGroupTitle(group),
  ]));
  const namedGroups=invitation?.groupIds.map(id=>groupLabels.get(id)).filter(Boolean) || [];
  const deadlineVisible=!!invitation?.expiresAt && pendingAcceptance(invitation.state);
  return <>
    <section className="panel stack t3-sent-list">
      <div className="t3-sent-card-head">
        <div className="t3-sent-card-title"><h3>Danh sách lời mời đã gửi</h3>{typeof rows.data?.totalElements==='number' && <span className="t3-sent-count">{rows.data.totalElements} lời mời</span>}</div>
        <button type="button" className="secondary t3-sent-reload" disabled={busy} onClick={()=>{setConfirmed(false);command.setMessage('');setRevision(n=>n+1);setGroupPage(0);}}><Icon name="refresh" size={14} />Tải lại lời mời</button>
      </div>
      <Notice message={rows.error} tone="error" /><Notice message={notice} />{!selected && <CommandFeedback command={command} />}
      {rows.loading && <p role="status" className="t3-sent-loading">Đang tải danh sách lời mời…</p>}
      {!!rows.data?.content.length && <div className="assignment-table t3-sent-table"><table><thead><tr><th>Người nhận</th><th>Trạng thái</th><th>Nhóm hướng dẫn</th><th className="t3-sent-col-action">Thao tác</th></tr></thead><tbody>{rows.data.content.map(row=>{const active=selected===row.invitation.invitationId;return <tr key={row.invitation.invitationId} className={active?'is-selected':undefined}><td className="t3-sent-email">{row.email}</td><td><span className="t3-sent-badge" data-tone={stateTone(row.invitation.state)}>{invitationStateLabel(row.invitation.state)}</span></td><td><span className="t3-sent-groups">{row.invitation.groupIds.length} nhóm</span></td><td className="t3-sent-col-action"><button type="button" className={active?'t3-sent-detail-btn is-active':'secondary t3-sent-detail-btn'} disabled={busy} onClick={()=>{setSelected(row.invitation.invitationId);setConfirmed(false);setReason('');}}>Chi tiết lời mời</button></td></tr>;})}</tbody></table></div>}
      {rows.data?.totalElements===0 && <p className="t3-sent-empty">Chưa có lời mời nào được gửi trong phạm vi này.</p>}
      {!!rows.data && rows.data.totalPages>1 && <ManagementPager data={rows.data} disabled={busy || rows.loading} change={p=>{setSelected('');setPage(p);}} />}
      {selected && <WorkflowDetailDialog label="Chi tiết lời mời" className="t3-sent-detail-dialog" compact blocked={busy} onClose={()=>setSelected('')}>
        <div className="t3-sent-detail-head">
          <div><span className="t3-sent-detail-eyebrow">Chi tiết lời mời</span>{validDetail && <h4>{detail.data!.email}</h4>}</div>
          <div className="t3-sent-detail-head-actions">{validDetail && invitation && <span className="t3-sent-badge" data-tone={stateTone(invitation.state)}>{invitationStateLabel(invitation.state)}</span>}<button type="button" className="secondary t3-sent-close-btn" disabled={busy} onClick={()=>setSelected('')}><Icon name="close" size={16} />Đóng</button></div>
        </div>
        <section className="assignment-detail t3-sent-detail stack" aria-label="Thông tin lời mời">
        <Notice message={detail.error} tone="error" /><CommandFeedback command={command} />
        {detail.loading && <p role="status">Đang tải chi tiết lời mời…</p>}
        {(detail.error || stale) && <button type="button" className="secondary" disabled={busy || detail.loading} onClick={()=>{setConfirmed(false);command.setMessage('');setRevision(n=>n+1);}}>Tải lại chi tiết</button>}
        {validDetail && invitation && <>
        <dl className="t3-sent-detail-grid">
          <div><dt>Nhóm hướng dẫn</dt><dd>{namedGroups.length === invitation.groupIds.length && namedGroups.length ? namedGroups.join(', ') : `${invitation.groupIds.length} nhóm`}</dd></div>
          {deadlineVisible && <div><dt>Hạn chấp thuận</dt><dd>{deadline(invitation.expiresAt!)}</dd></div>}
        </dl>
        {stale && <p role="alert" className="t3-sent-alert">Lời mời vừa thay đổi. Tải lại trước khi thu hồi.</p>}
        {invitation.state!=='REVOKED' && <details key={invitation.invitationId} className="t3-sent-revoke"><summary>Thu hồi lời mời</summary><form className="t3-sent-revoke-box" onSubmit={e=>{e.preventDefault();if(!confirmed || stale || !reason)return;command.run<Invitation>('/t3/mentor-invitations/'+invitation.invitationId+'/revoke',{expectedVersion:invitation.version,reasonCode:reason},v=>{
          if(v.invitationId!==invitation.invitationId || v.state!=='REVOKED'){denied();return;}changed('Đã thu hồi lời mời.');
        });}}><fieldset disabled={busy || stale}>
          {invitation.state==='ACCEPTED' && <p className="t3-sent-hint">Phân công hướng dẫn từ lời mời này cũng sẽ được thu hồi.</p>}
          <label>Lý do thu hồi<select value={reason} onChange={e=>{setReason(e.target.value);setConfirmed(false);}} required><option value="">Chọn lý do</option>{revokeReasons.map(([code,label])=><option key={code} value={code}>{label}</option>)}</select></label>
          <label className="assignment-check"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} />Tôi xác nhận thu hồi lời mời.</label>
          <div className="t3-sent-detail-actions">
            <button className="t3-sent-danger-btn" disabled={!confirmed || !reason || stale}>Xác nhận thu hồi</button>
            {['NEW_IDENTITY_PENDING','ACCOUNT_PENDING','MEMBERSHIP_PENDING','REVOKED'].includes(invitation.state) && <button type="button" className="secondary" disabled={busy} onClick={()=>{setEmail(detail.data!.email);setGroupIds(invitation.groupIds.filter(id=>options.some(g=>g.groupId===id)));setDecision('');setNotice('Kiểm tra nhóm và căn cứ trước khi gửi lại. Máy chủ kiểm tra trạng thái và quyền hiện hành.');setSelected('');}}>Chuẩn bị gửi lại lời mời</button>}
          </div>
        </fieldset></form></details>}
        {invitation.state==='REVOKED' && <div className="t3-sent-detail-actions"><button type="button" className="secondary" disabled={busy} onClick={()=>{setEmail(detail.data!.email);setGroupIds(invitation.groupIds.filter(id=>options.some(g=>g.groupId===id)));setDecision('');setNotice('Kiểm tra nhóm và căn cứ trước khi gửi lại. Máy chủ kiểm tra trạng thái và quyền hiện hành.');setSelected('');}}>Chuẩn bị gửi lại lời mời</button></div>}
        </>}
        </section>
      </WorkflowDetailDialog>}
    </section>
    <section className="panel stack t3-sent-compose">
      <div className="t3-sent-card-head"><div><h3>Gửi lời mời Mentor</h3><p className="t3-sent-sub">Nhập email Mentor, căn cứ phân công và chọn nhóm sinh viên cần hướng dẫn.</p></div></div>
      <Notice message={groups.error || moreGroups.error} tone="error" />
      <form onSubmit={e=>{e.preventDefault();if(!groupIds.length || groupIds.some(id=>!options.some(g=>g.groupId===id)))return;command.run<Invitation>('/t3/mentor-invitations',{email:email.trim(),enterpriseOrgId:assignment.scope.enterpriseOrgId,termId:assignment.scope.termId,groupIds:[...groupIds].sort(),decisionRef:decision.trim()},v=>{
        if(v.enterpriseOrgId!==assignment.scope.enterpriseOrgId || v.termId!==assignment.scope.termId){denied();return;}changed(v.state==='REVIEW_REQUIRED'?'Danh tính cần được rà soát. Chưa cấp quyền Mentor.':'Đã gửi lời mời. Mentor cần tự chấp thuận để nhận quyền.');setEmail('');setDecision('');setGroupIds([]);
      });}}><fieldset disabled={busy}>
        <div className="assignment-form-grid">
          <label>Email Mentor được mời<input aria-label="Email Mentor được mời" type="email" placeholder="mentor@congty.vn" required maxLength={254} value={email} onChange={e=>setEmail(e.target.value)} /></label>
          <label>Căn cứ mời Mentor<input aria-label="Căn cứ mời Mentor" placeholder="VD: Quyết định phân công hướng dẫn" required maxLength={120} value={decision} onChange={e=>setDecision(e.target.value)} /></label>
        </div>
        <fieldset className="t3-sent-group-picker"><legend>Nhóm được mời hướng dẫn</legend><div className="t3-sent-group-grid">{options.map(g=><label key={g.groupId} className={'t3-sent-group-chip'+(groupIds.includes(g.groupId)?' is-checked':'')}><input type="checkbox" checked={groupIds.includes(g.groupId)} onChange={e=>setGroupIds(old=>e.target.checked?[...old,g.groupId]:old.filter(id=>id!==g.groupId))} /><strong>{groupLabels.get(g.groupId)}</strong></label>)}</div></fieldset>
        <div className="t3-sent-submit-row"><button disabled={!groupIds.length || groupIds.some(id=>!options.some(g=>g.groupId===id)) || !decision.trim()}>Gửi lời mời Mentor</button></div>
      </fieldset></form>
      {(moreGroups.data || groups.data) && groupPage+1<(moreGroups.data || groups.data)!.totalPages && <button type="button" className="secondary" disabled={busy || moreGroups.loading} onClick={()=>setGroupPage(n=>n+1)}>Tải thêm nhóm được phân công</button>}
      {!groups.loading && options.length===0 && <p className="t3-sent-empty">Chưa có nhóm trong phạm vi HR để gửi lời mời.</p>}
    </section>
  </>;
}
