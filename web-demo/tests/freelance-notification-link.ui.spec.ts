import {test,expect,type Page} from '@playwright/test';

const user='11111111-1111-4111-8111-111111111111',org='22222222-2222-4222-8222-222222222222',project='33333333-3333-4333-8333-333333333333',notice='44444444-4444-4444-8444-444444444444';
type Options={role?:'reviewer'|'manager'|'student';paginated?:boolean;managerPageTwo?:boolean;denied?:number;delayed?:boolean;cycle?:boolean};
async function fixture(page:Page,o:Options={}){
 const role=o.role||'reviewer',membership=role==='reviewer'?'SCHOOL_STAFF':role==='manager'?'ENTERPRISE':'STUDENT';
 const reads:string[]=[],writes:string[]=[],errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 let release!:()=>void;const hold=new Promise<void>(resolve=>{release=resolve;});
 const terms={schoolId:org,title:'Dự án từ thông báo',scope:'Phạm vi dự án được gửi trường duyệt.',deliverables:'Công cụ và tài liệu',acceptanceCriteria:'Có minh chứng kiểm thử',skills:['SQL'],capacity:1,applyFrom:'2026-01-01T00:00:00Z',applyUntil:'2099-01-01T00:00:00Z',workStart:'2099-02-01T00:00:00Z',dueAt:'2099-03-01T00:00:00Z',referenceFee:'1500000.00',currency:'VND'};
 const target={id:project,enterpriseOrgId:org,terms,revision:1,state:role==='manager'&&o.managerPageTwo?'DRAFT':role==='student'?'PUBLISHED':'UNDER_REVIEW',version:2,capabilities:role==='reviewer'?['REVIEW']:role==='manager'?['MANAGE']:[]};
 const wrap=(content:unknown[],nextCursor:string|null=null)=>({content,nextCursor});
 await page.route('**/api/v1/**',async route=>{
  const req=route.request(),url=new URL(req.url()),path=url.pathname.replace('/api/v1','');
  if(path==='/auth/activity')return route.fulfill({json:{idleTimeoutSeconds:1800,lastActivityAt:new Date().toISOString()}});
  if(req.method()!=='GET'){
   writes.push(path);
   if(path===`/notification-center/${notice}/open`)return route.fulfill({json:{href:`/freelance?recordId=${project}&resourceType=PROJECT`}});
   return route.fulfill({status:400,json:{errorCode:'NO_BUSINESS_WRITES_ALLOWED'}});
  }
  reads.push(path+url.search);
  let value:unknown;
  if(path==='/auth/me')value={userId:user,displayName:'Tài khoản kiểm thử',email:'fixture@example.test',memberships:[{role:membership,organizationId:org}]};
  else if(path==='/auth/me/permissions')value=[{role:membership,organizationId:org,permissions:['cooperation:school:review','cooperation:enterprise:create','student_profile:self:read']}];
  else if(path==='/auth/me/navigation-school-scopes'||path==='/t3/context-assignments/me')value=[];
  else if(path==='/auth/csrf')value={headerName:'X-CSRF-TOKEN',token:'synthetic'};
  else if(path==='/auth/activity')value={idleTimeoutSeconds:1800,lastActivityAt:new Date().toISOString()};
  else if(path==='/cooperation/organizations')value=[{id:org,name:'Trường kiểm thử',type:'UNIVERSITY'}];
  else if(path==='/notification-center/status')value={enabled:true,automaticEmail:true,digestMinutes:15};
  else if(path==='/notification-center/count')value={unreadCount:1};
  else if(path==='/notification-center/scopes')value={organizations:[{id:org,name:'Trường kiểm thử'}],terms:[]};
  else if(path==='/notification-center')value={...wrap([{id:notice,category:'freelance',title:'Dự án đang chờ trường duyệt',message:'Mở dự án liên quan.',createdAt:'2026-12-14T01:00:00Z',readAt:null,version:1,available:true,schoolOrgId:org,enterpriseOrgId:null,termId:null}]),unreadCount:1};
  else if(path==='/freelance/status')value={enabled:true};
  else if(path==='/freelance/scopes')value={content:role==='manager'?[{cooperationId:org,enterpriseOrgId:org,schoolOrgId:org,termId:org,label:'Phạm vi thử nghiệm'}]:[],reviewScopes:role==='reviewer'?[{schoolId:org,termId:org}]:[]};
  else if(path==='/freelance/review-queue'){
   if(o.denied&&[401,403].includes(o.denied))return route.fulfill({status:o.denied,json:{errorCode:'ACCESS_DENIED'}});
   if(o.delayed&&reads.filter(p=>p==='/freelance/review-queue').length>1)await hold;
   value=wrap(role==='reviewer'&&!o.denied&&(!o.paginated||url.searchParams.has('cursor'))?[target]:[],o.cycle?'same-cursor':role==='reviewer'&&o.paginated&&!url.searchParams.has('cursor')?'second-page':null);
  }
  else if(path==='/freelance/me/projects'&&role==='manager'&&o.managerPageTwo)value=url.searchParams.has('cursor')?wrap([target]):wrap(Array.from({length:25},(_,i)=>({...target,id:`manager-page-one-${i}`})),'manager-page-two');
  else if(path==='/freelance/me/projects')value=wrap(role==='manager'?[target]:[]);
  else if(path==='/freelance/projects')value=wrap(role==='manager'&&o.managerPageTwo?[]:[{...target,capabilities:[],state:'PUBLISHED'}]);
  else if(path===`/freelance/projects/${project}`){
   if(o.denied)return route.fulfill({status:o.denied,json:{errorCode:'RESOURCE_NOT_FOUND'}});
   value={...target,capabilities:[],state:'PUBLISHED'};
  }
  else if(path===`/freelance/projects/${project}/draft`)value={...target,state:'DRAFT'};
  else if(path.endsWith('/draft'))return route.fulfill({status:404,json:{errorCode:'RESOURCE_NOT_FOUND'}});
  else if(path.endsWith('/application-options'))value={canApply:role==='student'};
  else if(path==='/freelance/mail-deliveries')return route.fulfill({status:403,json:{errorCode:'ACCESS_DENIED'}});
  else if(path==='/freelance/cancellation-queue')value={available:false,...wrap([])};
  else if(path.startsWith('/freelance/'))value=wrap([]);
  else value={content:[],page:0,size:100,totalElements:0,totalPages:0};
  return route.fulfill({json:value});
 });
 return {reads,writes,errors,release};
}
const link=`/freelance?recordId=${project}&resourceType=PROJECT`;
for(const width of [1440,1920])test(`school notification opens the current review project at ${width}px without commands`,async({page},info)=>{
 await page.setViewportSize({width,height:1000});const f=await fixture(page);
 await page.goto('/tai-khoan');await page.getByRole('button',{name:'Mở trung tâm thông báo',exact:true}).click();
 await page.getByRole('dialog').getByRole('button',{name:'Mở nội dung',exact:true}).click();
 await expect(page).toHaveURL(new RegExp('recordId='+project));
 await expect(page.getByRole('navigation',{name:'Chức năng Freelance'}).getByRole('button',{name:/Chờ trường duyệt/})).toHaveAttribute('aria-current','page');
 await expect(page.getByRole('button',{name:'Duyệt dự án',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Duyệt dự án',exact:true})).toBeDisabled();
 await expect(page.getByText(/Quyền truy cập dữ liệu đã thay đổi/)).toHaveCount(0);
 await expect(page.getByRole('dialog')).not.toBeVisible();
 expect(f.reads.some(p=>p.endsWith('/draft')||p.endsWith('/application-options'))).toBe(false);
 expect(f.writes).toEqual([`/notification-center/${notice}/open`]);expect(f.errors).toEqual([]);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 await page.screenshot({path:info.outputPath(`school-notification-${width}.png`),fullPage:true});
});
test('review deep link traverses later authorized queue pages',async({page})=>{
 const f=await fixture(page,{paginated:true});await page.goto(link);
 await expect(page.getByRole('button',{name:'Duyệt dự án',exact:true})).toBeVisible();
 expect(f.reads).toContain('/freelance/review-queue?cursor=second-page');expect(f.writes).toEqual([]);
});
test('page-two draft detail survives refresh and browser reload while API access remains available',async({page})=>{
 const f=await fixture(page,{role:'manager',managerPageTwo:true});await page.goto(link);
 const detail=page.locator('.fl-detail h3');
 await expect(detail).toBeVisible();
 expect(f.reads).toContain('/freelance/me/projects?cursor=manager-page-two');
 await page.getByRole('button',{name:'Tải lại',exact:true}).click();
 await expect(detail).toBeVisible();
 await expect.poll(()=>f.reads.filter(path=>path==='/freelance/me/projects?cursor=manager-page-two').length).toBeGreaterThan(1);
 const apiResponse=await page.evaluate(async id=>{
  const response=await fetch(`/api/v1/freelance/projects/${id}/draft`);
  return {status:response.status,body:await response.json()};
 },project);
 expect(apiResponse.status).toBe(200);
 await page.reload();
 await expect(detail).toBeVisible();
 await expect.poll(()=>f.reads.filter(path=>path==='/freelance/me/projects?cursor=manager-page-two').length).toBeGreaterThan(2);
 expect(f.writes).toEqual([]);expect(f.errors).toEqual([]);
});
for(const role of ['manager','student'] as const)test(`${role} project deep link retains its workspace`,async({page})=>{
 const f=await fixture(page,{role});await page.goto(link);
 await expect(page.locator('.fl-detail h3',{hasText:'Dự án từ thông báo'})).toBeVisible();
 await expect(page.getByRole('navigation',{name:'Chức năng Freelance'}).getByRole('button',{name:role==='manager'?/Dự án phụ trách/:/Khám phá dự án/})).toHaveAttribute('aria-current','page');
 await expect(page.getByRole('button',{name:'Duyệt dự án',exact:true})).toHaveCount(0);
 if(role==='student')await expect(page.getByRole('button',{name:'Ứng tuyển dự án',exact:true})).toBeVisible();
 expect(f.reads.some(p=>p.endsWith('/draft'))).toBe(false);expect(f.writes).toEqual([]);expect(f.errors).toEqual([]);
});
for(const denied of [401,403,404])test(`revoked ${denied} access never restores school review actions`,async({page})=>{
 const f=await fixture(page,{denied});await page.goto(link);
 await expect(page.getByText(denied===401?/Phiên đã hết hạn hoặc bị thu hồi/:/Quyền truy cập dữ liệu đã thay đổi/)).toBeVisible();
 await expect(page.getByRole('button',{name:'Duyệt dự án',exact:true})).toHaveCount(0);
 await expect(page.locator('.fl-detail h3')).toHaveCount(0);
 if(denied!==404)expect(f.reads).not.toContain(`/freelance/projects/${project}`);
 expect(f.writes).toEqual([]);
});
test('late project resolution cannot override a manual tab change',async({page})=>{
 const f=await fixture(page,{delayed:true});await page.goto(link);
 try{
  await expect.poll(()=>f.reads.filter(p=>p==='/freelance/review-queue').length).toBeGreaterThan(1);
  await page.getByRole('navigation',{name:'Chức năng Freelance'}).getByRole('button',{name:/Đơn của tôi/}).click();
 }finally{f.release();}
 await expect(page.getByText('Bạn chưa ứng tuyển dự án nào',{exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Duyệt dự án',exact:true})).toHaveCount(0);expect(f.writes).toEqual([]);
});
test('repeated queue cursor terminates and uses only the public project view',async({page})=>{
 const f=await fixture(page,{role:'student',cycle:true});await page.goto(link);
 await expect(page.getByRole('button',{name:'Ứng tuyển dự án',exact:true})).toBeVisible();
 expect(f.reads.filter(p=>p==='/freelance/review-queue?cursor=same-cursor')).toHaveLength(1);
 await expect(page.getByRole('button',{name:'Duyệt dự án',exact:true})).toHaveCount(0);expect(f.writes).toEqual([]);
});
