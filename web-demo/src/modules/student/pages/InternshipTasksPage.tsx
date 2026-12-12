import {useEffect,useState} from 'react';
import type { Me } from '../../../api';
import {WorkspaceHeader, WorkspaceViews} from '../../workspace-ui/WorkspaceViews';
import { TaskBoard } from '../../internship/pages/TaskBoard';
import { MyInternship } from '../components/MyInternship';
import { GroupChat } from '../../collaboration/GroupChat';
import { readMeetingResume } from '../../collaboration/meetingResume';
import '../styles.css';
import './internship-tasks.css';

// S07 (SRS 14.1) "Nhiệm vụ & sản phẩm": khối F22 của T2 phía trên bảng việc T3 dùng nguyên
// (F23 xem/lọc/lịch, F24 bắt đầu làm, F25 nộp URL v1/v2, lịch sử và nhận xét; đều gọi API T3 thật).
// Báo cáo tuần thuộc S08 nên không mở trong bảng việc này.
// Thông tin kỳ thực tập nằm cùng bảng việc để các tab trao đổi và lịch họp có không gian riêng.
export function InternshipTasksPage({ me }: { me: Me }) {
  const [view, setView] = useState(() => {
    if (readMeetingResume(me.userId)) return 'meetings';
    try {
      if (sessionStorage.getItem('utbridora:open-meetings') === '1') {
        sessionStorage.removeItem('utbridora:open-meetings');
        return 'meetings';
      }
    } catch {}
    return 'tasks';
  });
  useEffect(() => {
    const openMeetings = () => {
      try { sessionStorage.removeItem('utbridora:open-meetings'); } catch {}
      setView('meetings');
    };
    window.addEventListener('utbridora:open-meetings', openMeetings);
    return () => window.removeEventListener('utbridora:open-meetings', openMeetings);
  }, []);
  const communication = view === 'chat' || view === 'meetings';
  return <div className={`student-tasks-page enterprise-workspace ux7-lumen-scope ${communication ? 'is-communication-view' : 'student-page'}`}>
    {communication ? <header className="gd-compact-header student-communication-header">
      <div className="gd-compact-header__title"><h2>Nhóm thực tập</h2></div>
      <a className="gd-back-btn" href="/thuc-tap/bao-cao-danh-gia">Báo cáo tuần và kết quả</a>
    </header> : <WorkspaceHeader eyebrow="Thực tập" title="Công việc của tôi" description="Theo dõi tiến độ, xem hạn nộp và phản hồi của người hướng dẫn.">
      <a href="/thuc-tap/bao-cao-danh-gia">Báo cáo tuần và kết quả</a>
    </WorkspaceHeader>}
    <WorkspaceViews label="Không gian thực tập của sinh viên" value={view} onChange={setView} items={[
      {id:'tasks',label:'Nhiệm vụ và tiến độ',content:<div className="student-task-content">
        <MyInternship userId={me.userId} />
        <TodayInCalendar />
        <TaskBoard student showReports={false} initialView="board"/>
      </div>},
      {id:'chat',label:'Trao đổi nhóm',content:null},{id:'meetings',label:'Lịch họp',content:null}]} shared={{ids:['chat','meetings'],content:<GroupChat embedded visible={view==='chat'} userId={me.userId} viewerName={me.displayName} view={view === 'meetings'?'meetings':'chat'} reportsHref="/thuc-tap/bao-cao-danh-gia"/>}}/>

  </div>;
}

// Lịch của TaskBoard (T3) không đánh dấu ngày hôm nay và không thể sửa DOM của nó, nên khoanh ngày hôm nay bằng một quy tắc CSS
// sinh theo ngày giờ máy: chỉ áp khi ô chọn tháng đang là tháng hiện tại; ô ngày là các <div role="gridcell"> duy nhất trong lưới
// nên div:nth-of-type(n) là ngày n. Màu lấy từ biến trong styles.css.
function TodayInCalendar() {
  const now = new Date(), month = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0');
  const cell = `.student-tasks-page section.panel:has(> label > input[type="month"][value="${month}"]) [role="grid"] > div[role="gridcell"]:nth-of-type(${now.getDate()})`;
  return <style>{`${cell} { background: var(--student-today-bg); }
${cell} > strong { color: #fff; background: var(--brand); box-shadow: 0 4px 10px rgba(9, 123, 105, .3); }`}</style>;
}
