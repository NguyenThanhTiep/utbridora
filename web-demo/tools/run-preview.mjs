import {preview} from 'vite';
import {existsSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
const directory=process.env.WORKSPACE_PREVIEW_DIRECTORY;
if(!directory)throw new Error('Missing private preview directory');
if(!existsSync(resolve('dist/index.html')))throw new Error('Build the reviewed frontend before starting preview');
const server=await preview({configFile:resolve('vite.preview.config.ts')});
writeFileSync(resolve(directory,process.env.PREVIEW_TLS_CERT?'web-tls-ready.json':'web-ready.json'),JSON.stringify({pid:process.pid,startedAt:new Date().toISOString(),port:process.env.PREVIEW_TLS_CERT?8443:8081}));
const timer=setInterval(async()=>{if(existsSync(resolve(directory,'STOP'))||existsSync(resolve(directory,'backend-exit.json'))){clearInterval(timer);await server.close();}},1000);
