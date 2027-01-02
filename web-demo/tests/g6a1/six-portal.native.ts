import {test,expect,type BrowserContext} from '@playwright/test';
import {expectSignedIn} from '../helpers/workspace';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const actors=[
  {alias:'DN01',email:'coordinator@example.test',suffix:'003'},
  {alias:'TR01',email:'school@example.test',suffix:'002'},
  {alias:'HR01',email:'hr@example.test',suffix:'004'},
  {alias:'MT01',email:'mentor@example.test',suffix:'005'},
  {alias:'SV01',email:'student@example.test',suffix:'006'},
  {alias:'SV02',email:'intern@example.test',suffix:'007'},
];
const hash=(value:string)=>createHash('sha256').update(value).digest('hex');
test('G6A1 C01 six independently authenticated portal sessions retain their own identities',async({browser,baseURL})=>{
  test.setTimeout(180000); // Same budget as the existing Week2 native browser workflow.
  expect(baseURL).toBe('http://g6a1-frontend:5201');
  const contexts:BrowserContext[]=[],receipts:Record<string,unknown>[]=[],errors:string[]=[];
  const responses:{actor:string;method:string;path:string;status:number}[]=[];
  try{
    for(const actor of actors){
      const started=Date.now(),context=await browser.newContext({baseURL,viewport:{width:1366,height:768},serviceWorkers:'block'});
      contexts.push(context);const page=await context.newPage();page.setDefaultTimeout(15000);
      page.on('pageerror',error=>errors.push(actor.alias+': '+error.message));
      page.on('response',response=>{const url=new URL(response.url());if(url.pathname.startsWith('/api/v1/')&&response.status()>=400)responses.push({actor:actor.alias,method:response.request().method(),path:url.pathname,status:response.status()});});
      const navigation=await page.goto('/dang-nhap');expect(navigation?.status()).toBe(200);await page.getByLabel('Email',{exact:true}).fill(actor.email);
      await page.getByLabel('Mật khẩu',{exact:true}).fill('Synthetic-G6a1-Test-password-123');
      const login=page.waitForResponse(r=>r.url().endsWith('/api/v1/auth/login')&&r.request().method()==='POST');
      await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();expect((await login).status()).toBe(200);
      await expectSignedIn(page);
      const me=await context.request.get('/api/v1/auth/me');expect(me.status()).toBe(200);
      const identity=await me.json();expect(identity.userId).toBe('00000000-0000-4000-8000-000000000'+actor.suffix);
      const csrf=await(await context.request.get('/api/v1/auth/csrf')).json();
      expect(csrf.headerName).toBeTruthy();expect(csrf.token).toBeTruthy();
      const cookies=await context.cookies();expect(cookies.filter(c=>c.httpOnly).length).toBeGreaterThan(0);
      receipts.push({alias:actor.alias,userId:identity.userId,elapsedMs:Date.now()-started,cookieHash:hash(cookies.filter(c=>c.httpOnly).map(c=>c.name+'='+c.value).sort().join(';')),csrfHash:hash(csrf.token),scopeWarningVisible:await page.getByText('Chưa tải được một số phạm vi.',{exact:false}).isVisible()});
    }
    expect(new Set(receipts.map(r=>r.cookieHash)).size).toBe(6);
    expect(new Set(receipts.map(r=>r.csrfHash)).size).toBe(6);
    expect(new Set(receipts.map(r=>r.userId)).size).toBe(6);
    for(let i=0;i<contexts.length;i++){
      const identity=await(await contexts[i].request.get('/api/v1/auth/me')).json();
      expect(identity.userId).toBe(receipts[i].userId);
    }
    expect(errors).toEqual([]);
  }finally{
    const root=process.env.G6A1_RECEIPTS!,label=process.env.G6A1_RUN!;
    fs.mkdirSync(root,{recursive:true});
    fs.writeFileSync(path.join(root,label+'-six-sessions.json'),JSON.stringify({receipts,responses,errors,classification:'BROWSER_FULL_STACK',businessApiMocked:false,credentialsOrCookiesExported:false},null,2),{flag:'wx'});
    await Promise.allSettled(contexts.map(context=>context.close()));
  }
});
