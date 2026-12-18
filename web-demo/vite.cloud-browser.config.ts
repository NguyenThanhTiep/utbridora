import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const directory=fileURLToPath(new URL('../target/cloud-browser-web/',import.meta.url));
const policy=readFileSync(new URL('./nginx.conf',import.meta.url),'utf8').match(/add_header Content-Security-Policy "([^"]+)" always;/)?.[1];
if(!policy||!process.env.API_PROXY_TARGET)throw new Error('Reviewed CSP and isolated backend are required');
export default defineConfig({plugins:[react()],build:{outDir:directory,emptyOutDir:true,rollupOptions:{preserveEntrySignatures:'strict',input:{app:fileURLToPath(new URL('./index.html',import.meta.url)),meeting:fileURLToPath(new URL('./tests/fixtures/group-meetings.html',import.meta.url)),'meeting-token-probe':fileURLToPath(new URL('./tests/fixtures/meeting-token-probe.ts',import.meta.url))},output:{entryFileNames:entry=>entry.name==='meeting-token-probe'?'assets/meeting-token-probe.js':'assets/[name]-[hash].js'}}},preview:{host:'127.0.0.1',port:Number(process.env.E2E_PORT||5184),strictPort:true,headers:{'Content-Security-Policy':policy,'X-Content-Type-Options':'nosniff'},proxy:{'/api':{target:process.env.API_PROXY_TARGET,changeOrigin:false}}}});
