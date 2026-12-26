import { numberedLabels } from '../../ui/localDate';
import '../workspace-ui/lumen-seven-day.css';
import { Fragment, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { api, apiGetWithHeaders, ApiError, SessionPausedError } from '../../api';
import { formatGroupTitle } from '../internship/displayLabels';
import './chat.css';
import './chat-reference.css';
import {ConfirmAction,Empty,Icon,Loading,Notice,SectionTitle} from '../workspace-ui';
import { ChatAttachment, ChatFilePicker, type ChatFilePickerHandle, type ChatFileSelection } from './ChatFiles';
import { ChatTaskPicker, ChatDeliveryPicker, ChatResourceLink, type ChatResource } from './ChatResources';
import {NotificationPreferences} from './NotificationPreferences';
import { WorkspaceViews } from '../workspace-ui/WorkspaceViews';
import { useWorkspacePageVisible } from '../../routing/BrowserRouting';
import { GroupMeetings } from './GroupMeetings';
import {NotificationHub,useNotificationCenter} from '../notifications/NotificationHub';
import {useNoticeFocus} from '../notifications/useNoticeFocus';
import { readMeetingResume } from './meetingResume';
import { AiTaskPlanner, readGroupAiProgress, type GroupProgressSummary } from '../internship/pages/AiTaskPlanner';
import { ChatMentorInvitation, type MentorInvitationScope } from './ChatMentorInvitation';
const CHATBOT_USER_ID = '__utbridora_chatbot__';
const CHATBOT_MEMBER: Member = { userId: CHATBOT_USER_ID, displayLabel: 'chatbot', canMention: true };

type Room = { id: string; state: string; version: number; latestSequence: number; lastReadSequence: number; readCursorVersion: number; unreadCount: number; capabilities: string[]; pinnedMessage?: Message | null; lastRecallVersion?: number };
type StaffRole = 'HR' | 'MENTOR' | 'SCREENING_MANAGER' | 'SCREENING_INTERVIEWER' | 'SCREENING_ASSESSOR';
type Message = { id: string; sequence: number; clientMessageId: string; senderId: string; senderLabel: string | null; text: string | null; fileIds: string[]; resourceRef?: ChatResource | null; createdAt: string; replyToMessageId: string | null; mentionUserIds: string[]; recalled?: boolean; senderStaffRoles?: StaffRole[] };
type Recall = { messageId: string; version: number };
type MessageAction = 'pin' | 'unpin' | 'recall';
type PinEvent = { version: number; messageId: string; actorId: string; pinned: boolean; afterSequence: number; createdAt: string };
type Member = { userId: string; displayLabel: string | null; canMention: boolean; staffRoles?: StaffRole[] };
type Page<T> = { content: T[]; nextCursor: string | null };
type MessagePage = Page<Message> & { pinEvents?: PinEvent[] };
type MessageInput = { clientMessageId: string; text: string | null; fileIds: string[]; resourceRef: ChatResource | null; replyToMessageId: string | null; mentionUserIds: string[] };
type InboxItem = { id: string; safeTitle: string; createdAt: string; readAt: string | null; version: number };
type ConversationContext = { title: string; subtitle?: string; onOpenTasks?: () => void; onOpenReports?: () => void; reportsHref?: string; onOpenMeetings?: () => void };
type DraftMention = { id: string; start: number; end: number };
const searchable = (text: string) => text.toLocaleLowerCase('vi').normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd');
function mentorCommand(text: string) {
  const match = /^@chatbot\s+(\S+\s+mentor)(?:\s+([\s\S]*))?$/iu.exec(text.trim());
  if (!match) return null;
  const action = searchable(match[1]).replace(/\s+/gu, ' ');
  if (!['moi mentor', 'tao mentor', 'luong mentor'].includes(action)) return null;
  return { email: action === 'moi mentor' ? match[2]?.trim() || '' : '' };
}
const mentionToken = /(@\{[0-9a-f-]{36}\})/gi;
const chatTime = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit' });
const chatDateTime = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short' });
const chatDay = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric' });
function initials(label: string) {
  const words=label.split(/\s+/u);
  return (words.length>1 ? [words[0],words[words.length-1]] : words).map(word=>Array.from(word)[0]).join('').toLocaleUpperCase('vi');
}
function StaffBadges({ roles, full = false }: { roles?: StaffRole[]; full?: boolean }) {
  return (roles ?? []).map(role => {
    const labels: Record<StaffRole, string> = { HR: 'HR phụ trách', MENTOR: 'Người hướng dẫn', SCREENING_MANAGER: 'Quản lý kế hoạch', SCREENING_INTERVIEWER: 'Người phỏng vấn', SCREENING_ASSESSOR: 'Người chấm kết quả' };
    const label = labels[role];
    return <span key={role} className={`chat-role-badge chat-role-${role.toLowerCase()}`} title={label}>
      {full || role.startsWith('SCREENING_') ? label : role === 'HR' ? 'HR' : 'Mentor'}
    </span>;
  });
}
const updateEvent = 'collaboration-updated';
type ConversationView = 'chat' | 'meetings' | 'notifications';
function ReplyPreview({message, name, text}: {message?: Message; name?: string; text?: string}) {
  return <span className="chat-quote">{message ? <><strong>{name}</strong>
    <span>{text || (message.fileIds?.length ? 'Tin nhắn có tệp đính kèm' : 'Tin nhắn được liên kết')}</span></>
    : <span>Nội dung trả lời không có trong phạm vi đang xem.</span>}</span>;
}

export function GroupChat({ userId, viewerName, groupId, groupTitle, ownerType = 'GROUP', contextId, mentorInvitationScope, onOpenTasks, onBusyChange, disabled=false, view, embedded=false, visible=true, reportsHref, conversationContext }: { userId: string; viewerName?: string; groupId?: string; groupTitle?: string; ownerType?: 'GROUP' | 'SCREENING_CASE' | 'FREELANCE_AGREEMENT' | 'FREELANCE_APPLICATION'; contextId?: string; mentorInvitationScope?: MentorInvitationScope; onOpenTasks?: () => void; onBusyChange?: (busy:boolean)=>void; disabled?:boolean; view?: ConversationView; embedded?: boolean; visible?: boolean; reportsHref?: string; conversationContext?: ConversationContext }) {
  const center=useNotificationCenter(userId),meetingFocus=useNoticeFocus('meeting');
  const [enabled, setEnabled] = useState<boolean|null>(null), [open, setOpen] = useState(embedded);
  const [localView, setLocalView] = useState<ConversationView>('chat');
  useEffect(()=>{if(meetingFocus){setLocalView('meetings');setOpen(true);}},[meetingFocus]);
  const activeView = view || localView;
  const [preferencesBusy,setPreferencesBusy]=useState(false);
  const pageVisible = useWorkspacePageVisible();
  const [calendarBusy, setCalendarBusy] = useState(false), [chatBusy,setChatBusy]=useState(false),[chatPending,setChatPending]=useState(false);
  const outerBusy=useRef(onBusyChange);outerBusy.current=onBusyChange;
  useEffect(()=>{outerBusy.current?.(calendarBusy||chatBusy||preferencesBusy);},[calendarBusy,chatBusy,preferencesBusy]);
  useEffect(()=>()=>{outerBusy.current?.(false);},[]);
  useEffect(() => {
    if (!calendarBusy && !chatBusy && !preferencesBusy) return;
    const leave = (event: Event) => { if (pageVisible) event.preventDefault(); };
    const unload = (event: BeforeUnloadEvent) => {event.preventDefault(); event.returnValue = '';};
    window.addEventListener('demand-before-leave', leave); window.addEventListener('beforeunload', unload);
    return () => {window.removeEventListener('demand-before-leave', leave); window.removeEventListener('beforeunload', unload);};
  }, [calendarBusy, chatBusy, preferencesBusy, pageVisible]);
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
      if (!controller.signal.aborted) {
        const saved = ownerType === 'GROUP' ? readMeetingResume(userId) : null;
        setGroups(r.content);
        setSelected(r.content.find(group => group.id === saved?.groupId)?.id || r.content[0]?.id || '');
        setGroupCursor(r.nextCursor);
      }
    }).catch(() => { if (!controller.signal.aborted) setGroups([]); });
    return () => controller.abort();
  }, [enabled, groupId, userId, ownerType]);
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
  const groupOptions = groups.map((group, index) => ({
    id: group.id,
    title: formatGroupTitle({ code: group.label }, index + 1),
  }));
  const title = groupTitle || conversationContext?.title || (embedded && view ? groupOptions.find(group => group.id === owner)?.title : undefined);
  const showGroupPicker = !groupId && (!embedded || !view || groupOptions.length > 1 || !!groupCursor);
  const views = [
    { id: 'chat', label: 'Hội thoại', content: null },
    ...(ownerType !== 'SCREENING_CASE' ? [{ id: 'meetings', label: 'Lịch họp', content: null }] : []),
    { id: 'notifications', label: 'Thông báo và email', content: null },
  ];
  const roomContent = <>
    {calendarBusy && activeView !== 'meetings' && <Notice title="Lịch họp đang hoạt động">Phiên họp hoặc nội dung đang soạn được giữ nguyên. Mở Lịch họp để tiếp tục.</Notice>}
    {owner && <fieldset disabled={disabled} className="chat-boundary"><ChatRoom key={`${ownerType}:${userId}:${owner}:${contextId || ''}`} ownerType={ownerType} userId={userId} viewerName={viewerName} groupId={owner} groupTitle={title} contextId={contextId}
      mentorInvitationScope={disabled ? undefined : mentorInvitationScope} onOpenTasks={onOpenTasks} view={activeView} chatVisible={visible && activeView === 'chat'} calendarDisabled={groupBusy} onCalendarBusyChange={setCalendarBusy} onChatBusyChange={setChatBusy} onPendingChange={setChatPending} reportsHref={reportsHref || conversationContext?.reportsHref} /></fieldset>}
    <div hidden={activeView !== 'notifications'}>{center?.enabled?<NotificationHub key={userId} userId={userId} embedded disabled={disabled}/>:<><NotificationPreferences key={"preferences:"+userId} onBusyChange={setPreferencesBusy}/><Inbox key={userId}/></>}</div>
  </>;
  return <section className="panel collaboration-chat ux7-lumen-scope" aria-label="Trao đổi nhóm">
    {!embedded&&<div className="chat-toolbar"><SectionTitle title={ownerType === 'GROUP' ? 'Trao đổi nhóm' : ownerType==='FREELANCE_AGREEMENT'?'Trao đổi dự án':'Trao đổi tuyển chọn'} icon="users" description="Trao đổi, chia sẻ tài liệu và theo dõi công việc trong đúng phạm vi được cấp quyền."/>{!embedded && <button className="secondary" disabled={calendarBusy||chatBusy||preferencesBusy} aria-expanded={open} onClick={() => setOpen(v => !v)}>{open ? 'Đóng trao đổi' : 'Mở trao đổi'}</button>}</div>}
    {open && <>
      {showGroupPicker && <div className="chat-group-scope">
        <label>Nhóm trao đổi<select aria-label="Nhóm trao đổi" disabled={calendarBusy||chatBusy} value={selected} onChange={e => setSelected(e.target.value)}>{groupOptions.map(group => <option key={group.id} value={group.id}>{group.title}</option>)}</select></label>
        {groupCursor && <button className="secondary" disabled={groupBusy || calendarBusy||chatPending} onClick={() => void moreGroups()}>Xem thêm nhóm</button>}
      </div>}
      {groupError && <p role="alert">{groupError}</p>}
      {view ? roomContent : <WorkspaceViews label="Khu vực trao đổi" value={activeView} onChange={id => setLocalView(id as ConversationView)}
        items={views} shared={{ids:views.map(item => item.id), content:roomContent}}/>}
    </>}
  </section>;
}

