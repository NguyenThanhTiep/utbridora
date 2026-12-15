import {useCallback,useEffect,useState} from 'react';
import type { Me } from '../../../api';
import {WorkspaceHeader, WorkspaceViews} from '../../workspace-ui/WorkspaceViews';
import { TaskBoard } from '../../internship/pages/TaskBoard';
import { MyInternship } from '../components/MyInternship';
import { GroupChat } from '../../collaboration/GroupChat';
import { readMeetingResume } from '../../collaboration/meetingResume';
import '../styles.css';
import './internship-tasks.css';
import {useNoticeFocus} from '../../notifications/useNoticeFocus';

// S07 (SRS 14.1) "Nhiệm vụ & sản phẩm": khối F22 của T2 phía trên bảng việc T3 dùng nguyên
// (F23 xem/lọc/lịch, F24 bắt đầu làm, F25 nộp URL v1/v2, lịch sử và nhận xét; đều gọi API T3 thật).
// Báo cáo tuần thuộc S08 nên không mở trong bảng việc này.
// Thông tin kỳ thực tập nằm cùng bảng việc để các tab trao đổi và lịch họp có không gian riêng.
export function InternshipTasksPage({ me }: { me: Me }) {
  const [taskRevision,setTaskRevision]=useState(0);
  const taskChanged=useCallback(()=>setTaskRevision(n=>n+1),[]);
  const focusedTask=useNoticeFocus('assignment'),focusedMeeting=useNoticeFocus('meeting');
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
  useEffect(()=>{if(focusedTask)setView('tasks');else if(focusedMeeting)setView('meetings');},[focusedTask,focusedMeeting]);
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
        <MyInternship userId={me.userId} refreshKey={taskRevision} compact />
        <TaskBoard student viewerUserId={me.userId} onTaskChange={taskChanged} showReports={false} initialView="board"/>
      </div>},
      {id:'chat',label:'Trao đổi nhóm',content:null},{id:'meetings',label:'Lịch họp',content:null},{id:'notifications',label:'Thông báo',content:null}]} shared={{ids:['chat','meetings','notifications'],content:<GroupChat embedded visible={view==='chat'} userId={me.userId} viewerName={me.displayName} view={view==='notifications'?'notifications':view === 'meetings'?'meetings':'chat'} reportsHref="/thuc-tap/bao-cao-danh-gia"/>}}/>

  </div>;
}
