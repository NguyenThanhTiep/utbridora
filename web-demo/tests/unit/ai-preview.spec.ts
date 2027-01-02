import {test,expect} from '@playwright/test';
import {AiPreviewSession} from '../../src/modules/internship/AiPreviewSession';
const create=()=>{const s=new AiPreviewSession<{mode:string}>();s.syncScope('case-a/week-a/version1/mentor');return s;};
for(const mode of ['gemini','ollama','local-fallback']) test(`${mode}: explicit apply preserves drafts until the selected field is applied`,()=>{
  const s=create(), fields={work:'Manual work',issue:'Manual issue'}, t=s.begin(fields);
  expect(s.finish(t,{mode},{work:'Suggestion',issue:'Another suggestion'})).toBe(true);
  expect(fields).toEqual({work:'Manual work',issue:'Manual issue'});
  expect(s.apply('work',fields.work)).toBe('Suggestion');expect(fields.issue).toBe('Manual issue');
  expect(s.apply('work',fields.work)).toBeUndefined();expect(s.canApply('issue',fields.issue)).toBe(true);
});
test('editing while waiting or after completion prevents an overwrite',()=>{
  const s=create(),t=s.begin({comment:'Before'});s.finish(t,{mode:'gemini'},{comment:'AI'});
  expect(s.apply('comment','Edited while waiting')).toBeUndefined(); expect(s.preview?.fields.comment).toBe('AI');
});
for(const scope of ['other-case','other-group','other-week','other-version','other-permission','other-choice']) test(`late reply is discarded after ${scope}`,()=>{
  const s=create(),t=s.begin({comment:'Mine'});s.syncScope(scope);
  expect(t.signal.aborted).toBe(true);expect(s.finish(t,{mode:'gemini'},{comment:'Stale'})).toBe(false);expect(s.preview).toBeUndefined();
});
test('cancel and regenerate invalidate both success and failure from the previous call',()=>{
  const s=create(),old=s.begin({comment:'Before'});s.cancel();const next=s.begin({comment:'Current'});
  expect(s.fail(old,'Old failure')).toBe(false);expect(s.finish(old,{mode:'gemini'},{comment:'Stale'})).toBe(false);
  expect(s.finish(next,{mode:'local-fallback'},{comment:'New'})).toBe(true);s.edit('comment','Edited suggestion');expect(s.apply('comment','Current')).toBe('Edited suggestion');
});
test('provider failure leaves the input available and never supplies an apply value',()=>{
  const s=create(),before={comment:'User data'},t=s.begin(before);expect(s.fail(t,'Unavailable')).toBe(true);
  expect(before.comment).toBe('User data');expect(s.apply('comment',before.comment)).toBeUndefined();expect(s.error).toBe('Unavailable');
});
