import {PagerNav} from '../../ui/PagerNav';
import {Icon} from '../../components';
import {formatDateDMY} from '../../ui/dateFormat';
import {canLeaveDemand} from '../cooperation/navigation';
import {WorkflowDetailDialog} from '../cooperation/ui/WorkflowDetailDialog';
import {recordRow} from '../cooperation/ui/recordRow';
import {useEffect,useRef,useState} from 'react';import {api} from '../../api';import {useBrowserRouting} from '../../routing/BrowserRouting';import {view,routeHref} from '../../routing/routes';import {lost,partnerError,usePartnerCommand,workspaceHeaders,type Profile} from './api';import {type Connection,type ConnectionData,type ConnectionHistory,type NetPage,stateNames,localDate,useNetworkDirty} from './network-api';
const cleanData=(data:ConnectionData)=>({...data,workItems:data.workItems.map(v=>v.trim()).filter(Boolean)});
const blank=():ConnectionData=>({purpose:'',message:'',workItems:[],sectorRefs:[],period:{startDate:'',endDate:''},expectedPlaces:null,location:''});
const formatTimeDate=(iso:string)=>{const d=new Date(iso);if(Number.isNaN(d.getTime()))return {time:'',date:localDate(iso)};const pad=(n:number)=>String(n).padStart(2,'0');return {time:`${pad(d.getHours())}:${pad(d.getMinutes())}`,date:`${pad(d.getDate())}/${pad(d.getMonth()+1)}/${d.getFullYear()}`};};
const statusIcon=(state:string)=>state==='ACCEPTED'?'check-circle':state==='PENDING'?'clock':state==='NEEDS_INFORMATION'?'alert':'info';
const verificationLabels: Record<string, string> = {
  DRAFT: 'Bản nháp', SUBMITTED: 'Chờ xác minh', NEEDS_CHANGES: 'Cần bổ sung', APPROVED: 'Đã xác minh', REJECTED: 'Từ chối xác minh',
};
function dateTimeLabel(value: string) {
  const { date, time } = formatTimeDate(value);
  return time ? date + ' · ' + time : date;
}
export function ConnectionDetailsDialog({ id, workspace, names, onClose, onUpdated }: {
  id: string; workspace: string; names: Record<string, string>; onClose: () => void; onUpdated?: () => void;
}) {
  const [busy, setBusy] = useState(false);
  return <WorkflowDetailDialog label="Chi tiết đề nghị kết nối" className="partner-connection-dialog" blocked={busy} onClose={onClose}>
    <header className="candidate-dialog-header">
      <h2>Chi tiết đề nghị kết nối</h2>
      <button type="button" className="secondary" disabled={busy} onClick={() => { if (canLeaveDemand()) onClose(); }}>
        <Icon name="close" size={16} />Đóng
      </button>
    </header>
    <div className="partner-page">
      <ConnectionWorkspace id={id} workspace={workspace} names={names} inDialog onUpdated={onUpdated} onBusyChange={setBusy} />
    </div>
  </WorkflowDetailDialog>;
}

