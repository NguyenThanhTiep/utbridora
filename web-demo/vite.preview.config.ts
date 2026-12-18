import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import {readFileSync} from 'node:fs';
const tls=!!process.env.PREVIEW_TLS_CERT&&!!process.env.PREVIEW_TLS_KEY;
const policy=readFileSync(new URL('./nginx.conf',import.meta.url),'utf8').match(/add_header Content-Security-Policy "([^"]+)" always;/)?.[1];
if(!policy)throw new Error('Missing reviewed preview content security policy');
const proxy={target:'http://127.0.0.1:8187',changeOrigin:false,configure(proxy:import('vite').HttpProxy.Server){proxy.on('proxyReq',(upstream,request)=>{upstream.setHeader('X-Forwarded-Proto',tls?'https':'http');upstream.setHeader('X-Forwarded-Host',request.headers.host||'localhost');});proxy.on('proxyRes',response=>{if(tls&&response.headers['set-cookie'])response.headers['set-cookie']=response.headers['set-cookie'].map(cookie=>/;\s*Secure(?:;|$)/i.test(cookie)?cookie:cookie+'; Secure');});}};
export default defineConfig({plugins:[react()],preview:{host:tls?'0.0.0.0':'127.0.0.1',port:tls?8443:8081,strictPort:true,https:tls?{cert:readFileSync(process.env.PREVIEW_TLS_CERT!),key:readFileSync(process.env.PREVIEW_TLS_KEY!)}:undefined,headers:{'Content-Security-Policy':policy,'X-Content-Type-Options':'nosniff','Cache-Control':'no-store'},proxy:{'/api':proxy}}});
