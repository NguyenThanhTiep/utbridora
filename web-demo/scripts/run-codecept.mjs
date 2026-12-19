import { spawn } from 'node:child_process';
import { createServer as createHttpServer } from 'node:http';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';

const root = fileURLToPath(new URL('../', import.meta.url));
const require = createRequire(import.meta.url);
const cli = join(dirname(require.resolve('codeceptjs/package.json')), 'bin', 'codecept.js');
const args = process.argv.slice(2);
const headed = !args.includes('--headless');
const forwardedArgs = args.filter(arg => !['--headed', '--headless'].includes(arg));
let server;
let httpServer;
let runner;
let interrupted;

function interrupt(signal) {
  interrupted = signal;
  runner?.kill(signal);
}
const onInterrupt = () => interrupt('SIGINT');
const onTerminate = () => interrupt('SIGTERM');
process.once('SIGINT', onInterrupt);
process.once('SIGTERM', onTerminate);

try {
  // Use an owned loopback server on a free port, without the application's API proxy or .env.
  server = await createServer({
    root,
    configFile: false,
    envDir: false,
    plugins: [react()],
    cacheDir: 'node_modules/.vite-codecept',
    clearScreen: false,
    server: { middlewareMode: true, hmr: false },
  });
  httpServer = createHttpServer(server.middlewares);
  await new Promise((resolve, reject) => {
    httpServer.once('error', reject);
    httpServer.listen(0, '127.0.0.1', resolve);
  });
  if (!interrupted) {
    const address = httpServer.address();
    const baseUrl = `http://127.0.0.1:${address.port}`;
    console.log(`CodeceptJS fixture server: ${baseUrl}`);
    runner = spawn(process.execPath, [cli, 'run', '--config', 'codecept.conf.js', ...forwardedArgs], {
      cwd: root,
      env: { ...process.env, CODECEPT_BASE_URL: baseUrl, CODECEPT_SHOW: String(headed) },
      stdio: 'inherit',
      windowsHide: true,
    });
    process.exitCode = await new Promise((resolve, reject) => {
      runner.once('error', reject);
      runner.once('exit', code => resolve(code ?? 1));
    });
  }
} catch (error) {
  console.error(`CodeceptJS: ${error.message}`);
  process.exitCode = 1;
} finally {
  if (httpServer?.listening) {
    const closed = new Promise(resolve => httpServer.close(resolve));
    httpServer.closeAllConnections();
    await closed;
  }
  await server?.close();
  process.off('SIGINT', onInterrupt);
  process.off('SIGTERM', onTerminate);
  if (interrupted) process.exitCode = interrupted === 'SIGINT' ? 130 : 143;
}
