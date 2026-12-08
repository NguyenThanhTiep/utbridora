import {expect,test,type Page} from '@playwright/test';
import type {Draft,Own,Profile,Reference} from '../src/modules/partners/api';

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
  await page.getByRole('checkbox',{name:'Doanh nghiệp',exact:true}).check();await page.getByLabel('Địa phương',{exact:true}).selectOption('HN');
  await page.getByRole('checkbox',{name:'Công nghệ thông tin',exact:true}).check();
  await page.getByLabel('Tìm tên',{exact:true}).fill('Đối tác');await page.getByRole('button',{name:'Áp dụng bộ lọc',exact:true}).click();
  await expect.poll(()=>requests.filter(r=>r.path.startsWith('/partner-discovery?')&&r.path.includes('organizationType=ENTERPRISE')&&r.path.includes('locationCode=HN')&&r.path.includes('sectorNamespace=SECTOR')&&r.path.includes('sectorCode=IT')).length).toBeGreaterThan(0);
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

test('wheel over a long filter panel scrolls only its contents, including at both boundaries',async({page})=>{
  await page.setViewportSize({width:1440,height:900});await fixture(page,{count:12});
  const manyRefs=[...refs,...Array.from({length:32},(_,index)=>({namespace:'SECTOR',code:'SECTOR-'+index,label:'Lĩnh vực thử nghiệm '+index,kind:'SECTOR',source:'Test reference'}))];
  await page.route('**/api/v1/partner-discovery/references?*',route=>route.fulfill({json:{items:manyRefs,content:manyRefs}}));
  await page.goto('/partners/discovery');await expect(page.locator('.partner-directory-card')).toHaveCount(12);
  const rail=page.locator('.partner-filter-rail'),results=page.locator('.partner-directory-results');
  for(const [width,height]of [[1440,900],[1366,768]]){
    await page.setViewportSize({width,height});await page.evaluate(()=>window.scrollTo(0,0));
    await rail.evaluate(node=>{node.scrollTop=0;});
    await expect.poll(()=>rail.evaluate(node=>node.scrollHeight-node.clientHeight)).toBeGreaterThan(100);
    await expect.poll(()=>rail.evaluate(node=>node.getBoundingClientRect().bottom)).toBeLessThanOrEqual(height-8);
    const pageTop=await page.evaluate(()=>scrollY),resultsTop=(await results.boundingBox())!.y,box=(await rail.boundingBox())!;
    await page.mouse.move(box.x+box.width/2,box.y+Math.min(100,box.height/2));
    await page.mouse.wheel(0,300);
    await expect.poll(()=>rail.evaluate(node=>node.scrollTop)).toBeGreaterThan(80);
    await finishWheelFrame(page);
    expect(await page.evaluate(()=>scrollY)).toBe(pageTop);expect((await results.boundingBox())!.y).toBeCloseTo(resultsTop,0);
    await rail.evaluate(node=>{node.scrollTop=node.scrollHeight;});await page.mouse.wheel(0,450);await finishWheelFrame(page);
    expect(await page.evaluate(()=>scrollY)).toBe(pageTop);
    await rail.evaluate(node=>{node.scrollTop=0;});await page.mouse.wheel(0,-450);await finishWheelFrame(page);
    expect(await page.evaluate(()=>scrollY)).toBe(pageTop);
  }
  await page.screenshot({path:'test-results/partner-filter-independent-scroll.png',animations:'disabled'});
});

test('a filter panel that fits still contains the wheel while scrolling results remains available',async({page})=>{
  await page.setViewportSize({width:1440,height:900});await fixture(page,{count:12});await page.goto('/partners/discovery');
  await expect(page.locator('.partner-directory-card')).toHaveCount(12);
  await page.evaluate(()=>window.scrollTo(0,450));await expect.poll(()=>page.evaluate(()=>scrollY)).toBeGreaterThan(200);
  const rail=page.locator('.partner-filter-rail');
  await expect.poll(()=>rail.evaluate(node=>node.scrollHeight-node.clientHeight)).toBeLessThanOrEqual(1);
  const before=await page.evaluate(()=>scrollY),box=(await rail.boundingBox())!;
  await page.mouse.move(box.x+box.width/2,box.y+100);await page.mouse.wheel(0,400);await finishWheelFrame(page);
  expect(await page.evaluate(()=>scrollY)).toBe(before);
  await page.mouse.wheel(0,-400);await finishWheelFrame(page);expect(await page.evaluate(()=>scrollY)).toBe(before);
  const results=(await page.locator('.partner-directory-results').boundingBox())!;
  await page.mouse.move(results.x+80,300);await page.mouse.wheel(0,300);
  await expect.poll(()=>page.evaluate(()=>scrollY)).toBeGreaterThan(before+50);
});

