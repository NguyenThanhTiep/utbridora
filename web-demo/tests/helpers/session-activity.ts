import type {Request} from '@playwright/test';

/** A bodyless heartbeat is session maintenance; every business mutation stays observable. */
export function isSessionActivity(request:Request) {
  if(new URL(request.url()).pathname!=='/api/v1/auth/activity')return false;
  // This helper is also reached through browser-rendered synthetic fixtures.
  // Keep its assertions runtime-independent so Vite never bundles Playwright.
  if(!['GET','POST'].includes(request.method()))throw new Error('Session activity must use GET or POST');
  if(request.postData()!==null)throw new Error('Session activity must have no request body');
  return true;
}
