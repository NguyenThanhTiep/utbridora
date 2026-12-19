const baseUrl = new URL(process.env.CODECEPT_BASE_URL || 'http://127.0.0.1:5199');
if (baseUrl.protocol !== 'http:' || baseUrl.hostname !== '127.0.0.1'
    || baseUrl.username || baseUrl.password || baseUrl.pathname !== '/'
    || baseUrl.search || baseUrl.hash) {
  throw new Error('CodeceptJS frontend tests require an HTTP server on 127.0.0.1.');
}

export const config = {
  name: 'UTBridora basic frontend',
  tests: './codecept/**/*_test.js',
  output: './test-results/codecept',
  timeout: 30,
  fullPromiseBased: true,
  noGlobals: true,
  helpers: {
    Playwright: {
      url: baseUrl.origin,
      browser: 'chromium',
      show: process.env.CODECEPT_SHOW !== 'false',
      windowSize: '1440x900',
      waitForTimeout: 10000,
      restart: 'context',
      video: false,
      trace: false,
    },
  },
  include: { I: './codecept/steps_file.js' },
  plugins: {
    screenshot: { enabled: true, on: 'fail' },
    junitReporter: {
      enabled: true,
      outputName: 'junit.xml',
      testGroupName: 'UTBridora CodeceptJS basic frontend',
    },
  },
};
