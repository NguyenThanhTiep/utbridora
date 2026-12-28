import {test,expect} from '@playwright/test';
import {actor,id,receipt,screenshot,root} from './final25-native-support';
import {openWorkspacePage} from '../helpers/workspace';
import {createHash} from 'node:crypto';
import fs from 'node:fs';import path from 'node:path';
const actors=[{alias:'DN01',email:'coordinator@example.test',n:3,width:1366,height:768,screen:'Nhu cầu thực tập',route:'/freelance'},
{alias:'TR01',email:'school@example.test',n:2,width:1440,height:900,screen:'Tiếp nhận thực tập',route:'/freelance'},
{alias:'HR01',email:'hr@example.test',n:4,width:1920,height:1080,route:'/workspace/internship/groups',second:'/enterprise/mentor-invitations'},
{alias:'MT01',email:'mentor@example.test',n:5,width:1440,height:900,route:'/workspace/internship/groups',second:'/workspace/mentor-invitations'},
{alias:'SV01',email:'student@example.test',n:6,width:1366,height:768,route:'/thuc-tap/nhiem-vu',second:'/thuc-tap/bao-cao-danh-gia'},
{alias:'SV02',email:'intern@example.test',n:7,width:1440,height:900,route:'/thuc-tap/nhiem-vu',second:'/ho-so'}];
for(const a of actors)test('G6A1 portal '+a.alias+' scopewarning, productionasset, geometry, U chat, keyboard and retained input',async({browser})=>{
test.setTimeout(180000);const who=await actor(browser,a.email,false,{now:'2027-01-18T03:01:00Z'}),{page,context}=who;await page.setViewportSize({width:a.width,height:a.height});
const errors:string[]=[],apiFailures:{path:string;status:number}[]=[],requests:{path:string;method:string}[]=[],states:unknown[]=[];
page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.url().includes('/api/v1/')&&r.status()>=400)apiFailures.push({path:new URL(r.url()).pathname,status:r.status()});});page.on('request',r=>{if(r.url().includes('/api/v1/'))requests.push({path:new URL(r.url()).pathname,method:r.method()});});
async function inspect(label:string){await expect(page.getByRole('main')).toBeVisible();await expect(page.getByText('Chưa tải được một số phạm vi.',{exact:false})).toHaveCount(0);const geometry=await page.evaluate(()=>({innerWidth,innerHeight,scrollWidth:document.documentElement.scrollWidth,nestedForms:document.querySelectorAll('form form').length}));expect(geometry.scrollWidth).toBeLessThanOrEqual(geometry.innerWidth+1);expect(geometry.nestedForms).toBe(0);states.push({label,url:page.url(),geometry});await screenshot(page,a.alias+'-'+label);}
try{
const me=await(await context.request.get('/api/v1/auth/me')).json();expect(me.userId).toBe(id(a.n));const metaBefore=await(await context.request.get('/api/v1/screening/__g6a1/meta',{headers:{'X-G6A1-Control':'G6A1-SYNTHETIC-CONTROL'}})).json();
const build=JSON.parse(fs.readFileSync(path.join(root,'FRONTEND_BUILD_FINAL25_PORTAL_IDENTITY.json'),'utf8')),entry=build.assets.find((v:{file:string})=>/^assets\/index-.*[.]js$/.test(v.file));expect(entry).toBeTruthy();const asset=await context.request.get('/'+entry.file);expect(asset.status()).toBe(200);expect(createHash('sha256').update(await asset.body()).digest('hex')).toBe(entry.SHA256);
if(a.screen)await openWorkspacePage(page,a.screen);else await page.goto(a.route);await inspect('screen1');await page.goto(a.second||a.route);await inspect('screen2');
const u=page.getByRole('complementary',{name:'Trợ lý UTBridora',exact:true});await u.getByRole('button',{name:'Mở trợ lý UTBridora',exact:true}).click();const input=u.getByRole('textbox',{name:'Câu hỏi cho trợ lý',exact:true});await expect(input).toBeFocused();await input.fill('Tôi có thể làm gì?');await u.getByRole('button',{name:'Thu gọn trợ lý UTBridora',exact:true}).click();await u.getByRole('button',{name:'Mở trợ lý UTBridora',exact:true}).click();await expect(input).toHaveValue('Tôi có thể làm gì?');
const answered=page.waitForResponse(r=>r.url().endsWith('/assistant/chat')&&r.request().method()==='POST');await u.getByRole('button',{name:'Gửi câu hỏi',exact:true}).click();const response=await answered,answer=await response.json();expect(response.status()).toBe(200);await expect(u.getByRole('log',{name:'Cuộc trò chuyện',exact:true})).toContainText('Tôi có thể làm gì?');await screenshot(page,a.alias+'-U-real-chat');await input.press('Escape');await expect(u.getByRole('button',{name:'Mở trợ lý UTBridora',exact:true})).toBeFocused();
const after=await(await context.request.get('/api/v1/screening/__g6a1/meta',{headers:{'X-G6A1-Control':'G6A1-SYNTHETIC-CONTROL'}})).json();expect(after.providerCalls).toBe(metaBefore.providerCalls);expect(errors).toEqual([]);receipt(a.alias+'-portal',{classification:'BROWSER_FULL_STACK',role:a.alias,userId:me.userId,states,asset:{file:entry.file,SHA256:entry.SHA256},answer,providerCallsBefore:metaBefore.providerCalls,providerCallsAfter:after.providerCalls,errors,apiFailures,requests});
}finally{receipt(a.alias+'-portal-final',{states,errors,apiFailures,requests,body:await page.locator('body').innerText()});await context.close();}
});
