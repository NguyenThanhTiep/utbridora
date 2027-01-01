import { readFileSync, realpathSync, lstatSync } from 'node:fs';
import { resolve } from 'node:path';
import https from 'node:https';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

function protectedFile(name: string) {
  const path = resolve('/run/g7/frontend', name);
  if (lstatSync(path).isSymbolicLink() || realpathSync(path) !== path) throw Error('G7 TLS regular mount required');
  return readFileSync(path);
}
export default defineConfig(() => {
  if (!process.env.G7_OWNER_ID || !process.env.G7_RUN_ID) throw Error('Explicit owned G7 DEV environment required');
  const target = 'https://native:19461';
  const browserPort = Number(process.env.G7_BROWSER_PORT || '19460');
  if (!Number.isInteger(browserPort) || browserPort < 1024 || browserPort > 65535 || browserPort === 8080) throw Error('Invalid G7 loopback port');
  if (process.env.API_PROXY_TARGET !== target || process.env.API_FILE_PROXY_TARGET !== target)
    throw Error('Both G7 API proxy targets must be the owned native service');
  const agent = new https.Agent({ ca: protectedFile('ca.pem'), rejectUnauthorized: true, servername: 'native' });
  return { plugins: [react()], server: {
    host: '0.0.0.0', port: 19460, strictPort: true, allowedHosts: ['localhost', 'frontend'],
    https: { key: protectedFile('key.pem'), cert: protectedFile('cert.pem') },
    origin: `https://localhost:${browserPort}`, hmr: { protocol: 'wss', host: 'localhost', clientPort: browserPort },
    watch: { usePolling: true, interval: 1000 },
    proxy: {
      '/api': { target, changeOrigin: false, secure: true, agent },
      '/files': { target, changeOrigin: false, secure: true, agent },
    },
  } };
});
