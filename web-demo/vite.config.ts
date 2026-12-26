import { defineConfig, loadEnv } from 'vite';
import type { Connect, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { createReadStream, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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

// eKYC DEMO face models come from the installed @vladmandic/face-api package rather than being committed (about 7 MB).
const faceModelDir = fileURLToPath(new URL('./node_modules/@vladmandic/face-api/model/', import.meta.url));
const faceModelFiles = ['tiny_face_detector_model', 'face_landmark_68_model', 'face_recognition_model']
  .flatMap(model => [model + '-weights_manifest.json', model + '.bin']);
const faceModels: Plugin = {
  name: 'face-models',
  configureServer(server) {
    server.middlewares.use('/models/face', (request, response, next) => {
      const file = (request.url ?? '').split('?')[0].replace(/^\//, '');
      if (!faceModelFiles.includes(file)) return next();
      response.setHeader('Content-Type', file.endsWith('.json') ? 'application/json' : 'application/octet-stream');
      createReadStream(path.join(faceModelDir, file)).pipe(response);
    });
  },
  generateBundle() {
    for (const file of faceModelFiles) this.emitFile({ type: 'asset', fileName: 'models/face/' + file, source: readFileSync(path.join(faceModelDir, file)) });
  },
};

export default defineConfig(({ mode }) => ({
  plugins: [react(), partnerNetwork, faceModels],
  // The eKYC face worker is a module worker (new Worker(..., { type: 'module' })).
  worker: { format: 'es' },
  server: {
    headers:process.env.E2E_CSP?{'Content-Security-Policy':process.env.E2E_CSP}:undefined,
    proxy: {
      '/api/v1/files': loadEnv(mode, '.', 'API_').API_FILE_PROXY_TARGET || loadEnv(mode, '.', 'API_').API_PROXY_TARGET || 'http://localhost:8080',
      '/api': loadEnv(mode, '.', 'API_').API_PROXY_TARGET || 'http://localhost:8080',
    },
  },
}));
