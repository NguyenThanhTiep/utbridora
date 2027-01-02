import {test,expect} from '@playwright/test';
import {actor,id,receipt,root,run,screenshot} from './native-support';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';

test('G6A1 R-JVM saved linked plan and real JDBC-authenticated browser session survive owned JVM replacement',async({browser})=>{
  test.setTimeout(180000);const manager=await actor(browser,'coordinator@example.test');
  const linked=JSON.parse(fs.readFileSync(path.join(root,'E03_LINKED_SCREENING_PLAN.json'),'utf8'));
  const headers={'X-G6A1-Control':'G6A1-SYNTHETIC-CONTROL'};
  const cookieHash=async()=>createHash('sha256').update((await manager.context.cookies()).filter(c=>c.httpOnly).map(c=>c.name+'='+c.value).sort().join(';')).digest('hex');
  try{
    const starts=fs.readdirSync(path.join(root,'runtime-data')).filter(n=>/^fixture-start-.*json$/.test(n)).map(n=>path.join(root,'runtime-data',n)).sort((a,b)=>fs.statSync(b).mtimeMs-fs.statSync(a).mtimeMs);
    const before=JSON.parse(fs.readFileSync(starts[0],'utf8'));
    const planResponse=await manager.context.request.get('/api/v1/screening/plans/'+linked.plan.id);expect(planResponse.status()).toBe(200);const saved=await planResponse.json(),cookiesBefore=await cookieHash();
    await manager.page.goto('/tuyen-chon');await manager.page.getByRole('button',{name:'Kế hoạch tuyển chọn',exact:true}).click();
    await manager.page.getByRole('button').filter({hasText:/· 2 vòng bắt buộc/}).click();await screenshot(manager.page,'R-JVM-saved-before');
    receipt('restart-ready',{before,savedPlanId:saved.id,cookieHash:cookiesBefore,classification:'BROWSER_FULL_STACK',operatorAction:'Replace only owned B4 JVM with B5, seed=false, same UUID-pinned isolated database'});
    let after:Record<string,unknown>={};
    await expect.poll(async()=>{
      try{
        const me=await manager.context.request.get('/api/v1/auth/me',{timeout:6000});if(me.status()!==200)return 'WAITING';
        const result=await manager.context.request.get('/api/v1/screening/__g6a1/meta',{headers,timeout:6000});if(result.status()!==200)return 'WAITING';
        after=await result.json();return typeof after.instance==='string'&&after.instance!==before.instance?after.instance:'WAITING';
      }catch{return 'WAITING';}
    },{timeout:120000,intervals:[500,1000,2000]}).toMatch(/^[a-f0-9-]{36}$/);
    const me=await manager.context.request.get('/api/v1/auth/me');expect(me.status()).toBe(200);expect((await me.json()).userId).toBe(id(3));
    expect(await cookieHash()).toBe(cookiesBefore);
    const actual=await manager.context.request.get('/api/v1/screening/plans/'+saved.id);expect(actual.status()).toBe(200);expect(await actual.json()).toEqual(saved);
    await manager.page.reload();await manager.page.getByRole('button',{name:'Kế hoạch tuyển chọn',exact:true}).click();await manager.page.getByRole('button').filter({hasText:/· 2 vòng bắt buộc/}).click();
    await expect(manager.page.getByRole('region',{name:'Chi tiết kế hoạch tuyển chọn',exact:true})).toBeVisible();
    receipt('restart-result',{before,after,savedPlanId:saved.id,unchangedSavedPlan:true,sameAuthenticatedSession:true,cookieHash:cookiesBefore,credentialsExported:false});await screenshot(manager.page,'R-JVM-saved-after');
  }finally{await manager.context.close();}
});
