import {expect,test,type Page} from '@playwright/test';
import type {Draft,Own,Profile,Reference} from '../src/modules/partners/api';
import { openWorkspacePage } from './helpers/workspace';

// These fixtures exercise presentation and request boundaries, not backend authorization.
const org='00000000-0000-4000-8000-000000000111';
const target='00000000-0000-4000-8000-000000000222';
const record='00000000-0000-4000-8000-000000000333';
const refs:Reference[]=[{namespace:'VN',code:'HN',label:'Hà Nội',kind:'LOCATION',source:'Test reference'},
  {namespace:'SECTOR',code:'IT',label:'Công nghệ thông tin',kind:'SECTOR',source:'Test reference'}];
const draft:Draft={summary:'Tổ chức cung cấp chương trình thực tập và hướng dẫn kỹ thuật.',description:'Giới thiệu dài để kiểm tra khả năng đọc và xuống dòng trong hồ sơ đối tác.',conditions:'Trao đổi chương trình và điều kiện hướng dẫn trước khi hợp tác.',locationCodes:['HN'],sectorRefs:[{namespace:'SECTOR',code:'IT'}],periods:[{startDate:'2026-12-01',endDate:'2027-05-30'}],workItems:['Thực tập công nghệ thông tin'],mentorSupport:'Mentor theo chương trình',expectedPlaces:12,website:'https://example.test',contacts:[{label:'Hợp tác',kind:'EMAIL',value:'private-contact@example.test'}],acceptingConnections:true,logoFileId:null,coverFileId:null};
function profile(early:boolean,id=target):Profile{return {organizationId:id,organizationType:'ENTERPRISE',legalName:'Đối tác thử nghiệm giao diện với tên tổ chức đầy đủ',organizationVersion:1,publicationVersion:2,publishedAt:'2026-11-30T00:00:00Z',projectionVersion:'UI-1',core:draft,media:[{slot:'COVER',url:'/api/v1/partner-media/'+id+'/cover',alternativeText:'Ảnh bìa đối tác'},{slot:'LOGO',url:'/api/v1/partner-media/'+id+'/logo',alternativeText:'Logo đối tác'}],signals:[{kind:'PROFILE',text:'Thông tin hồ sơ hiện hành',sourceLabel:'Nguồn hồ sơ kiểm thử',sourceMode:'MOCK',checkedAt:null}],website:draft.website,expectedPlaces:12,activity:{state:'SOURCE_INCOMPLETE',metrics:[],timeline:[]},connectionAvailability:'ACCEPTING',audience:early?'EMAIL_VERIFIED_DISCOVERY':'VERIFIED_PARTNER',...(!early?{contacts:draft.contacts,actions:['SEND_CONNECTION']}: {})};}
const own:Own={profileId:record,organizationId:org,draftVersion:3,draft,publishedVersion:2,publishedAt:'2026-11-30T00:00:00Z',releaseVersion:1,organizationVersion:1,releases:[],readiness:{canManageProfile:true,canReceiveNewConnections:true,fullVisible:true,discoveryVisible:false,blockers:[]}};
const netPage=<T,>(content:T[])=>({content,page:0,size:25,totalElements:content.length,totalPages:1});
const mandate={id:record,organizationId:org,subjectUserId:target,kind:'SCHOOL_PRIMARY',state:'ACTIVE',version:1,validFrom:'2026-01-01T00:00:00Z',validUntil:'2099-12-31T00:00:00Z',effective:true,permissionCeiling:['partner:directory:read','partner:profile:manage','partner:connection:manage'],profileFieldCeiling:[]};
async function fixture(page:Page,{denied=false,empty=false,count=3}={}){
  const requests:{path:string;method:string;workspace:string|undefined;body:unknown}[]=[];
  const uploaded:Record<string,{id:string;name:string;bytes:Buffer}>={};
  let uploadCount=0;
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aWVQAAAAASUVORK5CYII=','base64');
  await page.route('**/api/v1/**',async route=>{
    const request=route.request(),url=new URL(request.url()),path=url.pathname.slice('/api/v1'.length),method=request.method();
    let body:unknown=null;if(request.postData()&&!(request.headers()['content-type']||'').includes('multipart/form-data'))try{body=request.postDataJSON();}catch{body=null;}
    requests.push({path:path+url.search,method,workspace:request.headers()['x-organization-id'],body});
    const json=(value:unknown)=>route.fulfill({json:value});
    if(path==='/auth/csrf')return json({headerName:'X-CSRF-TOKEN',token:'partner-ui-csrf'});
    const schoolWorkspace=new URL(page.url()).pathname.startsWith('/organizations/');
    if(path==='/auth/me/permissions')return json(page.url().includes('/admin/')?[{role:'ADMIN',organizationId:null,permissions:['organization:admin:review','organization:concern:review']}]:schoolWorkspace?[{role:'SCHOOL_STAFF',organizationId:org,permissions:[]}]:[]);
    if(path==='/auth/me')return json({userId:target,email:'viewer@example.test',displayName:'Người xem kiểm thử',memberships:schoolWorkspace?[{role:'SCHOOL_STAFF',organizationId:org}]:[]});
    if(path==='/organization-mandates')return json(netPage(denied?[]:[mandate]));
    if(path==='/onboarding/organizations')return json([{id:org,name:'Nhà trường kiểm thử giao diện',type:'UNIVERSITY',status:'VERIFIED'}]);
    if(path==='/partner-discovery/eligibility')return json({eligible:true});
    if(path.endsWith('/references')||path==='/partner-references')return json({items:refs,content:refs});
    if(path==='/files'&&method==='POST'){const id=`00000000-0000-4000-8000-00000000090${++uploadCount}`;uploaded[id]={id,name:`media-${uploadCount}.png`,bytes:png};return json({fileId:id,resource:{resourceType:'PARTNER_PROFILE',resourceId:record},purpose:'PARTNER_MEDIA',originalName:uploaded[id].name,contentType:'image/png',sizeBytes:png.length,scanStatus:'CLEAN',deletedAt:null});}
    if(path.startsWith('/files/')&&path.endsWith('/metadata')){const id=path.split('/')[2];const item=uploaded[id];return item?json({fileId:id,resource:{resourceType:'PARTNER_PROFILE',resourceId:record},purpose:'PARTNER_MEDIA',originalName:item.name,contentType:'image/png',sizeBytes:item.bytes.length,scanStatus:'CLEAN',deletedAt:null}):route.fulfill({status:404});}
    if(path.startsWith('/files/')&&path.endsWith('/content')){const id=path.split('/')[2];const item=uploaded[id];return item?route.fulfill({contentType:'image/png',body:item.bytes}):route.fulfill({status:404});}
    if(path.startsWith('/partner-media/'))return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="400"><rect width="1200" height="400" fill="#c6e9dd"/><path d="M0 320L360 80L820 320L1200 120V400H0" fill="#7db9a7"/></svg>'});
    if(path==='/partner-discovery'||path==='/partner-directory')return json({items:empty?[]:Array.from({length:count},(_,index)=>profile(path==='/partner-discovery',`00000000-0000-4000-8000-00000000022${index}`)),page:0,size:25,totalElements:empty?0:count,emptyReason:empty?'NO_FILTER_MATCH':null,facets:[]});
    if(path.startsWith('/partner-discovery/')||path.startsWith('/partner-directory/'))return json(profile(path.startsWith('/partner-discovery/'),path.split('/').at(-1)));
    if(path.endsWith('/partner-profile/audiences'))return json(own);
    if(path.endsWith('/partner-profile/audience-preview'))return json({previewId:record,previewSha256:'test-preview',source:'DRAFT',draftVersion:3,publicationVersion:2,releaseVersion:1,organizationVersion:1,validUntil:'2099-12-31T00:00:00Z',canConfirm:true,missingFields:[],views:['VERIFIED_PARTNER','EMAIL_VERIFIED_DISCOVERY'].map(audience=>({audience,selectedGroups:['CORE'],metricKeys:[],preview:true,projection:profile(audience==='EMAIL_VERIFIED_DISCOVERY'),warnings:[]}))});
    if(path.endsWith('/partner-publication-invitations'))return json({items:[],page:0,size:100,totalElements:0,facets:[]});
    if(path==='/connections')return json(netPage([{id:record,senderOrganizationId:org,receiverOrganizationId:target,schoolOrganizationId:org,enterpriseOrganizationId:target,state:'PENDING',version:1,submissionNo:1,data:{purpose:'Trao đổi chương trình thực tập',message:'Nội dung đề nghị thử nghiệm',workItems:['Thực tập'],sectorRefs:[],period:{startDate:'2026-12-01',endDate:'2027-05-30'},expectedPlaces:12,location:'Hà Nội'},policyVersion:'UI-1',createdAt:'2026-11-30T00:00:00Z',expiresAt:'2099-12-31T00:00:00Z',lastReason:null,previousRequestId:null}]));
    if(path==='/review-cases')return json(netPage([{id:record,kind:'APPLICATION',contextId:org,state:'SUBMITTED',version:1,message:'Nội dung riêng',evidence:[],redacted:false,publicReason:null,createdAt:'2026-11-30T00:00:00Z',updatedAt:'2026-11-30T00:00:00Z'}]));
    if(path==='/network-notifications')return json(netPage([{id:record,eventType:'CONNECTION',targetType:'CONNECTION',targetId:record,createdAt:'2026-11-30T00:00:00Z',readAt:null,message:'Đối tác đã cập nhật đề nghị kết nối của bạn.',deliveryState:'SENT'}]));
    if(path==='/onboarding/status')return json({emailVerifiedForOnboarding:true});
    if(path==='/organization-applications')return json(netPage([]));
    if(path.endsWith('/readiness'))return json({missing:['TERM_MISSING','CATALOG_MISSING']});
    if(path==='/school/terms')return json(netPage([{id:record,schoolOrgId:org,termCode:'KY-THU-NGHIEM',startDate:'2026-12-01',endDate:'2027-05-30',status:'DRAFT',version:1}]));
    if(path==='/terms/'+record)return json({id:record,schoolOrgId:org,termCode:'KY-THU-NGHIEM',startDate:'2026-12-01',endDate:'2027-05-30',status:'DRAFT',version:1});
    if(path.endsWith('/academic-catalog'))return json({catalogVersion:'UI-CATALOG',entries:[{kind:'MAJOR',code:'IT',name:'Công nghệ thông tin',majorCodes:[],status:'ACTIVE'}]});
    if(path.endsWith('/members')||path.endsWith('/member-invitations'))return json(netPage([]));
    if(path.endsWith('/summary'))return json({campaign:{campaignId:record,version:1,state:'ACTIVE',label:'Mời công bố hồ sơ kiểm thử',createdAt:'2026-11-30T00:00:00Z',expiresAt:'2099-12-31T00:00:00Z'},campaignId:record,generatedAt:'2026-11-30T00:00:00Z',visibleDiscoveryProfiles:3,queuedInvitations:2,pendingInvitations:1,failedDeliveries:0});
    if(path.endsWith('/candidates'))return json({items:[{organizationId:target,legalName:'Đối tác kiểm thử',organizationType:'ENTERPRISE',state:'ELIGIBLE'}],page:0,size:25,totalElements:1,emptyReason:null,facets:[]});
    return route.fulfill({status:404,json:{error:'RESOURCE_NOT_FOUND'}});
  });
  return requests;
}
async function noOverflow(page:Page){await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);}
async function pictures(page:Page){await expect.poll(()=>page.locator('.partner-directory-card img').evaluateAll(nodes=>nodes.length===6&&nodes.every(node=>node instanceof HTMLImageElement&&node.naturalWidth>0))).toBe(true);}

