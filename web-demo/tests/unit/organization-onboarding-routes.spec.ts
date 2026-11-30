import {test,expect} from '@playwright/test';
import {readRoute,routeHref,view} from '../../src/routing/routes';
test('organization routes round trip with no token or redirect in serialized state',()=>{
  const id='77777777-7777-4777-8777-777777777777';
  for(const route of [view('onboarding'),view('onboarding',{recordId:'new'}),view('onboarding',{recordId:id}),view('onboarding',{recordId:id,detailId:'history'})]) {
    const href=routeHref(route);expect(readRoute(href)).toEqual(route);
  }
  expect(routeHref(readRoute('/xac-thuc-email-to-chuc','?token=secret&returnTo=https://other.test'))).toBe('/xac-thuc-email-to-chuc');
  expect(readRoute('/dang-ky-to-chuc')).toEqual({kind:'organization-auth',verify:false});
  expect(readRoute('/onboarding/applications/new/history')).toEqual({kind:'not-found'});
  expect(readRoute('/onboarding/applications/not-a-uuid')).toEqual({kind:'not-found'});
});
test('review, setup, membership and governance deep links retain their explicit scope',()=>{
  const id='77777777-7777-4777-8777-777777777777';
  for(const route of [view('organization-review',{recordId:id}),view('organization-governance',{recordId:id}),view('organization-operations',{recordId:id}),view('organization-operations',{recordId:id,detailId:'delegations'}),view('organization-operations',{orgId:id,detailId:'members'}),view('organization-lifecycle',{orgId:id}),view('organization-nominations'),view('organization-invitations')])expect(readRoute(routeHref(route))).toEqual(route);
  expect(readRoute('/school/setup/terms/not-a-uuid')).toEqual({kind:'not-found'});
  expect(readRoute('/admin/sensitive-decisions/'+id,'?approved=true&token=secret')).toEqual(view('organization-governance',{recordId:id}));
  expect(routeHref(readRoute('/onboarding/member-invitations/'+id,'?token=secret'))).toBe('/onboarding/member-invitations/'+id);
});
