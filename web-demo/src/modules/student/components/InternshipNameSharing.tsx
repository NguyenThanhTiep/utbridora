import { useEffect, useState } from 'react';
import { ApiError } from '../../../api';
import { Icon } from '../../../components';
import { CommandFeedback, useWorkflowCommand } from '../../internship/useWorkflowCommand';
import { workflowRead } from '../../internship/workflow-api';

type NameSharing = { enabled: boolean; version: number; allowedBySchool: boolean };

export function InternshipNameSharing({ placementId, enterpriseName, refresh }: {
  placementId: string; enterpriseName: string; refresh: number;
}) {
  const [status, setStatus] = useState<NameSharing | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const path = '/t3/me/placements/' + encodeURIComponent(placementId) + '/name-sharing';
  const command = useWorkflowCommand(undefined, () => {
    setStatus(null);
    setError('Quyền truy cập đã thay đổi. Hãy tải lại lời mời để kiểm tra.');
  });

  useEffect(() => {
    const controller = new AbortController();
    setStatus(null);
    setError('');
    void workflowRead<NameSharing>(path, undefined, controller.signal).then(value => {
      if (!controller.signal.aborted) setStatus(value);
    }).catch(error => {
      if (!controller.signal.aborted) setError(error instanceof ApiError && error.status === 404
        ? 'Bạn có thể chia sẻ họ tên tại đây khi hồ sơ thực tập đã được bàn giao.'
        : 'Chưa tải được quyền chia sẻ họ tên. Hãy tải lại để thử lại.');
    });
    return () => controller.abort();
  }, [path, attempt, refresh]);

  return <section className="student-consent-form" aria-label="Chia sẻ họ tên trong kỳ thực tập">
    <div className="section-heading">
      <h3><Icon name="shield" size={18} /> Chia sẻ họ tên trong kỳ thực tập</h3>
      {status && <span role="status" className={'student-status ' + (status.enabled && status.allowedBySchool ? 'tone-success' : 'tone-neutral')}>
        {status.enabled ? status.allowedBySchool ? 'Đã chia sẻ · không thời hạn' : 'Tạm ẩn theo chính sách trường' : 'Chưa chia sẻ'}
      </span>}
    </div>
    <p>Cho phép người được phân công tại {enterpriseName} xem họ tên của bạn trong mục Thực tập. Quyền này không hết hạn và bạn có thể thu hồi bất cứ lúc nào.</p>
    {error && <p role="status">{error}</p>}
    {!status && !error && <p role="status">Đang tải quyền chia sẻ họ tên…</p>}
    {status && !status.allowedBySchool && <p>Nhà trường chưa cho phép chia sẻ họ tên trong kỳ này.</p>}
    {status && (status.enabled || status.allowedBySchool) && <button type="button" className={status.enabled ? 'secondary' : undefined}
      disabled={command.busy || command.pending}
      onClick={() => command.run<NameSharing>(path, { enabled: !status.enabled, expectedVersion: status.version }, setStatus)}>
      {status.enabled ? 'Thu hồi chia sẻ họ tên' : 'Cho phép xem họ tên'}
    </button>}
    {(error || command.message && (command.failureStatus === 409 || command.failureStatus === 422)) &&
      <button type="button" className="secondary" onClick={() => { command.setMessage(''); setAttempt(value => value + 1); }}>Tải lại quyền chia sẻ</button>}
    <CommandFeedback command={command} />
  </section>;
}