for (const role of ['ENTERPRISE', 'SCHOOL_STAFF'] as const) test(`partner discovery uses the existing ${role} sidebar and heading`, async ({ page }) => {
  await fixture(page);
  await page.route('**/api/v1/auth/me', route => route.fulfill({ json: {
    userId: target, email: 'viewer@example.test', displayName: 'Người xem kiểm thử',
    memberships: [{ role, organizationId: org }],
  } }));
  const permissions = ['cooperation:enterprise:create', 'partner:directory:read', 'partner:profile:manage', 'partner:connection:manage'];
  const represented = { ...mandate, kind: role === 'ENTERPRISE' ? 'ENTERPRISE_PRIMARY' : 'SCHOOL_PRIMARY' };
  await page.route('**/api/v1/organization-mandates?*', route => route.fulfill({ json: netPage([represented]) }));
  await page.route('**/api/v1/auth/me/permissions', route => route.fulfill({ json: [{
    role, organizationId: org, permissions,
  }] }));
  await page.goto('/partners/discovery');
  await expect(page.locator('.partner-directory-card').first()).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: 'Khám phá đối tác', exact: true })).toHaveCount(1);
  await expect(page.locator('.partner-top-nav, .partner-directory-intro, .partner-discovery-access')).toHaveCount(0);
  const sidebar = page.getByRole('navigation', { name: 'Điều hướng chính', includeHidden: true });
  for (const name of ['Khám phá đối tác', 'Danh bạ đối tác', 'Hồ sơ tổ chức của tôi', 'Đề nghị kết nối', 'Yêu cầu xem xét']) {
    await openWorkspacePage(page, name);
    const personal = ['Hồ sơ tổ chức của tôi', 'Yêu cầu xem xét'].includes(name);
    await expect(sidebar.getByRole('button', { name, exact: true, includeHidden: true })).toHaveCount(personal ? 0 : 1);
    if (personal) {
      await page.locator('.topbar').getByRole('button', { name: /Mở menu tài khoản$/ }).click();
      await expect(page.locator('.role-menu-popover').getByRole('button', { name, exact: true, includeHidden: true })).toHaveCount(1);
      await page.keyboard.press('Escape');
    }
  }
  await page.goto('/partners/directory?workspace='+org);
  await expect(page.locator('.partner-directory-card').first()).toBeVisible();
  await expect(page.locator('.partner-page > .partner-scope')).toBeVisible();

  await page.route('**/api/v1/organization-mandates?*', route => route.fulfill({ json: netPage([
    represented, { ...represented, id: target, organizationId: target },
  ]) }));
  await page.reload();
  await expect(page.getByRole('combobox', { name: 'Tổ chức đang làm việc', exact: true })).toHaveValue(org);
  await page.route('**/api/v1/auth/me/permissions', route => route.fulfill({ json: [target, org].map(organizationId => ({
    role, organizationId, permissions,
  })) }));
  await page.reload();
  const organization = page.getByRole('combobox', { name: 'Tổ chức đang làm việc', exact: true });
  await expect(organization).toHaveValue(org);
  const discovery = page.locator('.partner-directory-card').first();
  await expect(discovery).toBeVisible();
  await organization.selectOption(target);
  await expect(organization).toHaveValue(target);
  await expect(discovery).toBeVisible();
  await expect(page).toHaveURL(new RegExp('/partners/directory\\?workspace=' + target));
  await openWorkspacePage(page, 'Khám phá đối tác');
  await expect(discovery).toBeVisible();
  await expect(page).toHaveURL(/\/partners\/discovery$/);
  await expect(page.getByRole('combobox', { name: 'Tổ chức đang làm việc', exact: true })).toHaveCount(0);
});

test('discovery keeps real media, truthful totals and private contacts/actions out of both card views',async({page})=>{
  const requests=await fixture(page);await page.goto('/partners/discovery');
  await expect(page.locator('.partner-directory-card')).toHaveCount(3);await pictures(page);
  await expect(page.locator('.partner-directory-stats')).toContainText('3');
  await expect(page.locator('.partner-grid')).not.toContainText('142');
  await expect(page.getByRole('link',{name:/Gửi đề nghị/})).toHaveCount(0);
  await expect(page.getByRole('button',{name:/Gửi đề nghị/})).toHaveCount(0);
  await expect(page.getByText('private-contact@example.test')).toHaveCount(0);
  const guidance=page.locator('.partner-discovery-guidance'),summary=guidance.locator('summary');
  await summary.focus();await page.keyboard.press('Enter');await expect(guidance).toHaveAttribute('open','');
  await expect(guidance).toContainText('email chưa xác minh tư cách đại diện');
  await expect(page.locator('.partner-discovery-access').getByRole('link',{name:'Bắt đầu hoặc theo dõi xác minh',exact:true})).toHaveAttribute('href','/onboarding');
  for(const [width,height] of [[1440,900],[1366,768],[768,1024],[390,844],[320,844]]){
    await page.setViewportSize({width,height});await noOverflow(page);
    if(width<1024){const filterBounds=await page.locator('.partner-filter-toggle').boundingBox();expect(filterBounds!.height).toBeLessThanOrEqual(48);}
    await page.screenshot({path:`test-results/partner-discovery-${width}.png`,fullPage:true,animations:'disabled'});
  }
  await summary.focus();await page.keyboard.press('Enter');await expect(guidance).not.toHaveAttribute('open');
  await page.getByRole('button',{name:'Dạng danh sách',exact:true}).click();
  await expect(page.locator('.partner-grid')).toHaveClass(/is-list/);await noOverflow(page);
  await page.getByRole('button',{name:'Dạng lưới',exact:true}).click();
  await page.getByRole('button',{name:'Xem hồ sơ',exact:true}).first().click();
  await expect(page.locator('.partner-profile')).toBeVisible();
  await expect(page.getByRole('heading',{name:'Kênh liên hệ được công bố'})).toHaveCount(0);
  await expect(page.locator('.partner-profile')).not.toContainText('private-contact@example.test');
  expect(requests.filter(r=>r.path.startsWith('/partner-media/')).every(r=>!r.workspace)).toBe(true);
});

test('filter panel supports keyboard, submits the existing API parameters and resets them',async({page})=>{
  await page.setViewportSize({width:390,height:844});const requests=await fixture(page);await page.goto('/partners/discovery');await pictures(page);
  const toggle=page.getByRole('button',{name:/^Bộ lọc/});await toggle.focus();await page.keyboard.press('Enter');
  await expect(toggle).toHaveAttribute('aria-expanded','true');await expect(page.getByRole('checkbox',{name:'Doanh nghiệp',exact:true})).toBeVisible();
  await expect(page.locator('.partner-filter-fields')).toHaveCSS('overflow-y','visible');
  await page.getByRole('checkbox',{name:'Doanh nghiệp',exact:true}).check();await page.getByLabel('Địa phương',{exact:true}).selectOption('HN');
  await page.getByRole('checkbox',{name:'Công nghệ thông tin',exact:true}).check();
  await page.getByLabel('Tìm tên',{exact:true}).fill('Đối tác');await page.getByRole('button',{name:'Áp dụng bộ lọc',exact:true}).click();
  await expect.poll(()=>requests.filter(r=>r.path.startsWith('/partner-discovery?')&&r.path.includes('organizationType=ENTERPRISE')&&r.path.includes('locationCode=HN')&&r.path.includes('sectorNamespace=SECTOR')&&r.path.includes('sectorCode=IT')).length).toBeGreaterThan(0);
  await expect(toggle).toHaveAttribute('aria-expanded','false');
  await expect(page.getByRole('region',{name:'Kết quả tìm đối tác',exact:true})).toBeFocused();
  await toggle.click();
  await page.getByRole('checkbox',{name:'Doanh nghiệp',exact:true}).focus();await page.keyboard.press('Escape');await expect(toggle).toBeFocused();await expect(toggle).toHaveAttribute('aria-expanded','false');
  await toggle.click();await page.getByRole('button',{name:'Xóa bộ lọc',exact:true}).click();await expect(page.getByLabel('Tìm tên',{exact:true})).toHaveValue('');await noOverflow(page);
});

