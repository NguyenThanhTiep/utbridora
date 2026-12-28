import type {Page} from '@playwright/test';
export const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const paged=(content:unknown[])=>({content,page:0,size:100,totalElements:content.length,totalPages:content.length?1:0});
export async function prepareG4c(page:Page,options:{mode?:string;empty?:boolean;held?:boolean;denial?:boolean;stale?:boolean;mentor?:boolean;report?:boolean;assignedNow?:boolean;history?:boolean}={}){
  const writes:string[]=[];let llm=0,resolve=()=>{};let held=options.held?new Promise<void>(r=>resolve=r):Promise.resolve();let mode=options.mode||'gemini',denied=!!options.denial,changed=!!options.stale,assignedAt:string|null=null;
  let report:any=options.report?{reportId:id(8),caseId:id(3),weekStart:'2026-12-21',revisionNo:1,version:1,state:'DRAFT',completedWork:'Bản nháp thủ công ban đầu',difficulties:'Ghi chú riêng',nextPlan:'Kế hoạch tự nhập',evidenceFileIds:[],dueAt:'2026-12-29T16:59:59Z',lateFlag:false}:null;
  const tasks=[['NEW','API quản lý sản phẩm'],['REVISION_REQUIRED','Bổ sung kiểm thử API'],['IN_PROGRESS','Tổng hợp kết quả tuần'],['SUBMITTED','Bài đang chờ nhận xét'],['COMPLETED','Công việc đã hoàn thành']].map(([state,title],i)=>({taskId:id(i*10+1),groupId:id(7),title,description:'Đọc yêu cầu, thêm sửa xóa, tìm kiếm và kiểm thử API sản phẩm.',dueAt:i===0?'2026-12-20T10:00:00Z':'2026-12-26T10:00:00Z',priority:'NORMAL',lateAllowed:true,version:1,assignments:[{assignmentId:id(i*10+2),caseId:id(3),studentUserId:id(4),state,version:2,currentSubmissionId:state==='SUBMITTED'?id(5):null}]}));
  if(options.history){tasks[0].assignments[0].state='REVISION_REQUIRED';tasks[0].assignments[0].version=4;tasks[0].assignments[0].currentSubmissionId=id(5);}
  function actions(){return tasks.filter(t=>t.assignments[0].state!=='COMPLETED'&&(!options.mentor||t.assignments[0].state==='SUBMITTED')).map((t,i)=>({key:'assignment:'+t.assignments[0].assignmentId,title:t.title,reason:options.mentor?'Có bản nộp hiện hành đang chờ Mentor nhận xét':i===0?'Đã quá hạn; bạn chưa bắt đầu nhiệm vụ được giao':i===1?'Xem nhận xét và bắt đầu chỉnh sửa trước khi nộp lại':i===3?'Đang chờ Mentor nhận xét; không cần nộp lại':'Tiếp tục công việc và chuẩn bị minh chứng',handler:options.mentor?'Mentor phụ trách':'Sinh viên',missing:i===3&&!options.mentor?'Chờ Mentor nhận xét':'',state:t.assignments[0].state,dueAt:t.dueAt,assignedAt:i===0?assignedAt:null,kind:options.mentor?'SUBMISSION':'TASK',taskId:t.taskId,assignmentId:t.assignments[0].assignmentId,submissionId:options.mentor?id(5):null,reportId:null,weekStart:null,enabled:i!==3||!!options.mentor,rank:i,version:2}));}
  await page.route('**/*',async route=>{
    const request=route.request(),u=new URL(request.url());if(!['127.0.0.1','localhost'].includes(u.hostname))throw Error('External host prohibited in G4C fixture');if(!u.pathname.startsWith('/api/v1/'))return route.continue();let body:any;const path=u.pathname.replace('/api/v1','');
    const reply=(data:any,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});
    if(path==='/auth/csrf')return reply({headerName:'X-CSRF-TOKEN',token:'synthetic-csrf'});
    if(path==='/notification-center/status')return reply({enabled:true,automaticEmail:false,digestMinutes:15});
    if(path==='/notification-center/count')return reply({unreadCount:1});
    if(path==='/notification-center/scopes')return reply({organizations:[],terms:[]});
    if(path==='/notification-center')return reply({content:[{id:id(60),category:'reports',title:'Bạn có báo cáo tuần cần hoàn thiện',message:'Hãy kiểm tra nội dung và nộp trước hạn 29/12/2026 23:59. Tuần bắt đầu 21/12/2026.',createdAt:'2026-12-25T03:00:00Z',readAt:null,version:0,available:true,emailState:'IN_APP_ONLY',schoolOrgId:null,enterpriseOrgId:null,termId:null}],nextCursor:null,unreadCount:1});
    if(path.endsWith('/checklist-draft')){llm++;await held;if(denied)return reply({errorCode:'ACCESS_DENIED',message:'Denied'},403);const other=path.includes(id(13));return reply({caseId:other?id(13):id(3),taskId:path.includes(id(11))?id(11):id(1),taskVersion:1,assignmentVersion:2,mode,steps:['Đọc yêu cầu API sản phẩm','Thực hiện thêm sửa xóa','Kiểm thử dữ liệu đầu vào','Chuẩn bị minh chứng','Rà soát trước khi nộp'],notice:'Chỉ trong phiên. Không tự nộp hoặc hoàn thành nhiệm vụ.'});}
    if(path.includes('/next-actions/resolve')){await held;if(denied)return reply({errorCode:'ACCESS_DENIED'},403);if(changed)return reply({errorCode:'VERSION_CONFLICT'},409);return reply(actions().find(a=>a.key===u.searchParams.get('key')));}
    if(path.endsWith('/next-actions')){if(denied)return reply({errorCode:'ACCESS_DENIED'},403);const c=path.includes(id(13))?id(13):id(3);return reply({caseId:c,source:'java',version:'synthetic-v1',actions:options.empty||c!==id(3)?[]:actions(),coverage:'Dữ liệu mô phỏng: đã kiểm tra đủ 21 nhiệm vụ trong hai trang, đúng hồ sơ.'});}
    if(path.endsWith('/ai-weekly-draft')){await held;const week=u.searchParams.get('weekStart')||'2026-12-21';return reply({caseId:id(3),suggestedWeekStart:week,taskCount:options.empty?0:3,eventCount:options.empty?0:7,dataComplete:!options.empty,mode:'local-db',completedWork:options.empty?'':'- Được giao nhiệm vụ API\n- Đã nộp bản 1\n- Mentor đã chấp nhận bản 2',difficulties:options.empty?'':'- Mentor yêu cầu bổ sung kiểm thử',nextPlan:options.empty?'':'- Rà soát kết quả và chuẩn bị tuần sau',notice:options.empty?'Bạn chưa có hoạt động được ghi nhận trong tuần này. Thiếu lịch sử.':'Chưa ghi nhận tệp minh chứng đã kiểm tra an toàn. Hệ thống chưa đọc nội dung tệp/liên kết.'});}
    if(request.method()!=='GET'){writes.push(request.method()+' '+path);const input=request.postDataJSON();if(path==='/t3/reports'){report={...input,reportId:id(8),revisionNo:1,version:1,state:'DRAFT',evidenceFileIds:[],dueAt:'2026-12-29T16:59:59Z',lateFlag:false};return reply(report,201);}return reply({});}
    if(path==='/t3/me/cases')body=paged([{caseId:id(3),enterpriseName:'Doanh nghiệp mô phỏng',termCode:'Kỳ thực tập 2026–2027'}]);
    else if(path==='/t3/tasks')body=paged(tasks);
    else if(path.startsWith('/t3/tasks/'))body=tasks.find(t=>t.taskId===path.split('/').at(-1))||tasks[0];
    else if(path==='/t3/calendar')body=paged([]);
    else if(path==='/t3/reports')body=paged(report?[report]:[]);
    else if(path==='/t3/reports/'+id(8))body=report;
    else if(path.includes('/submissions')&&!path.includes('/reviews'))body=paged([{submissionId:id(5),assignmentId:id(2),versionNo:1,fileIds:[],url:'https://example.test/artifact',note:'Sản phẩm mô phỏng bản 1',submittedAt:'2026-12-22T01:00:00Z',lateFlag:false}]);
    else if(path.endsWith('/reviews'))body={reviewId:id(6),submissionId:id(5),reviewedVersionNo:1,verdict:'REQUEST_REVISION',comment:'Bổ sung kiểm thử dữ liệu đầu vào',reviewerUserId:id(9),createdAt:'2026-12-22T02:00:00Z',assignmentVersion:4};
    else if(path.endsWith('/comments'))body=paged([]);
    else if(path.includes('collaboration/status'))body={enabled:false};
    else body=paged([]);
    return reply(body);
  });
  return {writes,get llm(){return llm;},release(){resolve();},assignNow(){assignedAt=new Date().toISOString();},fallback(){mode='local-fallback';},deny(){denied=true;},stale(){changed=true;}};
}
