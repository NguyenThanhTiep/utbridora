import { expect, test, type Page } from '@playwright/test';

const self='11111111-1111-4111-8111-111111111111',mentor='22222222-2222-4222-8222-222222222222';
const hr='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',roomId='44444444-4444-4444-8444-444444444444';
const group='33333333-3333-4333-8333-333333333333',messageId='55555555-5555-4555-8555-555555555555';
const assignmentId='66666666-6666-4666-8666-666666666666',taskId='77777777-7777-4777-8777-777777777777';

const progressSummary='Nhóm có 5 sinh viên và 19 lượt giao việc quá hạn.';

async function reference(page:Page,width:number,withProgress=false) {
  await page.setViewportSize({width,height:1000});
  await page.addInitScript(()=>Object.defineProperty(window,'EventSource',{value:class {addEventListener(){}close(){}}}));
  const members=[{userId:self,displayLabel:'DC1426121001B',canMention:true},
    {userId:mentor,displayLabel:'Phạm Hoàng Nam',canMention:true,staffRoles:['MENTOR']},
    {userId:hr,displayLabel:'Lê Ngọc Mai',canMention:true,staffRoles:['HR']}];
  const message={id:messageId,clientMessageId:messageId,sequence:2,senderId:self,senderLabel:'DC1426121001B',text:'Em gửi bảng khối lượng đã bổ sung nguồn kích thước.',
    fileIds:[],mentionUserIds:[],replyToMessageId:null,createdAt:'2026-12-14T01:48:00Z',resourceRef:{resourceType:'TASK_ASSIGNMENT',resourceId:assignmentId}};
  let sends=0;
  await page.route('**/api/v1/**',route=>{
    const req=route.request(),path=new URL(req.url()).pathname;
    if(path.endsWith('/auth/csrf'))return route.fulfill({json:{headerName:'X-CSRF-TOKEN',token:'fixture'}});
    if(path.endsWith('/notification-center/status')||path.endsWith('/meetings/status'))return route.fulfill({json:{enabled:false}});
    if(path.endsWith('/collaboration/status'))return route.fulfill({json:{enabled:true}});
    if(path.endsWith('/ai-progress') && withProgress) return route.fulfill({json:{
      groupId:group,totalAssignments:31,newCount:4,inProgressCount:8,submittedCount:6,revisionCount:7,completedCount:6,overdueCount:19,
      summaryText:progressSummary,students:Array.from({length:5},(_,index)=>({caseId:String(index),displayLabel:`Sinh viên ${index+1}`,
        openCount:index,submittedCount:2,revisionCount:1,completedCount:3,overdueCount:index})),
    }});
    const room={id:roomId,state:'OPEN',version:1,latestSequence:2,lastReadSequence:2,readCursorVersion:1,unreadCount:0,
      capabilities:['READ','SEND_TEXT','SEND_FILE','REPLY','MENTION']};
    if(path.endsWith('/collaboration/conversations'))return route.fulfill({headers:{'X-Group-Peer-Read-Through':'2'},json:room});
    if(path.endsWith('/members'))return route.fulfill({json:{content:members,nextCursor:null}});
    if(path.endsWith('/messages')){
      if(req.method()!=='GET'){sends++;return route.fulfill({status:500,json:{errorCode:'UNEXPECTED_MUTATION'}});}
      return route.fulfill({json:{content:[message,{...message,id:taskId,sequence:1,senderId:mentor,senderLabel:'Phạm Hoàng Nam',resourceRef:null,
        text:'Chào em, nhớ ghi rõ đơn vị và nguồn của bản vẽ.',createdAt:'2026-12-13T09:50:00Z'}],nextCursor:null,
        pinEvents:[{version:1,messageId,actorId:mentor,pinned:true,afterSequence:2,createdAt:'2026-12-14T01:49:00Z'},
          {version:2,messageId,actorId:mentor,pinned:false,afterSequence:2,createdAt:'2026-12-14T01:50:00Z'}]}});
    }
    if(path.endsWith('/read-cursor'))return route.fulfill({json:room});
    if(path.endsWith('/t3/context-assignments/me'))return route.fulfill({json:[]});
    const task={taskId,groupId:group,title:'Bảng khối lượng từ bản vẽ mẫu',description:'Nội dung được đọc từ đúng API nhiệm vụ.',assignments:[{assignmentId,caseId:self}]};
    if(path.endsWith('/t3/tasks'))return route.fulfill({json:{content:[task],totalPages:1}});
    if(path.endsWith('/t3/tasks/'+taskId))return route.fulfill({json:task});
    return route.fulfill({json:{content:[],nextCursor:null}});
  });
  const params=new URLSearchParams({title:'Nhóm 1'});
  if(withProgress)params.set('contextId',assignmentId);
  await page.goto('/tests/fixtures/collaboration.html?'+params);
  await page.getByRole('button',{name:'Mở trao đổi',exact:true}).click();
  // The fixture shell is capped at 1000px; the real desktop workspace uses the available width.
  await page.addStyleTag({content:'.panel{max-width:none!important}'});
  await expect(page.locator('.chat-message')).toHaveCount(2);
  return ()=>sends;
}

