import { lazy, Suspense, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { api, ApiError, send } from '../api';
import { Icon } from '../components';
import type { DemandPreview } from '../modules/cooperation/demand/DemandEditor';
import { useBrowserRouting } from '../routing/BrowserRouting';
import { readRoute } from '../routing/routes';
import './portal-assistant.css';

const DemandEditor = lazy(async () => {
  const module = await import('../modules/cooperation/demand/DemandEditor');
  return { default: module.DemandEditor };
});

const fixtureErrors: Record<string, string> = {
  ASSISTANT_FIXTURE_BUSY: 'Trợ lý thử nghiệm đang bận. Vui lòng thử lại.',
  ASSISTANT_FIXTURE_FORBIDDEN: 'Yêu cầu nằm ngoài phạm vi thử nghiệm được phép.',
  ASSISTANT_FIXTURE_INVALID: 'Trợ lý thử nghiệm trả kết quả không hợp lệ.',
  ASSISTANT_FIXTURE_CONTEXT_CHANGED: 'Ngữ cảnh trò chuyện đã đổi. Hãy gửi lại câu hỏi.',
  ASSISTANT_SCOPE_REVOKED: 'Bạn không có quyền dùng trợ lý trong tổ chức đã chọn.',
  ASSISTANT_FIXTURE_UNAVAILABLE: 'Chưa kết nối được trợ lý thử nghiệm. Bạn có thể thử lại.',
};

type Fixture = {
  modelVersion: string;
  draft: DemandPreview | null;
  source: { documentId: string; version: string; page: number } | null;
};

type Action = { label: string; type: string; target: string };
type V02Source = { documentId: string; version: string } & ({ page: number; section?: never } | { page?: never; section: string });
type V02Preview = {
  contractVersion: '0.2'; modelMode: 'MOCK'; status: 'ok' | 'insufficient_context'; sources: V02Source[]; resetContext: true;
};
type Answer = { mode?: string; fixture?: Fixture; v02?: unknown; reply: string; intent: string; confidence: number; actions: Action[]; suggestions: string[]; alternatives?: string[] };
type Turn = {
  role: 'user' | 'assistant';
  content: string;
  query?: string;
  intent?: string;
  confidence?: number;
  actions?: Action[];
  alternatives?: string[];
  feedback?: 'helpful' | 'not-helpful';
  fixture?: Fixture;
  v02?: V02Preview;
  mode?: string;
};

class InvalidV02MetadataError extends Error {}

function nonBlankText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function exactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).length === keys.length && keys.every(key => Object.prototype.hasOwnProperty.call(value, key));
}

function isV02Source(value: unknown): value is V02Source {
  if (!isRecord(value) || !nonBlankText(value.documentId) || !nonBlankText(value.version)) return false;
  return (exactKeys(value, ['documentId', 'version', 'page']) && typeof value.page === 'number'
    && Number.isSafeInteger(value.page) && value.page >= 1)
    || (exactKeys(value, ['documentId', 'version', 'section']) && nonBlankText(value.section));
}

function isV02Preview(value: unknown): value is V02Preview {
  if (!isRecord(value) || !exactKeys(value, ['contractVersion', 'modelMode', 'status', 'sources', 'resetContext'])
    || value.contractVersion !== '0.2' || value.modelMode !== 'MOCK' || value.resetContext !== true
    || !Array.isArray(value.sources) || value.sources.length > 3 || !value.sources.every(isV02Source)) return false;
  if (value.status === 'insufficient_context') return value.sources.length === 0;
  if (value.status !== 'ok' || value.sources.length < 1) return false;
  const keys = value.sources.map(source => JSON.stringify([source.documentId, source.version, source.page ?? null, source.section ?? null]));
  return new Set(keys).size === keys.length;
}

function v02StatusText(status: V02Preview['status']): string {
  return status === 'ok' ? 'Đã tìm thấy nguồn phù hợp trong thử nghiệm. Chưa sinh câu trả lời bằng mô hình thật.'
    : 'Không đủ dữ kiện đã được kiểm chứng để trả lời câu hỏi.';
}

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