export function ConnectionWorkspace({workspace,orgName,id,target,names,inDialog,onUpdated,onBusyChange}:{
  workspace:string; orgName?:string; id?:string; target?:string; names:Record<string,string>;
  inDialog?:boolean; onUpdated?:()=>void; onBusyChange?:(busy:boolean)=>void;
}){
 const router=useBrowserRouting()!,command=usePartnerCommand(workspace),[partyNames,setPartyNames]=useState<Record<string,string>>({}),[record,setRecord]=useState<Connection|null>(null),[items,setItems]=useState<NetPage<Connection>|null>(null),[history,setHistory]=useState<NetPage<ConnectionHistory>|null>(null),[versionNotice,setVersionNotice]=useState(''),[error,setError]=useState(''),[loading,setLoading]=useState(true),[refresh,setRefresh]=useState(0),[page,setPage]=useState(0),[direction,setDirection]=useState('ALL'),[state,setState]=useState(''),[data,setData]=useState<ConnectionData>(blank),[dirty,setDirty]=useState(false),[reason,setReason]=useState(''),[versions,setVersions]=useState<{sender:number;receiver:number;name:string}|null>(null),[relation,setRelation]=useState<{nextAction:string;schoolVerificationId:string|null;schoolVerificationState:string|null;cooperationIds:string[];cooperationsTruncated:boolean}|null>(null);
 const dirtyRef=useRef(false);dirtyRef.current=dirty;useNetworkDirty(dirty);const clear=()=>{command.forget();setVersionNotice('');setError('Phiên hoặc quyền xem đã thay đổi. Nội dung riêng đã được đóng.');setRecord(null);setPartyNames({});setItems(null);setHistory(null);setVersions(null);setData(blank());setDirty(false);setReason('');setRelation(null);};
 useEffect(()=>{const c=new AbortController();setLoading(true);setError('');setVersionNotice('');setRecord(null);setItems(null);setHistory(null);setRelation(null);setVersions(null);void(async()=>{try{const headers=workspaceHeaders(workspace);if(id==='new'){if(!target)throw new Error('Chọn đối tác từ hồ sơ đầy đủ để gửi đề nghị.');const [sender,receiver]=await Promise.all([api<Profile>('/partner-directory/'+workspace,{headers,signal:c.signal}),api<Profile>('/partner-directory/'+target,{headers,signal:c.signal})]);if(c.signal.aborted)return;if(!receiver.actions?.includes('SEND_CONNECTION'))throw new Error('Đối tác hoặc quyền gửi hiện chưa đáp ứng điều kiện.');setVersions({sender:sender.publicationVersion!,receiver:receiver.publicationVersion!,name:receiver.legalName});}else if(id){const r=await api<Connection>('/connections/'+id,{headers,signal:c.signal});const labels=await api<{organizationId:string;legalName:string}[]>('/connections/'+id+'/parties',{headers,signal:c.signal});if(!c.signal.aborted)setPartyNames(Object.fromEntries(labels.map(o=>[o.organizationId,o.legalName])));const h=await api<NetPage<ConnectionHistory>>('/connections/'+id+'/history?size=100',{headers,signal:c.signal});if(c.signal.aborted)return;setRecord(r);setHistory(h);if(!dirtyRef.current)setData(r.data);const other=r.senderOrganizationId===workspace?r.receiverOrganizationId:r.senderOrganizationId;try{const rel=await api<typeof relation>('/organization-relations/'+other,{headers,signal:c.signal});if(!c.signal.aborted)setRelation(rel);}catch(e){if(lost(e))throw e;if(!c.signal.aborted)setRelation(null);}}else if(target){const rel=await api<{connectionId:string|null}>('/organization-relations/'+target,{headers,signal:c.signal});if(!c.signal.aborted&&rel.connectionId)router.go(view('network-connections',{orgId:workspace,detailId:rel.connectionId}),{replace:true});else if(!c.signal.aborted)setError('Chưa có đề nghị trao đổi cho cặp tổ chức này.');}else {const q=new URLSearchParams({page:String(page),size:'25',direction});if(state)q.set('state',state);const result=await api<NetPage<Connection>>('/connections?'+q,{headers,signal:c.signal});if(!c.signal.aborted)setItems(result);}}catch(e){if(!c.signal.aborted){setError(partnerError(e));if(lost(e))clear();}}finally{if(!c.signal.aborted)setLoading(false);}})();return()=>c.abort();},[workspace,id,target,page,direction,state,refresh]);
 useEffect(()=>{if(!id||id==='new')return;const c=new AbortController(),timer=setInterval(()=>{void api<Connection>('/connections/'+id,{signal:c.signal,headers:workspaceHeaders(workspace)}).then(r=>{if(!c.signal.aborted&&record&&r.version!==record.version){if(dirtyRef.current)setVersionNotice('Phiên bản đã thay đổi. Nội dung đang nhập được giữ; đối chiếu trước khi tải lại.');else setRefresh(v=>v+1);}}).catch(e=>{if(!c.signal.aborted&&lost(e))clear();});},15000);return()=>{c.abort();clearInterval(timer);};},[workspace,id,record?.version]);
 const [openId, setOpenId] = useState('');
 const listChanged = useRef(false);
 useEffect(() => { onBusyChange?.(command.busy); }, [command.busy, onBusyChange]);
 function afterSave(saved: Connection) {
   setDirty(false);
   setReason('');
   setRecord(saved);
   setRefresh(value => value + 1);
   onUpdated?.();
   if (id === 'new') router.go(view('network-connections', { orgId: workspace, detailId: saved.id }), { guard: false });
 }
 async function mutate(path:string,payload:unknown){try{afterSave(await command.execute<Connection>(path,'POST',payload));}catch(e){if(lost(e))clear();}}
 const change=<K extends keyof ConnectionData>(k:K,v:ConnectionData[K])=>{setData(d=>({...d,[k]:v}));setDirty(true);};
 const dataForm=<div className="partner-connection-fields"><label>Mục đích trao đổi<input required maxLength={200} value={data.purpose} onChange={e=>change('purpose',e.target.value)}/></label><label>Nội dung đề nghị<textarea required maxLength={3000} value={data.message} onChange={e=>change('message',e.target.value)}/></label><p className="partner-muted">Không nhập email/số điện thoại cá nhân, thông tin sinh viên hoặc nội dung tài liệu riêng vào đề nghị.</p><label>Công việc / chương trình · mỗi dòng một mục<textarea value={data.workItems.join('\n')} onChange={e=>change('workItems',e.target.value.split('\n').slice(0,20))}/></label><label>Địa điểm dự kiến<input required maxLength={500} value={data.location} onChange={e=>change('location',e.target.value)}/></label><div className="partner-form-grid"><label>Từ ngày<input type="date" required value={data.period.startDate} onChange={e=>change('period',{...data.period,startDate:e.target.value})}/></label><label>Đến ngày<input type="date" required min={data.period.startDate} value={data.period.endDate} onChange={e=>change('period',{...data.period,endDate:e.target.value})}/></label></div><label>Số chỗ dự kiến · không là chỉ tiêu đã duyệt<input type="number" min={1} max={10000} value={data.expectedPlaces??''} onChange={e=>change('expectedPlaces',e.target.value?Number(e.target.value):null)}/></label></div>;
 const outgoing = record?.senderOrganizationId === workspace;
 const other = record ? outgoing ? record.receiverOrganizationId : record.senderOrganizationId : '';
 const deadline = record ? new Date(record.expiresAt).getTime() <= Date.now() : false;
 const waitingForResponse = record?.state === 'PENDING' || record?.state === 'NEEDS_INFORMATION';
 const canRespond = record?.receiverOrganizationId === workspace && waitingForResponse && !deadline;
 const canWithdraw = outgoing && waitingForResponse && !deadline;
 const canClose = record?.state === 'ACCEPTED';
 const actionBlocked = command.busy || command.pending;
 const listHref = '/partners/connections?workspace=' + workspace;
 const cooperationIds = relation?.cooperationIds ?? [];
 const showVerification = Boolean(relation?.schoolVerificationId || relation?.nextAction === 'OPEN_T5');
 const showRelatedRecords = showVerification || cooperationIds.length > 0;
 const cooperationLinks = record && cooperationIds.map((id, index) => <li key={id}><a className="partner-next-link"
   href={routeHref(view(record.schoolOrganizationId === workspace ? 'school' : 'demands', {
     orgId: workspace, schoolId: record.schoolOrganizationId, portalPage: 'cooperations', recordId: id, cooperationId: id,
   }))}><Icon name="briefcase" size={16} /><span>{cooperationIds.length === 1 ? 'Mở hồ sơ hợp tác' : `Hồ sơ hợp tác ${index + 1}`}</span>
   <Icon name="chevron-right" size={16} /></a></li>);
 return <section className={'partner-stack partner-workflow partner-connections-workspace' + (!id ? ' is-list' : id === 'new' ? '' : ' is-detail')}>
 {id==='new' ? <header className="partner-card partner-connections-head"><span className="partner-workflow-symbol" aria-hidden="true"><Icon name="mail" size={20}/></span>
   <div className="partner-connections-head-copy"><h1>Gửi đề nghị kết nối</h1></div>
   <a className="partner-link-button secondary" href={listHref}>Về danh sách</a>
 </header> : id && !inDialog && <div className="partner-connection-back"><a className="partner-link-button secondary" href={listHref}><Icon name="arrow-left" size={16} />Về danh sách</a></div>}
 {versionNotice&&<section className="partner-notice"><p role="alert">{versionNotice}</p><button onClick={()=>{if(window.confirm('Bỏ nội dung đang nhập và tải phiên bản hiện hành?')){setDirty(false);dirtyRef.current=false;setReason('');setRefresh(n=>n+1);}}}>Tải phiên bản hiện hành sau khi đối chiếu</button></section>}{command.message&&<p role="alert">{command.message}</p>}{command.pending&&<button disabled={command.busy} onClick={()=>void command.retry<Connection>().then(afterSave).catch(()=>{})}>Thử lại đúng thao tác vừa gửi</button>}
 {loading?<p role="status">Đang tải theo quyền hiện hành…</p>:error?<section className="partner-empty"><p role="alert">{error}</p><button onClick={()=>{if(!dirty||window.confirm('Bỏ nội dung đang nhập để tải phiên bản hiện tại?')){setDirty(false);dirtyRef.current=false;setRefresh(n=>n+1);}}}>Tải lại</button></section>:id==='new'&&versions?<div className="partner-connection-layout"><form className="partner-card partner-stack partner-compose-form" onSubmit={e=>{e.preventDefault();void mutate('/connections',{receiverOrganizationId:target,expectedSenderPublicationVersion:versions.sender,expectedReceiverPublicationVersion:versions.receiver,data:cleanData(data)});}}><h2>{versions.name}</h2><fieldset disabled={command.busy||command.pending}>{dataForm}<button>Gửi đề nghị trao đổi</button></fieldset></form><aside className="partner-connection-aside"><section className="partner-card partner-compose-context"><span className="partner-context-icon" aria-hidden="true"><Icon name="building" size={25}/></span><small>Đối tác nhận đề nghị</small><h2>{versions.name}</h2><h3>Thông tin cần chuẩn bị</h3><ul><li>Mục đích và nội dung trao đổi.</li><li>Chương trình, địa điểm và thời gian dự kiến.</li><li>Số chỗ dự kiến của tổ chức.</li></ul><p className="partner-muted">Thông tin đề nghị được gửi trong phạm vi hai tổ chức.</p></section></aside></div>:record?<div className="partner-connection-layout"><div className="partner-connection-main">
      <section className="partner-card partner-connection-summary">
        <header className="partner-connection-summary-head">
          <div className="partner-connection-identity">
            <span className="partner-related-symbol"><Icon name="building" size={19} /></span>
            <h2>{partyNames[other] || names[other] || 'Đối tác'}</h2>
          </div>
          <div className="partner-connection-meta">
            <dl className="partner-connection-dates">
              <div><dt>Đã gửi</dt><dd><time dateTime={record.createdAt}>{dateTimeLabel(record.createdAt)}</time></dd></div>
              {(waitingForResponse || record.state === 'EXPIRED') &&
                <div><dt>Hạn phản hồi</dt><dd><time dateTime={record.expiresAt}>{dateTimeLabel(record.expiresAt)}</time></dd></div>}
            </dl>
            <h3 className="partner-status" data-state={record.state}>
              <Icon name={statusIcon(record.state)} size={15} />{stateNames[record.state] || record.state}
            </h3>
          </div>
        </header>
        <div className="partner-connection-message">
          <h3>{record.data.purpose}</h3>
          <p className="partner-prose">{record.data.message}</p>
        </div>
        {!!record.data.workItems.length && <div className="partner-connection-programs">
          <h4>Hoạt động</h4>
          <ul>{record.data.workItems.map((item, index) => <li key={index}>{item}</li>)}</ul>
        </div>}
        <dl className="partner-connection-facts">
          {record.data.location && <div><dt>Địa điểm</dt><dd>{record.data.location}</dd></div>}
          {record.data.period.startDate && record.data.period.endDate && <div><dt>Thời gian dự kiến</dt>
            <dd>{formatDateDMY(record.data.period.startDate)} – {formatDateDMY(record.data.period.endDate)}</dd></div>}
          {record.data.expectedPlaces != null && <div><dt>Số chỗ dự kiến</dt><dd>{record.data.expectedPlaces}</dd></div>}
        </dl>
        {record.lastReason && <p className="partner-notice"><strong>Phản hồi gần nhất</strong><br />{record.lastReason}</p>}
        {deadline && waitingForResponse && <p className="partner-notice" role="status">Đề nghị đã quá hạn phản hồi.</p>}
      </section>

      {outgoing && record.state === 'NEEDS_INFORMATION' && !deadline && <form className="partner-card partner-stack"
        onSubmit={event => { event.preventDefault(); void mutate('/connections/' + record.id + '/supplements', { expectedVersion: record.version, data: cleanData(data) }); }}>
        <h2>Bổ sung theo yêu cầu</h2><p>Hạn phản hồi vẫn áp dụng như trên.</p>
        <fieldset disabled={actionBlocked}>{dataForm}<button>Gửi bản bổ sung</button></fieldset>
      </form>}

      {canRespond && <section className="partner-card partner-stack partner-response-panel">
        <h2>Phản hồi đề nghị</h2>
        <label>Lý do<textarea rows={2} maxLength={1000} value={reason}
          placeholder={record.state === 'PENDING' ? 'Nhập lý do nếu cần bổ sung hoặc từ chối…' : 'Nhập lý do từ chối…'}
          onChange={event => { setReason(event.target.value); setDirty(true); }} /></label>
        {record.state === 'PENDING' && <p className="partner-response-hint">Cần nhập lý do khi yêu cầu bổ sung hoặc từ chối.</p>}
        <div className="partner-actions">
          {record.state === 'PENDING' && <>
              <button disabled={actionBlocked} onClick={() => void mutate('/connections/' + record.id + '/response',
                { expectedVersion: record.version, decision: 'ACCEPT', reason: reason.trim() || null })}>Đồng ý trao đổi</button>
              <button className="secondary" disabled={!reason.trim() || actionBlocked} onClick={() => void mutate('/connections/' + record.id + '/response',
                { expectedVersion: record.version, decision: 'REQUEST_INFO', reason })}>Yêu cầu bổ sung</button>
          </>}
          <button className="secondary partner-danger" disabled={!reason.trim() || actionBlocked} onClick={() => void mutate('/connections/' + record.id + '/response',
            { expectedVersion: record.version, decision: 'DECLINE', reason })}>Từ chối đề nghị</button>
        </div>
      </section>}

      {!!history?.content.length && <section className="partner-card partner-timeline">
        <h2>Lịch sử trao đổi</h2>
        {history.content.map(entry => <article key={entry.id}>
          <div className="partner-history-heading"><h3>{stateNames[entry.state] || entry.state}</h3>
            <time dateTime={entry.occurredAt}>{dateTimeLabel(entry.occurredAt)}</time></div>
          {entry.reason && <p>{entry.reason}</p>}
          {entry.data && <details><summary>Xem nội dung</summary><p>{entry.data.purpose}</p>
            <p className="partner-prose">{entry.data.message}</p></details>}
        </article>)}
        {history.totalElements > history.content.length && <button className="secondary"
          onClick={() => void api<NetPage<ConnectionHistory>>('/connections/' + record.id + '/history?page=' + Math.floor(history.content.length / 100) + '&size=100',
            { headers: workspaceHeaders(workspace) }).then(result => setHistory({ ...result, content: [...history.content, ...result.content] })).catch(error => setError(partnerError(error)))}>
          Tải thêm lịch sử
        </button>}
      </section>}
    </div>
    <aside className="partner-connection-aside"><section className={'partner-card partner-next-steps' + (showRelatedRecords ? '' : ' is-actions-only')}>
      {showRelatedRecords && <h2><span className="partner-related-symbol"><Icon name="layers" size={18} /></span>Hồ sơ liên quan</h2>}
      {relation && showVerification && <a className="partner-next-link"
        aria-label={relation.schoolVerificationId ? 'Mở hồ sơ xác minh' : 'Xác minh doanh nghiệp'}
        aria-description={relation.schoolVerificationState ? verificationLabels[relation.schoolVerificationState] : undefined}
        href={routeHref(view(record.schoolOrganizationId === workspace ? 'school' : 'demands', {
          orgId: workspace, schoolId: record.schoolOrganizationId, portalPage: 'verifications', recordId: relation.schoolVerificationId || undefined,
        }))}><Icon name="shield" size={17} /><span>{relation.schoolVerificationId ? 'Mở hồ sơ xác minh' : 'Xác minh doanh nghiệp'}
        {relation.schoolVerificationState && <small>{verificationLabels[relation.schoolVerificationState] || 'Chưa rõ trạng thái'}</small>}</span>
        <Icon name="chevron-right" size={16} /></a>}
      {cooperationIds.length === 1 && <ul>{cooperationLinks}</ul>}
      {cooperationIds.length > 1 && <details className="partner-cooperation-links">
        <summary><Icon name="briefcase" size={17} /><span>{cooperationIds.length} hồ sơ hợp tác</span>
          <Icon name="chevron-down" size={16} /></summary>
        <ul>{cooperationLinks}</ul>
      </details>}
      {!relation && <p role="status">Chưa tải được hồ sơ liên quan.</p>}
      {relation?.cooperationsTruncated && <p>Xem thêm trong mục Hợp tác.</p>}
      <footer className="partner-related-footer">
        <a className="partner-next-link" href={'/partners/review-cases/new?connection=' + record.id}>
          <Icon name="shield" size={17} /><span>Gửi yêu cầu xem xét</span><Icon name="chevron-right" size={16} />
        </a>
      </footer>
    </section>
      {canWithdraw && <details className="partner-card partner-close-connection partner-withdraw-connection">
        <summary><Icon name="close" size={17} /><span>Rút đề nghị</span><Icon name="chevron-down" size={16} /></summary>
        <form onSubmit={event => {
          event.preventDefault();
          if (reason.trim() && !actionBlocked) void mutate('/connections/' + record.id + '/withdraw', { expectedVersion: record.version, reason });
        }}>
          <label>Lý do<textarea rows={2} required maxLength={1000} value={reason}
            placeholder="Nhập lý do rút đề nghị…" onChange={event => { setReason(event.target.value); setDirty(true); }} /></label>
          <button className="secondary partner-danger" disabled={!reason.trim() || actionBlocked}>Xác nhận rút</button>
        </form>
      </details>}
      {canClose && <details className="partner-card partner-close-connection">
        <summary><Icon name="close" size={17} /><span>Đóng trao đổi</span><Icon name="chevron-down" size={16} /></summary>
        <form onSubmit={event => {
          event.preventDefault();
          if (reason.trim() && !actionBlocked) void mutate('/connections/' + record.id + '/close', { expectedVersion: record.version, reason });
        }}>
          <label>Lý do<textarea rows={2} required maxLength={1000} value={reason} onChange={event => {
            setReason(event.target.value);
            setDirty(true);
          }} /></label>
          <button className="secondary partner-danger" disabled={!reason.trim() || actionBlocked}>Xác nhận đóng</button>
        </form>
      </details>}
    </aside>
  </div>:items&&<div className="partner-card partner-connections-sheet"><header className="partner-connections-banner"><div className="partner-connections-banner-left"><span className="partner-connections-banner-icon" aria-hidden="true"><Icon name="mail" size={20}/></span><div className="partner-connections-head-copy"><h1>Đề nghị kết nối</h1><p>Trao đổi kết nối giữa hai tổ chức trước khi xác minh và hợp tác thực tập.</p></div></div><span className="partner-banner-pill"><Icon name="building" size={14}/>{orgName||'Trao đổi và lịch sử'}</span></header><div className="partner-connection-toolbar"><div className="partner-filter-tabs" role="group" aria-label="Lọc nhanh đề nghị">{['','PENDING','NEEDS_INFORMATION','ACCEPTED'].map(value=><button type="button" className="secondary" key={value} aria-pressed={state===value} onClick={()=>{setState(value);setPage(0);}}>{value?stateNames[value]:'Tất cả đề nghị'}</button>)}</div><div className="partner-filters"><label><span className="partner-sr-only">Chiều đề nghị</span><select aria-label="Chiều đề nghị" value={direction} onChange={e=>{setDirection(e.target.value);setPage(0);}}><option value="ALL">Cả hai chiều</option><option value="INCOMING">Đề nghị nhận được</option><option value="OUTGOING">Đề nghị đã gửi</option></select></label><label><span className="partner-sr-only">Trạng thái</span><select aria-label="Trạng thái" value={state} onChange={e=>{setState(e.target.value);setPage(0);}}><option value="">Tất cả trạng thái</option>{['PENDING','NEEDS_INFORMATION','ACCEPTED','DECLINED','WITHDRAWN','EXPIRED','CLOSED'].map(s=><option key={s} value={s}>{stateNames[s]}</option>)}</select></label></div></div>{items.content.length?<div className="partner-connection-table-wrap"><table className="partner-connection-table"><thead><tr><th>Đối tác / Nội dung đề nghị</th><th>Chiều đề nghị</th><th>Trạng thái</th><th>Ngày gửi</th><th>Hạn phản hồi</th><th className="partner-col-action"><span className="partner-sr-only">Xem chi tiết</span></th></tr></thead><tbody>{items.content.map(r=>{const outgoing=r.senderOrganizationId===workspace,partner=names[outgoing?r.receiverOrganizationId:r.senderOrganizationId]||'Đối tác trao đổi',sent=formatTimeDate(r.createdAt),due=formatTimeDate(r.expiresAt);return <tr className="partner-record-card partner-connection-row" key={r.id} {...recordRow(() => setOpenId(r.id))} tabIndex={-1}><td className="partner-col-main"><div className="partner-row-identity"><span className="partner-record-icon" aria-hidden="true"><Icon name="layers" size={18}/></span><div className="partner-row-copy"><strong>{partner}</strong><p className="partner-row-purpose">{r.data.purpose}</p></div></div></td><td className="partner-col-dir" data-label="Chiều đề nghị"><span className="partner-direction" data-direction={outgoing?'OUTGOING':'INCOMING'}>{outgoing?'↑ Đã gửi':'↓ Nhận được'}</span></td><td className="partner-col-state" data-label="Trạng thái"><span className="partner-status" data-state={r.state}><Icon name={statusIcon(r.state)} size={13}/>{stateNames[r.state]||r.state}</span></td><td className="partner-col-date" data-label="Ngày gửi"><span className="partner-date-stack"><b>{sent.time}</b><span>{sent.date}</span></span></td><td className="partner-col-date" data-label="Hạn phản hồi"><span className="partner-date-stack"><b>{due.time}</b><span>{due.date}</span></span></td><td className="partner-col-action"><button type="button" className="secondary partner-open-btn" aria-label="Mở đề nghị" aria-haspopup="dialog" title="Mở đề nghị" onClick={() => setOpenId(r.id)}><Icon name="chevron-right" size={18}/></button></td></tr>;})}</tbody></table></div>:<div className="partner-empty partner-connection-empty"><h2>Chưa có đề nghị trong bộ lọc này</h2><a href={'/partners/directory?workspace='+workspace}>Tìm đối tác trong danh bạ</a></div>}<p className="partner-connection-footnote"><Icon name="info" size={16}/><span>Hợp tác thực tập cần xác minh tổ chức và phê duyệt riêng.</span></p><PagerNav page={page} totalPages={items.totalPages} totalElements={items.totalElements} unitLabel="đề nghị" onChange={setPage} busy={loading}/></div>}
  {openId && <ConnectionDetailsDialog key={openId} id={openId} workspace={workspace} names={names}
    onUpdated={() => { listChanged.current = true; }}
    onClose={() => {
      setOpenId('');
      if (listChanged.current) { listChanged.current = false; setRefresh(value => value + 1); }
    }} />}
 </section>;
}
