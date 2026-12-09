import { canLeaveDemand } from '../navigation';
import { placementStateLabels } from './placementLabels';
import type { SchoolEvaluation } from './schoolEvaluation';

/** Scoped deep links into the internship workspace dossier sections. */
export function SchoolFollowUpPanels({ evaluations, placementState, caseId }: {
  evaluations: SchoolEvaluation[] | null; placementState?: string; caseId: string;
}) {
  const published = Boolean(evaluations?.some(row => row.state === 'PUBLISHED'));
  const stateLabel = placementState ? (placementStateLabels[placementState] || placementState) : '';
  const link = (label: string, section: string) => (
    <a
      className="button secondary"
      href={'/workspace/cases/' + caseId + '?followup=' + section}
      onClick={e => {
        if (!canLeaveDemand()) e.preventDefault();
      }}
    >
      {label}
    </a>
  );

  return (
    <>
      <section className="t5-detail-card" aria-label="Chính sách hiển thị điểm nhà trường">
        <h5>Chính sách hiển thị điểm nhà trường</h5>
        <p>
          Sinh viên chỉ xem được điểm khi đánh giá đã công bố và được cả nhà trường lẫn doanh nghiệp cho phép hiển thị theo học kỳ.
        </p>
        {link('Mở chính sách và công bố điểm', 'policy')}
      </section>
      <section className="t5-detail-card" aria-label="Đánh giá doanh nghiệp và vấn đề phối hợp">
        <h5>Đánh giá doanh nghiệp và vấn đề phối hợp</h5>
        <p>
          Ghi nhận chất lượng tiếp nhận của doanh nghiệp và các vấn đề phối hợp trong quá trình thực tập (không tính vào điểm của sinh viên).
        </p>
        {link('Mở đánh giá chất lượng và phối hợp', 'quality')}
      </section>
      <section className="t5-detail-card" aria-label="Đóng hồ sơ và lịch sử nghiệp vụ">
        <h5>Đóng hồ sơ / chấm dứt thực tập sớm</h5>
        {stateLabel && <p>Trạng thái tiếp nhận: <strong>{stateLabel}</strong>.</p>}
        <p>
          {published ? 'Đã có kết quả đánh giá công bố.' : 'Chưa có đánh giá công bố.'}{' '}
          Hệ thống sẽ đối soát ngày kết thúc, nhiệm vụ, báo cáo và đánh giá trước khi chốt kết thúc thực tập.
        </p>
        {link('Mở tổng kết và đóng hồ sơ', 'close')}
        <p className="field-hint">
          Sau khi chốt tổng kết thực tập, trạng thái tiếp nhận sẽ tự động đồng bộ lại. Lịch sử quyết định hợp tác xem tại mục Duyệt hợp tác.
        </p>
      </section>
    </>
  );
}
