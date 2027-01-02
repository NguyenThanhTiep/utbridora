import {test,expect} from '@playwright/test';
import {screens} from '../../src/navigation/catalog';
import {childDestinations} from '../../src/navigation/placements';
import {buildNavigation,navigationContextKey,type NavigationFact} from '../../src/navigation/model';
import {schoolAccountSections,schoolSidebarOrder,schoolSupplementaryIds} from '../../src/navigation/schoolMenu';
import {view} from '../../src/routing/routes';

const context={audience:'school' as const,orgId:'school',termId:'term'};
const contextKey=navigationContextKey('viewer',context);
const entryIds=screens.map(s=>s.id);
const facts=Object.fromEntries([...entryIds,...childDestinations.map(c=>c.id)].map(id=>[id,{contextKey,status:'entry',source:'synthetic-current-scope'} as NavigationFact]));
const build=(overrides:Record<string,NavigationFact>={})=>buildNavigation({viewerId:'viewer',context,entryIds,facts:{...facts,...overrides},currentRoute:view('school',{portalPage:'matching',orgId:'school',termId:'term'})});

test('school menu follows the complete demo order independently of catalogue order',()=>{
  const model=build();
  expect(model.groups.map(g=>g.id)).toEqual(['overview','students','partners','opportunities','internship','reports']);
  for(const group of model.groups)expect(group.items.map(n=>n.id)).toEqual(schoolSidebarOrder[group.id]);
  expect(model.groups.find(g=>g.id==='opportunities')?.title).toBe('Tuyển chọn');
});

test('every moved school entry has exactly one reachable account destination',()=>{
  const model=build(),sidebar=model.groups.flatMap(g=>g.items);
  expect(model.supplementary.map(n=>n.id).sort()).toEqual([...schoolSupplementaryIds].sort());
  const account=[...model.supplementary,...model.personal];
  for(const section of schoolAccountSections)for(const id of section.ids){
    expect(sidebar.some(n=>n.id===id)).toBe(false);
    expect(account.filter(n=>n.id===id&&n.route!==null)).toHaveLength(1);
  }
});

test('moved entries retain scoped states and revocation is still hidden',()=>{
  for(const status of ['loading','error','choose-scope','no-scope','unavailable'] as const){
    const model=build({'organization-operations':{contextKey,status,source:'mandate-api'}});
    const node=model.supplementary.find(n=>n.id==='organization-operations');
    if(status==='unavailable')expect(node).toBeUndefined();else expect(node?.status).toBe(status);
  }
  expect(build({'permission-management':{contextKey:'another-viewer',status:'entry',source:'stale'}}).supplementary.find(n=>n.id==='permission-management')?.status).toBe('loading');
});

test('demo reordering preserves current school and term and does not add mutation authority',()=>{
  const model=build();
  for(const node of model.groups.flatMap(g=>g.items)){
    if(node.screen==='school')expect(node.route).toMatchObject({orgId:'school',termId:'term'});
    expect(node).not.toHaveProperty('canMutate');
  }
});
