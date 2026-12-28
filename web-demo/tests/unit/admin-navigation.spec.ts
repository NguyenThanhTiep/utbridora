import {test,expect} from '@playwright/test';
import type {Grant,Me} from '../../src/api';
import {entryScreens} from '../../src/navigation/entryPoints';
import {buildNavigation,navigationContextKey} from '../../src/navigation/model';
import {readRoute,routeHref,view} from '../../src/routing/routes';

const grant=(role:string,organizationId:string|null,permissions:string[]):Grant=>({role,organizationId,permissions} as Grant);
const me=(grants:Grant[]):Me=>({userId:'viewer',displayName:'Synthetic',email:'synthetic@example.test',memberships:grants.map(({role,organizationId})=>({role,organizationId}))} as Me);
test('delivery entry requires a global ADMIN grant carrying DELIVERY_OPERATE',()=>{
  for(const grants of [[],[grant('ADMIN',null,[])],[grant('ENTERPRISE','org',['DELIVERY_OPERATE'])],[grant('ADMIN','org',['DELIVERY_OPERATE'])]])
    expect(entryScreens(me(grants),grants,view('delivery-operations')).some(n=>n.id==='delivery-operations')).toBe(false);
  const grants=[grant('ADMIN',null,['DELIVERY_OPERATE'])];
  expect(entryScreens(me(grants),grants,view('delivery-operations')).some(n=>n.id==='delivery-operations')).toBe(true);
});
test('Student compact presentation hides skill and discovery shortcuts while keeping opportunities',()=>{
  for(const audience of ['student'] as const){
    const model=buildNavigation({viewerId:'viewer',context:{audience},entryIds:['taxonomy','partner-discovery','screening','freelance']});
    expect(model.groups.flatMap(g=>g.items).map(n=>n.id)).toEqual(['screening','freelance']);
    expect(model.supplementary).toEqual([]);
  }
});
test('discovery proof state remains visible in Admin shortcut and stale facts cannot grant entry',()=>{
  const context={audience:'admin' as const},contextKey=navigationContextKey('viewer',context);
  const model=buildNavigation({viewerId:'viewer',context,entryIds:['partner-discovery','taxonomy'],facts:{
    'partner-discovery':{contextKey,status:'no-scope',source:'email-proof'},
    taxonomy:{contextKey:navigationContextKey('other',context),status:'entry',source:'stale'},
  }});
  expect(model.supplementary.find(n=>n.id==='partner-discovery')?.status).toBe('no-scope');
  expect(model.supplementary.find(n=>n.id==='taxonomy')?.status).toBe('loading');
});
test('Matching keeps its audit group and canonical routes round trip',()=>{
  const context={audience:'admin' as const},contextKey=navigationContextKey('viewer',context);
  const model=buildNavigation({viewerId:'viewer',context,entryIds:['audit','matching-statistics'],facts:{audit:{contextKey,status:'entry',source:'grant'}}});
  expect(model.groups[0].items[0].screen).toBe('audit');
  expect(model.contextual.find(n=>n.screen==='matching-statistics')?.placement.group).toBe('audit');
  for(const screen of ['audit','matching-statistics','delivery-operations','taxonomy','screening','freelance','partner-discovery']){
    const route=view(screen);expect(readRoute(routeHref(route))).toEqual(route);
  }
});