function ChatRoom({ userId, viewerName, groupId, groupTitle, ownerType, contextId, mentorInvitationScope, onOpenTasks, view, chatVisible, calendarDisabled, onCalendarBusyChange, onChatBusyChange, onPendingChange, reportsHref }: { userId: string; viewerName?: string; groupId: string; groupTitle?: string; ownerType: 'GROUP' | 'SCREENING_CASE' | 'FREELANCE_AGREEMENT' | 'FREELANCE_APPLICATION'; contextId?: string; mentorInvitationScope?: MentorInvitationScope; onOpenTasks?: () => void; view: ConversationView; chatVisible: boolean; calendarDisabled: boolean; onCalendarBusyChange: (busy: boolean) => void; onChatBusyChange:(busy:boolean)=>void; onPendingChange:(busy:boolean)=>void; reportsHref?: string }) {
  const contextPanelId=useId(), [rosterOpen,setRosterOpen]=useState(false);
  const rosterToggle=useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!chatVisible) setRosterOpen(false);
  }, [chatVisible]);
  const filePickerHost=useRef<HTMLDivElement>(null), filePickerRef=useRef<ChatFilePickerHandle>(null);
  const [dragActive, setDragActive] = useState(false), dragDepth = useRef(0);
  const [room, setRoom] = useState<Room | null>(null), [messages, setMessages] = useState<Message[]>([]), [members, setMembers] = useState<Member[]>([]);
  const reading = useRef(false);
  const [detailsId, setDetailsId] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [pinNotices, setPinNotices] = useState<PinEvent[]>([]);
  const actionInFlight = useRef(false);
  const recallVersion = useRef<number | null>(null);
  const recalledIds = useRef(new Set<string>());
  const composer = useRef<HTMLTextAreaElement>(null), suggestionId = useId();
  const [caret, setCaret] = useState<number | null>(null), [activeSuggestion, setActiveSuggestion] = useState(0);
  const [inlineMentions, setInlineMentions] = useState<DraftMention[]>([]);
  const [peerReadThrough, setPeerReadThrough] = useState(0);
  const [findText, setFindText] = useState('');
  const history = useRef<HTMLOListElement>(null), followLatest = useRef(true);
  const [jumpTarget, setJumpTarget] = useState<string | null>(null);
  const [historyBusy, setHistoryBusy] = useState(false);
  const historyInFlight = useRef(false);
  const historyBeforePrepend = useRef<{ height: number; top: number } | null>(null);
  useLayoutEffect(() => {
    const list = history.current;
    if (!list || view !== 'chat') return;
    const target = jumpTarget && document.getElementById(`${contextPanelId}-${jumpTarget}`);
    if (target && list.contains(target)) {
      historyBeforePrepend.current = null;
      followLatest.current = false;
      target.focus({ preventScroll: true });
      const offset = target.getBoundingClientRect().top - list.getBoundingClientRect().top;
      list.scrollTop += offset - (list.clientHeight - target.offsetHeight) / 2;
      setJumpTarget(null);
      return;
    }
    const position = historyBeforePrepend.current;
    if (position) {
      list.scrollTop = position.top + list.scrollHeight - position.height;
      historyBeforePrepend.current = null;
    } else if (followLatest.current) {
      list.scrollTop = list.scrollHeight;
    }
  }, [messages, pinNotices, view, jumpTarget, findText, contextPanelId]);
  const peopleById = new Map(members.map((member, index) => [member.userId, { member, index }]));
  function sharedName(id: string, senderLabel?: string | null) {
    const person = peopleById.get(id);
    return (id === userId ? viewerName?.trim() : '') || (person ? person.member.displayLabel : senderLabel)?.trim() || '';
  }
  function nameFor(id: string, senderLabel?: string | null) {
    const person = peopleById.get(id);
    return sharedName(id, senderLabel) || (id === userId ? 'Bạn' : person ? `Thành viên ${person.index + 1}` : 'Thành viên');
  }
  function avatarFor(id: string, senderLabel?: string | null) {
    const name=sharedName(id,senderLabel);
    const person=peopleById.get(id);
    return name ? initials(name) : person && id!==userId ? `T${person.index+1}` : <Icon name="user" size={17}/>;
  }
  function quote(messageId: string) {
    const message = messages.find(value => value.id === messageId);
    return <ReplyPreview message={message} name={message && nameFor(message.senderId, message.senderLabel)} text={message && visibleText(message)} />;
  }
  function focusMessage(id: string) {
    followLatest.current = false;
    setFindText('');
    setJumpTarget(id);
  }
  function visibleText(message: Message) {
    if (message.recalled || recalledIds.current.has(message.id)) return 'Tin nhắn đã được thu hồi';
    return message.text?.replace(mentionToken, token => {
      const id = token.slice(2,-1);
      return message.mentionUserIds.includes(id) ? '@' + nameFor(id) : token;
    }) ?? '';
  }
  function pinPreview(message: Message) {
    return visibleText(message).replace(/\s+/g, ' ').trim()
      || (message.fileIds?.length ? 'Tệp đính kèm' : 'Tin nhắn có liên kết');
  }
  function redact(message: Message): Message {
    if (!message.recalled && !recalledIds.current.has(message.id)) return message;
    return { ...message, recalled: true, text: null, fileIds: [], resourceRef: null, replyToMessageId: null, mentionUserIds: [] };
  }
  const [cursor, setCursor] = useState<string | null>(null), [error, setError] = useState(''), [draft, setDraft] = useState('');
  const [calendarSeen, setCalendarSeen] = useState(view === 'meetings');
  useEffect(() => {if (view === 'meetings') setCalendarSeen(true);}, [view]);
  const [reply, setReply] = useState<string | null>(null);
  const [resource, setResource] = useState<ChatResource | null>(null);
  const [pending, setPending] = useState<{ key: string; body: MessageInput } | null>(null), [sending, setSending] = useState(false);
  const [files, setFiles] = useState<ChatFileSelection>({ ids: [], ready: true }), [fileBatch, setFileBatch] = useState(0), [memberCursor, setMemberCursor] = useState<string | null>(null);
  const [membersBusy, setMembersBusy] = useState(false);
  const canUseChatbot = ownerType === 'GROUP' && !!contextId;
  const [mentorInvitationLocked, setMentorInvitationLocked] = useState(false);
  const inviteScope = canUseChatbot && mentorInvitationScope?.contextId === contextId
    && mentorInvitationScope?.groupId === groupId && room?.capabilities.includes('SEND_TEXT') ? mentorInvitationScope : undefined;
  const [chatbotPanel, setChatbotPanel] = useState<
    | { kind: 'help' }
    | { kind: 'mentor'; email: string }
    | { kind: 'planner'; initialText: string; runId: number; autoRun: boolean }
    | { kind: 'progress'; viewMode: 'overview' | 'due' | 'reviews'; loading: boolean; data?: GroupProgressSummary; error?: string }
    | null
  >(null);
  const query = caret === null || pending ? null : /(?:^|\s)@([^@{}\n]{0,80})$/u.exec(draft.slice(0,caret));
  const mentionStart = query && caret !== null ? caret - query[1].length - 1 : -1;
  const mentionOpen = !!query && !inlineMentions.some(mention => mention.start === mentionStart);
  const queryTerm = query ? searchable(query[1].trim()) : '';
  const showChatbotSuggestion = canUseChatbot && mentionOpen && (!queryTerm || 'chatbot'.includes(queryTerm) || 'ai'.includes(queryTerm));
  const memberSuggestions = mentionOpen ? members.filter(member => member.canMention && member.userId !== userId
    && searchable(nameFor(member.userId)).includes(queryTerm)).slice(0, 8) : [];
  const suggestions = showChatbotSuggestion ? [CHATBOT_MEMBER, ...memberSuggestions].slice(0, 8) : memberSuggestions;
  const suggestionIndex = Math.min(activeSuggestion, suggestions.length - 1);
  const foundMessages = findText.trim() ? messages.filter(message => searchable(visibleText(message)).includes(searchable(findText.trim()))) : messages;
  const messagesById = new Map(messages.map(message => [message.id, message]));
  const visibleNotices = room && !findText.trim() ? pinNotices.filter(notice => !recalledIds.current.has(notice.messageId)) : [];
  const timeline = [
    ...foundMessages.map(message => ({ sequence: message.sequence, createdAt: message.createdAt, message, notice: null })),
    ...visibleNotices.map(notice => ({ sequence: notice.afterSequence, createdAt: notice.createdAt, message: null, notice })),
  ].sort((a, b) => a.sequence - b.sequence || (a.notice?.version ?? 0) - (b.notice?.version ?? 0));

  function mergePinEvents(events: PinEvent[] = []) {
    if (!events.length) return;
    setPinNotices(current => {
      const merged = new Map([...current, ...events].map(event => [event.version, event]));
      return merged.size === current.length ? current : [...merged.values()];
    });
  }
  function editDraft(text: string, position: number) {
    let start = 0, end = draft.length, nextEnd = text.length;
    while (start < end && start < nextEnd && draft[start] === text[start]) start++;
    while (end > start && nextEnd > start && draft[end-1] === text[nextEnd-1]) { end--; nextEnd--; }
    const retained = inlineMentions.flatMap(mention => {
      if (mention.end <= start) return [mention];
      if (mention.start >= end) return [{ ...mention, start: mention.start + nextEnd - end, end: mention.end + nextEnd - end }];
      return [];
    });
    setInlineMentions(retained); setDraft(text); setCaret(position); setActiveSuggestion(0);
    return retained;
  }
  function chooseMention(member: Member) {
    if (caret === null || mentionStart < 0) return;
    if (member.userId === CHATBOT_USER_ID) {
      const label = '@chatbot', end = mentionStart + label.length;
      editDraft(draft.slice(0, mentionStart) + label + ' ' + draft.slice(caret), end + 1);
      setCaret(null);
      requestAnimationFrame(() => { composer.current?.focus(); composer.current?.setSelectionRange(end + 1, end + 1); });
      return;
    }
    const label = '@' + nameFor(member.userId), end = mentionStart + label.length;
    const retained = editDraft(draft.slice(0,mentionStart) + label + ' ' + draft.slice(caret), end + 1);
    setInlineMentions([...retained, { id: member.userId, start: mentionStart, end }]);
    setCaret(null);
    requestAnimationFrame(() => { composer.current?.focus(); composer.current?.setSelectionRange(end + 1,end + 1); });
  }
  function triggerChatbotCommand(commandText: string) {
    const mentor = ownerType === 'GROUP' ? mentorCommand(commandText) : null;
    if (mentor) {
      setChatbotPanel({ kind: 'mentor', email: inviteScope ? mentor.email : '' });
      return;
    }
    if (!canUseChatbot || !contextId) return;
    const body = commandText.replace(/^@chatbot\b[\s:,-]*/i, '').trim();
    const folded = searchable(body);
    if (!body || /^(help|huong dan|giup|lenh)$/.test(folded)) {
      setChatbotPanel({ kind: 'help' });
      return;
    }
    const progress = [
      { pattern: /^(nhac han|qua han|sap het han|deadline|han nop|due|remind)\b/, viewMode: 'due', error: 'Chưa tải được danh sách việc sắp đến hạn.' },
      { pattern: /^(cho duyet|cho nhan xet|bai nop|can duyet|review|pending)\b/, viewMode: 'reviews', error: 'Chưa tải được danh sách bài chờ nhận xét.' },
      { pattern: /^(tien do|tom tat|tong hop|bao cao tien do|status|progress)\b/, viewMode: 'overview', error: 'Chưa tải được tiến độ nhóm lúc này.' },
    ] as const;
    const requested = progress.find(item => item.pattern.test(folded));
    if (requested) {
      const panel = { kind: 'progress', viewMode: requested.viewMode, loading: true } as const;
      setChatbotPanel(panel);
      void readGroupAiProgress(groupId, contextId)
        .then(data => setChatbotPanel(current => current === panel ? { ...panel, loading: false, data } : current))
        .catch(() => setChatbotPanel(current => current === panel ? { ...panel, loading: false, error: requested.error } : current));
      return;
    }
    const stripped = body.replace(/^(?:chia viec|chia việc|giao viec|giao việc|phan cong|phân công|tao task|tạo task)[\s:,-]*/i, '').trim() || body;
    setChatbotPanel({ kind: 'planner', initialText: stripped, runId: Date.now(), autoRun: stripped.length >= 5 });
  }
  function shareChatbotSummary(summaryText: string) {
    setDraft(summaryText);
    setInlineMentions([]);
    setChatbotPanel(null);
    requestAnimationFrame(() => {
      composer.current?.focus();
      composer.current?.setSelectionRange(summaryText.length, summaryText.length);
    });
  }
  function insertAt() {
    const start = composer.current?.selectionStart ?? draft.length;
    const end = composer.current?.selectionEnd ?? start;
    const prefix = start > 0 && !/\s/u.test(draft[start-1]) ? ' @' : '@';
    const position = start + prefix.length;
    editDraft(draft.slice(0,start) + prefix + draft.slice(end), position);
    requestAnimationFrame(() => { composer.current?.focus(); composer.current?.setSelectionRange(position,position); });
  }
  function messageInput(): {text: string | null; ids: string[]} {
    let text = draft;
    const ids = new Set<string>();
    for (const mention of [...inlineMentions].sort((a,b) => b.start - a.start)) {
      const allowed = peopleById.get(mention.id)?.member.canMention && (ids.has(mention.id) || ids.size < 20);
      if (allowed) ids.add(mention.id);
      text = text.slice(0,mention.start) + (allowed ? '@{' + mention.id + '}' : '@Thành viên') + text.slice(mention.end);
    }
    return {text: text.trim() ? text : null, ids: [...ids].sort()};
  }
  useEffect(()=>{onPendingChange(sending||!!pending);},[sending,pending,onPendingChange]);
  useEffect(()=>()=>{onPendingChange(false);},[onPendingChange]);
  useEffect(()=>{onChatBusyChange(sending||!!pending||!!draft||files.ids.length>0||!files.ready||!!reply||!!resource);},[sending,pending,draft,files,reply,resource,onChatBusyChange]);
  useEffect(()=>()=>{onChatBusyChange(false);},[onChatBusyChange]);
  const filesChanged = useCallback((value: ChatFileSelection) => setFiles(value), []);
  const loading = useRef(false), alive = useRef(true), cursorInitialized = useRef(false), accessEpoch = useRef(0), memberPages = useRef(1), memberEpoch = useRef(0);
  function denied(e: unknown) {
    if(e instanceof SessionPausedError){
      // Hide protected snapshots until the same viewer signs in and the owner APIs authorize a fresh read.
      // Keep the unsent intent and its key in memory; reauthentication never sends it automatically.
      accessEpoch.current++;recallVersion.current=null;recalledIds.current.clear();setMessages([]);setMembers([]);setRoom(null);setCursor(null);setMemberCursor(null);setPinNotices([]);setJumpTarget(null);
      cursorInitialized.current=false;memberPages.current=1;setError('Đăng nhập lại để tải trao đổi trong phạm vi được cấp.');return true;
    }
    if (e instanceof ApiError && [401, 403, 404].includes(e.status) && e.errorCode !== 'CSRF_INVALID') {
      accessEpoch.current++;recallVersion.current=null;recalledIds.current.clear();
      setMessages([]); setMembers([]); setRoom(null); setCursor(null); setPending(null); setDraft(''); setReply(null); setInlineMentions([]); setCaret(null); setFindText(''); setFiles({ ids: [], ready: true }); setMemberCursor(null); setResource(null); setPinNotices([]); setJumpTarget(null);
      cursorInitialized.current = false; memberPages.current = 1; setError('Bạn không còn quyền truy cập trao đổi nhóm này.'); return true;
    }
    return false;
  }
  async function load(signal?: AbortSignal) {
    if (loading.current) return; loading.current = true;
    const epoch = accessEpoch.current, peopleEpoch = memberEpoch.current;
    try {
      const {data:next, headers} = await apiGetWithHeaders<Room>('/collaboration/conversations?' + new URLSearchParams({ ownerType, ownerId: groupId }), { signal });
      const [page, firstPeople] = await Promise.all([
        api<MessagePage>(`/collaboration/conversations/${next.id}/messages`, { signal }),
        api<Page<Member>>(`/collaboration/conversations/${next.id}/members`, { signal })
      ]);
      const people = { ...firstPeople, content: [...firstPeople.content] };
      // Refresh every loaded member page so removed members and revoked identity labels disappear.
      for (let index = 1; index < memberPages.current && people.nextCursor; index++) {
        const more = await api<Page<Member>>(`/collaboration/conversations/${next.id}/members?` + new URLSearchParams({ cursor: people.nextCursor }), { signal });
        people.content.push(...more.content); people.nextCursor = more.nextCursor;
      }
      const through = next.lastRecallVersion ?? 0;
      let after = recallVersion.current ?? through;
      const recalled: Recall[] = [];
      while (after < through) {
        const updates = await api<Recall[]>(`/collaboration/conversations/${next.id}/recalls?` + new URLSearchParams({ after: String(after), through: String(through) }), { signal });
        recalled.push(...updates);
        after = updates.length < 100 ? through : updates.at(-1)!.version;
      }
      if (signal?.aborted || !alive.current || epoch !== accessEpoch.current || peopleEpoch !== memberEpoch.current) return;
      recallVersion.current = through;
      for (const update of recalled) recalledIds.current.add(update.messageId);
      for (const message of page.content) if (message.recalled) recalledIds.current.add(message.id);
      mergePinEvents(page.pinEvents);
      setReply(current => current && recalledIds.current.has(current) ? null : current);
      setRoom(current => current?.id === next.id && (current.version > next.version || current.readCursorVersion > next.readCursorVersion) ? current : next);
      setPeerReadThrough(Number(headers.get('X-Group-Peer-Read-Through')) || 0); setMembers(people.content); setMemberCursor(people.nextCursor);
      // A cached old page must not retain labels after the current identity mask changes.
      const currentPeople = new Map(people.content.map(person => [person.userId, person]));
      setMessages(old => {
        const cached = old.map(message => {
          const sender = currentPeople.get(message.senderId);
          return { ...message, senderLabel: sender?.displayLabel ?? null, senderStaffRoles: sender?.staffRoles };
        });
        return [...new Map([...cached, ...page.content].map(message => [message.id, redact(message)])).values()].sort((a, b) => a.sequence - b.sequence);
      });
      if (!cursorInitialized.current) { setCursor(page.nextCursor); cursorInitialized.current = true; } setError('');
    } catch (e) { if (!signal?.aborted && alive.current && epoch === accessEpoch.current && !denied(e)) setError('Chưa tải được trao đổi. Hệ thống sẽ tự thử lại.'); }
    finally { if (!signal?.aborted) loading.current = false; }
  }
  useEffect(() => {
    alive.current = true; const controller = new AbortController(); void load(controller.signal);
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void load(controller.signal); }, 5000);
    const refresh = () => void load(controller.signal); window.addEventListener(updateEvent, refresh);
    return () => { alive.current = false; controller.abort(); loading.current = false; window.clearInterval(timer); window.removeEventListener(updateEvent, refresh); };
  }, [groupId, userId]);
  async function messageAction(message: Message, action: MessageAction) {
    if (!room || actionInFlight.current) return;
    const epoch = accessEpoch.current;
    actionInFlight.current = true;
    setActionBusy(true);
    try {
      const operation = action === 'unpin' ? 'pin' : action;
      const expected = action === 'pin' && room.pinnedMessage ? '?' + new URLSearchParams({ expectedPin: room.pinnedMessage.id }) : '';
      await api(`/collaboration/conversations/${room.id}/messages/${message.id}/${operation}${expected}`, { method: action === 'unpin' ? 'DELETE' : 'PUT' });
      if (!alive.current || epoch !== accessEpoch.current) return;
      if (action === 'recall') {
        recalledIds.current.add(message.id);
        setMessages(old => old.map(redact));
        setDetailsId(old => old === message.id ? null : old);
        setReply(old => old === message.id ? null : old);
      } else {
        followLatest.current = true;
      }
      await load();
    } catch (e) {
      if (!alive.current || epoch !== accessEpoch.current) return;
      if (action !== 'recall' && e instanceof ApiError && [403, 404, 409].includes(e.status)) {
        await load();
        if (alive.current && epoch === accessEpoch.current) setError('Không thể cập nhật tin nhắn ghim. Bạn có thể thử lại.');
      } else if (e instanceof ApiError && [404, 409].includes(e.status)) await load();
      else if (!denied(e)) setError('Chưa thực hiện được thao tác tin nhắn. Bạn có thể thử lại.');
    } finally {
      actionInFlight.current = false;
      if (alive.current) setActionBusy(false);
    }
  }
  async function send() {
    if (!room || sending || !pending && !files.ready) return;
    if (!pending && (ownerType === 'GROUP' && mentorCommand(draft)
      || canUseChatbot && files.ids.length === 0 && /^@chatbot\b/i.test(draft.trim()))) {
      if (mentorInvitationLocked) return;
      const cmd = draft.trim();
      setDraft(''); setInlineMentions([]); setCaret(null);
      triggerChatbotCommand(cmd);
      return;
    }
    const epoch = accessEpoch.current;
    const input = messageInput();
    if (!pending && (!input.text && files.ids.length === 0 || [...(input.text ?? '')].length > 4000)) return;
    const intent = pending || { key: crypto.randomUUID(), body: { clientMessageId: crypto.randomUUID(), text: input.text, fileIds: [...files.ids].sort(), resourceRef: resource, replyToMessageId: reply, mentionUserIds: input.ids } };
    setPending(intent); setSending(true); setError('');
    try {
      const message = await api<Message>(`/collaboration/conversations/${room.id}/messages`, { method: 'POST', headers: { 'Idempotency-Key': intent.key }, body: JSON.stringify(intent.body) });
      if (!alive.current || epoch !== accessEpoch.current) return;
      followLatest.current = true;
      setMessages(old => [...new Map([...old, message].map(m => [m.id, redact(m)])).values()].sort((a, b) => a.sequence - b.sequence));
      setRoom(old => old && ({ ...old, latestSequence: Math.max(old.latestSequence, message.sequence) }));
      setDraft(''); setInlineMentions([]); setCaret(null); setPending(null); setReply(null); setResource(null); setFiles({ ids: [], ready: true }); setFileBatch(value => value + 1); await load();
    } catch (e) {
      if (!alive.current || denied(e)) return;
      if (e instanceof ApiError && [400, 422].includes(e.status)) { setPending(null); setError('Tin nhắn chưa hợp lệ. Kiểm tra nội dung và thành viên được nhắc.'); }
      else setError('Chưa xác nhận gửi thành công. Bấm “Thử gửi lại” để gửi lại cùng nội dung.');
    } finally { if (alive.current) setSending(false); }
  }
  async function read(throughSequence: number) {
    if (!room || reading.current) return;
    reading.current = true;
    const epoch = accessEpoch.current;
    try {
      const next = await api<Room>(`/collaboration/conversations/${room.id}/read-cursor`, { method: 'PUT', body: JSON.stringify({ expectedVersion: room.readCursorVersion, throughSequence }) });
      if (alive.current && epoch === accessEpoch.current)
        setRoom(current => current && next.version >= current.version && next.readCursorVersion >= current.readCursorVersion ? next : current);
    }
    catch (e) {
      if (alive.current && epoch === accessEpoch.current && !denied(e)) await load();
    } finally { reading.current = false; }
  }
  const checkVisibleRead = useRef(() => {});
  checkVisibleRead.current = () => {
    const list = history.current;
    if (!chatVisible || !room?.unreadCount || !list || findText.trim() || document.visibilityState !== 'visible') return;
    const bounds = list.getBoundingClientRect();
    const topbar = document.querySelector('.topbar');
    const top = Math.max(bounds.top, 0, topbar?.getBoundingClientRect().bottom ?? 0);
    const bottom = Math.min(bounds.bottom, window.innerHeight);
    let through = room.lastReadSequence;
    for (const message of list.querySelectorAll<HTMLElement>('[data-incoming-sequence]')) {
      const sequence = Number(message.dataset.incomingSequence);
      if (sequence <= through || sequence > room.latestSequence) continue;
      const rect = message.getBoundingClientRect();
      if (Math.min(rect.bottom, bottom) - Math.max(rect.top, top) >= Math.min(rect.height, 24) && rect.height > 0) through = sequence;
    }
    if (through > room.lastReadSequence) void read(through);
  };
  useEffect(() => {
    if (!chatVisible) { setDetailsId(null); return; }
    const timer = window.setInterval(() => checkVisibleRead.current(), 600);
    return () => window.clearInterval(timer);
  }, [chatVisible]);
  async function older(targetId?: string) {
    if (!room || historyInFlight.current) return;
    if (targetId && messages.some(message => message.id === targetId)) {
      focusMessage(targetId);
      return;
    }
    if (!cursor) {
      if (targetId) setError('Không tìm thấy tin nhắn gốc trong cuộc trò chuyện.');
      return;
    }
    const epoch = accessEpoch.current;
    historyInFlight.current = true;
    setHistoryBusy(true);
    setError('');
    try {
      let nextCursor: string | null = cursor;
      const loaded: Message[] = [];
      const pinEvents: PinEvent[] = [];
      const requested = new Set<string>();
      let found = false;
      const limit = targetId ? 8 : 1;
      while (nextCursor && requested.size < limit && !requested.has(nextCursor)) {
        requested.add(nextCursor);
        const page: MessagePage = await api(`/collaboration/conversations/${room.id}/messages?` + new URLSearchParams({ cursor: nextCursor }));
        if (!alive.current || epoch !== accessEpoch.current) return;
        loaded.push(...page.content);
        pinEvents.push(...(page.pinEvents ?? []));
        nextCursor = page.nextCursor;
        found = page.content.some(message => message.id === targetId);
        if (found) break;
      }
      if (history.current && view === 'chat') historyBeforePrepend.current = { height: history.current.scrollHeight, top: history.current.scrollTop };
      for (const message of loaded) if (message.recalled) recalledIds.current.add(message.id);
      mergePinEvents(pinEvents);
      setMessages(old => [...new Map([...old, ...loaded].map(m => [m.id, redact(m)])).values()].sort((a, b) => a.sequence - b.sequence));
      if (nextCursor && requested.has(nextCursor)) nextCursor = null;
      setCursor(nextCursor);
      if (targetId && found) focusMessage(targetId);
      else if (targetId) setError(nextCursor ? 'Tin nhắn gốc nằm xa hơn. Bấm vào phần trích dẫn lần nữa để tìm tiếp.' : 'Không tìm thấy tin nhắn gốc trong cuộc trò chuyện.');
    } catch (e) {
      if (!alive.current || epoch !== accessEpoch.current || denied(e)) return;
      if (e instanceof ApiError && e.status === 410) {
        cursorInitialized.current = false; setCursor(null); await load();
        if (targetId && alive.current && epoch === accessEpoch.current) setError('Đã tải lại mốc lịch sử. Bấm vào phần trích dẫn để tìm tin gốc.');
      } else setError('Chưa tải được tin nhắn cũ.');
    } finally {
      historyInFlight.current = false;
      if (alive.current) setHistoryBusy(false);
    }
  }
  async function moreMembers() {
    if (!room || !memberCursor || membersBusy) return;
    const epoch = accessEpoch.current, peopleEpoch = memberEpoch.current;
    setMembersBusy(true);
    try { const page = await api<Page<Member>>(`/collaboration/conversations/${room.id}/members?` + new URLSearchParams({ cursor: memberCursor })); if (alive.current && epoch === accessEpoch.current && peopleEpoch === memberEpoch.current) { memberPages.current++; setMembers(old => [...new Map([...old, ...page.content].map(m => [m.userId, m])).values()]); setMemberCursor(page.nextCursor); } }
    catch (e) {
      if (!alive.current || epoch !== accessEpoch.current || peopleEpoch !== memberEpoch.current || denied(e)) return;
      if (e instanceof ApiError && e.status === 410) {
        const resetEpoch = ++memberEpoch.current; memberPages.current = 1; setMembers([]); setMemberCursor(null); setMessages(old => old.map(message => ({ ...message, senderLabel: null, senderStaffRoles: undefined })));
        try {
          const page = await api<Page<Member>>(`/collaboration/conversations/${room.id}/members`);
          if (!alive.current || epoch !== accessEpoch.current || resetEpoch !== memberEpoch.current) return;
          setMembers(page.content); setMemberCursor(page.nextCursor);
          setMessages(old => old.map(message => ({ ...message, senderLabel: page.content.find(m => m.userId === message.senderId)?.displayLabel || null }))); setError('');
        } catch (refreshError) { if (alive.current && epoch === accessEpoch.current && !denied(refreshError)) setError('Chưa tải được thành viên. Hệ thống sẽ tự thử lại.'); }
      } else setError('Chưa tải được thành viên tiếp theo.');
    } finally { if (alive.current) setMembersBusy(false); }
  }
  const unreadCount = room?.unreadCount ?? 0;
  const memberPreview = [...members.filter(member=>member.userId===userId),...members.filter(member=>member.userId!==userId)].slice(0,2);
  const today = chatDay.format(new Date());
  const hasHiddenNames = members.some(member => member.userId !== userId && !sharedName(member.userId));
  const characterCount = [...(messageInput().text ?? '')].length;
  const canSend = !!pending || (files.ready && (!!draft.trim() || files.ids.length > 0) && characterCount <= 4000);
  const detailMessage = messages.find(message => message.id === detailsId);
  const pinnedMessage = room?.pinnedMessage;
  const canPin = room?.capabilities.includes('PIN_MESSAGE') ?? false;
  const canRecall = room?.capabilities.includes('RECALL_OWN_MESSAGE') ?? false;
  return <div className="chat-room chat-reference">
    {view === 'meetings' && !room && !error && <Loading label="Đang tải lịch họp nhóm…" />}
    {calendarSeen && <div hidden={view !== 'meetings'}>{room && ownerType !== 'SCREENING_CASE' && <GroupMeetings embedded visible={view === 'meetings'} key={groupId + ':' + userId} ownerType={ownerType} groupId={groupId} groupTitle={groupTitle} contextId={contextId} userId={userId} members={members} disabled={calendarDisabled} onBusyChange={onCalendarBusyChange}/>}</div>}
    <div hidden={view !== 'chat'} className="chat-conversation" data-context-open={rosterOpen}>
    <header className="chat-conversation-header">
      <div className="chat-conversation-heading">
        {memberPreview.length ? <span className="chat-avatar-stack" aria-hidden="true">
          {memberPreview.map(member=><span key={member.userId} className="chat-roster-avatar">{avatarFor(member.userId)}</span>)}
          {members.length>2 && <span className="chat-roster-avatar">+{members.length-2}</span>}
        </span> : <span className="chat-heading-icon" aria-hidden="true"><Icon name="mail" size={20}/></span>}
        <div>
          <h3>{groupTitle || 'Hội thoại chung'}</h3>
          {(groupTitle || members.length > 0 || unreadCount > 0) && <div className="chat-heading-meta">
            {groupTitle && <span>Hội thoại chung</span>}
            {members.length > 0 && <span>{members.length}{memberCursor ? '+' : ''} thành viên</span>}
            {unreadCount > 0 && <span className="chat-unread" role="status">{unreadCount} tin chưa đọc</span>}
          </div>}
        </div>
      </div>
      <div className="chat-header-actions">
        <label className="chat-header-search"><Icon name="search" size={17}/><input type="search" aria-label="Tìm trong tin đã tải" placeholder="Tìm kiếm trong trao đổi…" value={findText} onChange={event=>setFindText(event.target.value)}/></label>
        <button ref={rosterToggle} type="button" className="secondary chat-icon-button chat-context-toggle" aria-label="Thông tin cuộc trò chuyện" title="Thành viên trong cuộc trò chuyện" aria-expanded={rosterOpen} aria-controls={contextPanelId} onClick={()=>setRosterOpen(open=>!open)}><Icon name="users" size={19}/></button>
      </div>
    </header>
    <div className={'chat-main' + (dragActive ? ' is-drag-over' : '')}
      onDragEnter={e => {
        if (!room?.capabilities.includes('SEND_FILE') || pending) return;
        e.preventDefault();
        dragDepth.current += 1;
        setDragActive(true);
      }}
      onDragOver={e => {
        if (!room?.capabilities.includes('SEND_FILE') || pending) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
      }}
      onDragLeave={e => {
        if (!room?.capabilities.includes('SEND_FILE') || pending) return;
        e.preventDefault();
        dragDepth.current = Math.max(0, dragDepth.current - 1);
        if (dragDepth.current === 0) setDragActive(false);
      }}
      onDrop={e => {
        if (!room?.capabilities.includes('SEND_FILE') || pending) return;
        e.preventDefault();
        dragDepth.current = 0;
        setDragActive(false);
        void filePickerRef.current?.addFromDataTransfer(e.dataTransfer);
      }}>
    {dragActive && <div className="chat-drop-overlay" aria-live="polite"><span>Thả ảnh hoặc tệp vào đây để đính kèm</span></div>}
    {pinnedMessage && !pinnedMessage.recalled && !recalledIds.current.has(pinnedMessage.id) && (
      <aside className="chat-pinned" aria-label="Tin nhắn ghim">
        <span className="chat-pinned-icon"><Icon name="pin" size={18}/></span>
        <div className="chat-pinned-copy">
          <strong>Tin nhắn ghim</strong>
          <p title={visibleText(pinnedMessage)}><b>{nameFor(pinnedMessage.senderId, pinnedMessage.senderLabel)}</b>
            {' · '}{pinPreview(pinnedMessage)}</p>
        </div>
        {canPin && <button type="button" className="secondary chat-icon-button" aria-label="Bỏ ghim tin nhắn" title="Bỏ ghim tin nhắn"
          disabled={actionBusy} onClick={() => void messageAction(pinnedMessage, 'unpin')}><Icon name="close" size={16}/></button>}
      </aside>
    )}
    {!room && !error && <Loading label="Đang tải trao đổi…"/>}
    {error && <Notice tone="danger">{error}</Notice>}
    {cursor && <button type="button" className="secondary chat-history-more" disabled={historyBusy} onClick={() => void older()}>Xem tin nhắn cũ hơn</button>}
    {room && messages.length === 0 && <div className="chat-empty-thread"><Empty title="Chưa có tin nhắn" icon="mail" /></div>}
    {findText.trim() && messages.length > 0 && !foundMessages.length && <div className="chat-empty-thread"><Empty title="Không tìm thấy tin nhắn" icon="search" /></div>}
    <ol hidden={!timeline.length} ref={history} className="chat-messages" aria-label="Tin nhắn nhóm" tabIndex={0} onScroll={event => {
      const list = event.currentTarget;
      followLatest.current = list.scrollHeight - list.clientHeight - list.scrollTop < 48;
    }}>{timeline.map(({ message, notice, createdAt }, index) => {
      const previous = timeline[index - 1];
      const time = new Date(createdAt);
      const previousTime = previous && new Date(previous.createdAt);
      const elapsed = previousTime ? time.getTime() - previousTime.getTime() : Infinity;
      const day = chatDay.format(time);
      const newDay = !previousTime || day !== chatDay.format(previousTime);
      const divider = newDay && <li className="chat-day-divider"><time dateTime={createdAt}><Icon name="calendar" size={17}/>{day===today ? `Hôm nay, ${day}` : day}</time></li>;
      if (notice) {
        const target = messagesById.get(notice.messageId);
        const preview = target ? pinPreview(target) : null;
        const actor = notice.actorId === userId ? 'Bạn' : nameFor(notice.actorId);
        return <Fragment key={`pin-${notice.version}`}>{divider}<li className={'chat-pin-feedback '+(notice.pinned?'is-pin':'is-unpin')}>
          <div className="chat-pin-notice" role="status">
            <span className="chat-pin-notice-icon" aria-hidden="true"><Icon name={notice.pinned ? 'pin' : 'unpin'} size={15}/></span>
            <span className="chat-pin-notice-label">{actor} đã {notice.pinned ? 'ghim' : 'bỏ ghim'} tin nhắn</span>
            {preview && <span className="chat-pin-notice-preview" title={preview}>{preview}</span>}
          </div>
          {notice.pinned && <button type="button" className="chat-pin-notice-jump" disabled={historyBusy}
            onClick={() => void older(notice.messageId)}>Xem</button>}
        </li></Fragment>;
      }
      if (!message) return null;
      const continuation = previous?.message?.senderId === message.senderId && elapsed >= 0 && elapsed < 300000
        && !newDay;
      const name = nameFor(message.senderId, message.senderLabel);
      const own = message.senderId === userId;
      return <Fragment key={message.id}>{divider}
      <li id={`${contextPanelId}-${message.id}`} tabIndex={-1} data-incoming-sequence={own ? undefined : message.sequence} className={'chat-message' + (own ? ' chat-own' : '') + (continuation ? ' chat-continuation' : '')}>
      {!continuation && <span className="chat-avatar" aria-hidden="true">{avatarFor(message.senderId,message.senderLabel)}</span>}
      <div className="chat-bubble-line">
      <div className={'chat-message-bubble' + (message.recalled ? ' is-recalled' : '')}>
      {!continuation && <div className="chat-sender"><strong>{name}</strong><StaffBadges roles={peopleById.get(message.senderId)?.member.staffRoles ?? message.senderStaffRoles} /></div>}
      {message.replyToMessageId && <button type="button" className="chat-reply-preview" aria-label="Đến tin nhắn gốc" disabled={historyBusy} onClick={() => void older(message.replyToMessageId!)}>{quote(message.replyToMessageId)}</button>}{(message.text || message.recalled) && <p>{visibleText(message)}</p>}
      {(message.fileIds || []).map(id => <ChatAttachment key={id} fileId={id} refresh={() => void load()} />)}
      {message.resourceRef && <ChatResourceLink resource={message.resourceRef} groupId={groupId} contextId={contextId} />}
      {message.mentionUserIds.some(id => !message.text?.includes('@{' + id + '}')) && <small>{message.mentionUserIds.filter(id => !message.text?.includes('@{' + id + '}')).map(id => '@' + nameFor(id)).join(', ')}</small>}
      </div>
      {!message.recalled && room?.capabilities.includes('REPLY') && <button type="button" className="secondary chat-reply-trigger" aria-label="Phản hồi" title="Phản hồi tin nhắn" disabled={!!pending} onClick={() => { setReply(message.id); composer.current?.focus(); }}><Icon name="reply" size={16}/></button>}
      {!message.recalled && <MessageActions text={visibleText(message)} busy={actionBusy}
        details={own && ownerType === 'GROUP' ? () => setDetailsId(message.id) : undefined}
        pinned={pinnedMessage?.id === message.id} hasPin={!!pinnedMessage}
        pin={canPin ? () => void messageAction(message, pinnedMessage?.id === message.id ? 'unpin' : 'pin') : undefined}
        recall={own && canRecall ? () => void messageAction(message, 'recall') : undefined} />}
      </div>
      <footer className="chat-message-meta"><time dateTime={message.createdAt} title={chatDateTime.format(time)}>{chatTime.format(time)}</time>{own && !message.recalled && <span className="chat-delivery-status"><Icon name="check" size={13}/>{message.sequence <= peerReadThrough ? 'Đã xem' : 'Đã gửi'}</span>}</footer>
    </li></Fragment>;})}</ol>
    {room && detailMessage && !detailMessage.recalled && <MessageDetails key={detailMessage.id} roomId={room.id}
      message={detailMessage} text={visibleText(detailMessage)} sender={nameFor(detailMessage.senderId, detailMessage.senderLabel)}
      seen={detailMessage.sequence <= peerReadThrough} labelFor={nameFor} close={() => setDetailsId(null)} />}
    {chatbotPanel?.kind === 'mentor' && <ChatMentorInvitation key={`${inviteScope?.contextId || ''}:${chatbotPanel.email}`}
      scope={inviteScope} initialEmail={inviteScope ? chatbotPanel.email : ''} groupTitle={groupTitle || 'Nhóm thực tập hiện tại'}
      close={() => setChatbotPanel(null)} share={shareChatbotSummary} onLockChange={setMentorInvitationLocked} />}
    {canUseChatbot && contextId && chatbotPanel && chatbotPanel.kind !== 'mentor' && (
      chatbotPanel.kind === 'planner' ? <div className="chat-bot-panel">
        <AiTaskPlanner
          key={chatbotPanel.runId}
          groupId={groupId}
          contextId={contextId}
          initialRawText={chatbotPanel.initialText}
          autoRun={chatbotPanel.autoRun}
          compact
          onShareSummary={shareChatbotSummary}
          onViewBoard={onOpenTasks ? () => { setChatbotPanel(null); onOpenTasks(); } : undefined}
          onClose={() => setChatbotPanel(null)}
        />
      </div> : chatbotPanel.kind === 'progress' ? <div className="chat-bot-panel chat-bot-panel--progress" role="region" aria-label="Tóm tắt tiến độ từ chatbot">
        <header className="chat-bot-panel-head">
          <strong>@chatbot · {chatbotPanel.viewMode === 'due' ? 'Việc quá hạn và sắp hết hạn' : chatbotPanel.viewMode === 'reviews' ? 'Bài nộp đang chờ nhận xét' : 'Tiến độ nhóm hiện tại'}</strong>
          <button type="button" className="chat-bot-progress-close" aria-label="Đóng" onClick={() => setChatbotPanel(null)}><Icon name="close" size={18}/></button>
        </header>
        <div className="chat-bot-progress-body">
        {chatbotPanel.loading ? <p role="status">Đang tổng hợp dữ liệu nhóm (0 token)…</p>
          : chatbotPanel.error ? <p role="alert">{chatbotPanel.error}</p>
          : chatbotPanel.data && <>
            {chatbotPanel.viewMode === 'due' ? <>
              {(chatbotPanel.data.dueAlerts?.length ?? 0) === 0
                ? <p>Hiện chưa có nhiệm vụ nào quá hạn hoặc sắp đến hạn trong 48 giờ tới.</p>
                : <ul className="chat-bot-student-list" aria-label="Nhiệm vụ cần nhắc hạn">
                    {chatbotPanel.data.dueAlerts!.map((alert, i) => <li key={alert.taskId + '-' + i} className="chat-bot-student-row">
                      <div>
                        <strong>{alert.title}</strong>
                        <small style={{ display: 'block', color: '#475569' }}>{alert.assigneeLabel} · Hạn {new Date(alert.dueAt).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</small>
                      </div>
                      <span className={'chat-bot-alert-badge' + (alert.overdue ? ' is-overdue' : '')}>{alert.overdue ? 'Quá hạn' : 'Sắp hết hạn'}</span>
                    </li>)}
                  </ul>}
              <div className="chat-bot-actions">
                {chatbotPanel.data.reminderDraft && <button type="button" className="chat-bot-progress-share" onClick={() => shareChatbotSummary(chatbotPanel.data!.reminderDraft!)}>Đưa tin nhắn nhắc hạn vào ô chat <Icon name="arrow-right" size={16}/></button>}
                <button type="button" className="secondary" onClick={() => setChatbotPanel({ ...chatbotPanel, viewMode: 'overview' })}>Xem tổng quan</button>
                <button type="button" className="secondary" onClick={() => setChatbotPanel({ ...chatbotPanel, viewMode: 'reviews' })}>Bài chờ nhận xét ({chatbotPanel.data.pendingReviews?.length ?? 0})</button>
              </div>
            </> : chatbotPanel.viewMode === 'reviews' ? <>
              {(chatbotPanel.data.pendingReviews?.length ?? 0) === 0
                ? <p>Hiện không có bài nộp nào đang chờ nhận xét.</p>
                : <ul className="chat-bot-student-list" aria-label="Bài nộp chờ nhận xét">
                    {chatbotPanel.data.pendingReviews!.map((rev, i) => <li key={rev.taskId + '-' + i} className="chat-bot-student-row">
                      <div>
                        <strong>{rev.title}</strong>
                        <small style={{ display: 'block', color: '#475569' }}>{rev.assigneeLabel} · Hạn {new Date(rev.dueAt).toLocaleDateString('vi-VN')}</small>
                      </div>
                      <span className="chat-bot-alert-badge">Chờ nhận xét</span>
                    </li>)}
                  </ul>}
              <div className="chat-bot-actions">
                <button type="button" className="secondary" onClick={() => setChatbotPanel({ ...chatbotPanel, viewMode: 'overview' })}>Xem tổng quan</button>
                <button type="button" className="secondary" onClick={() => setChatbotPanel({ ...chatbotPanel, viewMode: 'due' })}>Việc sắp hết hạn ({chatbotPanel.data.dueAlerts?.length ?? 0})</button>
              </div>
            </> : <>
              <p>{chatbotPanel.data.summaryText}</p>
              <div className="chat-bot-progress-grid">
                <div className="chat-bot-progress-stat" data-tone="complete"><span>Hoàn thành</span><strong>{chatbotPanel.data.completedCount}</strong></div>
                <div className="chat-bot-progress-stat"><span>Chờ nhận xét</span><strong>{chatbotPanel.data.submittedCount}</strong></div>
                <div className="chat-bot-progress-stat"><span>Đang làm</span><strong>{chatbotPanel.data.inProgressCount}</strong></div>
                <div className="chat-bot-progress-stat" data-tone="revision"><span>Cần sửa</span><strong>{chatbotPanel.data.revisionCount}</strong></div>
                <div className="chat-bot-progress-stat" data-tone="overdue"><span>Quá hạn</span><strong>{chatbotPanel.data.overdueCount}</strong></div>
              </div>
              {chatbotPanel.data.students.length > 0 && <ul className="chat-bot-student-list" aria-label="Tiến độ theo sinh viên">
                {chatbotPanel.data.students.map(st => <li key={st.caseId} className="chat-bot-student-row">
                  <strong>{st.displayLabel}</strong>
                  <div className="chat-bot-student-counts">
                    <span>Mở <b>{st.openCount}</b></span>
                    <span>Chờ nhận xét <b>{st.submittedCount}</b></span>
                    <span>Cần sửa <b>{st.revisionCount}</b></span>
                    <span data-tone="complete">Hoàn thành <b>{st.completedCount}</b></span>
                    {st.overdueCount > 0 && <span data-tone="overdue">Quá hạn <b>{st.overdueCount}</b></span>}
                  </div>
                </li>)}
              </ul>}
              <div className="chat-bot-actions">
                <button type="button" className="chat-bot-progress-share" onClick={() => shareChatbotSummary(chatbotPanel.data!.summaryText)}>Đưa tóm tắt vào ô chat <Icon name="arrow-right" size={16}/></button>
                <button type="button" className="secondary" onClick={() => setChatbotPanel({ ...chatbotPanel, viewMode: 'due' })}>Nhắc hạn ({chatbotPanel.data.dueAlerts?.length ?? 0})</button>
                <button type="button" className="secondary" onClick={() => setChatbotPanel({ ...chatbotPanel, viewMode: 'reviews' })}>Chờ nhận xét ({chatbotPanel.data.pendingReviews?.length ?? 0})</button>
              </div>
            </>}
          </>}
        </div>
      </div> : <div className="chat-bot-panel" role="region" aria-label="Hướng dẫn dùng chatbot">
        <div className="chat-bot-panel-head">
          <strong>@chatbot · Trợ lý phân công và tiến độ</strong>
          <button type="button" className="secondary" onClick={() => setChatbotPanel(null)}>Đóng</button>
        </div>
        <p>Các lệnh nhanh: <strong>@chatbot chia việc: &lt;danh sách việc&gt;</strong> để AI tách và phân công, <strong>@chatbot tiến độ</strong> để xem tổng quan, <strong>@chatbot nhắc hạn</strong> để lọc việc quá hạn và soạn tin nhắn nhắc, hoặc <strong>@chatbot chờ duyệt</strong> để xem bài nộp chờ nhận xét.</p>
        <div className="chat-bot-actions">
          <button type="button" className="t5-btn-teal" onClick={() => setChatbotPanel({ kind: 'planner', initialText: '', runId: Date.now(), autoRun: false })}>Mở trợ lý AI chia việc</button>
          <button type="button" className="secondary" onClick={() => triggerChatbotCommand('@chatbot tiến độ')}>Xem tiến độ nhóm</button>
          <button type="button" className="secondary" onClick={() => triggerChatbotCommand('@chatbot nhắc hạn')}>Việc sắp hết hạn</button>
          <button type="button" className="secondary" onClick={() => triggerChatbotCommand('@chatbot chờ duyệt')}>Bài chờ nhận xét</button>
          {inviteScope && <button type="button" className="secondary" onClick={() => triggerChatbotCommand('@chatbot mời mentor')}>Mời và tạo tài khoản Mentor</button>}
        </div>
      </div>
    )}
    {room?.capabilities.includes('SEND_TEXT') ? <form onSubmit={e => { e.preventDefault(); void send(); }} className="chat-composer">
      {reply && <div className="chat-reply-active">{quote(reply)}<button type="button" className="secondary" disabled={!!pending} onClick={() => setReply(null)}>Bỏ trả lời</button></div>}
      <div className="chat-compose-line"><label><span className="chat-compose-label">Nội dung tin nhắn</span><span className="chat-composer-mark" aria-hidden="true"><Icon name="chat" size={21}/></span><textarea ref={composer} aria-label="Nội dung tin nhắn" placeholder="Nhập tin nhắn cho nhóm…" value={draft} readOnly={!!pending}
        aria-controls={mentionOpen ? suggestionId : undefined} aria-activedescendant={suggestionIndex >= 0 ? suggestionId + '-' + suggestionIndex : undefined}
        onPaste={e => {
          if (!room?.capabilities.includes('SEND_FILE') || pending) return;
          const dt = e.clipboardData;
          if (!dt) return;
          const hasFile = Array.from(dt.items || []).some(item => item.kind === 'file') || (dt.files && dt.files.length > 0);
          if (hasFile) {
            e.preventDefault();
            void filePickerRef.current?.addFromDataTransfer(dt);
          }
        }}
        onChange={e => editDraft(e.target.value,e.target.selectionStart)} onSelect={e => setCaret(e.currentTarget.selectionStart)}
        onBlur={() => setCaret(null)} rows={1} onKeyDown={e => {
          if (e.nativeEvent.isComposing) return;
          if (mentionOpen && e.key === 'Escape') { e.preventDefault(); setCaret(null); return; }
          if (suggestions.length && ['ArrowDown','ArrowUp'].includes(e.key)) {
            e.preventDefault(); setActiveSuggestion((suggestionIndex + (e.key === 'ArrowDown' ? 1 : -1) + suggestions.length) % suggestions.length); return;
          }
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            if (suggestionIndex >= 0) chooseMention(suggestions[suggestionIndex]);
            else if (canSend) e.currentTarget.form?.requestSubmit();
          }
        }} /></label><button className="chat-send" type="submit" title={sending ? 'Đang gửi…' : pending ? 'Thử gửi lại' : 'Gửi tin nhắn'} disabled={sending || !canSend}><Icon name="arrow-right" size={21}/><span className={sending||pending?'':'chat-compose-label'}>{sending ? 'Đang gửi…' : pending ? 'Thử gửi lại' : 'Gửi tin nhắn'}</span></button></div>
      {mentionOpen && <div className="chat-mention-popup"><ul id={suggestionId} role="listbox" aria-label="Gợi ý thành viên">
        {suggestions.map((member,index) => <li key={member.userId} role="option" aria-selected={index === suggestionIndex} id={suggestionId + '-' + index} onMouseDown={event => event.preventDefault()} onClick={() => chooseMention(member)}>{member.userId === CHATBOT_USER_ID ? <span className="chat-mention-chatbot"><strong>@chatbot</strong><small>AI chia việc và tiến độ</small></span> : nameFor(member.userId)}</li>)}
      </ul>{!suggestions.length && <small>Không tìm thấy thành viên phù hợp.</small>}
      {memberCursor && <button type="button" className="secondary" disabled={membersBusy} onMouseDown={event => event.preventDefault()} onClick={() => void moreMembers()}>Tải thêm tên</button>}</div>}
      <div className="chat-compose-options">
      {room.capabilities.includes('SEND_FILE') && <div className="chat-files-control" ref={filePickerHost}><button type="button" className="chat-attach-trigger" title="Tối đa 20 tệp (Ảnh, PDF, Word, Excel, PowerPoint, TXT, CSV, ZIP), 20 MB mỗi tệp." disabled={!!pending || files.ids.length>=20} onClick={()=>filePickerHost.current?.querySelector<HTMLInputElement>('input[type=file]')?.click()}><Icon name="paperclip" size={17}/>Đính kèm tệp</button><ChatFilePicker ref={filePickerRef} key={fileBatch} roomId={room.id} locked={!!pending} changed={filesChanged} denied={denied} /></div>}
      {ownerType === 'GROUP' && <ChatTaskPicker groupId={groupId} contextId={contextId} locked={!!pending} value={resource} changed={setResource} />}
      {ownerType === 'FREELANCE_AGREEMENT' && <ChatDeliveryPicker agreementId={groupId} locked={!!pending} value={resource} changed={setResource}/>}
      <button type="button" className="chat-at-button" title="Nhắc thành viên" aria-label="Chèn @" disabled={!!pending} onClick={insertAt}>@</button>
      {canUseChatbot && <button type="button" className="chat-bot-trigger" title="Mở hướng dẫn @chatbot" disabled={!!pending || mentorInvitationLocked} onClick={() => setChatbotPanel(current => current ? null : { kind: 'help' })}>@chatbot</button>}
      {characterCount > 0 && <small className="chat-character-count">{characterCount}/4.000 ký tự</small>}</div>
    </form> : room && <Notice title="Phòng đang ở chế độ chỉ đọc.">Bạn có thể xem nội dung được cấp quyền. Gửi tin nhắn sẽ khả dụng khi quyền và trạng thái phòng cho phép.</Notice>}
    </div>
    <aside hidden={!rosterOpen} id={contextPanelId} className="chat-context-panel" aria-label="Thông tin cuộc trò chuyện">
      <div className="chat-roster-heading">
        <span className="chat-heading-icon" aria-hidden="true"><Icon name="users" size={19}/></span>
        <h4>Thành viên</h4>
        {room && members.length > 0 && <span className="chat-roster-count">{members.length}{memberCursor ? '+' : ''}</span>}
        <button type="button" className="secondary chat-icon-button chat-roster-close" aria-label="Đóng danh sách thành viên" onClick={()=>{setRosterOpen(false);rosterToggle.current?.focus();}}>×</button>
      </div>
      {room && <>
        <ul aria-label="Danh sách thành viên trong cuộc trò chuyện" tabIndex={members.length > 6 ? 0 : undefined}>
          {members.map(member => {
            const label = nameFor(member.userId);
            const own = member.userId === userId;
            const named = !!sharedName(member.userId);
            return <li key={member.userId}>
              <span className="chat-roster-avatar" aria-hidden="true">{avatarFor(member.userId)}</span>
              <span className="chat-roster-name"><strong>{label}</strong>
                {(!!member.staffRoles?.length || own && named && label !== 'Bạn') && <span className="chat-roster-roles">
                  <StaffBadges roles={member.staffRoles} full />{own && named && label !== 'Bạn' && <small>Bạn</small>}
                </span>}
              </span>
            </li>;
          })}
        </ul>
        {memberCursor && <button type="button" className="secondary chat-more-members" disabled={membersBusy} onClick={() => void moreMembers()}>{membersBusy ? 'Đang tải thành viên…' : 'Xem thêm thành viên'}</button>}
        {hasHiddenNames && <p className="chat-privacy-note"><Icon name={ownerType === 'GROUP' ? 'info' : 'lock'} size={15}/>{ownerType === 'GROUP' ? 'Một số thành viên chưa có tên hiển thị.' : 'Một số tên chưa được chia sẻ.'}</p>}
        {reportsHref && <a className="chat-roster-link" href={reportsHref}><Icon name="file" size={17}/>Báo cáo và kết quả</a>}
      </>}
    </aside>
    </div>{view !== 'chat' && error && <Notice tone="danger">{error}</Notice>}
  </div>;
}

