import { useEffect, useState } from 'react';
import { Notice } from '../../../components';
import { DateInput } from '../../../ui/DateInput';
import { scopedRead, workflowError } from './api';
import { describePublication, toLocalDateTimeInput } from './publicationState';
import type { Publication } from './types';
import { useWorkflowCommand } from './useWorkflowCommand';

export function PublicationEditor({ org, cooperationId }: { org: string; cooperationId: string }) {
  const [value, setValue] = useState<Publication | null>(null);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [expanded, setExpanded] = useState(true);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const path = `/school/cooperations/${cooperationId}/publication`;

  const apply = (data: Publication, collapseIfConfigured: boolean) => {
    setValue(data);
    setStart(toLocalDateTimeInput(data.publishedAt));
    setEnd(toLocalDateTimeInput(data.closedAt));
    const configured = describePublication(data).configured;
    setExpanded(configured ? !collapseIfConfigured : true);
  };

  const command = useWorkflowCommand<Publication>(
    org,
    data => {
      apply(data, true);
      setNotice('Đã lưu thời gian công bố cơ hội.');
    },
    () => {
      setValue(null);
      setRevision(n => n + 1);
    },
  );

  useEffect(() => {
    const c = new AbortController();
    setError('');
    void scopedRead<Publication>(org, path, c.signal)
      .then(data => {
        if (!c.signal.aborted) apply(data, true);
      })
      .catch(reason => {
        if (!c.signal.aborted) setError(workflowError(reason));
      });
    return () => c.abort();
  }, [org, path, revision]);

  const summary = describePublication(value);
  const showForm = Boolean(value) && (!summary.configured || expanded);

  const toggleEditor = () => {
    if (!value) return;
    if (expanded) {
      setStart(toLocalDateTimeInput(value.publishedAt));
      setEnd(toLocalDateTimeInput(value.closedAt));
      setError('');
    }
    setExpanded(open => !open);
  };

  return (
    <section
      className={`proposal-publication is-${summary.phase}${showForm ? ' is-expanded' : ''}`}
      aria-label="Công bố cơ hội cho sinh viên"
    >
      <div className="proposal-publication-bar">
        <div className="proposal-publication-info">
          <div className="proposal-publication-title-row">
            <h4>Công bố cơ hội cho sinh viên</h4>
            {value && (
              <span className={`proposal-publication-badge is-${summary.phase}`}>
                {summary.badge}
              </span>
            )}
          </div>
          {value && !showForm && <p className="proposal-publication-summary">{summary.summary}</p>}
        </div>
        {value && summary.configured && (
          <button
            type="button"
            className="secondary proposal-publication-toggle"
            aria-expanded={showForm}
            disabled={command.blocked}
            onClick={toggleEditor}
          >
            {showForm ? 'Thu gọn' : 'Chỉnh sửa lịch'}
          </button>
        )}
      </div>

      <Notice message={error || command.message} tone="error" />
      <p className="proposal-publication-notice" role="status">{notice}</p>
      {!value && !error && <p>Đang tải thời gian công bố…</p>}
      {error && (
        <button className="secondary" onClick={() => setRevision(n => n + 1)}>
          Tải lại thời gian công bố
        </button>
      )}

      {showForm && value && (
        <div className="proposal-publication-editor">
          <form
            onSubmit={e => {
              e.preventDefault();
              setNotice('');
              if (!start || !end || Date.parse(start) >= Date.parse(end)) {
                setError('Thời điểm đóng phải sau thời điểm công bố.');
                return;
              }
              setError('');
              void command.submit(path, 'PUT', {
                expectedVersion: value.version,
                publishedAt: new Date(start).toISOString(),
                closedAt: new Date(end).toISOString(),
              });
            }}
          >
            <fieldset disabled={command.blocked}>
              <div className="cooperation-form-grid">
                <label>
                  Thời điểm công bố
                  <DateInput
                    type="datetime-local"
                    required
                    value={start}
                    onChange={e => setStart(e.target.value)}
                  />
                </label>
                <label>
                  Thời điểm đóng
                  <DateInput
                    type="datetime-local"
                    required
                    value={end}
                    onChange={e => setEnd(e.target.value)}
                  />
                </label>
              </div>
              <div className="button-row">
                <button type="submit">Lưu thời gian công bố</button>
              </div>
            </fieldset>
          </form>
        </div>
      )}

      {command.retryable && (
        <div className="button-row">
          <button disabled={command.busy} onClick={() => void command.retry()}>
            Thử lại lần công bố đã gửi
          </button>
        </div>
      )}
    </section>
  );
}
