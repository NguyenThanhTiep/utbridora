import {test,expect} from '@playwright/test';
import {readRoute,routeHref,view} from '../../src/routing/routes';
const id='11111111-1111-4111-8111-111111111111';
test('Freelance project and offer deep links round trip as view-only routes',()=>{for(const resourceType of ['PROJECT','APPLICATION','OFFER','AGREEMENT'] as const){const route=view('freelance',{recordId:id,resourceType});expect(readRoute('/freelance',new URL(routeHref(route),'https://example.test').search)).toEqual(route);}expect(readRoute('/freelance')).toEqual(view('freelance'));});
test('Freelance rejects duplicate, malformed and unknown link inputs',()=>{for(const q of ['?resourceType=OFFER','?recordId=bad','?recordId='+id+'&resourceType=ADMIN','?recordId='+id+'&recordId='+id,'?redirect=https://example.test','?resourceType=PROJECT&resourceType=OFFER&recordId='+id])expect(readRoute('/freelance',q)).toEqual({kind:'not-found'});});
