import {test,expect} from '@playwright/test';
import {readCase} from '../../src/modules/internship/cases';
import {WorkspaceScopeError} from '../../src/modules/internship/api';
import type {Me,Grant} from '../../src/api';
import type {ContextAssignment} from '../../src/modules/internship/types';
const me:Me={userId:'mentor-a',email:'mentor@example.invalid',displayName:'Mentor',memberships:[{role:'ENTERPRISE',organizationId:'enterprise'}]};
const grants:Grant[]=[{role:'ENTERPRISE',organizationId:'enterprise',permissions:['t3:workspace:read']}];
const assignment=(userId=me.userId):ContextAssignment=>({id:'assignment-'+userId,kind:'MENTOR',userId,scope:{schoolOrgId:'school',enterpriseOrgId:'enterprise',termId:'term',groupId:'group',caseId:null},active:true,validFrom:'2020-01-01T00:00:00Z',validUntil:'2090-01-01T00:00:00Z',version:1,grantedBy:'hr',decisionRef:'synthetic'});
const value={caseId:'case',placementId:'placement',schoolOrgId:'school',enterpriseOrgId:'enterprise',termId:'term',state:'IN_PROGRESS',version:2};

test('R2 contract simulation: enterprise deep link selects current assignment before reading a case',async()=>{
  const original=globalThis.fetch,requests:string[]=[];
  globalThis.fetch=async(input,init)=>{requests.push(String(input));if(String(input).endsWith('/context-assignments/me'))return Response.json([assignment()]);expect(new Headers(init?.headers).get('X-Context-Assignment-Id')).toBe('assignment-mentor-a');return Response.json(value);};
  try{expect((await readCase('case',me,grants,new AbortController().signal)).contextAssignmentId).toBe('assignment-mentor-a');expect(requests).toEqual(['/api/v1/t3/context-assignments/me','/api/v1/t3/cases/case']);}finally{globalThis.fetch=original;}
});
test('R2 contract simulation: expired, foreign actor and missing grant never issue a case read',async()=>{
  const original=globalThis.fetch;
  try{for(const [rows,permissions] of [[[{...assignment(),validUntil:'2020-01-02T00:00:00Z'}],grants],[[assignment('other')],grants],[[assignment()],[]]] as [ContextAssignment[],Grant[]][]){let count=0;globalThis.fetch=async input=>{expect(String(input)).toContain('/context-assignments/me');count++;return Response.json(rows);};await expect(readCase('case',me,permissions,new AbortController().signal)).rejects.toBeInstanceOf(WorkspaceScopeError);expect(count).toBe(1);}}finally{globalThis.fetch=original;}
});
test('R2 contract simulation: mismatched response rejected; account switch re-reads assignment without reuse',async()=>{
  const original=globalThis.fetch;let actor=me.userId,mismatch=true,assignmentReads=0;
  globalThis.fetch=async(input,init)=>{if(String(input).endsWith('/context-assignments/me')){assignmentReads++;return Response.json([assignment(actor)]);}expect(new Headers(init?.headers).get('X-Context-Assignment-Id')).toBe('assignment-'+actor);return Response.json({...value,termId:mismatch?'foreign':value.termId});};
  try{await expect(readCase('case',me,grants,new AbortController().signal)).rejects.toBeInstanceOf(WorkspaceScopeError);actor='mentor-b';mismatch=false;expect((await readCase('case',{...me,userId:actor},grants,new AbortController().signal)).contextAssignmentId).toBe('assignment-mentor-b');expect(assignmentReads).toBe(2);}finally{globalThis.fetch=original;}
});
