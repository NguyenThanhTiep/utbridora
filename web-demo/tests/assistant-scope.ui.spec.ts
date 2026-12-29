import {test,expect} from '@playwright/test';
for(const change of ['Tổ chức khác','Kỳ khác','Vai trò khác'])test(`F11 late stats cannot survive ${change}`,async({page})=>{
  let release=()=>{},calls=0;const held=new Promise<void>(resolve=>{release=resolve;});
  await page.route('**/*',async route=>{const u=new URL(route.request().url());if(!['127.0.0.1','localhost'].includes(u.hostname))throw Error('External host forbidden');
    if(!u.pathname.startsWith('/api/v1/'))return route.continue();
    if(u.pathname.endsWith('/auth/csrf'))return route.fulfill({json:{headerName:'X-CSRF-TOKEN',token:'synthetic'}});
    if(!u.pathname.endsWith('/assistant/chat'))throw Error('Unmocked API');calls++;await held;
    await route.fulfill({json:{reply:'OLD SCOPE TOTAL 999',mode:'local-db',intent:'LIVE_STATS_ENTERPRISE',confidence:1,actions:[],suggestions:[]}});
  });
  await page.setViewportSize({width:1440,height:1000});await page.goto('/tests/fixtures/assistant-scope.html');
  await page.getByRole('button',{name:'Mở trợ lý UTBridora'}).click();await page.getByRole('textbox',{name:'Câu hỏi cho trợ lý'}).fill('Doanh nghiệp tôi đang có bao nhiêu đợt?');
  await page.getByRole('button',{name:'Gửi câu hỏi',exact:true}).click();await expect.poll(()=>calls).toBe(1);
  await page.getByRole('button',{name:change,exact:true}).click();release();
  await expect(page.getByRole('button',{name:'Gửi câu hỏi',exact:true})).toBeEnabled();await expect(page.getByRole('log',{name:'Cuộc trò chuyện'})).not.toContainText('OLD SCOPE TOTAL 999');
});
test('F11 sends only the selected filter and shows partial coverage without inventing token usage',async({page})=>{
  let sent:Record<string,unknown>|undefined;
  await page.route('**/*',async route=>{const u=new URL(route.request().url());if(!['127.0.0.1','localhost'].includes(u.hostname))throw Error('External host forbidden');if(!u.pathname.startsWith('/api/v1/'))return route.continue();
    if(u.pathname.endsWith('/auth/csrf'))return route.fulfill({json:{headerName:'X-CSRF-TOKEN',token:'synthetic'}});
    if(!u.pathname.endsWith('/assistant/chat'))throw Error('Unmocked API');sent=route.request().postDataJSON();
    return route.fulfill({json:{reply:'Synthetic partial result',mode:'local-db',intent:'LIVE_STATS_ENTERPRISE',confidence:1,actions:[],suggestions:[],coverage:{complete:false,evaluatedRecords:40,totalRecords:145,scope:'Synthetic selected scope',notice:'Dữ liệu chưa đầy đủ.'}}});
  });
  await page.setViewportSize({width:1440,height:1000});await page.goto('/tests/fixtures/assistant-scope.html');await page.getByRole('button',{name:'Mở trợ lý UTBridora'}).click();
  await page.getByRole('textbox',{name:'Câu hỏi cho trợ lý'}).fill('Doanh nghiệp tôi có bao nhiêu nhu cầu?');await page.getByRole('button',{name:'Gửi câu hỏi',exact:true}).click();
  const log=page.getByRole('log',{name:'Cuộc trò chuyện'});await expect(log).toContainText('Dữ liệu chưa đầy đủ.');await expect(log).toContainText('40/145');await expect(log).toContainText('Nguồn: AI UTBridora.');
  await expect(page.getByText('0 token',{exact:true})).toHaveCount(0);expect(sent?.scope).toEqual({organizationId:'00000000-0000-4000-8000-000000000001',schoolId:'00000000-0000-4000-8000-000000000003',termId:'00000000-0000-4000-8000-000000000004',role:'ENTERPRISE'});
});
