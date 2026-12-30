import { useId, useState } from 'react';
import { EmptyState, LoadingState, Notice } from '../../components';

export type DataflowPreviewState = 'loading' | 'empty' | 'error' | 'synthetic';

const states: Record<DataflowPreviewState, string> = {
  synthetic: 'Dữ liệu mẫu',
  loading: 'Đang tải',
  empty: 'Chưa có dữ liệu',
  error: 'Lỗi đọc dữ liệu',
};

const syntheticSources = [
  {
    label: 'Nhật ký thực tập (CSV)',
    status: 'Đã tiếp nhận tệp mẫu',
    lastReceivedAt: '2026-12-21T08:00:00Z',
    lastSuccessfulProcessingAt: null,
    lastFeedbackSynchronizationAt: null,
  },
  {
    label: 'Nhiệm vụ thực tập (JSON)',
    status: 'Chưa xác minh',
    lastReceivedAt: null,
    lastSuccessfulProcessingAt: null,
    lastFeedbackSynchronizationAt: null,
  },
];

const stamp = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh',
});

function Timestamp({ value }: { value: string | null }) {
  return value ? <time dateTime={value}>{stamp.format(new Date(value))}</time> : 'Chưa xác minh';
}

export function DataflowPage({ initialState = 'synthetic' }: { initialState?: DataflowPreviewState }) {
  const [state, setState] = useState(initialState);
  const id = useId();

  return (
    <div className="stack dataflow-shell" aria-label="DataFlow">
      <section className="panel dataflow-panel" aria-labelledby={id + '-overview'}>
        <div className="dataflow-panel-head">
          <div>
            <h2 id={id + '-overview'}>Tổng quan tuần</h2>
            <p className="dataflow-muted">Dữ liệu giả lập (SYNTHETIC). Chưa kết nối NiFi hoặc báo cáo thật.</p>
          </div>
          <div className="dataflow-state-picker">
            <label htmlFor={id + '-state'}>Trạng thái mô phỏng</label>
            <select
              id={id + '-state'}
              value={state}
              onChange={event => setState(event.currentTarget.value as DataflowPreviewState)}
            >
              {Object.entries(states).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </div>
        </div>
        {state === 'synthetic' ? (
          <>
            <dl className="dataflow-context">
              <div><dt>Sinh viên</dt><dd>Sinh viên mẫu</dd></div>
              <div><dt>Doanh nghiệp</dt><dd>Đơn vị thực tập mẫu</dd></div>
              <div><dt>Mentor</dt><dd>Mentor mẫu</dd></div>
              <div><dt>Tuần thực tập</dt><dd><time dateTime="2026-12-21">21–27/12/2026</time></dd></div>
            </dl>
            <div className="dataflow-sources">
              {syntheticSources.map(source => (
                <article className="dataflow-source" key={source.label}>
                  <h3>{source.label}</h3>
                  <p>{source.status}</p>
                  <dl>
                    <div><dt>Tiếp nhận gần nhất</dt><dd><Timestamp value={source.lastReceivedAt} /></dd></div>
                    <div><dt>Xử lý thành công gần nhất</dt><dd><Timestamp value={source.lastSuccessfulProcessingAt} /></dd></div>
                    <div><dt>Đồng bộ phản hồi gần nhất</dt><dd><Timestamp value={source.lastFeedbackSynchronizationAt} /></dd></div>
                  </dl>
                </article>
              ))}
            </div>
          </>
        ) : state === 'loading' ? (
          <LoadingState label="Đang tải tổng quan mẫu…" />
        ) : state === 'error' ? (
          <Notice tone="error" message="Không đọc được tổng quan trong kịch bản mô phỏng." />
        ) : (
          <EmptyState title="Chưa có dữ liệu tuần" description="Kịch bản này chưa có nguồn dữ liệu để hiển thị." />
        )}
      </section>

      <section className="panel dataflow-panel" aria-labelledby={id + '-evidence'}>
        <h2 id={id + '-evidence'}>Đối soát minh chứng</h2>
        {state === 'loading' ? <LoadingState label="Đang tải danh sách minh chứng mẫu…" />
          : state === 'error' ? <Notice tone="error" message="Không đọc được minh chứng trong kịch bản mô phỏng." />
          : (
            <div className="dataflow-table-region" role="region" aria-label="Danh sách minh chứng" tabIndex={0}>
              <table>
                <thead><tr><th scope="col">Minh chứng</th><th scope="col">Nguồn</th><th scope="col">Trạng thái</th></tr></thead>
                <tbody>{state === 'synthetic'
                  ? <tr><td>Nhật ký ngày 21/12 (mẫu)</td><td>CSV</td><td>Chờ đối soát</td></tr>
                  : <tr><td colSpan={3}>Chưa có minh chứng cho tuần này.</td></tr>}
                </tbody>
              </table>
            </div>
          )}
      </section>

      <section className="panel dataflow-panel" aria-labelledby={id + '-report'}>
        <h2 id={id + '-report'}>Báo cáo thực tập</h2>
        <dl className="dataflow-context">
          <div><dt>Snapshot</dt><dd>Chưa có bản xác nhận</dd></div>
          <div><dt>Chuyển bản nháp</dt><dd>Chưa khả dụng</dd></div>
          <div><dt>Phản hồi Mentor</dt><dd>Chưa xác minh</dd></div>
        </dl>
      </section>
    </div>
  );
}
