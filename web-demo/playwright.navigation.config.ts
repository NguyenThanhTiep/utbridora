import {defineConfig} from '@playwright/test';
const port=process.env.NAVIGATION_TEST_PORT||'5189';
export default defineConfig({testDir:'./tests/navigation',testMatch:'**/*.spec.ts',workers:1,retries:0,timeout:30000,
  expect:{timeout:7000},reporter:[['list'],['json',{outputFile:process.env.NAVIGATION_REPORT_PATH||'test-results/navigation-stage4/UI_RESULTS.json'}]],outputDir:'test-results/navigation-stage4',
  use:{baseURL:`http://127.0.0.1:${port}`,headless:true,viewport:{width:1440,height:1000},screenshot:'only-on-failure'},
  webServer:process.env.NAVIGATION_EXTERNAL_FIXTURE_SERVER?undefined:{command:'node tests/navigation/server.cjs',url:`http://127.0.0.1:${port}`,reuseExistingServer:false,timeout:15000},
});