function MessageActions({ text, details, pin, recall, pinned, hasPin, busy }: {
  text: string; details?: () => void; pin?: () => void; recall?: () => void;
  pinned: boolean; hasPin: boolean; busy: boolean;
}) {
  const menu = useRef<HTMLDivElement>(null);
  const id = useId();
  const [copyFailed, setCopyFailed] = useState(false);
  if (!text && !details && !pin && !recall) return null;
  return <div className="chat-message-menu-wrap">
    <button type="button" className="secondary chat-reply-trigger" aria-label="Thao tác tin nhắn" popoverTarget={id}
      onClick={event => {
        const bounds = event.currentTarget.getBoundingClientRect();
        const panel = menu.current;
        if (!panel) return;
        const style = getComputedStyle(panel);
        const width = Math.min(parseFloat(style.getPropertyValue('--chat-menu-width')), window.innerWidth - 16);
        const rows = panel.querySelectorAll(':scope > button').length;
        const height = 14 + rows * (parseFloat(style.getPropertyValue('--chat-menu-row')) + 2) - 2;
        panel.style.left = Math.max(8, Math.min(bounds.right - width, window.innerWidth - width - 8)) + 'px';
        const top = bounds.bottom + height + 12 <= window.innerHeight ? bounds.bottom + 4 : bounds.top - height - 4;
        panel.style.top = Math.max(8, top) + 'px';
        setCopyFailed(false);
      }}>···</button>
    <div id={id} ref={menu} className="chat-message-menu" popover="auto" aria-label="Thao tác tin nhắn">
      {text && <button type="button" onClick={async () => {
        try { await navigator.clipboard.writeText(text); menu.current?.hidePopover(); }
        catch { setCopyFailed(true); }
      }}><Icon name="copy" size={16}/>Sao chép tin nhắn</button>}
      {details && <button type="button" onClick={() => { menu.current?.hidePopover(); details(); }}><Icon name="info" size={16}/>Xem chi tiết</button>}
      {pin && (hasPin && !pinned ? <ConfirmAction disabled={busy} title="Thay tin nhắn ghim?"
        description="Tin nhắn này sẽ thay tin đang ghim trong nhóm." confirmText="Thay tin ghim"
        onConfirm={() => { menu.current?.hidePopover(); pin(); }}><Icon name="pin" size={16}/>Ghim tin nhắn</ConfirmAction>
        : <button type="button" disabled={busy} onClick={() => { menu.current?.hidePopover(); pin(); }}><Icon name="pin" size={16}/>{pinned ? 'Bỏ ghim tin nhắn' : 'Ghim tin nhắn'}</button>)}
      {recall && <ConfirmAction className="chat-recall-action" disabled={busy} danger title="Thu hồi tin nhắn?"
        description="Nội dung và tệp đính kèm sẽ bị gỡ khỏi cuộc trò chuyện của cả nhóm." confirmText="Thu hồi"
        onConfirm={() => { menu.current?.hidePopover(); recall(); }}><Icon name="trash" size={16}/>Thu hồi tin nhắn</ConfirmAction>}
      {copyFailed && <small role="status">Chưa sao chép được.</small>}
    </div>
  </div>;
}

