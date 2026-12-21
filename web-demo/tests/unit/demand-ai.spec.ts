import {test,expect} from '@playwright/test';
import {AiPreviewSession} from '../../src/ai/AiPreviewSession';
import {initialForm,skillRow} from '../../src/modules/cooperation/demand/form';
import {compatibleDraft,draftDurationConflict,draftFields,draftRowState,draftSkills,draftSkillText,formValues,setDraftFields,validDraftField,type DemandDraft} from '../../src/modules/cooperation/demand/aiDraft';
import {readRoute,routeHref} from '../../src/routing/routes';
import {nextAdvice} from '../../src/modules/cooperation/nextSteps';
const example:DemandDraft={mode:'gemini',status:'SUCCESS',contextVersion:'synthetic',fields:{quantity:'20',description:'Synthetic original',title:'Backend Java'},required:[{skillCode:'SPRING_BOOT',minLevel:null,minYearsPractice:null},{skillCode:'MYSQL',minLevel:null,minYearsPractice:null}],preferred:[{skillCode:'DOCKER',minLevel:null,minYearsPractice:null}],majorCodes:[],durationWeeks:12,supportVndPerMonth:3000000,missing:['startDate','endDate','deadline'],conflicts:[],notices:[]};
test('G3A maps canonical required and preferred structures compatible with F09',()=>{const fields=draftFields(example),next=setDraftFields(initialForm(null),fields);expect(next.quantity).toBe('20');expect(next.required.map(s=>s.skillCode)).toEqual(['SPRING_BOOT','MYSQL']);expect(next.preferred.map(s=>s.skillCode)).toEqual(['DOCKER']);expect(next.startDate).toBe('');expect(next.deadline).toBe('');expect(formValues(next).required).toBe(JSON.stringify(example.required));});
test('G3A no unknown or authorization field can be applied',()=>{expect(draftFields({...example,fields:{...example.fields,state:'READY',organizationId:'foreign'}})).not.toHaveProperty('state');const original=initialForm(null);expect(setDraftFields(original,{state:'READY',organizationId:'foreign'})).toEqual(original);});
test('G3A empty catalog proposals never erase existing skill choices',()=>{const fields=draftFields({...example,required:[],preferred:[],majorCodes:[]});expect(fields).not.toHaveProperty('required');expect(fields).not.toHaveProperty('preferred');expect(fields).not.toHaveProperty('majorCodes');});
test('G3A applying one field retains all other inputs',()=>{const form={...initialForm(null),description:'User description'};const next=setDraftFields(form,{quantity:'20'});expect(next.description).toBe('User description');expect(next.quantity).toBe('20');expect(form.quantity).toBe('1');});
test('G3A rejects invalid fields before apply all',()=>{for(const value of ['0','5001','1.5','-1','abc'])expect(validDraftField('quantity',value)).toBe(false);expect(validDraftField('title','x'.repeat(201))).toBe(false);expect(validDraftField('description','')).toBe(false);expect(validDraftField('startDate','unknown')).toBe(false);});
test('G3A edited preview cannot apply rolled-over calendar dates or malformed skill rows',()=>{expect(validDraftField('startDate','2027-02-31')).toBe(false);for(const value of ['[null]','[1]','[{}]','[{"skillCode":"MYSQL","minLevel":6}]','[{"skillCode":"MYSQL","minYearsPractice":-1}]'])expect(validDraftField('required',value)).toBe(false);});
test('G3A duplicate skill across required/preferred is blocked',()=>{const form=initialForm(null);form.preferred=[skillRow({skillCode:'MYSQL',minLevel:null,minYearsPractice:null})];expect(compatibleDraft(form,{required:JSON.stringify(example.required)})).toBe(false);});
test('G3A date range validation is retained when applying a single date',()=>{expect(compatibleDraft({...initialForm(null),endDate:'2027-01-01'},{startDate:'2027-02-01'})).toBe(false);});
test('G3A edit during generation cannot be overwritten',()=>{const session=new AiPreviewSession<DemandDraft>();session.syncScope('org:term:v1');const ticket=session.begin({title:'Before',quantity:'1'});session.finish(ticket,example,draftFields(example));expect(session.canApply('title','Edited')).toBe(false);expect(session.apply('quantity','1')).toBe('20');expect(session.apply('quantity','1')).toBeUndefined();});
test('G3A late context, version or permission response is ignored',()=>{for(const key of ['org2','term2','version2','role2']){const s=new AiPreviewSession<DemandDraft>();s.syncScope('original');const t=s.begin({title:'Before'});s.syncScope(key);expect(s.finish(t,example,draftFields(example))).toBe(false);expect(s.preview).toBeUndefined();}});
test('G3A cancel and regenerate discard old response',()=>{const s=new AiPreviewSession<DemandDraft>();const old=s.begin({title:''});s.cancel();const current=s.begin({title:''});expect(s.finish(old,example,draftFields(example))).toBe(false);expect(s.finish(current,example,draftFields(example))).toBe(true);});
test('G3A screening deep link roundtrips an exact cooperation ID',()=>{const id='00000000-0000-4000-8000-000000000005';const route=readRoute('/tuyen-chon','?cooperationId='+id,'');expect(route).toMatchObject({kind:'workspace',screen:'screening',cooperationId:id});expect(routeHref(route)).toBe('/tuyen-chon?cooperationId='+id);});
test('G3A rejects forged or ambiguous screening targets',()=>{for(const q of ['?cooperationId=forged','?cooperationId=00000000-0000-4000-8000-000000000005&recordId=00000000-0000-4000-8000-000000000006','?cooperationId=1&cooperationId=2'])expect(readRoute('/tuyen-chon',q,'')).toEqual({kind:'not-found'});});
test('G3A malformed or unsafe AI06 responses cannot crash the surrounding form',()=>{for(const value of [null,{}, {content:[]},{source:'gemini',summary:'unsafe',actions:[]},{source:'java',summary:'unsafe',actions:[{code:'OPEN_SCREENING',label:'x',targetId:'x',href:'//outside.test'}]}])expect(()=>nextAdvice(value)).toThrow();expect(nextAdvice({source:'java',summary:'Chờ duyệt',actions:[]})).toEqual({source:'java',summary:'Chờ duyệt',actions:[]});});
test('G3A skill comparison shows existing thresholds without exposing internal JSON',()=>{const text=draftSkillText(JSON.stringify([{skillCode:'MYSQL',minLevel:4,minYearsPractice:2}]),{MYSQL:'MySQL'});expect(text).toContain('MySQL · Mức 4 · 2 năm');expect(text).not.toContain('skillCode');expect(text).not.toContain('minLevel');expect(draftSkillText('[]')).toBe('Chưa chọn');});

