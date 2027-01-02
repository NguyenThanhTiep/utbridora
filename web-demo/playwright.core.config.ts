import {defineConfig} from '@playwright/test';
import base from './playwright.config';
import sessions from './scripts/core-ui-sessions.json' with {type:'json'};

const sharedSessions=sessions.map(file=>'**/'+file);
// CorePlatformIT and the hosted browser jobs use this configuration. Account mutations stay
// sequential; UI fixtures use fresh browser contexts and their own mock routes.
export default defineConfig({...base,workers:4,projects:[
  {name:'core-accounts',testMatch:sharedSessions,workers:1},
  {name:'isolated-ui',testIgnore:['**/advisory.ui.spec.ts',...sharedSessions],fullyParallel:true,workers:3},
]});