test('multiple type and sector selections retain every choice and submit exact reference pairs in both audiences',async({page})=>{
  const requests=await fixture(page);
  const references=[...refs,{namespace:'OTHER',code:'IT',label:'Đào tạo và hỗ trợ',kind:'SECTOR',source:'Test reference'}];
  await page.route('**/api/v1/partner-discovery/references?*',route=>route.fulfill({json:{items:references}}));
  await page.route('**/api/v1/partner-references?*',route=>route.fulfill({json:{items:references}}));
  for(const [path,base]of [['/partners/discovery','/partner-discovery'],['/partners/directory?workspace='+org,'/partner-directory']]){
    await page.goto(path);await expect(page.locator('.partner-directory-card')).toHaveCount(3);
    const university=page.getByRole('checkbox',{name:'Nhà trường',exact:true}),enterprise=page.getByRole('checkbox',{name:'Doanh nghiệp',exact:true});
    const it=page.getByRole('checkbox',{name:'Công nghệ thông tin',exact:true}),education=page.getByRole('checkbox',{name:'Đào tạo và hỗ trợ',exact:true});
    await university.check();await enterprise.check();await it.check();await education.check();
    await page.getByRole('button',{name:'Áp dụng bộ lọc',exact:true}).click();
    await expect.poll(()=>requests.filter(r=>r.path.startsWith(base+'?')&&new URLSearchParams(r.path.split('?')[1]).has('sectorRefs')).length).toBeGreaterThan(0);
    const sent=requests.filter(r=>r.path.startsWith(base+'?')&&new URLSearchParams(r.path.split('?')[1]).has('sectorRefs')).at(-1)!;
    const query=new URLSearchParams(sent.path.split('?')[1]);
    expect(JSON.parse(query.get('organizationTypes')!)).toEqual(['UNIVERSITY','ENTERPRISE']);
    expect(JSON.parse(query.get('sectorRefs')!)).toEqual([{namespace:'SECTOR',code:'IT'},{namespace:'OTHER',code:'IT'}]);
    expect(query.has('organizationType')).toBe(false);expect(query.has('sectorNamespace')).toBe(false);expect(query.has('sectorCode')).toBe(false);
    expect(sent.workspace).toBe(base==='/partner-directory'?org:undefined);
    await expect(university).toBeChecked();await expect(enterprise).toBeChecked();await expect(it).toBeChecked();await expect(education).toBeChecked();
    await enterprise.uncheck();await education.uncheck();await page.getByRole('button',{name:'Áp dụng bộ lọc',exact:true}).click();
    await expect.poll(()=>requests.filter(r=>r.path.startsWith(base+'?')&&r.path.includes('organizationType=UNIVERSITY')&&r.path.includes('sectorNamespace=SECTOR')&&r.path.includes('sectorCode=IT')).length).toBeGreaterThan(0);
    await page.getByRole('checkbox',{name:'Tất cả',exact:true}).check();await page.getByRole('checkbox',{name:'Tất cả lĩnh vực',exact:true}).check();
    await expect(university).not.toBeChecked();await expect(it).not.toBeChecked();
    await page.getByRole('button',{name:'Áp dụng bộ lọc',exact:true}).click();
    await expect(page.locator('.partner-directory-card')).toHaveCount(3);
    await page.getByRole('button',{name:'Xóa bộ lọc',exact:true}).click();await noOverflow(page);
  }
});

test('compact directory uses three aligned columns and short cards for six desktop results',async({page})=>{
  await fixture(page,{count:6});await page.goto('/partners/discovery');
  await expect(page.locator('.partner-directory-card')).toHaveCount(6);
  for(const [width,height]of [[1440,900],[1366,768]]){
    await page.setViewportSize({width,height});await noOverflow(page);
    const cards=await page.locator('.partner-directory-card').evaluateAll(nodes=>nodes.map(node=>{const r=node.getBoundingClientRect();return {top:r.top,height:r.height};}));
    expect(Math.round(cards[0].top)).toBe(Math.round(cards[2].top));
    expect(cards[3].top).toBeGreaterThan(cards[0].top);
    expect(Math.max(...cards.map(card=>card.height))).toBeLessThan(340);
    await page.screenshot({path:`test-results/partner-compact-six-${width}.png`,fullPage:true,animations:'disabled'});
  }
});

async function finishWheelFrame(page:Page){await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));}

test('filter panel scrolls internally then chains to the page at both boundaries',async({page})=>{
  await page.setViewportSize({width:1440,height:900});await fixture(page,{count:12});
  const manyRefs=[...refs,...Array.from({length:32},(_,index)=>({namespace:'SECTOR',code:'SECTOR-'+index,label:'Lĩnh vực thử nghiệm '+index,kind:'SECTOR',source:'Test reference'}))];
  await page.route('**/api/v1/partner-discovery/references?*',route=>route.fulfill({json:{items:manyRefs,content:manyRefs}}));
  await page.goto('/partners/discovery');await expect(page.locator('.partner-directory-card')).toHaveCount(12);
  const rail=page.locator('.partner-filter-rail'),results=page.locator('.partner-directory-results');
  const fields=rail.locator('.partner-filter-fields'),heading=rail.locator('.partner-filter-heading');
  for(const [width,height]of [[1440,900],[1366,768]]){
    await page.setViewportSize({width,height});await page.evaluate(()=>window.scrollTo(0,0));
    await fields.evaluate(node=>{node.scrollTop=0;});
    await expect.poll(()=>fields.evaluate(node=>node.scrollHeight-node.clientHeight)).toBeGreaterThan(100);
    await expect.poll(()=>rail.evaluate(node=>node.getBoundingClientRect().bottom)).toBeLessThanOrEqual(height-8);
    const pageTop=await page.evaluate(()=>scrollY),resultsTop=(await results.boundingBox())!.y,box=(await fields.boundingBox())!;
    const headerBefore=(await heading.boundingBox())!;
    await page.mouse.move(box.x+box.width/2,box.y+Math.min(100,box.height/2));
    await page.mouse.wheel(0,300);
    await expect.poll(()=>fields.evaluate(node=>node.scrollTop)).toBeGreaterThan(80);
    await finishWheelFrame(page);
    expect(await page.evaluate(()=>scrollY)).toBe(pageTop);expect((await results.boundingBox())!.y).toBeCloseTo(resultsTop,0);
    expect((await heading.boundingBox())!.y).toBeCloseTo(headerBefore.y,0);
    expect(await rail.evaluate(node=>node.scrollTop)).toBe(0);
    expect(box.y).toBeGreaterThanOrEqual(headerBefore.y+headerBefore.height-1);
    await fields.evaluate(node=>{node.scrollTop=node.scrollHeight;});await page.waitForTimeout(350);await page.mouse.wheel(0,450);await finishWheelFrame(page);
    await expect.poll(()=>page.evaluate(()=>scrollY)).toBeGreaterThan(pageTop+50);
    await finishWheelFrame(page);
    await fields.evaluate(node=>{node.scrollTop=0;});
    const bottomPage=await page.evaluate(()=>scrollY),topBox=(await fields.boundingBox())!;
    await page.mouse.move(topBox.x+topBox.width/2,topBox.y+Math.min(100,topBox.height/2));
    await page.waitForTimeout(350);await page.mouse.wheel(0,-450);
    await expect.poll(()=>page.evaluate(()=>scrollY)).toBeLessThan(bottomPage-50);
  }
  await page.screenshot({path:'test-results/partner-filter-independent-scroll.png',animations:'disabled'});
});

test('a filter panel without overflow lets the page scroll in both directions',async({page})=>{
  await page.setViewportSize({width:1440,height:900});await fixture(page,{count:12});await page.goto('/partners/discovery');
  await expect(page.locator('.partner-directory-card')).toHaveCount(12);
  await page.evaluate(()=>window.scrollTo(0,300));await expect.poll(()=>page.evaluate(()=>scrollY)).toBeGreaterThan(200);
  const rail=page.locator('.partner-filter-fields');
  await expect.poll(()=>rail.evaluate(node=>node.scrollHeight-node.clientHeight)).toBeLessThanOrEqual(1);
  const before=await page.evaluate(()=>scrollY),box=(await rail.boundingBox())!;
  await page.mouse.move(box.x+box.width/2,box.y+100);await page.mouse.wheel(0,200);
  await expect.poll(()=>page.evaluate(()=>scrollY)).toBeGreaterThan(before+50);
  await finishWheelFrame(page);
  const after=await page.evaluate(()=>scrollY),nextBox=(await rail.boundingBox())!;
  await page.mouse.move(nextBox.x+nextBox.width/2,nextBox.y+100);await page.waitForTimeout(350);await page.mouse.wheel(0,-200);
  await expect.poll(()=>page.evaluate(()=>scrollY)).toBeLessThan(after-50);
});

