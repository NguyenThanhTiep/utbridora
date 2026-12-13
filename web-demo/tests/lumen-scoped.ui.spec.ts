import {test,expect,type Page} from '@playwright/test';
import {mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {ids,group} from './fixtures/internship';

async function conversation(page:Page){
 await page.addInitScript(()=>{class Stream extends EventTarget{close(){}}Object.defineProperty(window,'EventSource',{value:Stream});});
 await page.route('**/api/v1/**',route=>{
  const path=new URL(route.request().url()).pathname.replace('/api/v1','');
  const answer=(json:unknown)=>route.fulfill({json});
  if(path==='/auth/csrf')return answer({headerName:'X-CSRF-TOKEN',token:'synthetic'});
  if(path==='/collaboration/status')return answer({enabled:true});
  if(path==='/collaboration/conversations')return answer({id:ids.group,state:'OPEN',version:1,latestSequence:50,lastReadSequence:0,readCursorVersion:0,unreadCount:50,capabilities:['READ','SEND_TEXT','SEND_FILE','REPLY','MENTION']});
  if(path.endsWith('/messages'))return answer({content:Array.from({length:50},(_,i)=>({id:'message-'+i,sequence:i+1,senderId:ids.other,senderLabel:'Người hướng dẫn',text:'Nội dung kiểm bố cục '+i,createdAt:'2026-12-09T08:00:00Z',fileIds:[],mentionUserIds:[],replyToMessageId:null})),nextCursor:null});
  if(path.endsWith('/members'))return answer({content:[{userId:ids.user,displayLabel:'Bạn',canMention:true},{userId:ids.other,displayLabel:'Người hướng dẫn',canMention:true}],nextCursor:null});
  if(path==='/meetings/status')return answer({enabled:true});
  if(path==='/meetings')return route.fulfill({json:{content:[],nextCursor:null},headers:{'X-Meeting-Organize':'false'}});
  return answer({content:[],nextCursor:null,totalPages:1});
 });
 await page.goto('/tests/fixtures/enterprise-desktop.html?mode=mentor');
}
for(const [width,height] of [[1280,800],[1440,900],[1920,1080]]){
 test(`Lumen chat matches the content workbench and compact native upload ${width}x${height}`,async({page})=>{
  await page.setViewportSize({width,height});await conversation(page);await page.getByRole('tab',{name:'Trao đổi',exact:true}).click();
  await expect(page.locator('.chat-messages > .chat-message')).toHaveCount(50);
  await expect(page.locator('.chat-messages .chat-sender')).toHaveCount(1);
  await expect(page.locator('.chat-messages .chat-message-meta:visible')).toHaveCount(1);
  const layout=await page.locator('.chat-conversation').evaluate(e=>({columns:getComputedStyle(e).gridTemplateColumns.split(' ').length,history:e.querySelector('.chat-messages')!.getBoundingClientRect().height,composer:e.querySelector('.chat-composer')!.getBoundingClientRect().height}));
  expect(layout.columns).toBe(1);expect(layout.history).toBeGreaterThanOrEqual(300);expect(layout.composer).toBeLessThan(155);
  const compose=await page.locator('.chat-composer').evaluate(e=>{
   const frame=e.getBoundingClientRect(),input=e.querySelector('.chat-compose-line')!.getBoundingClientRect(),tools=e.querySelector('.chat-compose-options')!.getBoundingClientRect();
   const history=e.parentElement!.querySelector('.chat-messages')!;
   const bounds=history.getBoundingClientRect(),padding=getComputedStyle(history);
   return {left:frame.left-bounds.left,right:bounds.right-frame.right,start:parseFloat(padding.paddingInlineStart),end:parseFloat(padding.paddingInlineEnd),inputBottom:input.bottom,toolsTop:tools.top};
  });
  expect(compose.left).toBeCloseTo(compose.start);
  expect(compose.right).toBeCloseTo(compose.end);
  expect(compose.toolsTop).toBeGreaterThan(compose.inputBottom);
  const groupName=await page.locator('.gd-compact-header h2').innerText();
  await expect(page.locator('.chat-conversation-header').getByRole('heading',{name:groupName,exact:true})).toBeVisible();
  await expect(page.getByText('Hội thoại chung',{exact:true})).toHaveCount(1);
  await expect(page.getByRole('navigation',{name:'Lối tắt trong cuộc trò chuyện'})).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Mở lịch họp',exact:true})).toHaveCount(0);
  const toggle=page.getByRole('button',{name:'Thông tin cuộc trò chuyện',exact:true});
  await expect(toggle).toHaveAttribute('aria-expanded','false');
  await toggle.click();
  await expect(page.getByRole('complementary',{name:'Thông tin cuộc trò chuyện'})).toContainText('Người hướng dẫn');
  await expect(page.getByRole('complementary',{name:'Thông tin cuộc trò chuyện'})).not.toContainText(ids.other);
  const chooser=page.waitForEvent('filechooser');await page.getByRole('button',{name:'Đính kèm tệp',exact:true}).click();expect((await chooser).isMultiple()).toBe(true);
  await page.getByLabel('Nội dung tin nhắn',{exact:true}).fill('Bản soạn khi chuyển tab');
  await page.getByRole('tab',{name:'Nhiệm vụ',exact:true}).click();
  await expect(page.getByRole('tab',{name:'Nhiệm vụ',exact:true})).toHaveAttribute('aria-selected','true');
  await page.getByRole('tab',{name:'Trao đổi',exact:true}).click();await expect(page.getByLabel('Nội dung tin nhắn',{exact:true})).toHaveValue('Bản soạn khi chuyển tab');
  await expect(toggle).toHaveAttribute('aria-expanded','false');
  await page.getByRole('tab',{name:'Lịch họp',exact:true}).click();await expect(page.locator('.chat-conversation')).toBeHidden();
  await page.getByRole('tab',{name:'Trao đổi',exact:true}).click();await expect(page.getByLabel('Nội dung tin nhắn',{exact:true})).toHaveValue('Bản soạn khi chuyển tab');
 });
 test(`Lumen narrow desktop preserves conversation space and keyboard context ${width}x${height}`,async({page})=>{
  await page.setViewportSize({width,height});await conversation(page);await page.getByRole('tab',{name:'Trao đổi',exact:true}).click();
  await page.locator('.collaboration-chat').evaluate(e=>{(e as HTMLElement).style.maxWidth='780px';});
  const panel=page.getByRole('complementary',{name:'Thông tin cuộc trò chuyện'}),toggle=page.getByRole('button',{name:'Thông tin cuộc trò chuyện',exact:true});
  await expect(panel).toBeHidden();await toggle.focus();await page.keyboard.press('Space');await expect(panel).toBeVisible();await expect(toggle).toHaveAttribute('aria-expanded','true');
  await toggle.press('Enter');await expect(panel).toBeHidden();await expect(toggle).toBeFocused();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 });
 test(`Lumen content keeps legible typography inside the legacy T3 shell ${width}x${height}`,async({page})=>{
  await page.setViewportSize({width,height});await conversation(page);
  const heading=page.locator('.gd-compact-header h2');
  await page.reload();
  await expect(heading).toBeFocused();
  await expect(heading).toHaveCSS('outline-style','none');
  await page.locator('#root').evaluate(root=>{
   const original=root.firstElementChild!;const shell=document.createElement('div');shell.className='workspace workspace-native-t3';
   const content=document.createElement('div');content.className='content';root.append(shell);shell.append(content);content.append(original);
  });
  const title=await heading.evaluate(e=>({color:getComputedStyle(e).color,size:parseFloat(getComputedStyle(e).fontSize)}));
  expect(title.color).toBe('rgb(16, 50, 46)');expect(title.size).toBeGreaterThanOrEqual(16);
  const selected=await page.getByRole('tab',{name:'Tổng quan',exact:true}).evaluate(e=>getComputedStyle(e).backgroundColor);
  const inactive=await page.getByRole('tab',{name:'Nhiệm vụ',exact:true}).evaluate(e=>getComputedStyle(e).backgroundColor);expect(selected).not.toBe(inactive);
 });
 test(`Lumen overview shortcuts retain drafts and show only projected counts ${width}x${height}`,async({page})=>{
  await page.setViewportSize({width,height});await conversation(page);
  const stats=page.getByLabel('Tổng quan nhanh của nhóm');
  await expect(stats.getByRole('button',{name:/Sinh viên trong nhóm/}).locator('strong')).toHaveText(String(group.caseIds.length));
  await expect(stats.getByRole('button',{name:/Mentor hướng dẫn/}).locator('strong')).toHaveText(String(new Set(group.mentorUserIds).size));
  await expect(stats.locator('.gd-kpi-value.is-text')).toHaveText('Mentor');
  await page.getByRole('button',{name:'Mở trao đổi nhóm',exact:true}).click();
  await page.getByLabel('Nội dung tin nhắn',{exact:true}).fill('Bản soạn đi vào từ lối tắt tổng quan');
  await page.getByRole('tab',{name:'Tổng quan',exact:true}).click();
  await page.getByRole('button',{name:'Mở trao đổi nhóm',exact:true}).click();
  await expect(page.getByLabel('Nội dung tin nhắn',{exact:true})).toHaveValue('Bản soạn đi vào từ lối tắt tổng quan');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 });
 test(`Lumen keeps scroll history bounded and an expanded composer reachable ${width}x${height}`,async({page})=>{
  await page.setViewportSize({width,height});await conversation(page);await page.getByRole('tab',{name:'Trao đổi',exact:true}).click();
  await expect(page.locator('.chat-messages > .chat-message')).toHaveCount(50);
  const history=await page.locator('.chat-messages').evaluate(e=>({scroll:e.scrollHeight,client:e.clientHeight,max:getComputedStyle(e).maxHeight,overflow:getComputedStyle(e).overflowY}));
  expect(history.max).not.toBe('none');expect(history.scroll).toBeGreaterThan(history.client);expect(['auto','scroll']).toContain(history.overflow);
  const composer=page.getByLabel('Nội dung tin nhắn',{exact:true});
  await composer.fill('Dòng đầu tiên\nDòng tiếp theo');
  expect(await composer.evaluate(e=>e.scrollHeight<=e.clientHeight)).toBe(true);
  await page.getByLabel('Nội dung tin nhắn',{exact:true}).fill('Nội dung đang soạn');
  await page.getByLabel('Nội dung tin nhắn',{exact:true}).evaluate(e=>{(e as HTMLTextAreaElement).style.height='150px';});
  await page.getByRole('button',{name:'Chèn @',exact:true}).click();
  await page.getByRole('option',{name:'Người hướng dẫn',exact:true}).click();
  const send=page.getByRole('button',{name:'Gửi tin nhắn',exact:true});await send.scrollIntoViewIfNeeded();
  await expect(send).toBeInViewport();await expect(send).toBeEnabled();
  expect(await page.locator('.chat-conversation').evaluate(e=>getComputedStyle(e).overflowY)).not.toBe('hidden');
  await page.getByRole('tab',{name:'Lịch họp',exact:true}).click();await expect(page.locator('.chat-conversation')).toBeHidden();
  await page.getByRole('tab',{name:'Trao đổi',exact:true}).click();await expect(composer).toHaveValue('Nội dung đang soạn @Người hướng dẫn ');
 });
 test(`Lumen screen-share composition fits the desktop content region ${width}x${height}`,async({page})=>{
  await page.setViewportSize({width,height});await page.goto('/tests/fixtures/enterprise-desktop.html?mode=meeting');
  // The fixture composes MeetingStage directly; match the actual MeetingRoom content root.
  await page.locator('.meeting-room').evaluate(e=>e.classList.add('ux7-lumen-scope'));
  await expect(page.getByRole('region',{name:'Màn hình đang chia sẻ'})).toBeVisible();
  await expect(page.locator('audio')).toHaveCount(1);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  const root=resolve(process.env.WORKSPACE_SCREENSHOT_ROOT||'test-results/lumen-scoped');await mkdir(root,{recursive:true});
  await page.screenshot({path:resolve(root,`lumen-stage-${width}x${height}.png`),fullPage:true});
 });
}
