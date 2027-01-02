import { useEffect, useRef, useState } from 'react';
import { ApiError } from '../../api';
import { accessLost, executeAttempt, newAttempt, uncertainOutcome, workflowError, type WorkflowAttempt } from './workflow-api';
import { newIdempotencyKey } from '../student/api';

type Pending = { attempt: WorkflowAttempt; contextId: string | undefined; success: (value: unknown) => void };
export function useWorkflowCommand(contextId: string | undefined, denied: () => void, lost = accessLost) {
  const lifecycle = useRef<AbortController | null>(null), active = useRef(false), saved = useRef<Pending | null>(null);
  const currentContext = useRef(contextId); currentContext.current = contextId;
  const [busy, setBusy] = useState(false), [pending, setPending] = useState(false), [message, setMessage] = useState('');
  useEffect(() => { const c = new AbortController(); lifecycle.current = c; return () => { c.abort(); saved.current = null; }; }, []);
  const [failureStatus, setFailureStatus] = useState<number>();
  const execute = async (item: Pending) => {
    const signal = lifecycle.current?.signal; if (!signal || signal.aborted || active.current) return;
    if(item.contextId!==currentContext.current){setPending(true);setMessage('Phạm vi đã đổi. Quay lại đúng phạm vi của thao tác đang chờ để đối chiếu kết quả.');return;}
    active.current = true; setBusy(true); setMessage(''); setFailureStatus(undefined);
    try {
      const value = await executeAttempt(item.attempt, item.contextId, signal);
      if (signal.aborted) return;
      if(item.contextId!==currentContext.current){setPending(true);setMessage('Kết quả thuộc phạm vi trước. Quay lại đúng phạm vi để đối chiếu biên nhận.');return;}
      saved.current = null; setPending(false); item.success(value);
    } catch (error) {
      if (signal.aborted) return;
      setFailureStatus(error instanceof ApiError ? error.status : undefined);
      if (lost(error)) { saved.current = null; denied(); return; }
      saved.current = uncertainOutcome(error) ? item : null;
      setPending(saved.current !== null); setMessage(workflowError(error));
    } finally { active.current = false; if (!signal.aborted) setBusy(false); }
  };
  return { busy, pending, message, setMessage, failureStatus,
    run: <T,>(path: string, payload: unknown, success: (value: T) => void, method = 'POST') => {
      if (saved.current || active.current) return;
      const item = { attempt: newAttempt(path, method, payload), contextId, success: success as (value: unknown) => void };
      // Ref prevents two clicks before React has rendered the disabled button.
      saved.current = item; void execute(item);
    },
    upload: <T,>(resourceId: string, file: File, success: (value: T) => void,
      binding = { resourceType: 'WEEKLY_REPORT', purpose: 'WEEKLY_REPORT' }) => {
      if (saved.current || active.current) return;
      const body = new FormData(); body.set('file', file); body.set('resourceType', binding.resourceType);
      body.set('resourceId', resourceId); body.set('purpose', binding.purpose);
      const item: Pending = { attempt: { path: '/files', method: 'POST', body, key: newIdempotencyKey() }, contextId, success: success as (value: unknown) => void };
      saved.current = item; void execute(item);
    },
    multipart: <T,>(path: string, body: FormData, success: (value: T) => void) => {
      if (saved.current || active.current) return;
      const item: Pending = { attempt: { path, method: 'POST', body, key: newIdempotencyKey() }, contextId, success: success as (value: unknown) => void };
      saved.current = item; void execute(item);
    },
    retry: () => { if (saved.current) void execute(saved.current); }
  };
}
export function CommandFeedback({ command }: { command: ReturnType<typeof useWorkflowCommand> }) {
  return <>{command.message && <p role="alert">{command.message}</p>}
    {command.busy && <p role="status">Đang xử lý…</p>}
    {command.pending && <div><p>Thao tác chưa có kết quả chắc chắn. Thử lại sẽ đối chiếu biên nhận máy chủ bằng đúng nội dung, phạm vi và mã yêu cầu trước đó.</p>
      <button type="button" disabled={command.busy} onClick={command.retry}>Thử lại thao tác vừa gửi</button></div>}</>;
}