test('full directory/profile preserve workspace media headers, action routes and provenance',async({page})=>{
  const requests=await fixture(page);await page.goto('/partners/directory?workspace='+org);await pictures(page);
  const action=page.locator('.partner-directory-card').first().getByRole('link',{name:'Gửi đề nghị kết nối',exact:true});
  await expect(action).toHaveAttribute('href',new RegExp('workspace='+org+'&target='));
  const actionPositions=await page.locator('.partner-directory-card').first().locator('.partner-card-buttons > *').evaluateAll(nodes=>nodes.map(node=>Math.round(node.getBoundingClientRect().top)));
  expect(actionPositions[0]).toBe(actionPositions[1]);
  await page.getByRole('button',{name:'Xem hồ sơ',exact:true}).first().click();await expect(page.locator('.partner-profile')).toBeVisible();
  await expect(page.locator('.partner-directory-intro')).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Về danh bạ',exact:true})).toBeVisible();
  const identity=page.locator('.partner-profile-identity');
  const logo=identity.locator('img.partner-logo');
  const cover=page.locator('.partner-profile img.partner-cover');
  const profile=page.locator('.is-published-profile');
  await expect(profile).toHaveCSS('border-top-width','1px');
  await expect(profile.locator('.partner-card')).toHaveCount(0);
  await expect(profile.locator('.partner-facts > div').first()).toHaveCSS('background-color','rgb(255, 255, 255)');
  await expect(identity.getByRole('heading')).toBeVisible();
  await expect(logo).toHaveCSS('width','88px');
  await expect(profile.locator('.partner-profile-availability')).toHaveAttribute('data-availability','ACCEPTING');
  await expect(cover).toHaveCSS('object-fit','contain');
  expect((await identity.boundingBox())!.x).toBeLessThan((await cover.boundingBox())!.x);
  await expect(page.getByRole('heading',{name:'Kênh liên hệ được công bố'})).toBeVisible();await expect(page.locator('.partner-profile')).toContainText('private-contact@example.test');
  await expect(page.getByText('Chưa có đủ nguồn để hiển thị thông tin hoạt động.',{exact:true})).toBeVisible();
  await page.screenshot({path:'test-results/partner-full-profile.png',fullPage:true,animations:'disabled'});
  for(const width of [390,320]){
    await page.setViewportSize({width,height:844});
    await noOverflow(page);
    await expect(logo).toHaveCSS('width','62px');
    expect((await identity.boundingBox())!.y).toBeLessThan((await cover.boundingBox())!.y);
  }
  expect(requests.filter(r=>r.path.startsWith('/partner-media/')).every(r=>r.workspace===org)).toBe(true);
});

test('manager preserves the native audience dialog, no preselected early disclosure and Escape focus restoration',async({page})=>{
  await fixture(page);await page.goto('/partners/manage?workspace='+org);
  const early=page.getByRole('checkbox',{name:/^Cá nhân đã xác thực email/});await expect(early).not.toBeChecked();
  const preview=page.getByRole('button',{name:'Xem trước nháp để công bố',exact:true});await expect(preview).toBeEnabled();await preview.click();
  const dialog=page.locator('dialog.partner-dialog');await expect(dialog).toBeVisible();await expect(page.locator('.partner-preview-grid > section')).toHaveCount(2);
  await expect(page.locator('.partner-preview-grid > section').last()).not.toContainText('private-contact@example.test');
  await expect(page.getByRole('button',{name:'Xác nhận đúng phạm vi đã xem trước',exact:true})).toBeDisabled();
  for(const [width,height] of [[1440,900],[1024,900],[390,844],[320,844]]){
    await page.setViewportSize({width,height});await noOverflow(page);
    await expect.poll(()=>dialog.evaluate(node=>node.scrollWidth-node.clientWidth)).toBeLessThanOrEqual(1);
    await page.screenshot({path:`test-results/partner-preview-${width}.png`,animations:'disabled'});
  }
  await page.keyboard.press('Escape');await expect(dialog).not.toBeVisible();await expect(preview).toBeFocused();
});

