import {test,expect} from '@playwright/test';
import {readRoute,routeHref,view} from '../../src/routing/routes';
import {compactId} from '../../src/routing/compactScope';
const org='ed35d222-9aad-5699-8d2b-9ea45bcfbc97',school='5e59fc67-0b23-5196-9623-3ec180c67c4e';
test('short links preserve exact scope and old links canonicalize without changing the selected record',()=>{
  const legacy='/enterprise/proposals?orgId='+org+'&schoolId='+school;
  const short=routeHref(view('demands',{portalPage:'proposals',orgId:org,schoolId:school}));
  expect(short.length).toBeLessThan(legacy.length-25);
  expect(short).toBe('/enterprise/proposals?o=7TXSIpqtVpmNK56kW8-8lw&s=Xln8ZwsjUZaWIz7BgMZ8Tg');
  const u=new URL(short,'https://example.test');
  expect(readRoute(u.pathname,u.search)).toEqual(readRoute('/enterprise/proposals','?orgId='+org+'&schoolId='+school));
});
test('ambiguous or noncanonical encoded scopes are rejected',()=>{
  expect(readRoute('/school/proposals','?o='+compactId(org)+'&orgId='+org)).toEqual({kind:'not-found'});
  expect(readRoute('/school/proposals','?o=bad')).toEqual({kind:'not-found'});
  expect(readRoute('/school/proposals','?o=7TXSIpqtVpmNK56kW8-8lx')).toEqual({kind:'not-found'});
});
