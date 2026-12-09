import {expect,type Page} from '@playwright/test';

/** Auth data stays in HttpOnly cookies; only activity time and explicit form drafts may be stored. */
export async function expectNoStoredCredentials(page:Page,forbiddenValues:string[]=[]){
  const snapshot=await page.evaluate(()=>({
    now:Date.now(),local:Object.entries(localStorage),session:Object.entries(sessionStorage),
  }));
  for(const [key,value] of snapshot.local){
    expect(key).toMatch(/^utbridora:activity:.+$/);
    expect(value).toMatch(/^\d{13}$/);
    expect(Number(value)).toBeLessThanOrEqual(snapshot.now+5000);
  }
  for(const [key,value] of snapshot.session){
    expect(key).toMatch(/^utbridora:form-draft:.+$/);
    const draft=JSON.parse(value) as {savedAt:number;fields:Record<string,unknown>};
    expect(Object.keys(draft).sort()).toEqual(['fields','savedAt']);
    expect(Number.isFinite(draft.savedAt)).toBe(true);
    expect(draft.savedAt).toBeLessThanOrEqual(snapshot.now+5000);
    for(const [field,text] of Object.entries(draft.fields)){
      expect(typeof text).toBe('string');
      expect(field).not.toMatch(/password|mật khẩu|token|secret|csrf|idempotency|expected.?version|security.?version|mã xác nhận/i);
      const identity=JSON.parse(field) as unknown[];
      expect(identity).toHaveLength(5);
      expect(['INPUT','TEXTAREA','SELECT']).toContain(identity[2]);
    }
  }
  const stored=JSON.stringify([snapshot.local,snapshot.session]);
  for(const value of forbiddenValues.filter(Boolean))expect(stored).not.toContain(value);
}
