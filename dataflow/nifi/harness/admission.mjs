import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const exec=promisify(execFile);
export async function run(ctx){const out=[];for(const[name,expected]of [['count-201','RECORD_LIMIT'],['oversize-raw','RAW_LIMIT'],['zero-bytes','EMPTY_BYTES'],['expansion',null]]){
 const r=await exec('powershell.exe',['-NoProfile','-File',path.join(ctx.home,'publish.ps1'),'-Run',ctx.dir,'-Case',name,'-NoStage'],{windowsHide:true,timeout:15000,maxBuffer:2**20});const actual=JSON.parse(r.stdout.trim());
 if(expected){assert.equal(actual.status,'PRODUCER_REJECTED');assert(actual.reason.includes(expected));out.push({name,expected,status:'PASS',verification:'PRODUCER_RUNTIME_VERIFIED_NO_NIFI_API',actual});}
 else{assert(['PUBLISHED','REUSED'].includes(actual.status));const specs=JSON.parse(fs.readFileSync(path.join(ctx.dir,'fixture-spec.json'),'utf8'));const spec=specs.find(x=>x.name===name);const fixture=JSON.parse(fs.readFileSync(path.join(ctx.dir,'fixture-data',spec.generation+'.json'),'utf8'));const bytes=Buffer.byteLength(JSON.stringify(fixture.envelopes));assert(bytes>2*1024*1024);out.push({name,status:'NOT_RUN_API_ADMISSION',producerStatus:actual.status,rawBytes:actual.bytes,lexicalChunkBytes:bytes,verification:'G3A_PURE_PARSER_FIXTURE_MEASUREMENT',expected:'Real API009 rejects CHUNK expansion before successful manifest; do not split/truncate to success',runtimeApi:'NOT_RUN; backend forbidden; historical G3A proof remains separate'});}}
 ctx.save('admission-results.json',out);return out;}