type MessageReader = { userId: string; displayLabel: string | null };
function MessageDetails({ roomId, message, text, sender, seen, labelFor, close }: {
  roomId: string; message: Message; text: string; sender: string; seen: boolean;
  labelFor: (id: string, label?: string | null) => string; close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null), title = useId();
  const [readers, setReaders] = useState<MessageReader[] | null>(null), [unavailable, setUnavailable] = useState(false);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    let loading = false;
    async function load() {
      if (loading) return;
      loading = true;
      try {
        const result = await api<MessageReader[]>(`/collaboration/conversations/${roomId}/messages/${message.id}/readers`, { signal: controller.signal });
        if (!controller.signal.aborted) { setReaders(result); setUnavailable(false); }
      } catch {
        if (!controller.signal.aborted) { setReaders(null); setUnavailable(true); }
      } finally { loading = false; }
    }
    void load();
    const timer = window.setInterval(load, 5000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, [roomId, message.id, seen]);
  return <dialog ref={dialog} className="chat-detail-dialog" aria-labelledby={title} onClose={close}>
    <header><h3 id={title}>Thông tin tin nhắn</h3><button type="button" className="secondary" aria-label="Đóng thông tin tin nhắn" onClick={() => dialog.current?.close()}><Icon name="close" size={18}/></button></header>
    <div className="chat-detail-body">
      <div className="chat-detail-preview"><strong>{sender}</strong><p>{text || (message.fileIds?.length ? 'Tin nhắn có tệp đính kèm' : 'Tin nhắn có liên kết')}</p><time dateTime={message.createdAt}>{chatDateTime.format(new Date(message.createdAt))}</time></div>
      <section>
        <h4>Đã xem{readers && ` (${readers.length})`}</h4>
        {unavailable ? <p>{seen ? 'Đã có người xem. Danh sách hiện chưa khả dụng.' : 'Danh sách người xem hiện chưa khả dụng.'}</p>
          : readers === null ? <p role="status">Đang tải…</p>
          : readers.length === 0 ? <p>Chưa có ai xem.</p>
          : <ul>{readers.map(reader => {
            const name = reader.displayLabel || labelFor(reader.userId);
            return <li key={reader.userId}><span aria-hidden="true">{initials(name)}</span>{name}</li>;
          })}</ul>}
      </section>
    </div>
  </dialog>;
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
