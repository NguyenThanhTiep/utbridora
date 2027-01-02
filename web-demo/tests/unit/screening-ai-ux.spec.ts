import {test,expect} from '@playwright/test';
import {planErrors,saveReasons,storageLabel} from '../../src/modules/screening/aiUx';
import type {AiSpec} from '../../src/modules/screening/aiDraft';
const spec:AiSpec={roundNo:1,method:'INTERVIEW',durationMinutes:30,templateId:null,focus:'API'};
const window=()=>{const t=Date.now()+3600000;return {opensAt:new Date(t).toISOString(),activityClosesAt:new Date(t+3600000).toISOString(),decisionDueAt:new Date(t+5400000).toISOString(),closesAt:new Date(t+7200000).toISOString()};};
const fields={'r1.title':'Phỏng vấn API','r1.objective':'Đối chiếu năng lực','r1.criteria':'Có căn cứ'};
test('G3B1 valid current contract has no save reason',()=>{expect(planErrors(1,[spec],window(),fields)).toEqual({});expect(saveReasons({},false,false)).toEqual([]);});
test('G3B1 number and fractional duration errors name their exact fields',()=>{const e=planErrors(6,[{...spec,durationMinutes:15.5}],window(),fields);expect(e.count).toContain('1 đến 5');expect(e['r1.duration']).toContain('số nguyên');});
test('G3B1 missing published template belongs to the written round field',()=>{expect(planErrors(1,[{...spec,method:'WRITTEN'}],window(),fields)['r1.template']).toContain('mẫu đề đã phát hành');});
test('G3B1 empty focus and invalid criteria have separate inline errors',()=>{const e=planErrors(1,[{...spec,focus:''}],window(),{...fields,'r1.criteria':''});expect(e['r1.focus']).toContain('trọng tâm');expect(e['r1.criteria']).toContain('1–10');});
test('G3B1 15 minute gap names decisionDueAt while 30 minutes is valid',()=>{const w=window();w.decisionDueAt=new Date(Date.parse(w.activityClosesAt)+900000).toISOString();expect(planErrors(1,[spec],w,fields).decisionDueAt).toContain('30 phút');expect(planErrors(1,[spec],window(),fields).decisionDueAt).toBeUndefined();});
test('G3B1 reversed close and past activity remain blocked',()=>{const w=window();expect(planErrors(1,[spec],{...w,closesAt:w.opensAt},fields).closesAt).toBeTruthy();expect(planErrors(1,[spec],{...w,activityClosesAt:new Date(0).toISOString()},fields).activityClosesAt).toBeTruthy();});
test('G3B1 advisory objective is still required by unchanged draft DTO',()=>{const e=planErrors(1,[spec],window(),{...fields,'r1.objective':''});expect(e['r1.objective']).toContain('chỉ tham khảo');expect(saveReasons(e,false,false)[0]).toContain('Mục tiêu');});
for(const f of ['r1.title','r1.objective','r2.objective','questions','scoring'])test('G3B1 marks session-only '+f,()=>{expect(storageLabel(f)).toContain('Chỉ tham khảo trong phiên');});
for(const f of ['r2.title','r1.criteria','r2.criteria','title','instructions'])test('G3B1 marks explicit-save field '+f,()=>{expect(storageLabel(f)).toContain('Được lưu');});
test('G3B1 saved and pending explanations do not claim publication',()=>{expect(saveReasons({},true,false)[0]).toContain('chưa phát hành');expect(saveReasons({},false,true)[0]).toContain('đối chiếu');});

test('G3B1 published template duration mismatch is an inline duration error',()=>{const e=planErrors(1,[{...spec,method:'WRITTEN',templateId:'published',durationMinutes:30}],window(),fields,[{id:'published',title:'Java SQL',state:'PUBLISHED',version:1,answerMode:'TEXT',durationMinutes:45}]);expect(e['r1.duration']).toContain('45 phút');expect(e['r1.template']).toBeUndefined();});
