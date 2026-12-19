import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { ApiError, send } from '../api';
import { Icon } from '../components';
import { useBrowserRouting } from '../routing/BrowserRouting';
import { readRoute } from '../routing/routes';
import './portal-assistant.css';

type Action = { label: string; type: string; target: string };
type Answer = { reply: string; mode: 'local-ml'; intent: string; confidence: number; actions: Action[]; suggestions: string[]; alternatives?: string[] };
type Turn = {
  role: 'user' | 'assistant';
  content: string;
  query?: string;
  intent?: string;
  confidence?: number;
  actions?: Action[];
  alternatives?: string[];
  feedback?: 'helpful' | 'not-helpful';
};
const initialSuggestions = ['Trang này dùng để làm gì?', 'Tôi nên bắt đầu từ đâu?'];

export function PortalAssistant({ currentScreen }: { currentScreen: string }) {
  const router = useBrowserRouting();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [input, setInput] = useState('');
  const [turns, setTurns] = useState<Turn[]>([]);
  const [suggestions, setSuggestions] = useState(initialSuggestions);
  const [status, setStatus] = useState('');
  const request = useRef<object | null>(null);
  const log = useRef<HTMLDivElement>(null);
  const launch = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) field.current?.focus({ preventScroll: true });
  }, [open]);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [open, turns, busy, status]);
  useEffect(() => () => { request.current = null; }, []);

  function close(restoreFocus = true) {
    setOpen(false);
    if (restoreFocus) launch.current?.focus({ preventScroll: true });
  }

  function reset() {
    request.current = null;
    setTurns([]);
    setInput('');
    setBusy(false);
    setStatus('');
    setSuggestions(initialSuggestions);
    field.current?.focus({ preventScroll: true });
  }

  async function ask(message: string) {
    if (!message || message.length > 800 || request.current) return;
    const pending = {};
    request.current = pending;
    const history = turns.slice(-6).map(({ role, content }) => ({ role, content }));
    setTurns(previous => [...previous.slice(-23), { role: 'user', content: message }]);
    setInput('');
    setBusy(true);
    setStatus('Đang tìm câu trả lời…');
    try {
      const answer = await send<Answer>('/assistant/chat', 'POST', { message, history, currentPath: location.pathname, currentScreen });
      if (request.current !== pending) return;
      if (typeof answer?.reply !== 'string' || !answer.reply.trim()) throw new Error('Empty assistant reply');
      const actions = Array.isArray(answer.actions) ? answer.actions.slice(0, 2).filter(validRoute) : [];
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
      }]);
      setSuggestions(Array.isArray(answer.suggestions) && answer.suggestions.length ? answer.suggestions.slice(0, 2) : initialSuggestions);
      setStatus('');
    } catch (error) {
      if (request.current !== pending) return;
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
    if (!validRoute(action) || !router) return;
    const destination = readRoute(action.target);
    if (destination.kind !== 'workspace') return;
    const current = router.route;
    if (current.kind === 'workspace' && current.screen === destination.screen && (current.screen === 'school' || current.screen === 'demands')) {
      Object.assign(destination, { orgId: current.orgId, schoolId: current.schoolId, termId: current.termId });
    }
    if (router.go(destination)) close(false);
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
          <p>{turn.content}</p>
          {!!turn.actions?.length && <div className="portal-assistant-chips">
            {turn.actions.map(action => <button key={action.target} type="button" onClick={() => openRoute(action)}>{action.label}</button>)}
          </div>}
          {turn.role === 'assistant' && turn.intent && turn.intent !== 'GREETING' && (index === turns.length - 1 || turn.feedback === 'not-helpful') && (
            <div className="portal-assistant-feedback">
              {!turn.feedback ? <>
                <span className="pa-fb-label">Hữu ích?</span>
                <button type="button" className="pa-fb-btn" aria-label="Hữu ích" onClick={() => sendFeedback(index, turn, true)}>👍 Có</button>
                <button type="button" className="pa-fb-btn" aria-label="Chưa đúng ý" onClick={() => sendFeedback(index, turn, false)}>👎 Chưa đúng</button>
              </> : turn.feedback === 'helpful' ? (
                <span className="pa-fb-thanks">Cảm ơn phản hồi của bạn!</span>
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
      <p className="portal-assistant-note">Trợ lý UTBridora · Mô hình AI nội bộ</p>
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
