import {expect,type Page} from '@playwright/test';
import {catalog as oldCatalog,majors as oldMajors} from './demand-ai-structured-data';
import type {DemandDraft} from '../../src/modules/cooperation/demand/aiDraft';
import type {DemandInput,Demand} from '../../src/modules/cooperation/types';
import {naturalSamples} from './g3a3-natural-data';
export const natural='Công ty cần tuyển 20 sinh viên thực tập Backend Java trong 12 tuần tại TP.HCM, yêu cầu Spring Boot, MySQL, ưu tiên Docker, hỗ trợ 3 triệu đồng mỗi tháng.\nhạn tuyển 5/1/2027 9h00\nthực tập từ 10/1/2027 9h00 - 4/4/2027 9h00\nkỹ năng bạn tự gợi ý';
export const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
export async function prepare(page:Page,result:DemandDraft=naturalSamples.natural,options:{hold?:boolean;failure?:boolean}={}){
 let release=()=>{};const held=options.hold?new Promise<void>(r=>release=r):Promise.resolve();let denied=false,calls=0,checks=0,record:Demand|null=null;const writes:DemandInput[]=[];
 const catalog=[...oldCatalog,{skillCode:'JAVA',name:'Java'},{skillCode:'GIT',name:'Git'}],majors=[...oldMajors,{code:'IT',name:'Công nghệ thông tin',status:'ACTIVE'}];
 await page.route('**/*',async route=>{const r=route.request(),u=new URL(r.url());if(!['127.0.0.1','localhost'].includes(u.hostname))throw Error('External host forbidden');if(!u.pathname.startsWith('/api/v1/'))return route.continue();const p=u.pathname.slice(7);let json:unknown;
 if(p==='/auth/csrf')json={headerName:'X-CSRF-TOKEN',token:'synthetic'};
 else if(p==='/enterprise/demands/ai-draft'){calls++;await held;if(options.failure)return route.fulfill({status:503,json:{errorCode:'SERVICE_UNAVAILABLE'}});json=result;}
 else if(p.endsWith('/ai-draft/validate-context')){checks++;if(denied)return route.fulfill({status:403,json:{errorCode:'ACCESS_DENIED'}});json={valid:true};}
 else if(p==='/enterprise/demands'&&r.method()==='POST'){const data=r.postDataJSON() as DemandInput;writes.push(data);record={demandId:id(4),enterpriseOrgId:id(1),state:'DRAFT',version:1,criteriaVersion:1,validationState:'VALID',cooperationId:null,softDeletedAt:null,data};json=record;}
 else if(r.method()!=='GET')throw Error('Unexpected command '+p);
 else if(p==='/enterprise/demands')json={content:record?[record]:[],page:0,size:20,totalPages:1,totalElements:record?1:0};
 else if(p.endsWith('/schools'))json={content:[{schoolOrgId:id(2),name:'Trường mô phỏng'}],totalPages:1};
 else if(p.endsWith('/terms'))json={content:[{termId:id(3),termCode:'Kỳ mô phỏng',startDate:'2026-08-20',endDate:'2027-04-07'}],totalPages:1};
 else if(p.includes('/academic-catalog'))json={schoolOrgId:id(2),termId:id(3),academicCatalogVersion:'academic-v1'};
 else if(p.endsWith('/majors'))json=majors;
 else if(p.startsWith('/taxonomy/skills')){const size=Number(u.searchParams.get('size')||10),n=Number(u.searchParams.get('page')||0),q=(u.searchParams.get('q')||'').toLowerCase(),all=catalog.filter(s=>(s.name+' '+s.skillCode).toLowerCase().includes(q));json={taxonomyVersion:'skills-v1',skills:{content:all.slice(n*size,(n+1)*size).map(s=>({...s,status:'ACTIVE',categoryCode:'FIXTURE',parentSkillCode:null,version:1})),totalPages:Math.ceil(all.length/size),totalElements:all.length,page:n,size}};}
 else return route.fulfill({status:404,json:{errorCode:'RESOURCE_NOT_FOUND'}});
 return route.fulfill({json});});
 await page.goto('/tests/fixtures/demand-ai-structured.html');await page.getByLabel('Danh mục ngành của trường',{exact:false}).selectOption('academic-v1');await page.getByLabel('Danh mục kỹ năng',{exact:false}).first().selectOption('skills-v1');
 return {writes,release,deny(){denied=true;},get calls(){return calls;},get checks(){return checks;}};
}
export async function open(page:Page,text=natural){await page.getByRole('button',{name:'Tạo bằng AI',exact:true}).click();await page.getByLabel('Mô tả nhu cầu bằng tiếng Việt',{exact:true}).fill(text);}
export async function preview(page:Page){await page.getByRole('button',{name:'Xem trước gợi ý',exact:true}).click();await expect(page.getByRole('table')).toBeVisible();}