test('group progress uses chat colors and displays every student row at desktop and mobile widths',async({page})=>{
  const sends=await reference(page,1440,true);
  await page.getByRole('button',{name:'@chatbot',exact:true}).click();
  await page.getByRole('button',{name:'Xem tiến độ nhóm',exact:true}).click();
  const panel=page.getByRole('region',{name:'Tóm tắt tiến độ từ chatbot',exact:true});
  const list=panel.getByRole('list',{name:'Tiến độ theo sinh viên',exact:true});
  await expect(list.getByRole('listitem')).toHaveCount(5);
  const headerGradient=await page.locator('.chat-conversation-header').evaluate(node=>getComputedStyle(node).backgroundImage);
  await expect(panel.locator('header')).toHaveCSS('background-image',headerGradient);
  for(const width of [1440,390]){
    await page.setViewportSize({width,height:1000});
    await expect.poll(()=>list.evaluate(node=>node.scrollHeight-node.clientHeight)).toBe(0);
    await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await panel.getByRole('button',{name:'Đưa tóm tắt vào ô chat',exact:true}).click();
  await expect(page.locator('.chat-composer textarea')).toHaveValue(progressSummary);
  expect(sends()).toBe(0);
});

test('student Mentor chatbot command stays private and offers no invitation form', async ({ page }) => {
  const sends = await reference(page, 390);
  await expect(page.getByRole('button', { name: '@chatbot', exact: true })).toHaveCount(0);
  await page.getByLabel('Nội dung tin nhắn').fill('@chatbot mời mentor private@example.test');
  await page.getByRole('button', { name: 'Gửi tin nhắn', exact: true }).click();
  const panel = page.getByRole('region', { name: 'Luồng hoạt động của Mentor' });
  await expect(panel.getByRole('listitem')).toHaveCount(4);
  await expect(panel.getByLabel('Email Mentor')).toHaveCount(0);
  await expect(page.getByLabel('Nội dung tin nhắn')).toBeEmpty();
  expect(sends()).toBe(0);
});

for(const width of [1440,1920])test(`reference chat desktop ${width}: header, thread, composer, resource and roster`,async({page},testInfo)=>{
  const sends=await reference(page,width);
  const header=page.locator('.chat-conversation-header'),thread=page.locator('.chat-messages'),composer=page.locator('.chat-composer');
  await expect(header.getByRole('heading',{name:'Nhóm 1',exact:true})).toBeVisible();
  await expect(header).toContainText('3 thành viên');
  await expect(header).toHaveCSS('background-image',/linear-gradient/);
  await expect(header.getByRole('heading')).toHaveCSS('color','rgb(255, 255, 255)');
  await expect(page.locator('.chat-own .chat-message-bubble')).toHaveCSS('background-image',/linear-gradient/);
  await expect(page.locator('.chat-day-divider time')).toHaveCount(2);
  await expect(page.locator('.chat-pin-feedback.is-pin')).toContainText('Phạm Hoàng Nam đã ghim');
  await expect(page.locator('.chat-pin-feedback.is-unpin')).toContainText('Phạm Hoàng Nam đã bỏ ghim');
  const threadBox=await thread.boundingBox(),composeBox=await composer.boundingBox();
  expect(threadBox&&composeBox&&composeBox.y>=threadBox.y+threadBox.height-1).toBeTruthy();
  const draftInput = page.getByLabel('Nội dung tin nhắn');
  await draftInput.fill('Dòng 1\nDòng 2\nDòng 3\nDòng 4');
  await expect.poll(async () => (await composer.boundingBox())!.height).toBeGreaterThan(composeBox!.height);
  await expect.poll(async () => (await thread.boundingBox())!.height).toBeLessThan(threadBox!.height);
  await draftInput.clear();
  await expect.poll(async () => (await thread.boundingBox())!.height).toBeCloseTo(threadBox!.height, 0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  const bubble=await page.locator('.chat-own .chat-message-bubble').boundingBox(),avatar=await page.locator('.chat-own .chat-avatar').boundingBox();
  expect(bubble&&avatar&&avatar.x>=bubble.x+bubble.width).toBeTruthy();
  await expect(page.locator('.chat-own .chat-delivery-status')).toHaveText('Đã xem');
  await page.getByLabel('Tìm trong tin đã tải').fill('nguồn kích thước');
  await expect(page.locator('.chat-message')).toHaveCount(1);
  await page.getByLabel('Tìm trong tin đã tải').clear();
  await expect(page.locator('.chat-message')).toHaveCount(2);
  await page.getByRole('button',{name:'Xem công việc liên quan',exact:true}).click();
  await expect(page.locator('.chat-resource strong')).toHaveText('Bảng khối lượng từ bản vẽ mẫu');
  await page.getByRole('button',{name:'Đóng nội dung liên kết',exact:true}).click();
  await page.getByRole('button',{name:'Thông tin cuộc trò chuyện',exact:true}).click();
  await expect(page.getByRole('list',{name:'Danh sách thành viên trong cuộc trò chuyện'})).toContainText('Phạm Hoàng Nam');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  await page.getByRole('button',{name:'Đóng danh sách thành viên',exact:true}).click();
  await expect(page.getByRole('button',{name:'Thông tin cuộc trò chuyện',exact:true})).toBeFocused();
  await page.getByLabel('Nội dung tin nhắn').fill('Bản nháp vẫn chưa gửi');
  await expect(page.getByRole('button',{name:'Gửi tin nhắn',exact:true})).toBeEnabled();
  await page.getByLabel('Nội dung tin nhắn').clear();
  await thread.evaluate(node=>{node.scrollTop=node.scrollHeight;});
  await page.mouse.move(0,0);
  await page.screenshot({path:testInfo.outputPath(`chat-${width}.png`),fullPage:true});
  expect(sends()).toBe(0);
});

for (const width of [390, 1440]) test(`student chat matches shared control sizes at ${width}px`, async ({ page }) => {
  await reference(page, width);
  await page.addStyleTag({ url: '/src/modules/student/styles.css?direct' });
  const chat = page.locator('.collaboration-chat');
  const getDimensions = () => chat.evaluate(node => {
    const search = node.querySelector('.chat-header-search')!;
    const textarea = node.querySelector('.chat-compose-line textarea')!;
    return {
      searchHeight: search.getBoundingClientRect().height,
      searchDirection: getComputedStyle(search).flexDirection,
      textareaHeight: textarea.getBoundingClientRect().height,
      inputRowHeight: textarea.closest('.chat-compose-line')!.getBoundingClientRect().height,
    };
  });
  const shared = await getDimensions();
  await chat.evaluate(node => node.classList.add('student-page'));
  await expect.poll(getDimensions).toEqual(shared);
  const search = page.getByRole('searchbox', { name: 'Tìm trong tin đã tải' });
  await search.fill('nguồn kích thước');
  await expect(page.locator('.chat-message')).toHaveCount(1);
});
