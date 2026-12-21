import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { ApiError, api, send } from '../api';
import {aiProviderLabel} from '../aiSource';
import { Icon } from '../components';
import { useBrowserRouting } from '../routing/BrowserRouting';
import { readRoute } from '../routing/routes';
import './portal-assistant.css';

type Action = { label: string; type: string; target: string };
type Coverage={complete:boolean;evaluatedRecords?:number|null;totalRecords?:number|null;scope:string;notice:string};
type Answer = { reply: string; mode?: string; intent: string; confidence: number; actions: Action[]; suggestions: string[]; alternatives?: string[];coverage?:Coverage };
type Turn = {
  role: 'user' | 'assistant';
  mode?: string;
  coverage?:Coverage;
  content: string;
  query?: string;
  intent?: string;
  confidence?: number;
  actions?: Action[];
  alternatives?: string[];
  feedback?: 'helpful' | 'not-helpful';
};
function defaultSuggestionsFor(audience?: string, subRole?: 'HR' | 'MENTOR', currentScreen?: string): string[] {
  const screen = (currentScreen || '').toLowerCase();
  if (screen.includes('freelance')) {
    return audience === 'student'
      ? ['Tìm và làm dự án Freelance ở đâu?', 'Làm bài test và xem lịch phỏng vấn tuyển chọn ở đâu?']
      : audience === 'school'
        ? ['Duyệt và theo dõi dự án Freelance ở đâu?', 'Theo dõi và đóng hồ sơ thực tập ở đâu?']
        : ['Quản lý dự án Freelance ở đâu?', 'Quản lý tuyển chọn và phỏng vấn ứng viên ở đâu?'];
  }
  if (screen.includes('screening')) {
    return audience === 'student'
      ? ['Làm bài test và xem lịch phỏng vấn tuyển chọn ở đâu?', 'Phản hồi lời mời thế nào?']
      : audience === 'school'
        ? ['Theo dõi tuyển chọn và phỏng vấn ở đâu?', 'Duyệt và kích hoạt tiếp nhận thực tập ở đâu?']
        : ['Quản lý tuyển chọn và phỏng vấn ứng viên ở đâu?', 'Xem ứng viên được đề xuất ở đâu?'];
  }
  if (screen.includes('account')) {
    return audience === 'admin'
      ? ['Đổi mật khẩu tài khoản quản trị ở đâu?', 'Xem nhật ký kiểm toán ở đâu?']
      : ['Đổi mật khẩu và xem tài khoản ở đâu?', 'Trang này dùng để làm gì?'];
  }
  if (audience === 'enterprise') {
    if (subRole === 'MENTOR' || screen.includes('mentor-invitations')) {
      if (screen.includes('evaluations')) {
        return ['Đánh giá sinh viên ở đâu?', 'Xem và nhận xét báo cáo tuần của sinh viên ở đâu?'];
      }
      if (screen.includes('mentor-invitations')) {
        return ['Tạo tài khoản và luồng hoạt động của Mentor thế nào?', 'Dùng @chatbot và AI chia việc cho sinh viên thế nào?'];
      }
      return ['Nhóm mình có bao nhiêu bài chờ nhận xét?', 'Dùng @chatbot và AI chia việc cho sinh viên thế nào?'];
    }
    if (screen.includes('operations')) {
      return ['Theo dõi vấn đề thực tập và ghi nhận ý định tuyển dụng ở đâu?', 'Điều kiện kết thúc và đóng hồ sơ thực tập là gì?'];
    }
    if (screen.includes('onboarding')) {
      return ['Đăng ký và xác thực hồ sơ tổ chức ở đâu?', 'Quản lý hồ sơ công bố doanh nghiệp ở đâu?'];
    }
    if (screen.includes('internship')) {
      return ['Tạo đợt thực tập và chia nhóm sinh viên thế nào?', 'Dùng @chatbot và AI chia việc cho sinh viên thế nào?'];
    }
    if (screen.includes('proposals')) {
      return ['Xem ứng viên được đề xuất ở đâu?', 'Quản lý tuyển chọn và phỏng vấn ứng viên ở đâu?'];
    }
    if (screen.includes('verifications') || screen.includes('partner')) {
      return ['Quản lý hồ sơ công bố doanh nghiệp ở đâu?', 'Xác minh theo trường thế nào?'];
    }
    if (screen.includes('assignment')) {
      return ['Coordinator phân công HR quản lý đợt thực tập ở đâu?', 'Tạo đợt thực tập và chia nhóm sinh viên thế nào?'];
    }
    if (screen.includes('permission')) {
      return ['Quản lý phân quyền và thành viên doanh nghiệp ở đâu?', 'Coordinator phân công HR quản lý đợt thực tập ở đâu?'];
    }
    return ['Tạo nhu cầu xong làm gì?', 'Quản lý dự án Freelance ở đâu?'];
  }
  switch (audience) {
    case 'student':
      if (screen.includes('opportunities') || screen.includes('preferences')) {
        return ['Tìm cơ hội thực tập ở đâu?', 'Tìm và làm dự án Freelance ở đâu?'];
      }
      if (screen.includes('profile') || screen.includes('capability')) {
        return ['Mình còn thiếu kỹ năng gì so với cơ hội thực tập?', 'Thêm dự án và CV ở đâu?'];
      }
      if (screen.includes('evaluations') || screen.includes('reports')) {
        return ['Xem điểm thực tập ở đâu?', 'Nộp bài tập và báo cáo tuần ở đâu?'];
      }
      if (screen.includes('partner')) {
        return ['Xem thông tin doanh nghiệp đối tác ở đâu?', 'Tìm cơ hội thực tập ở đâu?'];
      }
      return ['Mình còn mấy nhiệm vụ chưa nộp?', 'Bật chia sẻ họ tên và xem kỳ thực tập ở đâu?'];
    case 'school':
      if (screen.includes('students') || screen.includes('setup')) {
        return ['Thiết lập kỳ ở đâu?', 'Mời sinh viên kích hoạt ở đâu?'];
      }
      if (screen.includes('matching') || screen.includes('proposals')) {
        return ['Đối chiếu hồ sơ thế nào?', 'Theo dõi tuyển chọn và phỏng vấn ở đâu?'];
      }
      if (screen.includes('evaluations') || screen.includes('internship')) {
        return ['Theo dõi và đóng hồ sơ thực tập ở đâu?', 'Công bố đánh giá và thiết lập rubric ở đâu?'];
      }
      if (screen.includes('partner')) {
        return ['Quản lý hồ sơ công bố của nhà trường ở đâu?', 'Duyệt xác minh doanh nghiệp ở đâu?'];
      }
      if (screen.includes('permission') || screen.includes('delegation')) {
        return ['Quản lý phân quyền và mời thành viên tổ chức ở đâu?', 'Phân công cán bộ và xác nhận Coordinator thế nào?'];
      }
      return ['Trường mình có mấy hồ sơ chờ duyệt?', 'Duyệt và kích hoạt tiếp nhận thực tập ở đâu?'];
    case 'admin':
      if (screen.includes('governance') || screen.includes('sensitive')) {
        return ['Xử lý quyết định nhạy cảm ở đâu?', 'Xem nhật ký kiểm toán ở đâu?'];
      }
      if (screen.includes('review') || screen.includes('campaign')) {
        return ['Xử lý hồ sơ rà soát mạng lưới ở đâu?', 'Quản lý chiến dịch công bố đối tác ở đâu?'];
      }
      return ['Có bao nhiêu hồ sơ tổ chức đang chờ duyệt?', 'Xử lý quyết định nhạy cảm ở đâu?'];
    default:
      return ['Trang này dùng để làm gì?', 'Tôi nên bắt đầu từ đâu?'];
  }
}