test('network pages, campaign and organization forms remain readable at desktop and mobile sizes',async({page})=>{
  await fixture(page);await page.emulateMedia({reducedMotion:'reduce'});
  await page.route('**/api/v1/onboarding/organizations/'+org+'/readiness', route => route.fulfill({json:{missing:[]}}));
  await page.route('**/api/v1/organizations/'+org+'/members?*', route => route.fulfill({json:netPage([
    { userId:target, membershipId:record, displayName:'Nguyễn Thu Hà', role:'SCHOOL_STAFF', active:true, canRevoke:true },
    ...Array.from({length:11}, (_, index) => ({
      userId:'user-'+index, membershipId:'member-'+index, displayName:'Thành viên kiểm thử '+(index+2), role:'SCHOOL_STAFF', active:true, canRevoke:false,
    })),
  ])}));
  await page.route('**/api/v1/organizations/'+org+'/member-invitations?*', route => route.fulfill({json:netPage([
    { id:record, organizationId:org, role:'SCHOOL_STAFF', state:'PENDING', version:1, expiresAt:'2099-12-31T00:00:00Z' },
  ])}));
  const routes=[['connections','/partners/connections?workspace='+org,'.partner-record-card'],['cases','/partners/review-cases','.partner-record-card'],['notifications','/partners/notifications','.partner-notification'],['campaign','/admin/partner-publication-campaigns/'+record,'.partner-candidate'],['onboarding','/onboarding/applications/new','.org-form'],['operations','/organizations/'+org+'/members','.org-page']];
  for(const [name,url,selector]of routes){
    await page.goto(url);await expect(page.locator(selector).first()).toBeVisible();
    for (const [width, height] of [[1440, 900], [390, 844], [320, 844]]) {
      await page.setViewportSize({ width, height });
      if (name === 'connections') {
        await expect(page.locator('.partner-connections-banner')).toHaveCSS('display', 'flex');
        await expect(page.locator('.partner-connection-row').first()).toHaveCSS('display', width > 780 ? 'table-row' : 'grid');
        await expect(page.locator('.partner-date-stack').first()).toHaveCSS('display', 'grid');
        await expect(page.getByRole('button', { name: 'Tất cả đề nghị', pressed: true })).toBeVisible();
      }
      await noOverflow(page);
      await page.screenshot({ path: `test-results/partner-${name}-${width}.png`, fullPage: true, animations: 'disabled' });
    }
  }
  await expect(page.getByRole('heading',{name:'Thiết lập kỳ thực tập',exact:true})).toBeVisible();
  await expect(page.locator('.org-operations-readiness')).toHaveCount(0);
  await expect(page.locator('.org-member-list')).toHaveCount(2);
  await expect(page.getByText('Nguyễn Thu Hà',{exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'Thu hồi lời mời',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Kỳ thực tập · Bản nháp · 01/12/2026 – 30/05/2027',exact:true}).click();
  await expect(page.getByLabel('Mã danh mục 1',{exact:true})).toHaveValue('IT');await noOverflow(page);
  const memberList = page.getByRole('list',{name:'Danh sách thành viên',exact:true});
  await expect(memberList.getByRole('listitem')).toHaveCount(12);
  expect(await memberList.evaluate(node => {
    node.scrollTop = node.scrollHeight;
    return node.scrollTop > 0;
  })).toBe(true);
  await page.setViewportSize({width:1440,height:900});
  const [membersPanel, invitesPanel] = await page.locator('.org-member-panel').evaluateAll(panels =>
    panels.map(panel => panel.getBoundingClientRect()));
  expect(membersPanel.top).toBeCloseTo(invitesPanel.top);
  expect(membersPanel.bottom).toBeCloseTo(invitesPanel.bottom);
});

test('system pagination sends zero-based pages, preserves scope and fits long page windows on mobile',async({page})=>{
  test.setTimeout(60000);await fixture(page);await page.emulateMedia({reducedMotion:'reduce'});
  const sent:{path:string;page:number;workspace:string|undefined}[]=[];
  const answer=(path:string,requestedPage:number,workspace:string|undefined)=>{sent.push({path,page:requestedPage,workspace});return {page:requestedPage,size:25,totalElements:301,emptyReason:null,facets:[]};};
  for(const base of ['/partner-discovery','/partner-directory'])await page.route('**/api/v1'+base+'?*',route=>{
    const request=route.request(),url=new URL(request.url());
    return route.fulfill({json:{...answer(base,Number(url.searchParams.get('page')||0),request.headers()['x-organization-id']),items:[profile(base==='/partner-discovery')]}});
  });
  const candidatePath='/admin/partner-publication-campaigns/'+record+'/candidates';
  await page.route('**/api/v1'+candidatePath+'?*',route=>{
    const request=route.request(),url=new URL(request.url());
    return route.fulfill({json:{...answer(candidatePath,Number(url.searchParams.get('page')||0),request.headers()['x-organization-id']),items:[{organizationId:target,legalName:'Đối tác kiểm thử',organizationType:'ENTERPRISE',state:'ELIGIBLE'}]}});
  });
  for(const base of ['/organization-applications','/admin/organization-applications'])await page.route('**/api/v1'+base+'?*',route=>{
    const request=route.request(),url=new URL(request.url()),requestedPage=Number(url.searchParams.get('page')||0);
    return route.fulfill({json:{...answer(base,requestedPage,request.headers()['x-organization-id']),number:requestedPage,totalPages:13,content:[{id:record,organizationType:'UNIVERSITY',state:'SUBMITTED',submissionNo:1,publicReasonCode:null,data:{registeredName:'Hồ sơ kiểm thử',identityKey:{namespace:'SYNTHETIC',code:'UI-PAGER'},policyVersion:'UI-1'}}]}});
  });
  const cases=[['discovery','/partners/discovery','/partner-discovery'],['full','/partners/directory?workspace='+org,'/partner-directory'],['campaign','/admin/partner-publication-campaigns/'+record,candidatePath],['applications','/onboarding','/organization-applications'],['review','/admin/organization-applications','/admin/organization-applications']];
  for(const [name,url,apiPath]of cases){
    await page.setViewportSize({width:1440,height:900});await page.goto(url);
    const pager=page.locator('.u-pager');await expect(pager).toBeVisible();
    // React can render the selected page before its effect sends the read request.
    // Wait for every observed transition before advancing or inspecting its scope.
    const requestedPages=()=>{
      const pages=sent.filter(r=>r.path===apiPath).map(r=>r.page);
      return pages.filter((value,index)=>index===0||value!==pages[index-1]);
    };
    await expect.poll(requestedPages).toEqual([0]);
    await expect(pager.getByRole('button',{name:'Trước',exact:true})).toBeDisabled();
    await pager.getByRole('button',{name:'Sau',exact:true}).click();
    await expect(pager.getByRole('button',{name:'Trang 2',exact:true})).toHaveAttribute('aria-current','page');
    await expect.poll(requestedPages).toEqual([0,1]);
    await pager.getByRole('button',{name:'Trang 13',exact:true}).click();
    await expect(pager.getByRole('button',{name:'Trang 13',exact:true})).toHaveAttribute('aria-current','page');
    await expect.poll(requestedPages).toEqual([0,1,12]);
    await expect(pager.getByRole('button',{name:'Sau',exact:true})).toBeDisabled();
    await pager.getByRole('button',{name:'Trước',exact:true}).click();
    await expect(pager.getByRole('button',{name:'Trang 12',exact:true})).toHaveAttribute('aria-current','page');
    // Development remounts can repeat a read; page transitions must still use the same zero-based sequence.
    await expect.poll(requestedPages).toEqual([0,1,12,11]);
    expect(sent.filter(r=>r.path===apiPath).every(r=>r.workspace===(name==='full'?org:undefined))).toBe(true);
    for(const width of [390,320]){await page.setViewportSize({width,height:900});await noOverflow(page);await expect.poll(()=>pager.locator('.u-pager-sl').evaluate(node=>node.scrollWidth-node.clientWidth)).toBeLessThanOrEqual(1);await pager.screenshot({path:`test-results/partner-system-pager-${name}-${width}.png`,animations:'disabled'});}
  }
});

test('missing authority and empty API results remain explicit rather than showing invented partners',async({page})=>{
  await fixture(page,{denied:true,empty:true});await page.goto('/partners/directory');
  await expect(page.locator('.partner-empty')).toContainText('Chưa tìm thấy quyền đại diện còn hiệu lực');
  await expect(page.locator('.partner-directory-card')).toHaveCount(0);
  await page.goto('/partners/discovery');await expect(page.getByRole('heading',{name:'Chưa tìm thấy đối tác phù hợp bộ lọc',exact:true})).toBeVisible();
  await expect(page.locator('.partner-directory-card')).toHaveCount(0);
});

test('brand media preview shows clean uploaded logo/cover immediately and grid covers keep 3:1 proportions',async({page})=>{
  await fixture(page);
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/partners/discovery');await pictures(page);
  const ratio=await page.locator('.partner-directory-card .partner-card-media').first().evaluate(el=>{const b=el.getBoundingClientRect();return b.width/b.height;});
  expect(ratio).toBeGreaterThan(2.7);expect(ratio).toBeLessThan(3.2);
  await page.goto('/partners/manage?workspace='+org);
  const preview=page.locator('.partner-brand-preview');
  await expect(preview).toBeVisible();
  await expect(preview.locator('img')).toHaveCount(0);
  const sample=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aWVQAAAAASUVORK5CYII=','base64');
  await page.getByRole('region',{name:'Logo tùy chọn',exact:true}).locator('input[type=file]').setInputFiles({name:'logo.png',mimeType:'image/png',buffer:sample});
  await page.getByRole('region',{name:'Ảnh bìa tùy chọn',exact:true}).locator('input[type=file]').setInputFiles({name:'cover.png',mimeType:'image/png',buffer:sample});
  await expect.poll(()=>preview.locator('img').evaluateAll(nodes=>nodes.length===2&&nodes.every(n=>n instanceof HTMLImageElement&&n.complete&&n.naturalWidth>0))).toBe(true);
  await expect(preview).toContainText('Logo riêng đã kiểm tra an toàn');
  await expect(preview).toContainText('Đã tải ảnh bìa');
  await preview.scrollIntoViewIfNeeded();
  await page.screenshot({path:'test-results/partner-brand-preview-1440.png',animations:'disabled'});
  for(const [width,height]of [[1440,900],[390,844],[320,844]]){await page.setViewportSize({width,height});await noOverflow(page);}
  await page.screenshot({path:'test-results/partner-brand-preview-320.png',fullPage:true,animations:'disabled'});
});

async function workflowScreens(page:Page,name:string){
  for(const width of [1440,1024,390,320]){
    await page.setViewportSize({width,height:900});await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
    await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.screenshot({path:`test-results/partner-redesign-${name}-${width}.png`,fullPage:true,animations:'disabled'});
  }
}

test('editor separates saved draft from current publication and searchable choices keep exact reference identifiers',async({page})=>{
  test.setTimeout(60000);await fixture(page);await page.emulateMedia({reducedMotion:'reduce'});
  let current=structuredClone({...own,draftVersion:9});
  const commands:{path:string;method:string;body:Record<string,unknown>;key:string|undefined;workspace:string|undefined}[]=[];
  const extraRefs=[...refs,{namespace:'VN',code:'HCM',label:'TP. Hồ Chí Minh',kind:'LOCATION',source:'Test reference'},{namespace:'ACADEMIC',code:'DS',label:'Dữ liệu',kind:'MAJOR_MAPPING',source:'Test reference'}];
  await page.route('**/api/v1/partner-references?*',route=>route.fulfill({json:{content:extraRefs}}));
  await page.route('**/api/v1/organizations/'+org+'/partner-profile/**',route=>{
    const req=route.request(),path=new URL(req.url()).pathname,body=req.method()==='GET'?{}:req.postDataJSON()as Record<string,unknown>;
    if(req.method()!=='GET')commands.push({path,method:req.method(),body,key:req.headers()['idempotency-key'],workspace:req.headers()['x-organization-id']});
    if(path.endsWith('/audiences'))return route.fulfill({json:current});
    if(path.endsWith('/draft')){current={...current,draft:body.data as Draft,draftVersion:current.draftVersion+1};return route.fulfill({json:current});}
    if(path.endsWith('/audience-preview'))return route.fulfill({json:{previewId:record,previewSha256:'redesign-preview-hash',source:body.source,draftVersion:current.draftVersion,publicationVersion:current.publishedVersion,releaseVersion:current.releaseVersion,organizationVersion:1,validUntil:'2099-12-31T00:00:00Z',canConfirm:true,missingFields:[],views:[{audience:'VERIFIED_PARTNER',selectedGroups:['CORE'],metricKeys:[],preview:true,projection:{...profile(false),core:body.source==='DRAFT'?current.draft:draft},warnings:[]}]}});
    if(path.endsWith('/publications')){current={...current,publishedVersion:3,releaseVersion:2};return route.fulfill({json:current});}
    return route.fulfill({status:404});
  });
  await page.goto('/partners/manage?workspace='+org);
  // Different counter values alone do not prove unpublished edits.
  await expect(page.locator('.partner-draft-notice[data-state=saved]')).toHaveCount(0);
  await expect(page.locator('select[multiple]')).toHaveCount(0);
  const locations=page.getByRole('group',{name:'Địa phương',exact:true}),sectors=page.getByRole('group',{name:'Lĩnh vực',exact:true});
  await locations.getByRole('checkbox',{name:'TP. Hồ Chí Minh',exact:true}).check();
  await sectors.getByRole('searchbox',{name:'Tìm lĩnh vực',exact:true}).fill('du lieu');
  await sectors.getByRole('checkbox',{name:'Dữ liệu',exact:true}).check();
  await expect(sectors.getByRole('button',{name:'Bỏ chọn Công nghệ thông tin',exact:true})).toBeVisible();
  await expect(page.locator('.partner-media-studio .partner-draft-notice')).toContainText('Thay đổi chưa được lưu');
  await expect(page.getByRole('button',{name:'Xem trước nháp để công bố',exact:true})).toBeDisabled();
  await page.getByRole('button',{name:'Lưu nháp',exact:true}).click();
  await expect.poll(()=>commands.filter(c=>c.path.endsWith('/draft')).length).toBe(1);
  const saved=commands.find(c=>c.path.endsWith('/draft'))!;
  expect(saved.body).toMatchObject({expectedVersion:9,data:{locationCodes:['HN','HCM'],sectorRefs:[{namespace:'SECTOR',code:'IT'},{namespace:'ACADEMIC',code:'DS'}]}});
  expect(saved.key).toBeTruthy();expect(saved.workspace).toBe(org);
  await expect(page.locator('.partner-media-studio .partner-draft-notice')).toContainText('Đã lưu nháp, chờ công bố');
  const summaryInput=page.getByRole('textbox',{name:'Giới thiệu ngắn',exact:true});
  await summaryInput.fill(draft.summary+' Nội dung chưa lưu lần tiếp theo.');
  await expect(page.locator('.partner-media-studio .partner-draft-notice')).toContainText('Lưu nháp rồi Xem trước nháp để công bố');
  await expect(page.getByRole('button',{name:'Xem trước nháp để công bố',exact:true})).toBeDisabled();
  page.once('dialog',dialog=>void dialog.accept());
  await page.getByRole('button',{name:'Tải phiên bản hiện tại',exact:true}).click();
  await expect(summaryInput).toHaveValue(draft.summary);
  await page.locator('.partner-publication-current summary').click();
  await expect(page.locator('.partner-publication-current')).toContainText('không lấy ảnh/nội dung mới trong bản nháp');
  await page.getByRole('button',{name:'Xem trước bản đang công bố để đổi phạm vi',exact:true}).click();
  const dialog=page.locator('dialog.partner-dialog');await expect(dialog).toBeVisible();
  await expect(dialog.locator('.partner-preview-source')).toHaveAttribute('data-source','CURRENT_PUBLICATION');
  await expect(dialog).toContainText('không áp dụng chỉnh sửa nháp');await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'Xem trước nháp để công bố',exact:true}).click();
  await expect(dialog.locator('.partner-preview-source')).toHaveAttribute('data-source','DRAFT');
  const confirm=dialog.getByRole('button',{name:'Xác nhận đúng phạm vi đã xem trước',exact:true});await expect(confirm).toBeDisabled();
  await dialog.getByRole('checkbox',{name:'Tôi có quyền công bố nội dung và các kênh liên hệ đã xem trước.',exact:true}).check();await expect(confirm).toBeDisabled();
  await dialog.getByRole('checkbox',{name:'Tôi xác nhận đúng phiên bản, nhóm người xem và nhóm dữ liệu ở trên. Người đọc có thể lưu/chụp; thu hồi ngăn những lần phục vụ tiếp theo.',exact:true}).check();
  await confirm.click();await expect(dialog).not.toBeVisible();
  await expect.poll(()=>commands.filter(c=>c.path.endsWith('/publications')).length).toBe(1);
  expect(commands.find(c=>c.path.endsWith('/publications'))?.body).toEqual({expectedVersion:10,expectedPublicationVersion:2,expectedReleaseVersion:1,expectedOrganizationVersion:1,previewId:record,previewSha256:'redesign-preview-hash',confirmContentRights:true,confirmAudienceNotice:true});
  await expect(page.locator('.partner-draft-notice[data-state=saved]')).toHaveCount(0);
  await workflowScreens(page,'manager');
});

for (const role of ['SCHOOL_STAFF', 'ENTERPRISE'] as const) test(`connection list selects the only organization for ${role}`, async ({ page }) => {
  const requests = await fixture(page);
  const kind = role === 'SCHOOL_STAFF' ? 'SCHOOL_PRIMARY' : 'ENTERPRISE_PRIMARY';
  await page.route('**/api/v1/auth/me', route => route.fulfill({ json: {
    userId: target, email: 'viewer@example.test', displayName: 'Người xem kiểm thử', memberships: [{ role, organizationId: org }],
  } }));
  await page.route('**/api/v1/auth/me/permissions', route => route.fulfill({ json: [{
    role, organizationId: org, permissions: ['partner:connection:manage'],
  }] }));
  let secondOrganization = false;
  await page.route('**/api/v1/organization-mandates?*', route => {
    const pageIndex = Number(new URL(route.request().url()).searchParams.get('page'));
    const entries = pageIndex === 0 ? [
      { ...mandate, kind },
      { ...mandate, id: target, kind, effective: false },
      { ...mandate, id: org, organizationId: target, kind: kind === 'SCHOOL_PRIMARY' ? 'ENTERPRISE_PRIMARY' : 'SCHOOL_PRIMARY' },
    ] : [{ ...mandate, id: target, organizationId: target, kind }];
    return route.fulfill({ json: { ...netPage(entries), page: pageIndex, totalPages: secondOrganization ? 2 : 1 } });
  });

  await page.goto('/partners/connections');
  const picker = page.getByRole('combobox', { name: 'Tổ chức trao đổi', exact: true });
  await expect(page).toHaveURL('/partners/connections?workspace=' + org);
  await expect(page.getByRole('button', { name: 'Mở đề nghị', exact: true })).toBeVisible();
  await expect(picker).toHaveCount(0);
  expect(new Set(requests.filter(({ path }) => path.startsWith('/connections?')).map(({ workspace }) => workspace))).toEqual(new Set([org]));

  await page.reload();
  await expect(page.getByRole('button', { name: 'Mở đề nghị', exact: true })).toBeVisible();
  await expect(picker).toHaveCount(0);

  await page.goto('/partners/connections?workspace=' + target);
  await expect(page.getByRole('button', { name: 'Mở đề nghị', exact: true })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Chọn tổ chức để xem đề nghị kết nối' })).toBeVisible();
  await picker.selectOption(org);
  await expect(page.getByRole('button', { name: 'Mở đề nghị', exact: true })).toBeVisible();

  secondOrganization = true;
  await page.goto('/partners/connections');
  await expect(picker.locator('option')).toHaveCount(3);
  await expect(picker).toHaveValue('');
  await picker.selectOption(target);
  await expect(page).toHaveURL('/partners/connections?workspace=' + target);
  await expect(page.getByRole('button', { name: 'Mở đề nghị', exact: true })).toBeVisible();
});

test('connection forms and next-step sidebar retain response versions and explicit workspace at all target widths',async({page})=>{
  test.setTimeout(60000);await fixture(page);await page.emulateMedia({reducedMotion:'reduce'});
  let connection={id:record,senderOrganizationId:target,receiverOrganizationId:org,schoolOrganizationId:org,enterpriseOrganizationId:target,state:'PENDING',version:4,submissionNo:1,data:{purpose:'Trao đổi chương trình thực tập',message:'Đề nghị có thông tin để hai bên cùng đối chiếu.',workItems:['Hướng dẫn theo chương trình'],sectorRefs:[],period:{startDate:'2026-12-01',endDate:'2027-05-30'},expectedPlaces:12,location:'Hà Nội'},policyVersion:'UI-1',createdAt:'2026-11-30T00:00:00Z',expiresAt:'2099-12-31T00:00:00Z',lastReason:null,previousRequestId:null};
  const responses:{body:unknown;workspace:string|undefined;key:string|undefined}[]=[];
  await page.route('**/api/v1/connections/'+record,route=>route.fulfill({json:connection}));
  await page.route('**/api/v1/connections/'+record+'/parties',route=>route.fulfill({json:[{organizationId:target,legalName:'Đối tác trao đổi'},{organizationId:org,legalName:'Nhà trường kiểm thử'}]}));
  await page.route('**/api/v1/connections/'+record+'/history?*',route=>route.fulfill({json:netPage([{id:record,sequence:1,event:'CREATED',state:'PENDING',reason:null,data:connection.data,occurredAt:connection.createdAt}])}));
  await page.route('**/api/v1/organization-relations/'+target,route=>route.fulfill({json:{nextAction:'OPEN_T5',schoolVerificationId:record,schoolVerificationState:'APPROVED',cooperationIds:[record,target],cooperationsTruncated:false}}));
  await page.route('**/api/v1/connections/'+record+'/response',route=>{const req=route.request();responses.push({body:req.postDataJSON(),workspace:req.headers()['x-organization-id'],key:req.headers()['idempotency-key']});connection={...connection,state:'NEEDS_INFORMATION',version:5};return route.fulfill({json:connection});});
  await page.setViewportSize({width:390,height:844});
  await page.goto('/partners/connections?workspace='+org);
  await page.getByLabel('Chiều đề nghị',{exact:true}).selectOption('INCOMING');
  const open = page.getByRole('button',{name:'Mở đề nghị',exact:true});
  await open.press('Enter');
  const detail = page.getByRole('dialog',{name:'Chi tiết đề nghị kết nối',exact:true});
  await expect(detail.getByRole('heading',{name:'Đối tác trao đổi',exact:true})).toBeVisible();
  expect(await detail.evaluate(node=>node.scrollWidth <= node.clientWidth)).toBe(true);
  await expect(page).toHaveURL(/\/partners\/connections\?workspace=/);
  await page.keyboard.press('Escape');
  await expect(detail).toHaveCount(0);
  await expect(open).toBeFocused();
  await expect(page.getByLabel('Chiều đề nghị',{exact:true})).toHaveValue('INCOMING');
  await page.locator('.partner-connection-row .partner-col-main').click();
  await expect(detail).toBeVisible();
  await detail.getByRole('button',{name:'Đóng',exact:true}).click();
  await expect(detail).toHaveCount(0);
  await page.goto('/partners/connections/'+record+'?workspace='+org);
  await expect(page.locator('.partner-connection-aside').getByRole('heading',{name:'Hồ sơ liên quan',exact:true})).toBeVisible();
  await expect(page.getByRole('link',{name:'Mở hồ sơ xác minh',exact:true})).toBeVisible();
  await expect(page.locator('.partner-connection-facts')).toContainText('01/12/2026 – 30/05/2027');
  await expect(page.getByRole('button',{name:'Yêu cầu bổ sung',exact:true})).toBeDisabled();
  await page.getByLabel('Lý do',{exact:true}).fill('Cần thống nhất thời gian hướng dẫn.');
  await page.getByRole('button',{name:'Yêu cầu bổ sung',exact:true}).click();
  await expect.poll(()=>responses.length).toBe(1);
  expect(responses[0]).toMatchObject({workspace:org,body:{expectedVersion:4,decision:'REQUEST_INFO',reason:'Cần thống nhất thời gian hướng dẫn.'}});expect(responses[0].key).toBeTruthy();
  await workflowScreens(page,'connection-detail');
  connection={...connection,state:'ACCEPTED',version:6};
  await page.route('**/api/v1/connections/'+record+'/close',route=>{
    expect(route.request().postDataJSON()).toEqual({expectedVersion:6,reason:'Đã thống nhất kế hoạch.'});
    connection={...connection,state:'CLOSED',version:7};
    return route.fulfill({json:connection});
  });
  await page.reload();
  await expect(page.getByRole('heading',{name:'Đã đồng ý trao đổi',exact:true})).toBeVisible();
  await expect(page.getByText('Hạn phản hồi',{exact:true})).toHaveCount(0);
  await expect(page.getByRole('link',{name:'Hồ sơ hợp tác 1',exact:true})).toBeHidden();
  await page.getByText('2 hồ sơ hợp tác',{exact:true}).click();
  await expect(page.getByRole('link',{name:'Hồ sơ hợp tác 1',exact:true})).toBeVisible();
  await expect(page.getByRole('textbox',{name:'Lý do',exact:true})).toBeHidden();
  await page.getByText('Đóng trao đổi',{exact:true}).click();
  await page.getByRole('textbox',{name:'Lý do',exact:true}).fill('Đã thống nhất kế hoạch.');
  await page.getByRole('button',{name:'Xác nhận đóng',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Đã đóng trao đổi',exact:true})).toBeVisible();
  connection={...connection,senderOrganizationId:org,receiverOrganizationId:target,state:'PENDING',version:8};
  await page.route('**/api/v1/organization-relations/'+target,route=>route.fulfill({
    json:{nextAction:'OPEN_CONNECTION',schoolVerificationId:null,schoolVerificationState:null,cooperationIds:[],cooperationsTruncated:false},
  }));
  await page.route('**/api/v1/connections/'+record+'/withdraw',route=>{
    expect(route.request().postDataJSON()).toEqual({expectedVersion:8,reason:'Đã thay đổi kế hoạch.'});
    connection={...connection,state:'WITHDRAWN',version:9};
    return route.fulfill({json:connection});
  });
  await page.reload();
  await expect(page.getByRole('link',{name:'Gửi yêu cầu xem xét',exact:true})).toBeVisible();
  await expect(page.getByRole('heading',{name:'Hồ sơ liên quan',exact:true})).toHaveCount(0);
  await expect(page.getByRole('textbox',{name:'Lý do',exact:true})).toBeHidden();
  await page.getByText('Rút đề nghị',{exact:true}).click();
  const withdraw = page.getByRole('button',{name:'Xác nhận rút',exact:true});
  await expect(withdraw).toBeDisabled();
  await page.getByRole('textbox',{name:'Lý do',exact:true}).fill('Đã thay đổi kế hoạch.');
  await withdraw.click();
  await expect(page.getByRole('heading',{name:'Đã rút',exact:true})).toBeVisible();
  await page.goto('/partners/connections/new?workspace='+org+'&target='+target);
  await expect(page.getByLabel('Mục đích trao đổi',{exact:true})).toBeVisible();
  await workflowScreens(page,'connection-compose');
});

test('opening a review draft by its title or row allows confirmed deletion', async ({page}) => {
  await fixture(page);
  const draft = {
    id:record, kind:'APPLICATION', contextId:org, state:'DRAFT', version:2,
    message:'Yêu cầu nháp kiểm thử', evidence:[], redacted:false, publicReason:null,
    createdAt:'2026-11-30T00:00:00Z', updatedAt:'2026-11-30T00:00:00Z',
  };
  let deleted = false;
  await page.route('**/api/v1/review-cases?*', route => route.fulfill({json:netPage(deleted ? [] : [draft])}));
  await page.route('**/api/v1/review-cases/'+record, route => route.fulfill({json:draft}));
  await page.route('**/api/v1/review-cases/'+record+'/entries?*', route => route.fulfill({json:netPage([])}));
  await page.route('**/api/v1/review-cases/'+record+'/soft-delete', async route => {
    expect(route.request().postDataJSON()).toEqual({expectedVersion:2});
    expect(route.request().headers()['idempotency-key']).toBeTruthy();
    deleted = true;
    await route.fulfill({json:{id:record, deleted:true}});
  });
  await page.goto('/partners/review-cases');
  await expect(page.locator('.partner-concern-table-head')).not.toContainText('Thao tác');
  const title = page.getByRole('link',{name:draft.message,exact:true});
  await title.press('Enter');
  const modal = page.locator('.partner-concern-modal');
  await expect(modal.getByRole('button',{name:'Xóa bản nháp',exact:true})).toBeVisible();
  await modal.getByRole('button',{name:'Đóng',exact:true}).click();
  await page.locator('.partner-case-col-date').click();
  const remove = modal.getByRole('button',{name:'Xóa bản nháp',exact:true});
  await expect(remove).toBeVisible();
  page.once('dialog', dialog => dialog.dismiss());
  await remove.click();
  await expect(remove).toBeVisible();
  page.once('dialog', dialog => dialog.accept());
  await remove.click();
  await expect(modal).toHaveCount(0);
  await expect(title).toHaveCount(0);
});

test('review presentation keeps redacted content private and admin decisions require the existing reason and version',async({page})=>{
  test.setTimeout(60000);await fixture(page);await page.emulateMedia({reducedMotion:'reduce'});
  const base={id:record,kind:'CONNECTION',contextId:target,state:'NEEDS_INFORMATION',version:3,message:'SOURCE_PRIVATE_DO_NOT_RENDER',evidence:[],redacted:true,publicReason:'Cần làm rõ chương trình.',createdAt:'2026-11-30T00:00:00Z',updatedAt:'2026-11-30T00:00:00Z',internalNote:'INTERNAL_NOTE_DO_NOT_RENDER'};
  const actions:unknown[]=[];
  await page.route('**/api/v1/review-cases/'+record,route=>route.fulfill({json:base}));
  await page.route('**/api/v1/review-cases/'+record+'/entries?*',route=>route.fulfill({json:netPage([{sequence:1,visibility:'REQUESTER',message:'Trao đổi bạn được phép xem.',evidence:[],createdAt:base.createdAt}])}));
  await page.goto('/partners/review-cases/'+record);
  await expect(page.getByRole('heading',{name:'Phản hồi theo yêu cầu',exact:true})).toBeVisible();
  await expect(page.locator('.partner-page')).not.toContainText('SOURCE_PRIVATE_DO_NOT_RENDER');await expect(page.locator('.partner-page')).not.toContainText('INTERNAL_NOTE_DO_NOT_RENDER');
  await expect(page.getByRole('heading',{name:'Phân xử theo quyền hiện hành',exact:true})).toHaveCount(0);
  await workflowScreens(page,'case-user');
  await page.route('**/api/v1/admin/review-cases/'+record,route=>route.fulfill({json:{...base,redacted:false,state:'UNDER_REVIEW',message:'Nội dung vụ việc kiểm thử được phép mở.',internalNote:'Ghi chú nội bộ của Admin.'}}));
  await page.route('**/api/v1/admin/review-cases/'+record+'/entries?*',route=>route.fulfill({json:netPage([])}));
  await page.route('**/api/v1/admin/review-cases/'+record+'/parties',route=>route.fulfill({json:[{organizationId:org,legalName:'Nhà trường kiểm thử'}]}));
  await page.route('**/api/v1/admin/review-cases/'+record+'/actions',route=>{actions.push(route.request().postDataJSON());return route.fulfill({json:{...base,redacted:false,version:4}});});
  await page.goto('/admin/review-cases/'+record);
  const panel=page.locator('.partner-admin-decision');await expect(panel.getByRole('heading',{name:'Phân xử theo quyền hiện hành',exact:true})).toBeVisible();
  await expect(panel.getByRole('button',{name:'Ghi kết luận giải quyết',exact:true})).toBeDisabled();
  await workflowScreens(page,'case-admin');
  await panel.getByLabel('Lý do được phép chia sẻ',{exact:true}).fill('Bổ sung thông tin theo phạm vi vụ việc.');
  await panel.getByLabel('Ghi chú nội bộ',{exact:true}).fill('Ghi chú phục vụ đối chiếu riêng.');
  await panel.getByRole('button',{name:'Yêu cầu bổ sung riêng',exact:true}).click();
  await expect.poll(()=>actions.length).toBe(1);expect(actions[0]).toEqual({expectedVersion:3,action:'REQUEST_INFO',publicReason:'Bổ sung thông tin theo phạm vi vụ việc.',internalNote:'Ghi chú phục vụ đối chiếu riêng.',requestedParty:'REQUESTER',recipientOrganizationId:null});
});

test('network notices show read state and delivery without implicitly choosing an organization',async({page})=>{
  test.setTimeout(60000);await fixture(page);await page.emulateMedia({reducedMotion:'reduce'});let marked=false;const readCalls:{body:unknown;key:string|undefined}[]=[];
  await page.route('**/api/v1/network-notifications?*',route=>route.fulfill({json:netPage([{id:record,eventType:'UPDATED',targetType:'CONNECTION',targetId:record,createdAt:'2026-11-30T00:00:00Z',readAt:marked?'2026-12-01T00:00:00Z':null,message:'Đề nghị kết nối đã được cập nhật.',deliveryState:'SENT'},{id:target,eventType:'CASE',targetType:'REVIEW_CASE',targetId:record,createdAt:'2026-11-30T00:00:00Z',readAt:'2026-11-30T00:00:00Z',message:'Yêu cầu xem xét có trao đổi mới.',deliveryState:'FAILED'}])}));
  await page.route('**/api/v1/network-notifications/'+record+'/read',route=>{marked=true;readCalls.push({body:route.request().postDataJSON(),key:route.request().headers()['idempotency-key']});return route.fulfill({json:{readAt:'2026-12-01T00:00:00Z'}});});
  await page.goto('/partners/notifications');
  await expect(page.getByRole('link',{name:'Mở đề nghị theo tổ chức đã chọn',exact:true})).toHaveCount(0);
  await expect(page.locator('.partner-unread-label')).toHaveCount(1);await expect(page.locator('.partner-notification.is-read')).toHaveCount(1);
  const noticeScope=page.locator('.partner-notification-scope select');
  await expect(noticeScope).toHaveAccessibleName(/^Phạm vi mở đề nghị kết nối/);
  await noticeScope.selectOption(org);
  const open = page.getByRole('link',{name:'Mở đề nghị theo tổ chức đã chọn',exact:true});
  await expect(open).toHaveAttribute('href','/partners/connections/'+record+'?workspace='+org);
  await open.click();
  const detail = page.getByRole('dialog',{name:'Chi tiết đề nghị kết nối',exact:true});
  await expect(detail).toBeVisible();
  await expect(page).toHaveURL(/\/partners\/notifications$/);
  await detail.getByRole('button',{name:'Đóng',exact:true}).click();
  await expect(open).toBeFocused();
  await workflowScreens(page,'notices');
  await page.getByRole('button',{name:'Đánh dấu đã xem',exact:true}).first().click();await expect.poll(()=>readCalls.length).toBe(1);expect(readCalls[0].body).toEqual({});expect(readCalls[0].key).toBeTruthy();await expect(page.locator('.partner-unread-label')).toHaveCount(0);
});

test('campaign bulk selection keeps ineligible organizations out and stays limited to the current page',async({page})=>{
  test.setTimeout(60000);await fixture(page);await page.emulateMedia({reducedMotion:'reduce'});
  const eligibleA='00000000-0000-4000-8000-000000000444',eligibleB='00000000-0000-4000-8000-000000000445',eligibleNext='00000000-0000-4000-8000-000000000446';
  const invited:{body:unknown;key:string|undefined}[]=[];
  await page.route('**/api/v1/admin/partner-publication-campaigns/'+record+'/candidates?*',route=>{const currentPage=Number(new URL(route.request().url()).searchParams.get('page')||0);return route.fulfill({json:{items:currentPage?[{organizationId:eligibleNext,legalName:'Tổ chức trang sau',organizationType:'UNIVERSITY',state:'ELIGIBLE'}]:[{organizationId:eligibleA,legalName:'Đối tác đủ điều kiện A',organizationType:'ENTERPRISE',state:'ELIGIBLE'},{organizationId:eligibleB,legalName:'Đối tác đủ điều kiện B',organizationType:'UNIVERSITY',state:'ELIGIBLE'},{organizationId:target,legalName:'Đối tác đã chia sẻ',organizationType:'ENTERPRISE',state:'ALREADY_SHARED'},{organizationId:org,legalName:'Đối tác đã từ chối',organizationType:'ENTERPRISE',state:'OPTED_OUT'},{organizationId:record,legalName:'Đối tác chờ quyền',organizationType:'ENTERPRISE',state:'NO_CURRENT_MANAGER'}],page:currentPage,size:25,totalElements:26,emptyReason:null,facets:[]}});});
  await page.route('**/api/v1/admin/partner-publication-campaigns/'+record+'/invitations',route=>{invited.push({body:route.request().postDataJSON(),key:route.request().headers()['idempotency-key']});return route.fulfill({json:{queued:2}});});
  await page.goto('/admin/partner-publication-campaigns/'+record);
  await expect(page.locator('.partner-candidate')).toHaveCount(5);
  await expect(page.locator('.partner-candidate[data-state=OPTED_OUT] input')).toBeDisabled();await expect(page.locator('.partner-candidate[data-state=NO_CURRENT_MANAGER] input')).toBeDisabled();
  const select=page.getByRole('button',{name:'Chọn tổ chức đủ điều kiện trên trang',exact:true});await select.click();await expect(page.locator('.partner-candidate input:checked')).toHaveCount(2);
  const colors=await page.locator('.partner-campaign-metrics > div').evaluateAll(nodes=>nodes.map(node=>getComputedStyle(node).backgroundColor));expect(new Set(colors).size).toBe(4);
  await workflowScreens(page,'campaign');
  await page.getByRole('button',{name:'Bỏ chọn trang này',exact:true}).click();await expect(page.locator('.partner-candidate input:checked')).toHaveCount(0);await select.click();
  await page.getByRole('button',{name:'Xếp hàng lời mời cho 2 tổ chức đã chọn',exact:true}).click();await expect.poll(()=>invited.length).toBe(1);expect(invited[0].body).toEqual({expectedVersion:1,organizationIds:[eligibleA,eligibleB]});expect(invited[0].key).toBeTruthy();
  await page.locator('.u-pager').getByRole('button',{name:'Sau',exact:true}).click();await expect(page.locator('.partner-candidate')).toHaveCount(1);await select.click();await expect(page.locator('.partner-candidate input:checked')).toHaveCount(1);await expect(page.locator('.partner-candidate')).toContainText('Tổ chức trang sau');
});

test('organization operation and email-verification entry cards stay compact and preserve access gates', async ({ page }, testInfo) => {
  await fixture(page, { denied: true });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/api/v1/partner-discovery/eligibility', route => route.fulfill({ json: { eligible: false } }));
  await page.goto('/partners/discovery');
  const verification = page.locator('.partner-discovery-verification');
  await expect(verification.getByRole('link', { name: 'Xác thực email hiện hành', exact: true })).toHaveAttribute('href', '/onboarding');
  await expect(page.locator('.partner-directory-card')).toHaveCount(0);
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 900 }); await noOverflow(page);
    await verification.screenshot({ path: testInfo.outputPath('discovery-verification-' + width + '.png'), animations: 'disabled' });
    const actions = verification.locator('.partner-verification-actions');
    if (width === 1440) {
      const link = (await actions.locator('a').boundingBox())!, button = (await actions.locator('button').boundingBox())!;
      expect(Math.abs(link.y - button.y)).toBeLessThan(2);
    }
  }
  await page.goto('/organizations/' + org + '/members');
  const operations = page.locator('.org-operations-workspace');
  await expect(operations.getByRole('heading', { name: 'Chưa có quyền đại diện hiện hành', exact: true })).toBeVisible();
  await expect(operations.getByRole('heading', { name: 'Thiết lập kỳ thực tập', exact: true })).toHaveCount(0);
  await expect(operations.getByRole('link', { name: 'Mở hồ sơ đăng ký', exact: true })).toHaveAttribute('href', '/onboarding/applications/new');
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 900 }); await noOverflow(page);
    await operations.screenshot({ path: testInfo.outputPath('organization-operations-' + width + '.png'), animations: 'disabled' });
  }
});