export function PortalAssistant({ currentScreen, audience, subRole, organizationId }: {
  currentScreen: string; audience?: string; subRole?: 'HR' | 'MENTOR'; organizationId?: string;
}) {
  const router = useBrowserRouting();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [input, setInput] = useState('');
  const [turns, setTurns] = useState<Turn[]>([]);
  const [suggestions, setSuggestions] = useState<string[]>(() => defaultSuggestionsFor(audience, subRole, currentScreen));
  const [status, setStatus] = useState('');
  const [preview, setPreview] = useState<DemandPreview | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (!preview || !element) return;
    element.showModal();
    return () => element.close();
  }, [preview]);
  const request = useRef<AbortController | null>(null);
  const conversation = useRef<string | undefined>(undefined);
  // Opt-in is server-owned. Latch v0.2 for this authenticated Portal mount.
  // Clearing history or errors must never silently downgrade to the legacy renderer.
  // App remounts the panel on authenticated account/scope changes; a fresh mount discovers mode anew.
  const v02Active = useRef(false);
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
    const element = log.current;
    if (!element) return;
    const answer = turns[turns.length - 1]?.v02 && element.querySelector<HTMLElement>('.portal-assistant-message.is-v02');
    if (answer) {
      // Start at the MOCK label and safe status; mobile users can scroll down through every locator.
      element.scrollTop = Math.max(0, element.scrollTop + answer.getBoundingClientRect().top - element.getBoundingClientRect().top - 12);
    } else {
      element.scrollTop = element.scrollHeight;
    }
  }, [open, turns, busy, status]);
  useEffect(() => () => { request.current?.abort(); request.current = null; }, []);

  function close(restoreFocus = true) {
    setOpen(false);
    if (restoreFocus) launch.current?.focus({ preventScroll: true });
  }

  function reset() {
    request.current?.abort();
    request.current = null;
    conversation.current = undefined;
    setPreview(null);
    setTurns([]);
    setInput('');
    setBusy(false);
    setStatus('');
    setSuggestions(defaultSuggestionsFor(audience, subRole, currentScreen));
    field.current?.focus({ preventScroll: true });
  }

  async function ask(message: string) {
    if (!message || message.length > 800 || request.current) return;
    const pending = new AbortController();
    request.current = pending;
    const history = v02Active.current ? [] : turns.slice(-6).map(({ role, content }) => ({ role, content }));
    const currentTurn: Turn = { role: 'user', content: message };
    if (v02Active.current) {
      // Previous sources may no longer be authorized while the next request is pending.
      setTurns([currentTurn]);
      setPreview(null);
    } else {
      setTurns(previous => [...previous.slice(-23), currentTurn]);
    }
    setInput('');
    setBusy(true);
    setStatus('Đang tìm câu trả lời…');
    try {
      const payload: Record<string, unknown> = { message, history, currentPath: location.pathname, currentScreen };
      if (subRole) payload.subRole = subRole;
      conversation.current ??= globalThis.crypto?.randomUUID?.();
      const headers = new Headers();
      if (conversation.current) headers.set('X-Assistant-Conversation', conversation.current);
      if (organizationId) headers.set('X-Organization-Id', organizationId);
      const answer = await api<Answer>('/assistant/chat', {
        method: 'POST', body: JSON.stringify(payload), headers, signal: pending.signal,
      });
      if (request.current !== pending) return;
      if (v02Active.current || (answer?.v02 !== undefined && answer.v02 !== null)) {
        v02Active.current = true;
        if (answer?.mode !== 'mock' || answer.intent !== 'document_qa' || answer.fixture != null
          || !nonBlankText(answer.reply) || !isV02Preview(answer.v02)) {
          throw new InvalidV02MetadataError('Trợ lý thử nghiệm v0.2 trả metadata không hợp lệ. Vui lòng thử lại.');
        }
        // Only display validated locator metadata and a safe local status.
        // Raw reply, evidence/chunks, actions and old assistant history are never rendered or reused.
        setPreview(null);
        setTurns([currentTurn, { role: 'assistant', content: v02StatusText(answer.v02.status), mode: 'mock', v02: answer.v02 }]);
        setSuggestions(defaultSuggestionsFor(audience, subRole, currentScreen));
        setStatus('');
        return;
      }
      if (typeof answer?.reply !== 'string' || !answer.reply.trim()) throw new Error('Empty assistant reply');
      // Only a fresh/unlatched mount may use the existing legacy path.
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
        content: answer.reply.slice(0, 1800),
        query: message,
        intent: answer.intent,
        confidence: answer.confidence,
        actions,
        alternatives,
        mode: answer.mode,
        fixture: (answer.mode === 'mock' || answer.mode === 'rule') && answer.fixture?.modelVersion === 'mock-v0.1'
          ? answer.fixture : undefined,
      }]);
      setSuggestions(Array.isArray(answer.suggestions) && answer.suggestions.length ? answer.suggestions.slice(0, 2) : defaultSuggestionsFor(audience, subRole, currentScreen));
      setStatus('');
    } catch (error) {
      if (request.current !== pending) return;
      if (v02Active.current) {
        setTurns([]);
        setPreview(null);
      }
      if (error instanceof ApiError && error.errorCode === 'ASSISTANT_SCOPE_REVOKED') {
        conversation.current = undefined;
        setTurns([]);
        setPreview(null);
      }
      if (error instanceof InvalidV02MetadataError) {
        setStatus(error.message);
      } else if (error instanceof ApiError && (error.errorCode === 'ASSISTANT_FIXTURE_TIMEOUT' || (v02Active.current && error.status === 504))) {
        setStatus('Trợ lý thử nghiệm v0.2 quá thời gian chờ. Câu hỏi đã được giữ. Bấm Gửi để thử lại.');
      } else if (v02Active.current && error instanceof ApiError && error.status === 503) {
        setStatus('Trợ lý thử nghiệm v0.2 chưa sẵn sàng. Câu hỏi đã được giữ. Bấm Gửi để thử lại khi sẵn sàng.');
      } else {
        const fixtureError = error instanceof ApiError && error.errorCode && fixtureErrors[error.errorCode];
        setStatus(fixtureError || (error instanceof ApiError && error.status === 429
          ? 'Bạn đã gửi nhiều câu hỏi. Vui lòng thử lại sau.'
          : 'Chưa kết nối được trợ lý. Bạn có thể thử lại câu hỏi.'));
      }
      setInput(current => current || message);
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
    if (event.key === 'Escape' && open && !preview) { event.stopPropagation(); close(); }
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
        {turns.map((turn, index) => <div className={'portal-assistant-message is-' + turn.role + (turn.v02 ? ' is-v02' : '')} key={index}>
          {turn.v02 && <small className="portal-assistant-v02-label">MODEL MOCK · v0.2 (thử nghiệm)</small>}
          <p style={{ whiteSpace: 'pre-line' }}>{turn.content}</p>
          {!!turn.v02?.sources.length && <ul className="portal-assistant-v02-sources" aria-label="Nguồn tài liệu thử nghiệm">
            {turn.v02.sources.map(source => <li key={JSON.stringify([source.documentId, source.version, source.page, source.section])}>
              Nguồn: {source.documentId} · {source.version} · {source.page !== undefined ? `trang ${source.page}` : `section ${source.section}`}
            </li>)}
          </ul>}
          {turn.fixture && <small>{turn.mode === 'rule' ? 'Quy tắc · dữ liệu mẫu' : 'Mẫu thử'} · {turn.fixture.modelVersion}</small>}
          {turn.fixture?.source && <p>Nguồn mẫu: {turn.fixture.source.documentId} · {turn.fixture.source.version} · trang {turn.fixture.source.page}</p>}
          {turn.fixture?.draft && <div className="portal-assistant-jump-list">
            <p>Gợi ý: {turn.fixture.draft.quantity} thực tập sinh · {turn.fixture.draft.skillCandidates.join(', ')}</p>
            <button type="button" className="portal-assistant-jump-btn" onClick={() => setPreview(turn.fixture?.draft ?? null)}>
              Xem trước bản nháp
            </button>
          </div>}
          {!!turn.actions?.length && <div className="portal-assistant-jump-list" aria-label="Đi tới màn hình liên quan">
            {turn.actions.map(action => <button key={action.target} type="button" className="portal-assistant-jump-btn" onClick={() => openRoute(action)}>
              <span>Đi tới: {action.label}</span>
              <Icon name="chevron-right" size={14} />
            </button>)}
          </div>}
          {turn.role === 'assistant' && !turn.fixture && !turn.v02 && turn.intent && turn.intent !== 'GREETING' && (index === turns.length - 1 || turn.feedback === 'not-helpful') && (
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
    {preview && <dialog ref={dialog} className="portal-assistant-preview" aria-label="Bản xem trước nhu cầu"
      onCancel={event => { event.preventDefault(); setPreview(null); }}>
      <Suspense fallback={<p role="status">Đang mở bản xem trước…</p>}>
        <DemandEditor preview={preview} onClose={() => setPreview(null)} />
      </Suspense>
    </dialog>}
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
