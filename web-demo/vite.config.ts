import { defineConfig, loadEnv } from 'vite';
import type { Connect, Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const servePartnerNetwork: Connect.NextHandleFunction = (request, response, next) => {
  const home = /^\/(\?.*)?$/.exec(request.url ?? '');
  if (home) {
    response.writeHead(302, {
      Location: '/mang-luoi-doi-tac' + (home[1] ?? ''),
      'Cache-Control': 'no-store',
    }).end();
    return;
  }
  if (request.url) {
    request.url = request.url.replace(/^\/mang-luoi-doi-tac\/?(?=\?|$)/, '/partner-network/index.html');
  }
  next();
};

const partnerNetwork: Plugin = {
  name: 'partner-network',
  configureServer(server) {
    server.middlewares.use(servePartnerNetwork);
  },
  configurePreviewServer(server) {
    server.middlewares.use(servePartnerNetwork);
  },
};

export default defineConfig(({ mode }) => ({
  plugins: [react(), partnerNetwork],
  server: {
    headers:process.env.E2E_CSP?{'Content-Security-Policy':process.env.E2E_CSP}:undefined,
    proxy: {
      '/api/v1/files': loadEnv(mode, '.', 'API_').API_FILE_PROXY_TARGET || loadEnv(mode, '.', 'API_').API_PROXY_TARGET || 'http://localhost:8080',
      '/api': loadEnv(mode, '.', 'API_').API_PROXY_TARGET || 'http://localhost:8080',
    },
  },
}));