test('organization operation offers only organizations with effective representative authority', async ({ page }) => {
  await fixture(page);
  const expired = '00000000-0000-4000-8000-000000000223';
  const organizations = [
    {id:org,name:'Công ty có quyền đại diện'},
    {id:target,name:'Công ty chỉ có tư cách thành viên'},
    {id:record,name:'Công ty có quyền ở trang kế tiếp'},
    {id:expired,name:'Công ty đã hết quyền'},
  ];
  await page.route('**/api/v1/auth/me', route => route.fulfill({json:{userId:target,email:'viewer@example.test',displayName:'Người xem kiểm thử',
    memberships:organizations.map(item=>({role:'ENTERPRISE',organizationId:item.id}))}}));
  await page.route('**/api/v1/auth/me/permissions', route => route.fulfill({json:organizations.map(item=>({role:'ENTERPRISE',organizationId:item.id,permissions:[]}))}));
  await page.route('**/api/v1/onboarding/organizations', route => route.fulfill({json:organizations.map(item => ({
    ...item,type:'ENTERPRISE',status:'VERIFIED',
  }))}));
  await page.route('**/api/v1/onboarding/organizations/*/readiness', route => route.fulfill({json:{missing:[]}}));
  const effective = {...mandate,kind:'ENTERPRISE_PRIMARY'};
  let includeSecond = true;
  await page.route('**/api/v1/organization-mandates?*', route => {
    const pageNumber = Number(new URL(route.request().url()).searchParams.get('page') ?? 0);
    const content = pageNumber ? [{...effective,organizationId:record}] : [effective,{...effective,organizationId:expired,effective:false}];
    return route.fulfill({json:{...netPage(content),page:pageNumber,totalPages:includeSecond ? 2 : 1}});
  });
  await page.goto('/school/setup');
  const operations = page.locator('.org-operations-workspace');
  const selector = operations.getByLabel('Tổ chức vận hành', {exact:true});
  await expect(selector.locator('option')).toHaveText(['Chọn tổ chức…','Công ty có quyền đại diện','Công ty có quyền ở trang kế tiếp']);
  await selector.selectOption(record);
  await expect(operations.getByRole('heading', {name:'Thành viên tổ chức',exact:true})).toBeVisible();

  includeSecond = false;
  await page.reload();
  await expect(selector).toHaveCount(0);
  await expect(operations.locator('.org-operations-identity strong')).toHaveText('Công ty có quyền đại diện');
  await expect(operations.getByRole('heading', {name:'Thành viên tổ chức',exact:true})).toBeVisible();
  await page.goto('/organizations/' + target + '/members');
  await expect(operations.getByRole('heading', {name:'Chưa có quyền đại diện hiện hành',exact:true})).toBeVisible();
  await expect(operations.getByRole('heading', {name:'Thành viên tổ chức',exact:true})).toHaveCount(0);
});

test('desktop profile refresh retains DOM and keyboard focus; access denial removes published details',async({page})=>{
 await page.clock.install();await fixture(page);let reads=0,denied=false;
 await page.route('**/api/v1/partner-directory/'+target,route=>{reads++;return denied?route.fulfill({status:403,json:{errorCode:'ACCESS_DENIED'}}):route.fulfill({json:profile(false)});});
 await page.goto('/partners/directory/'+target+'?workspace='+org);
 const article=page.locator('.is-published-profile');await expect(article).toBeVisible();await article.evaluate(node=>node.setAttribute('data-persisted','yes'));
 const link=article.getByRole('link',{name:'Gửi đề nghị kết nối',exact:true});await link.focus();
 const before=reads;await page.clock.fastForward(15100);await expect.poll(()=>reads).toBeGreaterThan(before);await expect(article).toHaveAttribute('data-persisted','yes');await expect(link).toBeFocused();
 denied=true;await page.clock.fastForward(15100);await expect(article).toHaveCount(0);await expect(page.getByText('private-contact@example.test',{exact:false})).toHaveCount(0);
});
