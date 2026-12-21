import {test,expect} from '@playwright/test';
import {readRoute,routeHref,view} from '../../src/routing/routes';
test('G3A2L screening plan link preserves both exact identifiers and rejects ambiguous context',()=>{
  const c='11111111-1111-4111-8111-111111111111',p='22222222-2222-4222-8222-222222222222';
  const route=readRoute('/tuyen-chon','?cooperationId='+c+'&planId='+p);
  expect(route).toMatchObject({screen:'screening',cooperationId:c,planId:p});
  expect(routeHref(route)).toBe('/tuyen-chon?cooperationId='+c+'&planId='+p);
  for(const query of ['?planId='+p,'?cooperationId='+c+'&planId=bad','?cooperationId='+c+'&planId='+p+'&planId='+p,'?recordId='+p+'&planId='+p])expect(readRoute('/tuyen-chon',query)).toEqual({kind:'not-found'});
});
test('notification focus survives Reload and navigation without carrying credentials',()=>{
  const id='77777777-7777-4777-8777-777777777777';
  for(const [path,focus] of [['/thuc-tap/nhiem-vu','assignment'],['/trao-doi?ownerType=GROUP&ownerId='+id,'meeting'],['/thuc-tap/bao-cao-danh-gia','case'],['/workspace/evaluations','result']]){
    const url=new URL(path+'#'+focus+'='+id,'https://app.example.test');const route=readRoute(url.pathname,url.search,url.hash);expect(route).toMatchObject({notificationFocus:focus,notificationFocusId:id});expect(routeHref(route)).toContain('#'+focus+'='+id);
  }
  expect(routeHref(readRoute('/tai-khoan','','#token=private'))).toBe('/tai-khoan');
  expect(routeHref(readRoute('/tai-khoan','','#case=not-a-uuid'))).toBe('/tai-khoan');
  expect(routeHref(readRoute('/tai-khoan','','#case='+id+'&returnTo=https://evil.example'))).toBe('/tai-khoan');
});
test('SRS student destinations select the corresponding page and independent tabs',()=>{
  expect(readRoute('/ho-so/nang-luc','?tab=chung-chi')).toMatchObject({screen:'student-capability',capabilityTab:'certificates'});
  expect(readRoute('/loi-moi')).toMatchObject({screen:'student-invitations',studentTab:'invitations'});
  expect(readRoute('/nguyen-vong')).toMatchObject({screen:'student-invitations',studentTab:'preferences'});
  expect(routeHref(readRoute('/ho-so/ky-nang'))).toBe('/ho-so');
});
test('malformed identifiers, duplicate state and pages belonging to the other portal are not found',()=>{
  for(const [path,query] of [['/school/statistics',''],['/enterprise/students',''],['/workspace/cases/not-a-uuid',''],['/co-hoi/not-a-uuid',''],['/enterprise/cooperations','?orgId=a&orgId=b'],['/ho-so/nang-luc','?tab=cv&tab=du-an'],['/workspace/cases/77777777-7777-4777-8777-777777777777','?followup=delete'],['//evil.example','']])
    expect(readRoute(path,query)).toEqual({kind:'not-found'});
});
test('external return URL and credentials never become a serialized destination',()=>{
  const href=routeHref(readRoute('/enterprise/overview','?returnTo=https://evil.example&token=private&password=private'));
  expect(href).toBe('/enterprise/overview');
  expect(routeHref(readRoute('/reset-password','?token=private'))).toBe('/reset-password');
});
test('Case followup and portal context survive a route round trip without granting permissions',()=>{
  const id='77777777-7777-4777-8777-777777777777';
  for(const route of [view('internship-case',{caseId:id,followup:'quality'}),view('school',{portalPage:'cooperations',orgId:id,termId:id,recordId:id}),view('internship',{section:'cases'}),view('student-invitations',{studentTab:'preferences',detailId:id})]){
    const url=new URL(routeHref(route),'https://app.example.test');expect(readRoute(url.pathname,url.search)).toEqual(route);
  }
});