test('full directory/profile preserve workspace media headers, action routes and provenance',async({page})=>{
  const requests=await fixture(page);await page.goto('/partners/directory?workspace='+org);await pictures(page);
  const action=page.locator('.partner-directory-card').first().getByRole('link',{name:'Gửi đề nghị kết nối',exact:true});
  await expect(action).toHaveAttribute('href',new RegExp('workspace='+org+'&target='));
  const actionPositions=await page.locator('.partner-directory-card').first().locator('.partner-card-buttons > *').evaluateAll(nodes=>nodes.map(node=>Math.round(node.getBoundingClientRect().top)));
  expect(actionPositions[0]).toBe(actionPositions[1]);
  await page.getByRole('button',{name:'Xem hồ sơ',exact:true}).first().click();await expect(page.locator('.partner-profile')).toBeVisible();
  await expect(page.getByRole('heading',{name:'Kênh liên hệ được công bố'})).toBeVisible();await expect(page.locator('.partner-profile')).toContainText('private-contact@example.test');
  await expect(page.getByText('Chưa có đủ nguồn để hiển thị thông tin hoạt động.',{exact:true})).toBeVisible();
  await page.screenshot({path:'test-results/partner-full-profile.png',fullPage:true,animations:'disabled'});
  for(const width of [390,320]){await page.setViewportSize({width,height:844});await noOverflow(page);}
  expect(requests.filter(r=>r.path.startsWith('/partner-media/')).every(r=>r.workspace===org)).toBe(true);
});

test('manager preserves the native audience dialog, no preselected early disclosure and Escape focus restoration',async({page})=>{
  await fixture(page);await page.goto('/partners/manage?workspace='+org);
  const early=page.getByLabel('Cá nhân đã xác thực email · tùy chọn',{exact:true});await expect(early).not.toBeChecked();
  const preview=page.getByRole('button',{name:'Xem trước nháp để công bố',exact:true});await expect(preview).toBeEnabled();await preview.click();
  const dialog=page.locator('dialog.partner-dialog');await expect(dialog).toBeVisible();await expect(page.locator('.partner-preview-grid > section')).toHaveCount(2);
  await expect(page.locator('.partner-preview-grid > section').last()).not.toContainText('private-contact@example.test');
  await expect(page.getByRole('button',{name:'Xác nhận đúng phạm vi đã xem trước',exact:true})).toBeDisabled();
  for(const [width,height] of [[1440,900],[390,844],[320,844]]){
    await page.setViewportSize({width,height});await noOverflow(page);
    await expect.poll(()=>dialog.evaluate(node=>node.scrollWidth-node.clientWidth)).toBeLessThanOrEqual(1);
    await page.screenshot({path:`test-results/partner-preview-${width}.png`,animations:'disabled'});
  }
  await page.keyboard.press('Escape');await expect(dialog).not.toBeVisible();await expect(preview).toBeFocused();
});

test('network pages, campaign and organization forms remain readable at desktop and mobile sizes',async({page})=>{
  await fixture(page);await page.emulateMedia({reducedMotion:'reduce'});
  const routes=[['connections','/partners/connections?workspace='+org,'.partner-record-card'],['cases','/partners/review-cases','.partner-record-card'],['notifications','/partners/notifications','.partner-notification'],['campaign','/admin/partner-publication-campaigns/'+record,'.partner-candidate'],['onboarding','/onboarding/applications/new','.org-form'],['operations','/organizations/'+org+'/members','.org-page']];
  for(const [name,url,selector]of routes){
    await page.goto(url);await expect(page.locator(selector).first()).toBeVisible();
    for(const [width,height]of [[1440,900],[390,844],[320,844]]){await page.setViewportSize({width,height});await noOverflow(page);await page.screenshot({path:`test-results/partner-${name}-${width}.png`,fullPage:true,animations:'disabled'});}
  }
  await expect(page.getByRole('heading',{name:'Thiết lập kỳ thực tập',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'KY-THU-NGHIEM · Bản nháp',exact:true}).click();
  await expect(page.getByLabel('Mã danh mục 1',{exact:true})).toHaveValue('IT');await noOverflow(page);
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
