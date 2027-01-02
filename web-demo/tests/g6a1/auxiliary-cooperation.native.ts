import {test,expect} from '@playwright/test';import {actor,command,id,receipt,root,screenshot} from './native-support';import fs from 'node:fs';import path from 'node:path';
test('G6A1 auxiliary pending cooperation is created by actual owners for S06 S07',async({browser})=>{
 const a=await actor(browser,'hr@example.test');try{
 const saved=JSON.parse(fs.readFileSync(path.join(root,'E01_LINKED_DEMAND.json'),'utf8')),data={...saved.data,title:'AUX G6A1 kiểm tra chờ trường duyệt 24-12'};
 const demand=JSON.parse(fs.readFileSync(path.join(root,'AUX_COOP24-demand-created.json'),'utf8'));
 const submitted=await command(a.context,'POST','/enterprise/demands/submit-with-cooperation',{demandId:demand.demandId,expectedDemandVersion:demand.version},{'X-Organization-Id':id(12)},'a9d1719b-28dd-40bb-8c1d-5bad62702733');expect(submitted.status()).toBe(200);const result=await submitted.json();receipt('submitted',result);
 fs.writeFileSync(path.join(root,'AUX_COOP24_PENDING.json'),JSON.stringify({demand,result,provenance:'Actual owner HTTP create+submit; auxiliary for pending UI. Not E01-E07 provenance.'},null,2),{flag:'wx'});
 }finally{await a.context.close();}
});