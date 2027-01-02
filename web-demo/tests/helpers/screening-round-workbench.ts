import {test,expect,type Page,type TestInfo} from '@playwright/test';
import type {Case as ScreeningCase} from '../../src/modules/screening/types';
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),self='11111111-1111-4111-8111-111111111111';
const coop=id(1),planId=id(4),templateId=id(5),caseId=id(6);
async function prepare(page:Page,opts:{planLink?:'exact'|'wrong'|'denied';advice?:'create'|'draft'|'blocked'|'invite'|'assess';resolveHold?:boolean;published?:boolean;hold?:boolean;fail?:boolean;invalidScope?:boolean;fallback?:boolean;student?:boolean;canManage?:boolean;canTemplate?:boolean;caps?:string[];viewport?:{width:number;height:number}}={}){
  let release=()=>{},releaseResolve=()=>{},denied=false,expired=false,calls=0,adviceCalls=0;const resolveHeld=opts.resolveHold?new Promise<void>(r=>releaseResolve=r):Promise.resolve();const held=opts.hold?new Promise<void>(r=>release=r):Promise.resolve(),writes:{path:string;body:Record<string,unknown>}[]=[],hosts=new Set<string>();
  const now=Date.now(),window={opensAt:new Date(now+3600000).toISOString(),activityClosesAt:new Date(now+7200000).toISOString(),decisionDueAt:new Date(now+9000000).toISOString(),closesAt:new Date(now+10800000).toISOString()};
  const rounds=[{roundNo:1,title:'Bài kiểm tra Java SQL',method:'WRITTEN',templateId,rubric:['Tiêu chí công khai']},{roundNo:2,title:'Phỏng vấn API',method:'INTERVIEW',templateId:null,rubric:['Giải thích thiết kế']}];
  const plan={id:planId,cooperationId:coop,progressionMode:'MANAGER',method:'WRITTEN',state:opts.student||opts.published?'PUBLISHED':'DRAFT',version:1,...window,templateId,rubric:['Tiêu chí công khai'],rounds};
  const candidate:ScreeningCase={id:caseId,planId,proposalItemId:id(7),roundNo:1,planRoundNo:1,studentUserId:self,method:'WRITTEN',state:'RESULT_PUBLISHED',latestAllowedAt:window.closesAt,version:3,capabilities:['READ'],activityAllowed:true};
  const option={plan,capabilities:opts.student?[]:opts.caps||['MANAGE','INTERVIEW','ASSESS'],label:'Kế hoạch mô phỏng'};
  const scope=(n=1)=>({cooperationId:id(n),enterpriseOrgId:id(2),schoolOrgId:id(3),label:'Hợp tác mô phỏng '+n,canManage:opts.canManage!==false,canTemplate:opts.canTemplate!==false,canDelegate:false});
  const template={id:templateId,title:'Đề Java SQL đã phát hành',state:'PUBLISHED',version:1,durationMinutes:45,answerMode:'TEXT',instructions:'Trình bày truy vấn SQL.',criteria:['Tiêu chí công khai'],enterpriseOrgId:id(2),schoolOrgId:id(3)};
  await page.route('**/*',async route=>{const req=route.request(),u=new URL(req.url());hosts.add(u.hostname);if(!['127.0.0.1','localhost'].includes(u.hostname))throw Error('External host forbidden');if(!u.pathname.startsWith('/api/v1/'))return route.continue();const p=u.pathname.slice(7);let data:unknown;
    if(p.startsWith('/screening/next-actions')){
      adviceCalls++;let action={key:'CREATE',label:'Tạo kế hoạch tuyển chọn',reason:'Hợp tác đã duyệt và kỳ còn hiệu lực.',owner:'Người quản lý tuyển chọn',missing:[] as string[],allowed:true,target:'CREATE' as string|null,targetId:coop as string|null};
      if(opts.advice==='draft')action={...action,key:'PLAN:'+planId,label:'Tiếp tục kế hoạch nháp',reason:'Đã có bản nháp, chỉ mở đúng kế hoạch để tiếp tục.',target:'PLAN',targetId:planId};
      if(opts.advice==='blocked')action={...action,key:'INVITE',label:'Chưa thể mời ứng viên',reason:'Nguồn chia sẻ, đồng ý hoặc giữ chỗ không còn hợp lệ.',owner:'Nhà trường và sinh viên',missing:['Xác minh chia sẻ, consent, reservation và hạn'],allowed:false,target:null,targetId:null};
      if(opts.advice==='invite')action={...action,key:'INVITE:'+id(7),label:'Kiểm tra lời mời cho hồ sơ …00000007',reason:'Hồ sơ SHARED, chia sẻ/consent/giữ chỗ còn hiệu lực.',target:'INVITE',targetId:id(7)};
      if(opts.advice==='assess')action={...action,key:'ASSESS:'+caseId,label:'Mở hồ sơ chờ đánh giá',reason:'Bài nộp đang chờ đánh giá, không tự chấm hoặc công bố.',owner:'Người được phân công ASSESS',target:'CASE',targetId:caseId};
      if(p.endsWith('/resolve')){await resolveHeld;if(denied)return route.fulfill({status:404,json:{errorCode:'RESOURCE_NOT_FOUND'}});if(expired)return route.fulfill({status:409,json:{errorCode:'VERSION_CONFLICT'}});data=action;}
      else data={source:'java',version:'synthetic-version',actions:opts.advice?[action]:[],coverage:'Dữ liệu mô phỏng · Java rules theo ngữ cảnh đang chọn.'};
    }
    else if(p==='/auth/csrf')data={headerName:'X-CSRF-TOKEN',token:'synthetic'};
    else if(p==='/screening/ai/plan-draft'){calls++;const body=req.postDataJSON();await held;if(opts.fail)return route.fulfill({status:503,json:{errorCode:'SERVICE_UNAVAILABLE',message:'Mô phỏng lỗi AI, tiếp tục nhập tay.'}});data={source:opts.fallback?'local-java':'gemini',status:opts.fallback?'TIMEOUT':'SUCCESS',contextVersion:'a'.repeat(64),window:body.window,progressionMode:body.progressionMode,rounds:body.rounds.map((r:{roundNo:number;method:string;focus:string})=>({...r,title:(r.method==='WRITTEN'?'Bài kiểm tra ':'Phỏng vấn ')+r.focus,objective:'Đối chiếu năng lực '+r.focus,criteria:['Tính chính xác','Lập luận và minh chứng']})),notices:['Bản nháp mô phỏng, chưa lưu hoặc phát hành.']};}
    else if(p==='/screening/ai/content-draft'){calls++;const body=req.postDataJSON();await held;data={source:opts.fallback?'local-java':'gemini',status:'SUCCESS',contextVersion:'a'.repeat(64),part:body.part,title:'Đề Java SQL gợi ý',questions:body.part==='QUESTIONS'?['Bạn thiết kế truy vấn SQL như thế nào?','Bạn kiểm thử các trường hợp biên ra sao?']:[],scoring:body.part==='SCORING'?[{label:'RIÊNG: tính chính xác',points:60},{label:'RIÊNG: lập luận',points:40}]:[],notices:['Nội dung mô phỏng; không có đáp án hoặc quyết định.']};}
    else if(p==='/screening/ai/validate-context'){if(denied)return route.fulfill({status:404,json:{errorCode:'RESOURCE_NOT_FOUND',message:'Quyền đã bị thu hồi'}});data={valid:true};}
    else if(req.method()!=='GET'){const body=req.postDataJSON();writes.push({path:p,body});if(p==='/screening/plans/draft-bundle'){expect(body.rounds).toHaveLength(2);expect(Object.keys(body.rounds[0]).sort()).toEqual(['criteria','durationMinutes','method','objective','roundNo','templateId','title']);data={...plan,id:id(8)};}else return route.fulfill({status:500,json:{errorCode:'UNEXPECTED_WRITE'}});}
    else if(p==='/screening/status')data={enabled:true,available:true};
    else if(p==='/collaboration/status'||p==='/meetings/status')data={enabled:false};
    else if(p==='/screening/manage-scopes')data={content:opts.student?[]:[scope(),scope(9)],nextCursor:null};
    else if(p==='/screening/manage-scopes/'+coop||p==='/screening/manage-scopes/'+id(9)){if(opts.invalidScope)return route.fulfill({status:404,json:{errorCode:'RESOURCE_NOT_FOUND'}});data=scope(p.endsWith(id(9))?9:1);}
    else if(p==='/screening/plans')data={content:opts.student||opts.advice==='create'?[]:[option],nextCursor:null};
    else if(p==='/screening/case-cards')data={content:opts.student?[{case:candidate,label:'Hồ sơ mô phỏng'}]:[],nextCursor:null};
    else if(p.endsWith('/template-options')||p==='/screening/templates')data={content:[template],nextCursor:null};
    else if(p==='/screening/plans/'+planId+'/options'){if(opts.planLink==='denied')return route.fulfill({status:404,json:{errorCode:'RESOURCE_NOT_FOUND'}});data=opts.planLink==='wrong'?{...option,plan:{...plan,cooperationId:id(9)}}:option;}
    else if(p==='/screening/plans/'+planId)data=plan;
    else if(p.endsWith('/proposals'))data={content:opts.advice==='invite'?[{proposalItemId:id(7),version:1,label:'Hồ sơ mô phỏng 00000007',latestAllowedAt:window.closesAt,planRoundNo:1,method:'WRITTEN'}]:[],nextCursor:null};
    else if(p==='/screening/cases/'+caseId)data=candidate;
    else if(p==='/screening/cases/'+caseId+'/result')data={id:id(10),screeningCaseId:caseId,outcome:'PASS',feedback:'Phản hồi công khai cho ứng viên',revision:1,publishedAt:new Date(now).toISOString(),version:1,caseVersion:3,supersedesResultId:null,correctionPending:false,effectiveForDecision:true};
    else return route.fulfill({status:404,json:{errorCode:'RESOURCE_NOT_FOUND'}});
    return route.fulfill({json:data});
  });
  await page.setViewportSize(opts.viewport||{width:1440,height:900});await page.goto('/tests/fixtures/screening-ai.html'+(opts.student?'':'?cooperationId='+coop)+(opts.planLink?'&planId='+planId:''));
  return{release,releaseResolve,writes,hosts,revoke(){denied=true;},expire(){expired=true;},get adviceCalls(){return adviceCalls;},get calls(){return calls;}};
}
const composer=(page:Page)=>page.getByRole('region',{name:'AI lập kế hoạch tuyển chọn',exact:true});
async function openPlan(page:Page){const tools=page.locator('details.screening-create-tools');if(await tools.count()&&await tools.getAttribute('open')===null)await tools.locator(':scope > summary').click();await composer(page).getByRole('button',{name:'Tạo kế hoạch bằng AI',exact:true}).click();await composer(page).getByLabel('AI vòng 1 trọng tâm',{exact:true}).fill('Thiết kế API');}
async function twoRounds(page:Page){await composer(page).getByLabel('Số vòng AI',{exact:true}).fill('2');await composer(page).getByLabel('AI vòng 1 hình thức',{exact:true}).selectOption('WRITTEN');await composer(page).getByLabel('AI vòng 1 mẫu đề',{exact:true}).selectOption(templateId);await composer(page).getByLabel('AI vòng 1 trọng tâm',{exact:true}).fill('Java / SQL');await composer(page).getByLabel('Yêu cầu bổ sung AI tuyển chọn',{exact:true}).fill('Hai vòng: Java/SQL 45 phút và phỏng vấn API 30 phút.');await composer(page).getByRole('button',{name:'Chọn vòng AI 2',exact:true}).click();await composer(page).getByLabel('AI vòng 2 trọng tâm',{exact:true}).fill('Thiết kế API');await composer(page).getByRole('button',{name:'Chọn vòng AI 1',exact:true}).click();}
const generate=(page:Page)=>composer(page).getByRole('button',{name:'Xem trước kế hoạch',exact:true}).click();
const preview=(page:Page)=>page.getByRole('region',{name:'So sánh tuyển chọn hiện tại và gợi ý',exact:true});
async function selectPlan(page:Page){await page.getByRole('button',{name:/Kế hoạch mô phỏng/}).click();await page.getByRole('button',{name:'Các vòng',exact:true}).click();}


export {prepare,composer};
