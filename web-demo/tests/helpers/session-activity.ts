import {expect,type Request} from '@playwright/test';

/** A bodyless heartbeat is session maintenance; every business mutation stays observable. */
export function isSessionActivity(request:Request) {
  if(new URL(request.url()).pathname!=='/api/v1/auth/activity')return false;
  expect(request.method()).toBe('POST');
  expect(request.postData()).toBeNull();
  return true;
}
