import {expect,type Page} from '@playwright/test';

/** Auth data stays in HttpOnly cookies; these screens only store the activity time. */
export async function expectNoStoredCredentials(page:Page,forbiddenValues:string[]=[]){
  const snapshot=await page.evaluate(()=>({
    now:Date.now(),local:Object.entries(localStorage),session:Object.entries(sessionStorage),
  }));
  for(const [key,value] of snapshot.local){
    expect(key).toMatch(/^utbridora:activity:.+$/);
    expect(value).toMatch(/^\d{13}$/);
    expect(Number(value)).toBeLessThanOrEqual(snapshot.now+5000);
  }
  expect(snapshot.session).toEqual([]);
  const stored=JSON.stringify([snapshot.local,snapshot.session]);
  for(const value of forbiddenValues.filter(Boolean))expect(stored).not.toContain(value);
}
