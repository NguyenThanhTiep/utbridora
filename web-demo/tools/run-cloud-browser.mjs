import {build,preview} from 'vite';
import {resolve} from 'node:path';
const destination=resolve('../target/cloud-browser-web');
if(!destination.startsWith(resolve('..','target')+'/')&&!destination.startsWith(resolve('..','target')+'\\'))throw new Error('Cloud artifact directory must stay inside repository target');
await build({configFile:resolve('vite.cloud-browser.config.ts')});
const server=await preview({configFile:resolve('vite.cloud-browser.config.ts')});
async function stop(){await new Promise(resolve=>server.httpServer.close(resolve));process.exit(0);}
process.on('SIGINT',stop);process.on('SIGTERM',stop);
