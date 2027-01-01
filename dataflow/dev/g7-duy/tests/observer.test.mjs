import {test} from 'node:test';
import assert from 'node:assert/strict';
import {publicRoute,publicConsole} from '../browser-observer.mjs';
import {createRedactor} from '../redact.mjs';
test('telemetry retains route/status identity without UUID or query credentials',()=>{
  const value=publicRoute('https://localhost:19460/api/v1/cases/12345678-1234-1234-1234-123456789abc?token=CANARY_QUERY&view=overview');
  assert.equal(value.path,'/api/v1/cases/:id');assert.deepEqual(value.queryKeys,['token','view']);assert(!JSON.stringify(value).includes('CANARY_QUERY'));
});
test('telemetry removes header and URL secret canaries while retaining the diagnostic',()=>{
  const result=publicConsole('TLS failed\ncookie: SESSION=CANARY_SESSION\nx-csrf-token: CANARY_CSRF\nhttps://localhost/api?token=CANARY_QUERY',createRedactor());
  assert(result.includes('TLS failed'));for(const canary of ['CANARY_SESSION','CANARY_CSRF','CANARY_QUERY'])assert(!result.includes(canary));
});
