import {test,expect} from '@playwright/test';
import {readRoute,routeHref,view} from '../../src/routing/routes';
const org='77777777-7777-4777-8777-777777777777',other='88888888-8888-4888-8888-888888888888';
test('partner deep links retain explicit workspace and invitation without changing audience',()=>{
  for(const route of [view('partner-discovery'),view('partner-discovery',{detailId:org}),view('partner-full',{orgId:org,detailId:other}),view('partner-manage',{orgId:org,recordId:other}),view('partner-campaigns'),view('partner-campaigns',{recordId:org})]){const url=new URL(routeHref(route),'http://routing.synthetic.test');expect(readRoute(url.pathname,url.search)).toEqual(route);}
});
test('discovery cannot acquire workspace, extra query authority or an invitation',()=>{
  for(const [path,search]of [['/partners/discovery','?workspace='+org],['/partners/discovery','?intent=enterprise'],['/partners/directory','?workspace='+org+'&workspace='+other],['/partners/manage','?workspace=not-uuid'],['/partners/directory','?invitation='+org],['/admin/partner-publication-campaigns','?approved=true'],['/partners/discovery/not-a-uuid','']])expect(readRoute(path,search)).toEqual({kind:'not-found'});
});
