import type {Me} from '../../../api';
import {EmptyState,LoadingState} from '../../../components';
import {useMyInternshipCases} from '../my-cases';
import {view,type ViewRoute} from '../../../routing/routes';

const states:Record<string,string>={WAITING_START:'Chờ bắt đầu',IN_PROGRESS:'Đang thực tập',COMPLETED:'Hoàn tất',CANCELLED:'Đã hủy',TERMINATED:'Đã kết thúc'};
export function MyInternshipPage({me,go}:{me:Me;go:(route:ViewRoute)=>void}) {
  const {items,error,retry}=useMyInternshipCases(me.userId);
  return <div className="student-page">
    <section className="panel"><div className="section-heading"><div><h2>Thực tập của tôi</h2>
      <p>Theo dõi hồ sơ thực tập của bạn, kể cả khi chưa được giao nhiệm vụ.</p></div>
      <button type="button" className="secondary" onClick={retry}>Tải lại hồ sơ</button></div></section>
    {error?<section className="panel"><p role="alert">{error}</p></section>:items===null?<LoadingState label="Đang tải hồ sơ thực tập…" />
      :!items.length?<EmptyState icon="briefcase" title="Chưa có hồ sơ thực tập" description="Hồ sơ sẽ xuất hiện khi quy trình tiếp nhận tạo hồ sơ thực tập và bạn có quyền truy cập tại trường." />
      :items.map(item=><section className="panel" key={item.caseId} aria-label={'Hồ sơ '+item.caseId}>
        <h3>{item.enterpriseName}</h3><dl>
          <dt>Nhà trường</dt><dd>{item.schoolName}</dd><dt>Kỳ thực tập</dt><dd>{item.termCode}</dd>
          <dt>Trạng thái hồ sơ</dt><dd>{states[item.state]??item.state}</dd><dt>Mã hồ sơ</dt><dd style={{overflowWrap:'anywhere'}}>{item.caseId}</dd>
        </dl><div className="button-row">
          <button type="button" className="secondary" onClick={()=>go(view('internship-case',{caseId:item.caseId}))}>Xem hồ sơ thực tập</button>
          <button type="button" className="secondary" onClick={()=>go(view('student-tasks'))}>Nhiệm vụ &amp; sản phẩm</button>
          <button type="button" className="secondary" onClick={()=>go(view('student-reports'))}>Báo cáo &amp; đánh giá</button>
        </div>
      </section>)}
  </div>;
}
