import {test,expect,type BrowserContext} from '@playwright/test';
import {actor,receipt,screenshot,root,id,command} from './native-support';
import {openWorkspacePage} from '../helpers/workspace';
import fs from 'node:fs';import path from 'node:path';import {createHash} from 'node:crypto';
test('G6A1 six independent browser sessions operate different authorized features concurrently',async({browser})=>{
test.setTimeout(180000);
const identities=[['DN01','coordinator@example.test',3],['TR01','school@example.test',2],['HR01','hr@example.test',4],['MT01','mentor@example.test',5],['SV01','student@example.test',6],['SV02','intern@example.test',7]] as const;
const sessions=[];for(const [role,email,n] of identities){const a=await actor(browser,email,false,{now:'2027-01-18T03:01:00Z'});const me=await(await a.context.request.get('/api/v1/auth/me')).json();expect(me.userId).toBe(id(n));const cookies=await a.context.cookies();sessions.push({...a,role,userId:me.userId,sessionHash:createHash('sha256').update(cookies.filter(c=>c.name==='SESSION').map(c=>c.value).join('|')).digest('hex')});}
try{
expect(new Set(sessions.map(s=>s.sessionHash)).size).toBe(6);expect(new Set(sessions.map(s=>s.userId)).size).toBe(6);
const linked=JSON.parse(fs.readFileSync(path.join(root,'E2E_OBJECT_MAPPING.json'),'utf8')),group=JSON.parse(fs.readFileSync(path.join(root,'E05_LINKED_TASKS.json'),'utf8'));
await Promise.all(sessions.map(async(s,n)=>{await s.page.goto(['/enterprise/demands','/school/placements','/workspace/internship/groups','/workspace/internship/groups','/thuc-tap/nhiem-vu','/thuc-tap/bao-cao-danh-gia'][n]);await expect(s.page.locator('.workspace')).toBeVisible();await expect(s.page.locator('main.startup')).toHaveCount(0);await expect(s.page.locator('main')).toHaveCount(1);await expect(s.page.locator('main')).toBeVisible();}));
const dn=sessions[0],coop=await(await dn.context.request.get('/api/v1/enterprise/cooperations/'+linked.workflow.HT01,{headers:{'X-Organization-Id':linked.scope.enterprise}})).json();
const features:{path:string;headers:Record<string,string>}[]=[{path:'/enterprise/cooperations/'+linked.workflow.HT01+'/next-steps?version='+coop.cooperation.version,headers:{'X-Organization-Id':linked.scope.enterprise}},
{path:'/freelance/next-actions?kind=PROJECT&id='+linked.workflow.FRE_PROJECT01,headers:{}},
{path:'/t3/cohorts/'+group.group.cohortId+'/preparation',headers:{'X-Context-Assignment-Id':id(72)}},
{path:'/t3/groups/'+linked.workflow.GR01+'/mentor-next-actions',headers:{'X-Context-Assignment-Id':group.assignment.id}},
{path:'/t3/cases/'+linked.workflow.HS01+'/ai-weekly-draft?weekStart=2027-01-18',headers:{}},
{path:'/assistant/chat',headers:{}}];
const start=Date.now();const results=await Promise.all(sessions.map(async(s,n)=>{const f=features[n],at=Date.now();const response=n===5?await command(s.context,'POST',f.path,{message:'Tôi có thể làm gì?'}):await s.context.request.get('/api/v1'+f.path,{headers:f.headers});const body=await response.json();receipt('feature-'+s.role,{path:f.path,status:response.status(),body,ms:Date.now()-at});expect(response.status(),s.role+' '+f.path+' '+JSON.stringify(body)).toBe(200);return {role:s.role,userId:s.userId,sessionHash:s.sessionHash,feature:f.path,status:response.status(),ms:Date.now()-at,body};}));
for(const s of sessions){const me=await(await s.context.request.get('/api/v1/auth/me')).json();expect(me.userId).toBe(s.userId);await screenshot(s.page,'six-'+s.role);}
const meta=await(await dn.context.request.get('/api/v1/screening/__g6a1/meta',{headers:{'X-G6A1-Control':'G6A1-SYNTHETIC-CONTROL'}})).json();expect(meta.providerCalls).toBe(0);expect(meta.transactionViolations).toBe(0);
const times=results.map(r=>r.ms).sort((a,b)=>a-b);receipt('six-concurrent',{evidenceLevel:'BROWSER_FULL_STACK',sessions:6,distinctUsers:6,distinctSessionHashes:6,overlapStartedAt:start,elapsedMs:Date.now()-start,features:results,medianMs:(times[2]+times[3])/2,p95Ms:times[5],sampleSize:6,meta,providerInterpretation:'This main fixture uses Java/disabled providers; positive provider admission is separately proven by LINUX_SIX_NATIVE_R1. No inference that90UIoperations=90providercalls.'});
}finally{await Promise.all(sessions.map(s=>s.context.close()));}
});
