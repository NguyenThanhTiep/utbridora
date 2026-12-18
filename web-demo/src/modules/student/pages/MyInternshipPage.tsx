import type { Me } from '../../../api';
import { EmptyState, Icon, LoadingState } from '../../../components';
import { useMyInternshipCases } from '../my-cases';
import { view, type ViewRoute } from '../../../routing/routes';
import { academicTermScopeLabel } from '../../../ui/academicTerms';
import { formatEntityShort } from '../../internship/displayLabels';
import '../styles.css';

const states: Record<string, string> = {
  WAITING_START: 'Chờ bắt đầu',
  IN_PROGRESS: 'Đang thực tập',
  COMPLETED: 'Hoàn tất',
  CANCELLED: 'Đã hủy',
  TERMINATED: 'Đã kết thúc',
};

const tones: Record<string, string> = {
  WAITING_START: 'amber',
  IN_PROGRESS: 'teal',
  COMPLETED: 'blue',
  CANCELLED: 'rose',
  TERMINATED: 'rose',
};

export function MyInternshipPage({ me, go }: { me: Me; go: (route: ViewRoute) => void }) {
  const { items, error, retry } = useMyInternshipCases(me.userId);
  return (
    <div className="student-page myi-page">
      <section className="panel myi-hero">
        <div className="myi-hero-copy">
          <div className="myi-hero-heading">
            <h2>Thực tập của tôi</h2>
            {items && items.length > 0 && <span className="myi-count-pill">{items.length} hồ sơ</span>}
          </div>
          <p>Theo dõi hồ sơ thực tập của bạn, kể cả khi chưa được giao nhiệm vụ.</p>
        </div>
        <button type="button" className="secondary myi-reload-btn" onClick={retry}>
          <Icon name="refresh" size={15} />
          Tải lại hồ sơ
        </button>
      </section>

      {error ? (
        <section className="panel myi-error">
          <p role="alert">{error}</p>
        </section>
      ) : items === null ? (
        <LoadingState label="Đang tải hồ sơ thực tập…" />
      ) : !items.length ? (
        <EmptyState
          icon="briefcase"
          title="Chưa có hồ sơ thực tập"
          description="Hồ sơ sẽ xuất hiện khi quy trình tiếp nhận tạo hồ sơ thực tập và bạn có quyền truy cập tại trường."
        />
      ) : (
        <div className="myi-list">
          {items.map(item => {
            const tone = tones[item.state] ?? 'neutral';
            const stateLabel = states[item.state] ?? item.state;
            const termLabel = academicTermScopeLabel(item.termCode);
            return (
              <section className={'panel myi-card is-' + tone} key={item.caseId} aria-label={'Hồ sơ ' + item.caseId}>
                <header className="myi-card-head">
                  <div className="myi-card-title">
                    <span className="myi-card-kicker">Doanh nghiệp tiếp nhận</span>
                    <h3>{item.enterpriseName}</h3>
                  </div>
                  <span className={'myi-status-pill is-' + tone}>
                    <span className="myi-status-dot" aria-hidden="true" />
                    {stateLabel}
                  </span>
                </header>

                <dl className="myi-facts">
                  <div className="myi-fact is-school">
                    <dt>Nhà trường</dt>
                    <dd>{item.schoolName}</dd>
                  </div>
                  <div className="myi-fact is-term">
                    <dt>Kỳ thực tập</dt>
                    <dd>{termLabel}</dd>
                  </div>
                  <div className="myi-fact is-code">
                    <dt>Mã hồ sơ</dt>
                    <dd>
                      <span className="myi-code-badge" title={item.caseId}>{formatEntityShort(item.caseId)}</span>
                    </dd>
                  </div>
                </dl>

                <footer className="myi-actions">
                  <button type="button" className="myi-btn-primary" onClick={() => go(view('internship-case', { caseId: item.caseId }))}>
                    Xem hồ sơ thực tập
                  </button>
                  <button type="button" className="secondary myi-btn-secondary" onClick={() => go(view('student-tasks'))}>
                    Nhiệm vụ và sản phẩm
                  </button>
                  <button type="button" className="secondary myi-btn-secondary" onClick={() => go(view('student-reports'))}>
                    Báo cáo và đánh giá
                  </button>
                </footer>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
