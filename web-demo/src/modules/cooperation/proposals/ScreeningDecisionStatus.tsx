import type { ScreeningDecisionSummary } from './types';
const SCREENING_DECISION_LABELS: Record<string, string> = {
  NOT_REQUIRED: 'Không yêu cầu tuyển chọn',
  PASSED: 'Đạt đủ các vòng tuyển chọn',
  FAILED: 'Chưa đạt tuyển chọn',
  PENDING: 'Chưa hoàn tất tuyển chọn',
  REVIEWING: 'Đang xem xét lại kết quả',
  INVALID: 'Cần kiểm tra lại nguồn tuyển chọn',
  UNAVAILABLE: 'Chưa kiểm tra được tuyển chọn',
  RESTRICTED: 'Chưa có quyền xem kết quả tuyển chọn',
};
export function screeningDecisionText(summary: ScreeningDecisionSummary | null | undefined): string {
  if (!summary || typeof summary.status !== 'string' || !Object.hasOwn(SCREENING_DECISION_LABELS, summary.status)) {
    return 'Chưa kiểm tra được tuyển chọn';
  }
  return SCREENING_DECISION_LABELS[summary.status];
}
export function screeningBlocksAcceptance(summary: ScreeningDecisionSummary | null | undefined) {
  return !summary || !summary.satisfied || !['PASSED', 'NOT_REQUIRED'].includes(summary.status);
}
export function ScreeningDecisionStatus({ summary, detailed = false }: { summary: ScreeningDecisionSummary | null | undefined; detailed?: boolean }) {
  const tone = summary?.status === 'PASSED' ? 'passed' : summary?.status === 'FAILED' ? 'failed' : 'pending';
  return <section className={'candidate-screening-status is-' + tone + (detailed ? ' is-detailed' : '')} aria-label="Kết quả tuyển chọn của ứng viên">
    <div className="candidate-screening-status-title"><span aria-hidden="true" className="candidate-screening-dot" /><strong>{screeningDecisionText(summary)}</strong>
      {summary?.required && summary.requiredRounds > 0 && <span>{summary.passedRounds}/{summary.requiredRounds} vòng Đạt</span>}</div>
    {detailed && <>
      {summary && summary.rounds.length > 0 && <ol className="candidate-screening-rounds">{summary.rounds.map(round => <li key={round.roundNo}>
        <span>Vòng {round.roundNo} · {round.method === 'INTERVIEW' ? 'Phỏng vấn' : 'Bài test'}</span>
        <strong>{round.state === 'RESULT_CORRECTION_PENDING' ? 'Đang xem xét lại' : round.state === 'RESULT_PUBLISHED' ? round.outcome === 'PASS' ? 'Đạt · Đã công bố' : round.outcome === 'FAIL' ? 'Chưa đạt · Đã công bố' : 'Chưa xác nhận kết quả' : round.state === 'NOT_INVITED' ? 'Chưa mời' : ['CANCELLED','EXPIRED','WITHDRAWN','DECLINED'].includes(round.state) ? 'Không còn hiệu lực' : 'Chưa công bố kết quả'}</strong>
      </li>)}</ol>}
      <p>{summary?.status === 'PASSED' ? 'Đã đáp ứng điều kiện tuyển chọn. Doanh nghiệp vẫn cần quyết định tiếp nhận; hệ thống sẽ kiểm lại nguồn, giữ chỗ và quyền hiện hành.'
        : summary?.status === 'NOT_REQUIRED' ? 'Hồ sơ này không có yêu cầu tuyển chọn đã gắn. Các điều kiện tiếp nhận khác vẫn được kiểm tra.'
        : summary?.status === 'FAILED' ? 'Chưa thể tiếp nhận. Doanh nghiệp có thể từ chối hoặc người phụ trách xử lý theo quy trình tuyển chọn; kết quả Chưa đạt không tự từ chối ứng viên.'
        : summary?.status === 'INVALID' ? 'Nguồn hoặc minh chứng tuyển chọn không còn đủ điều kiện. Kiểm lại hồ sơ ở Tuyển chọn; không thay consent chỉ để thử hiển thị tên.'
        : summary?.status === 'RESTRICTED' ? 'Người có quyền quyết định tiếp nhận hoặc phân công tuyển chọn hiện hành kiểm tra kết quả. Không cấp thêm quyền chỉ để bỏ điều kiện.'
        : 'Chưa thể tiếp nhận khi chưa kiểm tra đủ các vòng bắt buộc. Tải lại ứng viên sau khi người phụ trách công bố kết quả.'}</p>
    </>}
  </section>;
}
