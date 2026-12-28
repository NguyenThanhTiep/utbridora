import {expect,type Browser,type BrowserContext,type Page} from '@playwright/test';
import {expectSignedIn} from '../helpers/workspace';
import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';

export const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
export const root=process.env.G6A1_RECEIPTS!;
export const run=process.env.G6A1_RUN!;
export function receipt(name:string,value:unknown){fs.writeFileSync(path.join(root,run+'-'+name+'.json'),JSON.stringify(value,null,2),{flag:'wx'});}
export async function actor(browser:Browser,email:string,admin=false,options:{timezoneId?:string;now?:string}={}){
  const context=await browser.newContext({baseURL:'http://127.0.0.1:5201',viewport:{width:1440,height:900},timezoneId:options.timezoneId||'Asia/Ho_Chi_Minh',serviceWorkers:'block'});
  const page=await context.newPage();page.setDefaultTimeout(15000);
  if(options.now)await page.clock.setFixedTime(new Date(options.now));
  const nav=await page.goto('/dang-nhap');expect(nav?.status()).toBe(200);
  await page.getByLabel('Email',{exact:true}).fill(email);
  await page.getByLabel('Mật khẩu',{exact:true}).fill(admin?'Synthetic-G6a1-Admin-password-456':'Synthetic-G6a1-Test-password-123');
  const login=page.waitForResponse(r=>r.url().endsWith('/auth/login')&&r.request().method()==='POST');
  await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();expect((await login).status()).toBe(200);
  await expectSignedIn(page);
  return {context,page};
}
export async function command(context:BrowserContext,method:string,url:string,data:unknown,headers:Record<string,string>={},key:string=randomUUID()){
  const csrf=await(await context.request.get('/api/v1/auth/csrf')).json();
  return context.request.fetch('/api/v1'+url,{method,data,headers:{[csrf.headerName]:csrf.token,'Idempotency-Key':key,...headers}});
}
export async function screenshot(page:Page,name:string){await page.screenshot({path:path.join(root,run+'-'+name+'.png'),fullPage:true});}
