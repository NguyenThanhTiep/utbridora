import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRedactor } from '../redact.mjs';
test('Playwright and relay header diagnostics remove synthetic cookie/csrf/bearer canaries', () => {
  const canaries=['CANARY_COOKIE_ONLY','CANARY_CSRF_ONLY','CANARY_BEARER_ONLY','CANARY_PASSWORD_ONLY'];
  const message='route.fetch TLS failed\n - cookie: SESSION='+canaries[0]+'\n - x-csrf-token: '+canaries[1]+
    '\n - authorization: Bearer '+canaries[2]+'\npassword '+canaries[3];
  const output=createRedactor([canaries[3]])(message);
  for(const canary of canaries)assert(!output.includes(canary));
  assert(output.includes('TLS failed')); assert(output.includes('[REDACTED]'));
});
test('JSON-style header diagnostics and set-cookie are redacted without actual credentials',()=>{
  const output=createRedactor()('"cookie":"SESSION=CANARY_A"\nset-cookie: SESSION=CANARY_B; Secure\nX-CSRF-TOKEN=CANARY_C');
  assert(!/CANARY_[ABC]/.test(output));
});
