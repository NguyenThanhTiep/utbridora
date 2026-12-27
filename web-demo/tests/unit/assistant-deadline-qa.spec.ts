import {expect,test} from '@playwright/test';
import {assistantQaDeadlineEnabled,REQUEST_TIMEOUT_MS,RequestTimeoutError,withAssistantQaDeadline,withRequestDeadline} from '../../src/requestDeadline';
test('55s requires exact internal assistant route and explicit dev opt-in',()=>{
 expect(REQUEST_TIMEOUT_MS).toBe(30_000);
 expect(assistantQaDeadlineEnabled('/assistant/chat',true,'true')).toBe(true);
 for(const [path,dev,flag] of [['/assistant/chat',false,'true'],['/assistant/chat',true,undefined],['/assistant/chat',true,'false'],['/assistant/chat?timeout=55',true,'true'],['/auth/csrf',true,'true']] as const)
   expect(assistantQaDeadlineEnabled(path,dev,flag)).toBe(false);
});
test('scaled actual timer chooses 55s override rather than default30s and never retries',async()=>{
 const original=globalThis.setTimeout;
 const timers:number[]=[];
 globalThis.setTimeout=((callback:(...args:unknown[])=>void,ms?:number,...args:unknown[])=>{
   if(ms===30_000||ms===55_000){timers.push(ms);return original(callback,ms/1000,...args);}
   return original(callback,ms,...args);
 }) as typeof setTimeout;
 try {
   let calls=0;
   const pending=(init:RequestInit)=>{calls++;return new Promise((_resolve,reject)=>init.signal?.addEventListener('abort',()=>reject(init.signal?.reason),{once:true}));};
   await expect(withRequestDeadline({method:'POST'},pending)).rejects.toBeInstanceOf(RequestTimeoutError);
   await expect(withAssistantQaDeadline({method:'POST'},pending)).rejects.toBeInstanceOf(RequestTimeoutError);
   expect(timers).toEqual([30_000,55_000]);expect(calls).toBe(2);
 } finally {globalThis.setTimeout=original;}
});
test('explicit cancellation beats optional deadline and preserves original reason',async()=>{
 const controller=new AbortController();const reason=new DOMException('caller cancelled','AbortError');let calls=0;
 const result=withAssistantQaDeadline({signal:controller.signal},async init=>{
   calls++;return new Promise((_resolve,reject)=>init.signal?.addEventListener('abort',()=>reject(init.signal?.reason)));
 });
 controller.abort(reason);await expect(result).rejects.toBe(reason);expect(calls).toBe(1);
});
