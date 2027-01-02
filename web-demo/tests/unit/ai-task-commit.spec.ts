import {test,expect} from '@playwright/test';
import {ApiError} from '../../src/api';
import {newAttempt,uncertainOutcome} from '../../src/modules/internship/workflow-api';
test('F04 pending attempts freeze nested content and generate a new key only for a new operation',()=>{
  const payload={tasks:[{title:'One',caseIds:['case-a']}]},attempt=newAttempt('/t3/groups/group-a/ai-task-plan/commit','POST',payload);
  payload.tasks[0].title='Changed';payload.tasks[0].caseIds.push('case-b');
  expect(JSON.parse(attempt.body)).toEqual({tasks:[{title:'One',caseIds:['case-a']}]});
  expect(newAttempt(attempt.path,'POST',payload).key).not.toBe(attempt.key);
});
for(const [status,code] of [[409,'IDEMPOTENCY_RESPONSE_EXPIRED'],[409,'IDEMPOTENCY_KEY_REUSED'],[409,'REQUEST_IN_PROGRESS'],[503,'TRANSIENT_FAILURE'],[429,'RATE_LIMITED']] as const)
  test(`F04 ${code} must retain the operation rather than permit a fresh key`,()=>expect(uncertainOutcome(new ApiError(status,'',null,code))).toBe(true));
