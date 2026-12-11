import { numberedLabels } from '../../ui/localDate';
import '../workspace-ui/lumen-seven-day.css';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { api, apiGetWithHeaders, ApiError, SessionPausedError } from '../../api';
import { formatGroupCode } from '../internship/displayLabels';
import './chat.css';
import {Badge,Empty,Icon,Loading,Notice,SectionTitle} from '../workspace-ui';
import { ChatAttachment, ChatFilePicker, type ChatFileSelection } from './ChatFiles';
import { ChatTaskPicker, ChatDeliveryPicker, ChatResourceLink, type ChatResource } from './ChatResources';
import {NotificationPreferences} from './NotificationPreferences';
import { WorkspaceViews } from '../workspace-ui/WorkspaceViews';
import { GroupMeetings } from './GroupMeetings';
import {NotificationHub,useNotificationCenter} from '../notifications/NotificationHub';
import {useNoticeFocus} from '../notifications/useNoticeFocus';

type Room = { id: string; state: string; version: number; latestSequence: number; lastReadSequence: number; readCursorVersion: number; unreadCount: number; capabilities: string[] };
type Message = { id: string; sequence: number; clientMessageId: string; senderId: string; senderLabel: string | null; text: string | null; fileIds: string[]; resourceRef?: ChatResource | null; createdAt: string; replyToMessageId: string | null; mentionUserIds: string[] };
type Member = { userId: string; displayLabel: string | null; canMention: boolean };
type Page<T> = { content: T[]; nextCursor: string | null };
type MessageInput = { clientMessageId: string; text: string | null; fileIds: string[]; resourceRef: ChatResource | null; replyToMessageId: string | null; mentionUserIds: string[] };
type InboxItem = { id: string; safeTitle: string; createdAt: string; readAt: string | null; version: number };
type MemberLabel=(member:{userId:string;displayLabel?:string|null},self:string,position?:number)=>string;
const updateEvent = 'collaboration-updated';
type ConversationView = 'chat' | 'meetings' | 'notifications';
type ConversationContext = { title: string; subtitle?: string; onOpenTasks?: () => void; onOpenReports?: () => void; reportsHref?: string; onOpenMeetings?: () => void };
function ReplyPreview({message, userId, members,memberLabel}: {message?: Message; userId: string; members: Member[];memberLabel:MemberLabel}) {
  return <span className="chat-quote">{message ? <><strong>{memberLabel({userId: message.senderId, displayLabel: message.senderLabel}, userId, members.findIndex(m=>m.userId===message.senderId))}</strong>
    <span>{message.text || (message.fileIds?.length ? 'Tin nhắn có tệp đính kèm' : 'Tin nhắn được liên kết')}</span></>
    : <span>Nội dung trả lời không có trong phạm vi đang xem.</span>}</span>;
}

