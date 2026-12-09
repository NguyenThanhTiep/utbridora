import {test,expect} from '@playwright/test';import {readRoute,routeHref} from '../../src/routing/routes';
const id='33333333-3333-4333-8333-333333333333';
for(const ownerType of ['GROUP','SCREENING_CASE','FREELANCE_AGREEMENT'])test('round trip authorized-owner route '+ownerType,()=>{const r=readRoute('/trao-doi',`?ownerType=${ownerType}&ownerId=${id}`);expect(r.kind).toBe('workspace');expect(routeHref(r)).toBe(`/trao-doi?ownerType=${ownerType}&ownerId=${id}`);});
for(const query of ['?ownerType=OTHER&ownerId='+id,'?ownerType=GROUP&ownerId=invalid','?ownerType=GROUP&ownerId='+id+'&ownerId='+id,'?ownerType=GROUP&ownerId='+id+'&redirect=https://evil.test','?ownerId='+id])test('reject unsafe conversation route '+query,()=>expect(readRoute('/trao-doi',query)).toEqual({kind:'not-found'}));
