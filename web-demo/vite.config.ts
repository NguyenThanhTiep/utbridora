import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', 'API_');
  const apiTarget = env.API_PROXY_TARGET || 'http://localhost:8080';
  return {
    plugins: [react()],
    server: {
      proxy: {
        '/api/v1/files': env.API_FILE_PROXY_TARGET || apiTarget,
        '/api': apiTarget,
      },
    },
  };
});