export function GroupChat({ userId, groupId, ownerType = 'GROUP', contextId, onBusyChange, disabled=false, view, embedded=false, conversationContext }: { userId: string; groupId?: string; ownerType?: 'GROUP' | 'SCREENING_CASE' | 'FREELANCE_AGREEMENT'; contextId?: string; onBusyChange?: (busy:boolean)=>void; disabled?:boolean; view?: ConversationView; embedded?: boolean; conversationContext?: ConversationContext }) {
  const center=useNotificationCenter(userId),meetingFocus=useNoticeFocus('meeting');
  const [enabled, setEnabled] = useState<boolean|null>(null), [open, setOpen] = useState(embedded||!!meetingFocus);
  const [localView, setLocalView] = useState<ConversationView>('chat');
  useEffect(()=>{if(meetingFocus){setLocalView('meetings');setOpen(true);}},[meetingFocus]);
  const activeView = view || localView;
  const [preferencesBusy,setPreferencesBusy]=useState(false);
  const [calendarBusy, setCalendarBusy] = useState(false), [chatBusy,setChatBusy]=useState(false),[chatPending,setChatPending]=useState(false);
  const outerBusy=useRef(onBusyChange);outerBusy.current=onBusyChange;
  useEffect(()=>{outerBusy.current?.(calendarBusy||chatBusy||preferencesBusy);},[calendarBusy,chatBusy,preferencesBusy]);
  useEffect(()=>()=>{outerBusy.current?.(false);},[]);
  useEffect(() => {
    if (!calendarBusy && !chatBusy && !preferencesBusy) return;
    const leave = (event: Event) => event.preventDefault();
    const unload = (event: BeforeUnloadEvent) => {event.preventDefault(); event.returnValue = '';};
    window.addEventListener('demand-before-leave', leave); window.addEventListener('beforeunload', unload);
    return () => {window.removeEventListener('demand-before-leave', leave); window.removeEventListener('beforeunload', unload);};
  }, [calendarBusy, chatBusy, preferencesBusy]);
  const [groups, setGroups] = useState<{ id: string; label: string }[]>([]), [selected, setSelected] = useState('');
  const [groupCursor, setGroupCursor] = useState<string | null>(null), [groupBusy, setGroupBusy] = useState(false), [groupError, setGroupError] = useState('');
  const groupEpoch = useRef(0);
  useEffect(() => {
    const controller = new AbortController(); setEnabled(null); setOpen(embedded||!!meetingFocus); setGroups([]); setSelected(''); setGroupCursor(null); setGroupError(''); setGroupBusy(false); setCalendarBusy(false);
    void api<{ enabled: boolean }>('/collaboration/status', { signal: controller.signal }).then(r => {
      if (!controller.signal.aborted) setEnabled(r.enabled);
    }).catch(() => {if(!controller.signal.aborted)setEnabled(false);});
    return () => { groupEpoch.current++; controller.abort(); };
  }, [userId, embedded]);
  useEffect(() => {
    if (!enabled || groupId) return;
    const controller = new AbortController();
    void api<Page<{ id: string; label: string }>>('/collaboration/groups', { signal: controller.signal }).then(r => {
      if (!controller.signal.aborted) { setGroups(r.content); setSelected(r.content[0]?.id || ''); setGroupCursor(r.nextCursor); }
    }).catch(() => { if (!controller.signal.aborted) setGroups([]); });
    return () => controller.abort();
  }, [enabled, groupId, userId]);
  useEffect(() => {
    if (!enabled || !open) return;
    let source: EventSource | null = null, timer = 0, stopped = false;
    const refresh = () => window.dispatchEvent(new Event(updateEvent));
    function connect() {
      if (stopped) return;
      source = new EventSource('/api/v1/realtime/events', { withCredentials: true });
      source.onopen = refresh; // Snapshot after the stream boundary closes the initial REST/SSE race.
      for (const type of ['MESSAGE_CREATED', 'READ_CHANGED', 'NOTIFICATION_CREATED', 'RESOURCE_CHANGED', 'ACCESS_CHANGED', 'RESYNC_REQUIRED']) source.addEventListener(type, refresh);
      source.onerror = () => { source?.close(); refresh(); if (!stopped) timer = window.setTimeout(connect, 3000); };
    }
    connect();
    return () => { stopped = true; source?.close(); window.clearTimeout(timer); };
  }, [enabled, open, userId]);
  async function moreGroups() {
    if (!groupCursor || groupBusy) return; const epoch = groupEpoch.current; setGroupBusy(true); setGroupError('');
    function failed(e: unknown) {
      if (epoch !== groupEpoch.current) return;
      if (e instanceof SessionPausedError || e instanceof ApiError && [401, 403, 404].includes(e.status) && e.errorCode !== 'CSRF_INVALID') { groupEpoch.current++; setGroups([]); setSelected(''); setGroupCursor(null); setGroupBusy(false); }
      setGroupError('Chưa tải lại được danh sách nhóm.');
    }
    try { const page = await api<Page<{ id: string; label: string }>>('/collaboration/groups?' + new URLSearchParams({ cursor: groupCursor })); if (epoch !== groupEpoch.current) return; setGroups(old => [...new Map([...old, ...page.content].map(g => [g.id, g])).values()]); setSelected(old => old || page.content[0]?.id || ''); setGroupCursor(page.nextCursor); }
    catch (e) {
      if (epoch !== groupEpoch.current) return;
      if (e instanceof ApiError && e.status === 410) {
        try { const page = await api<Page<{ id: string; label: string }>>('/collaboration/groups'); if (epoch === groupEpoch.current) { setGroups(page.content); setSelected(old => page.content.some(g => g.id === old) ? old : page.content[0]?.id || ''); setGroupCursor(page.nextCursor); setGroupError('Danh sách cũ đã hết hạn. Đã tải lại các nhóm hiện tại.'); } }
        catch (refreshError) { failed(refreshError); }
      } else if (e instanceof SessionPausedError || e instanceof ApiError && [401, 403, 404].includes(e.status)) failed(e);
      else setGroupError('Chưa tải được các nhóm tiếp theo.');
    } finally { if (epoch === groupEpoch.current) setGroupBusy(false); }
  }
  if(!enabled)return embedded?(enabled===null?<Loading label="Đang xác nhận khu vực trao đổi…"/>:<Empty title="Trao đổi và lịch họp chưa khả dụng" icon="lock">Kiểm tra trạng thái chức năng và phạm vi được cấp quyền của tài khoản.</Empty>):null;
  if(!groupId&&groups.length===0&&!groupCursor)return embedded?<Empty title="Chưa có nhóm để mở trao đổi" icon="users">Nhóm sẽ xuất hiện sau khi phạm vi tham gia được xác nhận.</Empty>:null;
  const owner = groupId || selected;
  return <section className="panel collaboration-chat ux7-lumen-scope" aria-label="Trao đổi nhóm">
    {!embedded&&<div className="chat-toolbar"><SectionTitle title={ownerType === 'GROUP' ? 'Trao đổi nhóm' : ownerType==='FREELANCE_AGREEMENT'?'Trao đổi dự án':'Trao đổi tuyển chọn'} icon="users" description="Trao đổi, chia sẻ tài liệu và theo dõi công việc trong đúng phạm vi được cấp quyền."/>{!embedded && <button className="secondary" disabled={calendarBusy||chatBusy||preferencesBusy} aria-expanded={open} onClick={() => setOpen(v => !v)}>{open ? 'Đóng trao đổi' : 'Mở trao đổi'}</button>}</div>}
    {open && <>
      {!groupId && <label>Nhóm trao đổi<select aria-label="Nhóm trao đổi" disabled={calendarBusy||chatBusy} value={selected} onChange={e => setSelected(e.target.value)}>{groups.map(g => <option key={g.id} value={g.id}>Nhóm {formatGroupCode(g.label)}</option>)}</select></label>}
      {groupCursor && <button className="secondary" disabled={groupBusy || calendarBusy||chatPending} onClick={() => void moreGroups()}>Xem thêm nhóm</button>}{groupError && <p role="alert">{groupError}</p>}
      {!view && <WorkspaceViews label="Khu vực trao đổi" value={activeView} onChange={id => setLocalView(id as ConversationView)} items={[{id:'chat',label:'Hội thoại',content:null},...(ownerType!=='SCREENING_CASE'?[{id:'meetings',label:'Lịch họp',content:null}]:[]),{id:'notifications',label:'Thông báo & email',content:null}]}/>}
      {calendarBusy && activeView !== 'meetings' && <Notice title="Lịch họp đang hoạt động">Phiên họp hoặc nội dung đang soạn được giữ nguyên. Mở Lịch họp để tiếp tục.</Notice>}
      {owner && <fieldset disabled={disabled} className="chat-boundary"><ChatRoom key={`${ownerType}:${userId}:${owner}:${contextId || ''}`} ownerType={ownerType} userId={userId} groupId={owner} contextId={contextId} view={activeView} calendarDisabled={groupBusy} onCalendarBusyChange={setCalendarBusy} onChatBusyChange={setChatBusy} onPendingChange={setChatPending} conversationContext={conversationContext || {title: groups.find(g=>g.id===owner)?.label ? 'Nhóm ' + formatGroupCode(groups.find(g=>g.id===owner)!.label) : ownerType==='GROUP'?'Không gian nhóm':ownerType==='FREELANCE_AGREEMENT'?'Không gian dự án':'Trao đổi tuyển chọn'}} onOpenMeetings={conversationContext?.onOpenMeetings || (!view ? ()=>setLocalView('meetings') : undefined)} /></fieldset>}
      <div hidden={activeView !== 'notifications'}>{center?.enabled?<NotificationHub key={userId} userId={userId} embedded disabled={disabled}/>:<><NotificationPreferences key={"preferences:"+userId} onBusyChange={setPreferencesBusy}/><Inbox key={userId}/></>}</div>
    </>}
  </section>;
}

