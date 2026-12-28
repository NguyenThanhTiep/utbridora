import {test,expect} from '@playwright/test';
import {clearOperationFeedback,mutationFailed,mutationFeedback,operationFeedbackStore} from '../../src/ui/operationFeedback';
test.beforeEach(()=>clearOperationFeedback());
test('only matching nomination expiry gets the specific toast',()=>{
  const op=mutationFeedback('/matching/runs/demo/nominate',{method:'POST'})!;
  mutationFailed(op,{status:409,errorCode:'RESERVATION_EXPIRED'});
  expect(operationFeedbackStore.getSnapshot()[0]).toMatchObject({title:'Đã hết thời hạn đề cử',tone:'error'});
  expect(operationFeedbackStore.getSnapshot()[0].description).toContain('Tải lại nhu cầu');
});
for(const [path,status,code,title]of [
  ['/school/proposals/item/invite',409,'RESERVATION_EXPIRED','Chưa thể hoàn tất thao tác'],
  ['/matching/runs/demo/nominate',409,'PROFILE_STALE','Chưa thể hoàn tất thao tác'],
  ['/matching/runs/demo/nominate',503,'RESERVATION_EXPIRED','Chưa xác nhận được kết quả'],
  ['/matching/runs/demo/nominate',403,'ACCESS_DENIED','Chưa thể hoàn tất thao tác'],
]as const)test(`keeps other feedback ${path} ${status} ${code}`,()=>{
  mutationFailed(mutationFeedback(path,{method:'POST'})!,{status,errorCode:code});
  const toast=operationFeedbackStore.getSnapshot()[0];expect(toast.title).toBe(title);
  if(status===403)expect(toast.action?.label).toBe('Tìm nơi cấp / bổ sung quyền');
});
