import {useEffect, useReducer, useRef} from 'react';
import {AiPreviewSession} from './AiPreviewSession';
import {accessLost, workflowError} from './workflow-api';
import {aiSourceLabel} from './aiFallback';

export function useAiPreview<T>(scope: unknown[], denied: () => void) {
  const [, redraw] = useReducer(n => n + 1, 0);
  const ref = useRef<AiPreviewSession<T> | null>(null);
  if (!ref.current) ref.current = new AiPreviewSession<T>();
  const session = ref.current, key = JSON.stringify(scope);
  session.syncScope(key);
  useEffect(() => () => session.cancel(), [session, key]);
  return {
    session, refresh: redraw,
    cancel() {session.cancel(); redraw();},
    async generate(baseline: Record<string, string>, load: (signal: AbortSignal) => Promise<T>, fields: (result: T) => Record<string, string>) {
      if (session.busy) return;
      const ticket = session.begin(baseline); redraw();
      try {const result = await load(ticket.signal); if (session.finish(ticket, result, fields(result))) redraw();}
      catch (error) {if (session.fail(ticket, workflowError(error))) {if (accessLost(error)) {session.cancel(); denied();} redraw();}}
    },
  };
}

export type AiReviewPreview = {mode: string; comment: string; privacySummary?: string; sourceRef?: string; sourceVersion?: number};
export function AiDraftPreview<T extends {mode: string}>({draft, values, labels, apply, regenerate, note}: {
  draft: ReturnType<typeof useAiPreview<T>>; values: Record<string, string>; labels: Record<string, string>;
  apply: (field: string, value: string) => void; regenerate: () => void; note?: string;
}) {
  const s = draft.session;
  return <>
    {s.error && <p role="alert">{s.error}</p>}
    {s.preview && <section className="stack" aria-label="Bản xem trước gợi ý">
      <p className="muted">{aiSourceLabel(s.preview.result.mode)} {note} Nội dung chỉ được đưa vào biểu mẫu khi bạn áp dụng từng trường.</p>
      {Object.entries(s.preview.fields).map(([field, value]) => <div key={field}>
        <label>Gợi ý · {labels[field]}<textarea value={value} onChange={e => {s.edit(field, e.target.value); draft.refresh();}} /></label>
        <button type="button" className="secondary" disabled={!s.canApply(field, values[field])} onClick={() => {
          const text = s.apply(field, values[field]); if (text !== undefined) {apply(field, text); draft.refresh();}
        }}>Áp dụng {labels[field].toLocaleLowerCase('vi')}</button>
        {!s.canApply(field, values[field]) && <small className="muted">Đã áp dụng hoặc nội dung đang soạn đã đổi. Tạo lại gợi ý để tiếp tục.</small>}
      </div>)}
      <div className="actions"><button type="button" className="secondary" onClick={draft.cancel}>Hủy gợi ý</button><button type="button" className="secondary" onClick={regenerate}>Tạo lại gợi ý</button></div>
    </section>}
  </>;
}