function ChatRoom({ userId, groupId, ownerType, contextId, view, calendarDisabled, onCalendarBusyChange, onChatBusyChange, onPendingChange, conversationContext, onOpenMeetings }: { userId: string; groupId: string; ownerType: 'GROUP' | 'SCREENING_CASE' | 'FREELANCE_AGREEMENT'; contextId?: string; view: ConversationView; calendarDisabled: boolean; onCalendarBusyChange: (busy: boolean) => void; onChatBusyChange:(busy:boolean)=>void; onPendingChange:(busy:boolean)=>void; conversationContext: ConversationContext; onOpenMeetings?:()=>void }) {
  const contextPanelId=useId(), [contextOpen,setContextOpen]=useState(false);
  const fallback=useRef({scope:'',label:numberedLabels('Thành viên')});
  const labelScope=ownerType+':'+groupId+':'+userId;
  if(fallback.current.scope!==labelScope)fallback.current={scope:labelScope,label:numberedLabels('Thành viên')};
  const memberLabel:MemberLabel=(member,self)=>member.userId===self?'Bạn':member.displayLabel||fallback.current.label(member.userId);
  const filePickerHost=useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState<Room | null>(null), [messages, setMessages] = useState<Message[]>([]), [members, setMembers] = useState<Member[]>([]);
  const [cursor, setCursor] = useState<string | null>(null), [error, setError] = useState(''), [draft, setDraft] = useState('');
  const [calendarSeen, setCalendarSeen] = useState(view === 'meetings');
  useEffect(() => {if (view === 'meetings') setCalendarSeen(true);}, [view]);
  const [reply, setReply] = useState<string | null>(null), [mentions, setMentions] = useState<string[]>([]);
  const [resource, setResource] = useState<ChatResource | null>(null);
  const [pending, setPending] = useState<{ key: string; body: MessageInput } | null>(null), [sending, setSending] = useState(false);
  const [files, setFiles] = useState<ChatFileSelection>({ ids: [], ready: true }), [fileBatch, setFileBatch] = useState(0), [memberCursor, setMemberCursor] = useState<string | null>(null);
  useEffect(()=>{onPendingChange(sending||!!pending);},[sending,pending,onPendingChange]);
  useEffect(()=>()=>{onPendingChange(false);},[onPendingChange]);
  useEffect(()=>{onChatBusyChange(sending||!!pending||!!draft||files.ids.length>0||!files.ready||!!reply||mentions.length>0||!!resource);},[sending,pending,draft,files,reply,mentions,resource,onChatBusyChange]);
  useEffect(()=>()=>{onChatBusyChange(false);},[onChatBusyChange]);
  const filesChanged = useCallback((value: ChatFileSelection) => setFiles(value), []);
  const loading = useRef(false), alive = useRef(true), cursorInitialized = useRef(false), accessEpoch = useRef(0), memberPages = useRef(1), memberEpoch = useRef(0);
  function denied(e: unknown) {
    if(e instanceof SessionPausedError){
      // Hide protected snapshots until the same viewer signs in and the owner APIs authorize a fresh read.
      // Keep the unsent intent and its key in memory; reauthentication never sends it automatically.
      accessEpoch.current++;setMessages([]);setMembers([]);setRoom(null);setCursor(null);setMemberCursor(null);
      cursorInitialized.current=false;memberPages.current=1;setError('Đăng nhập lại để tải trao đổi trong phạm vi được cấp.');return true;
    }
    if (e instanceof ApiError && [401, 403, 404].includes(e.status) && e.errorCode !== 'CSRF_INVALID') {
      accessEpoch.current++;
      setMessages([]); setMembers([]); setRoom(null); setCursor(null); setPending(null); setDraft(''); setReply(null); setMentions([]); setFiles({ ids: [], ready: true }); setMemberCursor(null); setResource(null);
      cursorInitialized.current = false; memberPages.current = 1; setError('Bạn không còn quyền truy cập trao đổi nhóm này.'); return true;
    }
    return false;
  }
  async function load(signal?: AbortSignal) {
    if (loading.current) return; loading.current = true;
    const epoch = accessEpoch.current, peopleEpoch = memberEpoch.current;
    try {
      const next = await api<Room>('/collaboration/conversations?' + new URLSearchParams({ ownerType, ownerId: groupId }), { signal });
      const [page, firstPeople] = await Promise.all([
        api<Page<Message>>(`/collaboration/conversations/${next.id}/messages`, { signal }),
        api<Page<Member>>(`/collaboration/conversations/${next.id}/members`, { signal })
      ]);
      const people = { ...firstPeople, content: [...firstPeople.content] };
      // Refresh every loaded member page so removed members and revoked identity labels disappear.
      for (let index = 1; index < memberPages.current && people.nextCursor; index++) {
        const more = await api<Page<Member>>(`/collaboration/conversations/${next.id}/members?` + new URLSearchParams({ cursor: people.nextCursor }), { signal });
        people.content.push(...more.content); people.nextCursor = more.nextCursor;
      }
      if (signal?.aborted || !alive.current || epoch !== accessEpoch.current || peopleEpoch !== memberEpoch.current) return;
      setRoom(next); setMembers(people.content); setMemberCursor(people.nextCursor);
      // A cached old page must not retain labels after the current identity mask changes.
      setMessages(old => [...new Map([...old.map(m => ({ ...m, senderLabel: people.content.find(p => p.userId === m.senderId)?.displayLabel || null })), ...page.content].map(m => [m.id, m])).values()].sort((a, b) => a.sequence - b.sequence));
      if (!cursorInitialized.current) { setCursor(page.nextCursor); cursorInitialized.current = true; } setError('');
    } catch (e) { if (!signal?.aborted && alive.current && epoch === accessEpoch.current && !denied(e)) setError('Chưa tải được trao đổi. Bạn có thể thử tải lại.'); }
    finally { if (!signal?.aborted) loading.current = false; }
  }
  useEffect(() => {
    alive.current = true; const controller = new AbortController(); void load(controller.signal);
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void load(controller.signal); }, 5000);
    const refresh = () => void load(controller.signal); window.addEventListener(updateEvent, refresh);
    return () => { alive.current = false; controller.abort(); loading.current = false; window.clearInterval(timer); window.removeEventListener(updateEvent, refresh); };
  }, [groupId, userId]);
  async function send() {
    if (!room || sending || !pending && !files.ready) return;
    const epoch = accessEpoch.current;
    const intent = pending || { key: crypto.randomUUID(), body: { clientMessageId: crypto.randomUUID(), text: draft.trim() ? draft : null, fileIds: [...files.ids].sort(), resourceRef: resource, replyToMessageId: reply, mentionUserIds: [...mentions].sort() } };
    setPending(intent); setSending(true); setError('');
    try {
      const message = await api<Message>(`/collaboration/conversations/${room.id}/messages`, { method: 'POST', headers: { 'Idempotency-Key': intent.key }, body: JSON.stringify(intent.body) });
      if (!alive.current || epoch !== accessEpoch.current) return;
      setMessages(old => [...new Map([...old, message].map(m => [m.id, m])).values()].sort((a, b) => a.sequence - b.sequence));
      setRoom(old => old && ({ ...old, latestSequence: Math.max(old.latestSequence, message.sequence) }));
      setDraft(''); setPending(null); setReply(null); setMentions([]); setResource(null); setFiles({ ids: [], ready: true }); setFileBatch(value => value + 1); await load();
    } catch (e) {
      if (!alive.current || denied(e)) return;
      if (e instanceof ApiError && [400, 422].includes(e.status)) { setPending(null); setError('Tin nhắn chưa hợp lệ. Kiểm tra nội dung và thành viên được nhắc.'); }
      else setError('Chưa xác nhận gửi thành công. Bấm “Thử gửi lại” để gửi lại cùng nội dung.');
    } finally { if (alive.current) setSending(false); }
  }
  async function read() {
    if (!room) return;
    const epoch = accessEpoch.current;
    try { const next = await api<Room>(`/collaboration/conversations/${room.id}/read-cursor`, { method: 'PUT', body: JSON.stringify({ expectedVersion: room.readCursorVersion, throughSequence: room.latestSequence }) }); if (alive.current && epoch === accessEpoch.current) setRoom(next); }
    catch (e) { if (!denied(e)) { setError('Trạng thái đọc vừa thay đổi. Đang tải lại.'); await load(); } }
  }
  async function older() {
    if (!room || !cursor) return;
    const epoch = accessEpoch.current;
    try {
      const page = await api<Page<Message>>(`/collaboration/conversations/${room.id}/messages?` + new URLSearchParams({ cursor }));
      if (!alive.current || epoch !== accessEpoch.current) return;
      setMessages(old => [...new Map([...old, ...page.content].map(m => [m.id, m])).values()].sort((a, b) => a.sequence - b.sequence)); setCursor(page.nextCursor);
    } catch (e) { if (!denied(e)) { if (e instanceof ApiError && e.status === 410) { cursorInitialized.current = false; setCursor(null); await load(); } else setError('Chưa tải được tin nhắn cũ.'); } }
  }
  async function moreMembers() {
    if (!room || !memberCursor) return; const epoch = accessEpoch.current, peopleEpoch = memberEpoch.current;
    try { const page = await api<Page<Member>>(`/collaboration/conversations/${room.id}/members?` + new URLSearchParams({ cursor: memberCursor })); if (alive.current && epoch === accessEpoch.current && peopleEpoch === memberEpoch.current) { memberPages.current++; setMembers(old => [...new Map([...old, ...page.content].map(m => [m.userId, m])).values()]); setMemberCursor(page.nextCursor); } }
    catch (e) {
      if (!alive.current || epoch !== accessEpoch.current || peopleEpoch !== memberEpoch.current || denied(e)) return;
      if (e instanceof ApiError && e.status === 410) {
        const resetEpoch = ++memberEpoch.current; memberPages.current = 1; setMembers([]); setMemberCursor(null); setMentions([]); setMessages(old => old.map(message => ({ ...message, senderLabel: null })));
        try {
          const page = await api<Page<Member>>(`/collaboration/conversations/${room.id}/members`);
          if (!alive.current || epoch !== accessEpoch.current || resetEpoch !== memberEpoch.current) return;
          setMembers(page.content); setMemberCursor(page.nextCursor); setMentions(old => old.filter(id => page.content.some(m => m.userId === id && m.canMention)));
          setMessages(old => old.map(message => ({ ...message, senderLabel: page.content.find(m => m.userId === message.senderId)?.displayLabel || null }))); setError('');
        } catch (refreshError) { if (alive.current && epoch === accessEpoch.current && !denied(refreshError)) setError('Chưa tải lại được thành viên. Bấm tải lại trao đổi để thử lại.'); }
      } else setError('Chưa tải được thành viên tiếp theo.');
    }
  }
  return <div className="chat-room">
    {calendarSeen && <div hidden={view !== 'meetings'}>{room && ownerType !== 'SCREENING_CASE' && <GroupMeetings embedded key={groupId + ':' + userId} ownerType={ownerType} groupId={groupId} userId={userId} members={members} disabled={calendarDisabled} onBusyChange={onCalendarBusyChange}/>}</div>}
    <div hidden={view !== 'chat'} className="chat-conversation" data-context-open={contextOpen}>
    <nav className="chat-local-nav" aria-label="Lối tắt trong cuộc trò chuyện">
      <strong>Không gian {ownerType==='GROUP'?'nhóm':ownerType==='FREELANCE_AGREEMENT'?'dự án':'tuyển chọn'}</strong>
      <span className="chat-rail-caption">TRAO ĐỔI & TÀI LIỆU</span>
      <span className="chat-channel-current"><Icon name="mail" size={17}/>Hội thoại chung{room && room.unreadCount>0 && <span className="chat-unread-count">{room.unreadCount}</span>}</span>
      {conversationContext.onOpenReports && <button type="button" onClick={conversationContext.onOpenReports}><Icon name="file" size={17}/>Báo cáo tuần</button>}
      {conversationContext.reportsHref && <a href={conversationContext.reportsHref}><Icon name="file" size={17}/>Báo cáo & kết quả</a>}
      {conversationContext.onOpenTasks && <button type="button" onClick={conversationContext.onOpenTasks}><Icon name="briefcase" size={17}/>Nhiệm vụ & sản phẩm</button>}
      <p className="chat-scope-note"><Icon name="lock" size={15}/>Nội dung theo quyền truy cập hiện hành.</p>
    </nav>
    <div className="chat-main">
    <header className="chat-conversation-header"><div><p>{conversationContext.title}</p><h3>Hội thoại chung</h3><small>Trao đổi và chia sẻ tài liệu theo đúng quyền</small></div><button type="button" className="secondary chat-context-toggle" aria-label="Thông tin cuộc trò chuyện" aria-expanded={contextOpen} aria-controls={contextPanelId} onClick={()=>setContextOpen(v=>!v)}><Icon name="users" size={19}/></button></header>
    <div className="chat-toolbar chat-conversation-tools"><Badge tone={room?.unreadCount?"info":"neutral"}>{room ? `${room.unreadCount} tin chưa đọc` : error ? 'Trao đổi chưa khả dụng' : 'Đang tải trao đổi…'}</Badge><div><button className="secondary" onClick={() => void load()}>Tải lại trao đổi</button>{room && <button className="secondary" onClick={() => void read()}>Đánh dấu đã đọc</button>}</div></div>
    {error && <Notice tone="danger">{error}</Notice>}
    {cursor && <button className="secondary" onClick={() => void older()}>Xem tin nhắn cũ hơn</button>}
    {room&&messages.length===0&&<Empty title="Bắt đầu cuộc trao đổi" icon="mail">Gửi thông tin cần trao đổi hoặc chia sẻ tài liệu với các thành viên được phép tham gia.</Empty>}
    <ol className="chat-messages" aria-label="Tin nhắn nhóm">{messages.map((message, index) => {
      const previous = messages[index - 1];
      const continuation = !!previous && previous.senderId === message.senderId && Date.parse(message.createdAt) >= Date.parse(previous.createdAt)
        && Date.parse(message.createdAt) - Date.parse(previous.createdAt) < 300000
        && new Date(message.createdAt).toDateString() === new Date(previous.createdAt).toDateString();
      return <li key={message.id} className={(message.senderId === userId ? 'chat-own' : '') + (continuation ? ' chat-continuation' : '')}>
      {!continuation &&
      <header><span className="chat-sender"><span className="chat-avatar" aria-hidden="true">{memberLabel({ userId: message.senderId, displayLabel: message.senderLabel }, userId, members.findIndex(m=>m.userId===message.senderId)).slice(0,1).toLocaleUpperCase("vi")}</span><strong>{memberLabel({ userId: message.senderId, displayLabel: message.senderLabel }, userId, members.findIndex(m=>m.userId===message.senderId))}</strong></span><time dateTime={message.createdAt} title={new Date(message.createdAt).toLocaleString('vi-VN')}>{new Date(message.createdAt).toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit'})}</time></header>}
      <div className="chat-message-bubble">{message.replyToMessageId && <small className="chat-reply-preview" aria-label="Tin nhắn được trả lời"><ReplyPreview message={messages.find(m => m.id === message.replyToMessageId)} userId={userId} members={members} memberLabel={memberLabel}/></small>}<p>{message.text}</p>
      {(message.fileIds || []).map(id => <ChatAttachment key={id} fileId={id} refresh={() => void load()} />)}
      {message.resourceRef && <ChatResourceLink resource={message.resourceRef} groupId={groupId} contextId={contextId} />}
      {message.mentionUserIds.length > 0 && <small>{message.mentionUserIds.map(id => '@' + memberLabel({ userId: id, displayLabel: members.find(m => m.userId === id)?.displayLabel }, userId, members.findIndex(m=>m.userId===id))).join(', ')}</small>}
      </div><footer className="chat-message-actions">{continuation && <time dateTime={message.createdAt}>{new Date(message.createdAt).toLocaleTimeString('vi-VN', {hour:'2-digit',minute:'2-digit'})}</time>}{room?.capabilities.includes('REPLY') && <button className="secondary" disabled={!!pending} onClick={() => setReply(message.id)}>Trả lời</button>}</footer>
    </li>;})}</ol>
    {room?.capabilities.includes('SEND_TEXT') ? <form onSubmit={e => { e.preventDefault(); void send(); }} className="chat-composer">
      {reply && <div className="chat-reply-active"><ReplyPreview message={messages.find(m => m.id === reply)} userId={userId} members={members} memberLabel={memberLabel}/><button type="button" className="secondary" disabled={!!pending} onClick={() => setReply(null)}>Bỏ trả lời</button></div>}
      <div className="chat-compose-line"><label><span className="chat-compose-label">Nội dung tin nhắn</span><textarea aria-label="Nội dung tin nhắn" placeholder="Nhắn tin cho cuộc trò chuyện…" value={draft} readOnly={!!pending} onChange={e => setDraft(e.target.value)} rows={1} /></label><button className="chat-send" type="submit" title={sending ? 'Đang gửi…' : pending ? 'Thử gửi lại' : 'Gửi tin nhắn'} disabled={sending || (!pending && (!files.ready || !draft.trim() && files.ids.length === 0 || [...draft].length > 4000))}><Icon name="arrow-right" size={21}/><span className={sending||pending?'':'chat-compose-label'}>{sending ? 'Đang gửi…' : pending ? 'Thử gửi lại' : 'Gửi tin nhắn'}</span></button></div>
      <div className="chat-compose-options">
      {room.capabilities.includes('SEND_FILE') && <div className="chat-files-control" ref={filePickerHost}><button type="button" className="chat-attach-trigger" title="Tối đa 5 tệp PDF/PNG/JPG, 10 MiB mỗi tệp. Chờ quét an toàn trước khi gửi." disabled={!!pending || files.ids.length>=5} onClick={()=>filePickerHost.current?.querySelector<HTMLInputElement>('input[type=file]')?.click()}><Icon name="plus" size={16}/>Đính kèm tệp</button><ChatFilePicker key={fileBatch} roomId={room.id} locked={!!pending} changed={filesChanged} denied={denied} /></div>}
      {ownerType === 'GROUP' && <ChatTaskPicker groupId={groupId} contextId={contextId} locked={!!pending} value={resource} changed={setResource} />}
      {ownerType === 'FREELANCE_AGREEMENT' && <ChatDeliveryPicker agreementId={groupId} locked={!!pending} value={resource} changed={setResource}/>}
      <details><summary>Nhắc thành viên ({mentions.length})</summary><div className="chat-mentions">{members.filter(m => m.canMention).map(member => <label key={member.userId}><input type="checkbox" value={member.userId} checked={mentions.includes(member.userId)} disabled={!!pending || mentions.length >= 20 && !mentions.includes(member.userId)} onChange={e => setMentions(old => e.target.checked ? [...old, member.userId] : old.filter(id => id !== member.userId))} />{memberLabel(member, userId, members.indexOf(member))}</label>)}</div></details>
      {memberCursor && <button type="button" className="secondary" onClick={() => void moreMembers()}>Xem thêm thành viên</button>}
      <small className="chat-character-count">{[...draft].length}/4.000 ký tự</small></div>
    </form> : room && <Notice title="Phòng đang ở chế độ chỉ đọc.">Bạn có thể xem nội dung được cấp quyền. Gửi tin nhắn sẽ khả dụng khi quyền và trạng thái phòng cho phép.</Notice>}
    </div><aside id={contextPanelId} className="chat-context-panel" aria-label="Thông tin cuộc trò chuyện"><div className="chat-context-mark" aria-hidden="true"><Icon name="users" size={32}/></div><h4>{conversationContext.title}</h4>{conversationContext.subtitle && <p>{conversationContext.subtitle}</p>}<h5>THÀNH VIÊN ĐÃ TẢI</h5><ul>{members.slice(0,6).map((member,index)=><li key={member.userId}><span className="chat-roster-avatar" aria-hidden="true">{memberLabel(member,userId,index).slice(0,1).toLocaleUpperCase('vi')}</span><span>{memberLabel(member,userId,index)}</span></li>)}</ul>{members.length>6&&<small>Còn {members.length-6} thành viên trong danh sách đã tải.</small>}<small>Chỉ hiển thị các thành viên bạn có quyền xem.</small>{ownerType!=='SCREENING_CASE' && onOpenMeetings && <button type="button" className="secondary" onClick={onOpenMeetings}>Mở lịch họp<Icon name="arrow-right" size={17}/></button>}</aside>
    </div>{view !== 'chat' && error && <Notice tone="danger">{error}</Notice>}
  </div>;
}

function Inbox() {
  const [items, setItems] = useState<InboxItem[]>([]), [error, setError] = useState('');
  const [unread, setUnread] = useState(0), [cursor, setCursor] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const live = useRef(true), cursorInitialized = useRef(false), accessEpoch = useRef(0);
  function denied(e: unknown) {
    if (!(e instanceof SessionPausedError) && (!(e instanceof ApiError) || ![401, 403].includes(e.status))) return false;
    accessEpoch.current++; setItems([]); setCursor(null); setUnread(0); cursorInitialized.current = false; return true;
  }
  async function load(before?: string, replace = false) {
    const epoch = accessEpoch.current;
    try {
      const result = await apiGetWithHeaders<Page<InboxItem>>('/notifications' + (before ? '?' + new URLSearchParams({ cursor: before }) : ''));
      if (live.current && epoch === accessEpoch.current) { const page = result.data; setItems(old => [...new Map([...(replace ? [] : old), ...page.content].map(item => [item.id, item])).values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id))); if (before || !cursorInitialized.current) { setCursor(page.nextCursor); cursorInitialized.current = true; } setUnread(result.headers.has('X-Unread-Count') ? Number(result.headers.get('X-Unread-Count')) : page.content.filter(n => !n.readAt).length); setError(''); }
    } catch (e) { if (live.current && epoch === accessEpoch.current) { if (e instanceof ApiError && e.status === 410 && before) { accessEpoch.current++; cursorInitialized.current = false; setItems([]); setCursor(null); setUnread(0); await load(undefined, true); } else { denied(e); setError('Chưa tải được thông báo.'); } } }
  }
  useEffect(() => { live.current = true; void load(); const refresh = () => void load(); const timer = window.setInterval(refresh, 5000); window.addEventListener(updateEvent, refresh); return () => { live.current = false; accessEpoch.current++; window.clearInterval(timer); window.removeEventListener(updateEvent, refresh); }; }, []);
  async function older() { if (!cursor || busy) return; setBusy(true); try { await load(cursor); } finally { if (live.current) setBusy(false); } }
  async function read(item: InboxItem) { const epoch = accessEpoch.current; try { const next = await api<InboxItem>(`/notifications/${item.id}/read`, { method: 'POST', headers: { 'Idempotency-Key': crypto.randomUUID() }, body: JSON.stringify({ expectedVersion: item.version }) }); if (live.current && epoch === accessEpoch.current) { setItems(old => old.map(value => value.id === next.id ? next : value)); await load(); } } catch (e) { if (live.current && epoch === accessEpoch.current) { denied(e); setError('Chưa cập nhật được thông báo.'); } } }
  return <details className="chat-inbox"><summary>Thông báo trong ứng dụng ({unread} chưa đọc)</summary>
    {error && <Notice tone="danger">{error}</Notice>}<button className="secondary" onClick={()=>void load(undefined,true)}><Icon name="refresh" size={15}/>Tải lại thông báo</button>{!items.length&&!error&&<p className="chat-empty-inbox">Chưa có thông báo trong ứng dụng.</p>}<ul>{items.map(item => <li key={item.id} className={item.readAt?"":"is-unread"}><span className="chat-notification-text"><span>{item.safeTitle}</span><time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString("vi-VN")}</time></span>{!item.readAt && <button className="secondary" onClick={() => void read(item)}>Đã đọc</button>}</li>)}</ul>{cursor && <button className="secondary" disabled={busy} onClick={() => void older()}>Xem thông báo cũ hơn</button>}
  </details>;
}