export function PortalAssistant({ currentScreen, audience, subRole,contextAssignmentId }: { currentScreen: string; audience?: string; subRole?: 'HR' | 'MENTOR';contextAssignmentId?:string }) {
  const router = useBrowserRouting();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [input, setInput] = useState('');
  const [turns, setTurns] = useState<Turn[]>([]);
  const [suggestions, setSuggestions] = useState<string[]>(() => defaultSuggestionsFor(audience, subRole, currentScreen));
  const [status, setStatus] = useState('');
  const request = useRef<{controller:AbortController;message:string} | null>(null);
  const appRoute=router?.route,route=appRoute?.kind==='workspace'?appRoute:undefined;
  const selectedRole=({enterprise:'ENTERPRISE',school:'SCHOOL_STAFF',student:'STUDENT',admin:'ADMIN'} as Record<string,string>)[audience||''];
  const statsContextId=audience==='enterprise'&&(location.pathname.startsWith('/workspace/internship/')||subRole==='MENTOR'||!!route?.caseId)?contextAssignmentId:undefined;
  const scope={organizationId:route?.orgId,schoolId:route?.schoolId,termId:route?.termId,caseId:route?.caseId,contextId:statsContextId,role:selectedRole};
  const scopeKey=JSON.stringify([scope,subRole]),liveScope=useRef(scopeKey),previousScope=useRef(scopeKey);
  liveScope.current=scopeKey;
  const log = useRef<HTMLDivElement>(null);
  const launch = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (turns.length === 0) setSuggestions(defaultSuggestionsFor(audience, subRole, currentScreen));
  }, [audience, subRole, currentScreen, turns.length]);

  useEffect(() => {
    if (open) field.current?.focus({ preventScroll: true });
  }, [open]);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [open, turns, busy, status]);
  useEffect(() => () => { request.current?.controller.abort(); request.current = null; }, []);
  useEffect(()=>{
    if(previousScope.current===scopeKey)return;
    const pending=request.current;pending?.controller.abort();request.current=null;previousScope.current=scopeKey;
    setTurns([]);setBusy(false);setInput(old=>old||pending?.message||'');setStatus('Phạm vi đã đổi. Hãy hỏi lại để đọc số liệu đúng phạm vi.');
    setSuggestions(defaultSuggestionsFor(audience,subRole,currentScreen));
  },[scopeKey]);

  function close(restoreFocus = true) {
    setOpen(false);
    if (restoreFocus) launch.current?.focus({ preventScroll: true });
  }

  function reset() {
    request.current?.controller.abort();
    request.current = null;
    setTurns([]);
    setInput('');
    setBusy(false);
    setStatus('');
    setSuggestions(defaultSuggestionsFor(audience, subRole, currentScreen));
    field.current?.focus({ preventScroll: true });
  }

  async function ask(message: string) {
    if (!message || message.length > 800 || request.current) return;
    const pending = {controller:new AbortController(),message};
    const requestedScope=scopeKey;
    request.current = pending;
    const history = turns.slice(-6).map(({ role, content }) => ({ role, content }));
    setTurns(previous => [...previous.slice(-23), { role: 'user', content: message }]);
    setInput('');
    setBusy(true);
    setStatus('Đang tìm câu trả lời…');
    try {
      const payload: Record<string, unknown> = { message, history, currentPath: location.pathname, currentScreen,scope };
      if (subRole) payload.subRole = subRole;
      const answer = await api<Answer>('/assistant/chat', {method:'POST',body:JSON.stringify(payload),signal:pending.controller.signal,
        headers:statsContextId?{'X-Context-Assignment-Id':statsContextId}:{}});
      if (request.current !== pending || liveScope.current!==requestedScope) return;
      if (typeof answer?.reply !== 'string' || !answer.reply.trim()) throw new Error('Empty assistant reply');
      const seenLabel = new Set<string>();
      const actions = Array.isArray(answer.actions)
        ? answer.actions.filter(action => {
            if (!validRoute(action)) return false;
            const key = action.label.trim().toLowerCase();
            if (seenLabel.has(key)) return false;
            seenLabel.add(key);
            return true;
          }).slice(0, 2)
        : [];
      const alternatives = Array.isArray(answer.alternatives) && answer.alternatives.length
        ? answer.alternatives.slice(0, 3)
        : (Array.isArray(answer.suggestions) ? answer.suggestions.slice(0, 2) : []);
      setTurns(previous => [...previous, {
        role: 'assistant',
        mode: answer.mode,
        coverage:answer.coverage,
        content: answer.reply.slice(0, 1800),
        query: message,
        intent: answer.intent,
        confidence: answer.confidence,
        actions,
        alternatives,
      }]);
      setSuggestions(Array.isArray(answer.suggestions) && answer.suggestions.length ? answer.suggestions.slice(0, 2) : defaultSuggestionsFor(audience, subRole, currentScreen));
      setStatus('');
    } catch (error) {
      if (request.current !== pending || liveScope.current!==requestedScope) return;
      setStatus(error instanceof ApiError && error.status === 429
        ? 'Bạn đã gửi nhiều câu hỏi. Vui lòng thử lại sau.'
        : 'Chưa kết nối được trợ lý. Bạn có thể thử lại câu hỏi.');
      setInput(message);
    } finally {
      if (request.current === pending) {
        request.current = null;
        setBusy(false);
      }
    }
  }

  function openRoute(action: Action) {
    if (!validRoute(action)) return;
    const destination = readRoute(action.target);
    if (destination.kind === 'workspace' && router) {
      const current = router.route;
      if (current.kind === 'workspace' && current.screen === destination.screen && (current.screen === 'school' || current.screen === 'demands')) {
        Object.assign(destination, { orgId: current.orgId, schoolId: current.schoolId, termId: current.termId });
      }
      if (router.go(destination)) {
        close(false);
        return;
      }
    }
    window.location.assign(action.target);
  }

  function sendFeedback(turnIndex: number, turn: Turn, helpful: boolean) {
    if (turn.feedback) return;
    setTurns(previous => previous.map((item, idx) => idx === turnIndex ? { ...item, feedback: helpful ? 'helpful' : 'not-helpful' } : item));
    if (turn.query && turn.intent) {
      void send('/assistant/feedback', 'POST', {
        query: turn.query,
        intent: turn.intent,
        confidence: turn.confidence ?? 0,
        helpful,
        currentScreen,
      }).catch(() => undefined);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void ask(input.trim());
  }

  return <aside className="portal-assistant" aria-label="Trợ lý UTBridora" onKeyDown={event => {
    if (event.key === 'Escape' && open) { event.stopPropagation(); close(); }
  }}>
    <section id={id} className="portal-assistant-panel" hidden={!open} aria-labelledby={id + '-title'}>
      <header className="portal-assistant-header">
        <span className="portal-assistant-mark" aria-hidden="true">U</span>
        <div><strong id={id + '-title'}>Trợ lý kết nối</strong><small>UTBridora</small></div>
        <button type="button" className="portal-assistant-close" aria-label="Đóng trợ lý" onClick={() => close()}><Icon name="close" size={18} /></button>
      </header>
      <div className="portal-assistant-toolbar"><button type="button" onClick={reset}>Xóa lịch sử</button></div>
      <div ref={log} className="portal-assistant-log" role="log" aria-label="Cuộc trò chuyện" aria-live="polite">
        {turns.length === 0 && <p className="portal-assistant-intro">Bạn cần tìm chức năng hay hướng dẫn thao tác nào?</p>}
        {turns.map((turn, index) => <div className={'portal-assistant-message is-' + turn.role} key={index}>
          <p style={{ whiteSpace: 'pre-line' }}>{turn.content}</p>
          {turn.role === 'assistant' && turn.mode && <small className="muted">{aiProviderLabel(turn.mode)}</small>}
          {turn.coverage && <small className="muted" role="status">Phạm vi: {turn.coverage.scope}. {turn.coverage.notice}{turn.coverage.evaluatedRecords!=null&&turn.coverage.totalRecords!=null?` Đã đọc ${turn.coverage.evaluatedRecords}/${turn.coverage.totalRecords} bản ghi.`:''}</small>}
          {!!turn.actions?.length && <div className="portal-assistant-jump-list" aria-label="Đi tới màn hình liên quan">
            {turn.actions.map(action => <button key={action.target} type="button" className="portal-assistant-jump-btn" onClick={() => openRoute(action)}>
              <span>Đi tới: {action.label}</span>
              <Icon name="chevron-right" size={14} />
            </button>)}
          </div>}
          {turn.role === 'assistant' && turn.intent && turn.intent !== 'GREETING' && (index === turns.length - 1 || turn.feedback === 'not-helpful') && (
            <div className="portal-assistant-feedback">
              {!turn.feedback ? <>
                <span className="pa-fb-label">Hữu ích?</span>
                <div className="pa-fb-actions">
                  <button type="button" className="pa-fb-btn is-helpful" aria-label="Hữu ích" onClick={() => sendFeedback(index, turn, true)}>
                    <Icon name="check" size={14} /> Có
                  </button>
                  <button type="button" className="pa-fb-btn" aria-label="Chưa đúng ý" onClick={() => sendFeedback(index, turn, false)}>
                    <Icon name="close" size={14} /> Chưa đúng
                  </button>
                </div>
              </> : turn.feedback === 'helpful' ? (
                <span className="pa-fb-thanks"><Icon name="check-circle" size={14} /> Cảm ơn phản hồi!</span>
              ) : (
                <div className="pa-fb-alts">
                  <span className="pa-fb-thanks">Bạn có muốn xem nhanh:</span>
                  {!!turn.alternatives?.length && <div className="portal-assistant-chips">
                    {turn.alternatives.map((q, qi) => (
                      <button key={qi} type="button" disabled={busy} onClick={() => void ask(q)}>{q}</button>
                    ))}
                  </div>}
                </div>
              )}
            </div>
          )}
        </div>)}
        {status && <p role="status" className="portal-assistant-status">{status}</p>}
      </div>
      <div className="portal-assistant-chips portal-assistant-suggestions" aria-label="Câu hỏi gợi ý">
        {suggestions.filter(value => typeof value === 'string' && value.trim() && value.length <= 100).map((question, index) =>
          <button key={index} type="button" disabled={busy} onClick={() => void ask(question)}>{question}</button>)}
      </div>
      <form className="portal-assistant-form" onSubmit={submit} aria-busy={busy}>
        <input ref={field} aria-label="Câu hỏi cho trợ lý" placeholder="Nhập câu hỏi…" maxLength={800} autoComplete="off" value={input} onChange={event => setInput(event.target.value)} />
        <button type="submit" disabled={busy || !input.trim()} aria-label="Gửi câu hỏi"><Icon name="arrow-right" size={18} /></button>
      </form>
    </section>
    <button ref={launch} type="button" className="portal-assistant-launch" aria-expanded={open} aria-controls={id}
      aria-label={open ? 'Thu gọn trợ lý UTBridora' : 'Mở trợ lý UTBridora'} onClick={() => open ? close() : setOpen(true)}>
      <span aria-hidden="true">U</span><Icon name="chat" size={16} />
    </button>
  </aside>;
}

function validRoute(action: Action): boolean {
  return action?.type === 'route' && typeof action.label === 'string' && typeof action.target === 'string'
    && /^\/[a-z0-9-]+(?:\/[a-z0-9-]+)*$/.test(action.target) && readRoute(action.target).kind === 'workspace';
}