test('G3A1 skill names and threshold badges retain canonical codes only as references',()=>{
  expect(draftSkills(JSON.stringify(example.required),{SPRING_BOOT:'Spring Boot',MYSQL:'MySQL'})?.map(s=>s.name)).toEqual(['Spring Boot','MySQL']);
  expect(draftSkillText(JSON.stringify(example.required))).not.toContain('SPRING_BOOT');
  expect(draftSkills('[null]',{})).toBeNull();expect(draftSkillText('bad-json')).toBe('Cần kiểm tra dữ liệu kỹ năng');
});
test('G3A1 preview distinguishes all row states without relaxing validation',()=>{
  let form=initialForm(null);const s=new AiPreviewSession<DemandDraft>(),ticket=s.begin(formValues(form));s.finish(ticket,example,draftFields(example));
  expect(draftRowState(s,form,'title','Backend Java')).toBe('pending');
  expect(draftRowState(s,form,'title','')).toBe('missing');
  expect(draftRowState(s,form,'quantity','5001')).toBe('review');
  expect(draftRowState(s,form,'quantity','1')).toBe('same');
  expect(draftRowState(s,{...form,title:'Đang sửa'},'title','Backend Java')).toBe('changed');
  s.apply('title',form.title);form=setDraftFields(form,{title:'Backend Java'});
  expect(s.appliedCount).toBe(1);expect(draftRowState(s,form,'title','Backend Java')).toBe('applied');
  expect(draftRowState(s,{...form,title:'Sửa sau áp dụng'},'title','Backend Java')).toBe('changed');
  expect(s.canApply('title','Sửa sau áp dụng')).toBe(false);s.cancel();expect(s.appliedCount).toBe(0);
});
for(const [startDate,endDate,weeks,days] of [['2027-02-01','2027-05-01',12,90],['2027-01-01','2027-01-01',1,1],['2028-02-28','2028-03-01',1,3],['2026-12-28','2027-01-03',1,null],['2027-02-01','2027-04-25',12,null]] as const){
  test('G3A1 inclusive date duration '+startDate+' to '+endDate,()=>{const result=draftDurationConflict({startDate,endDate},weeks);if(days===null)expect(result).toBeNull();else expect(result).toMatchObject({days,expectedDays:weeks*7});});
}
test('G3A1 missing, reversed or invalid dates never create a speculative duration',()=>{
  for(const [startDate,endDate] of [['',''],['2027-05-01','2027-02-01'],['2027-02-31','2027-03-20']])expect(draftDurationConflict({startDate,endDate},12)).toBeNull();
  expect(draftDurationConflict({startDate:'2027-02-01',endDate:'2027-05-01'},null)).toBeNull();
});
