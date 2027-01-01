import {test} from 'node:test';
import assert from 'node:assert/strict';
import {publicRoute,publicConsole,createBrowserObserver,publicCsrfConflictCode} from '../browser-observer.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createRedactor} from '../redact.mjs';
test('telemetry retains route/status identity without UUID or query credentials',()=>{
  const value=publicRoute('https://localhost:19460/api/v1/cases/12345678-1234-1234-1234-123456789abc?token=CANARY_QUERY&view=overview');
  assert.equal(value.path,'/api/v1/cases/:id');assert.deepEqual(value.queryKeys,['token','view']);assert(!JSON.stringify(value).includes('CANARY_QUERY'));
});
test('telemetry removes header and URL secret canaries while retaining the diagnostic',()=>{
  const result=publicConsole('TLS failed\ncookie: SESSION=CANARY_SESSION\nx-csrf-token: CANARY_CSRF\nhttps://localhost/api?token=CANARY_QUERY',createRedactor());
  assert(result.includes('TLS failed'));for(const canary of ['CANARY_SESSION','CANARY_CSRF','CANARY_QUERY'])assert(!result.includes(canary));
});
test('repeated milestone names preserve separate screenshot references',async()=>{
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'g7-observer-'));
  try {
    const observer=createBrowserObserver({directory,mode:'canary',attempt:'unique',sourceCommit:'synthetic',scriptSha256:'synthetic',scrub:text=>text});
    const page={isClosed:()=>false,evaluate:async()=>({viewport:{width:1366,height:768}}),screenshot:async()=>{},url:()=> 'https://localhost/canary'};
    const first=await observer.capture('same-milestone',page),second=await observer.capture('same-milestone',page);
    assert.notEqual(first.image,second.image);observer.finish('CONTRACT_SIMULATION');
  } finally {
    assert.equal(path.dirname(path.resolve(directory)),path.resolve(os.tmpdir()));assert(path.basename(directory).startsWith('g7-observer-'));
    fs.rmSync(directory,{recursive:true});
  }
});
test('CSRF diagnostic retains only allowlisted error codes, never arbitrary body values',()=>{
  assert.equal(publicCsrfConflictCode({error:'CONFLICT',message:'CANARY_PRIVATE_MESSAGE'}),'CONFLICT');
  assert.equal(publicCsrfConflictCode({error:{code:'CSRF_INVALID'}}),'CSRF_INVALID');
  assert.equal(publicCsrfConflictCode({error:'CANARY_PRIVATE_VALUE'}),'UNKNOWN_ERROR_CODE');
});
