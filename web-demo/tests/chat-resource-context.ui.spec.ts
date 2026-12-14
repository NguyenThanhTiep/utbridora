import {test, expect} from '@playwright/test';

for (const mode of ['mentor', 'explicit-denied', 'student', 'other-group', 'server-error'] as const) {
  test('chat resource current scope: ' + mode, async ({page}) => {
    const assignmentReads: string[] = [], taskHeaders: (string | undefined)[] = [];
    const context = {id:'mentor-a', kind:'MENTOR', active:true, validFrom:'2020-01-01T00:00:00Z', validUntil:'2099-01-01T00:00:00Z',scope:{groupId:'group-a',caseId:null}};
    const task = {taskId:'task-a',groupId:'group-a',title:'Công việc đúng nhóm',description:'Nội dung được phép xem',assignments:[{assignmentId:'assignment-a'}]};
    await page.route('**/api/v1/**', async route => {
      const path=new URL(route.request().url()).pathname.replace('/api/v1','');
      if(path==='/t3/context-assignments/me') {
        assignmentReads.push(path);
        return route.fulfill({json:mode==='student'?[]:[{...context,id:'foreign',scope:{groupId:'group-b',caseId:null}},...(mode==='other-group'?[]:[context])]});
      }
      if(path==='/t3/tasks'||path==='/t3/tasks/task-a') {
        const header=route.request().headers()['x-context-assignment-id'];taskHeaders.push(header);
        if(mode==='server-error')return route.fulfill({status:503,json:{errorCode:'DEPENDENCY_UNAVAILABLE'}});
        if(mode==='explicit-denied'||mode==='other-group')return route.fulfill({status:404,json:{errorCode:'RESOURCE_NOT_FOUND'}});
        expect(header).toBe(mode==='student'?undefined:'mentor-a');
        return route.fulfill({json:path==='/t3/tasks'?{content:[task],totalPages:1}:task});
      }
      return route.fulfill({status:404,json:{errorCode:'RESOURCE_NOT_FOUND'}});
    });
    await page.goto('/tests/fixtures/chat-resource.html'+(mode==='explicit-denied'?'?contextId=selected-old':''));
    await page.getByRole('button',{name:'Xem công việc liên quan'}).click();
    if(mode==='mentor'||mode==='student')await expect(page.getByText('Nội dung được phép xem',{exact:true})).toBeVisible();
    else {
      await expect(page.getByRole('alert')).toHaveText(mode==='server-error'?'Chưa tải được nội dung liên kết. Vui lòng đóng và mở lại để thử lại.':'Không còn quyền xem hoặc nội dung đã chuyển phạm vi.');
      await expect(page.getByText('Nội dung được phép xem')).toHaveCount(0);
    }
    if(mode==='explicit-denied') {expect(assignmentReads).toHaveLength(0);expect(taskHeaders).toEqual(['selected-old']);}
    if(mode==='other-group')expect(taskHeaders).toEqual([undefined]);
  });
}
