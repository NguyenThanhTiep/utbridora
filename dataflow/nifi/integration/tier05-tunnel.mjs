import net from 'node:net';import readline from 'node:readline';import {spawn} from 'node:child_process';
import {assert,dockerArgs} from './common.mjs';
export function validateFrame(frame){
 assert(frame&&typeof frame==='object'&&!Array.isArray(frame));
 if(frame.op==='READY'){assert.equal(frame.port,18745);assert.deepEqual(Object.keys(frame).sort(),['op','port']);return frame;}
 assert(['OPEN','DATA','CLOSE'].includes(frame.op));assert(/^[1-9][0-9]{0,8}$/.test(frame.id));
 assert.deepEqual(Object.keys(frame).sort(),frame.op==='DATA'?['data','id','op']:['id','op']);
 if(frame.op==='DATA'){assert(typeof frame.data==='string'&&frame.data.length<=87384);assert(/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(frame.data));assert(Buffer.from(frame.data,'base64').length<=65536);}
 return frame;
}
export async function reverseTunnel({containerId,verifyOwned,connect=net.createConnection}){
 assert(/^[a-f0-9]{64}$/.test(containerId));await verifyOwned(containerId);
 const child=spawn('docker.exe',[...dockerArgs,'exec','-i',containerId,'python3','-Bu','/dataflow/integration/tier05-tunnel.py'],{windowsHide:true,stdio:['pipe','pipe','ignore']});
 const peers=new Map();let stopped=false,ready=false,rejectReady,resolveReady,failure;const pending=new Promise((ok,no)=>{resolveReady=ok;rejectReady=no;});
 const timer=setTimeout(()=>{rejectReady(Error('TUNNEL_READY_TIMEOUT'));void stop();},10000);
 const send=value=>{if(!stopped&&!child.stdin.destroyed){const ok=child.stdin.write(JSON.stringify(value)+'\n');if(!ok)for(const p of peers.values())p.pause();}};
 child.stdin.on('drain',()=>{for(const p of peers.values())p.resume();});child.stdin.on('error',()=>{void stop();});
 const lines=readline.createInterface({input:child.stdout,crlfDelay:Infinity});
 lines.on('line',line=>{try{assert(line.length<100000);const f=validateFrame(JSON.parse(line));
  if(f.op==='READY'){assert(!ready);ready=true;clearTimeout(timer);resolveReady();return;}
  assert(ready);
  if(f.op==='OPEN'){assert(peers.size<4&&!peers.has(f.id));const p=connect({host:'127.0.0.1',port:18099});peers.set(f.id,p);p.setTimeout(20000,()=>p.destroy());p.on('data',data=>{for(let i=0;i<data.length;i+=65536)send({op:'DATA',id:f.id,data:data.subarray(i,i+65536).toString('base64')});});p.once('error',()=>p.destroy());p.once('close',()=>{peers.delete(f.id);send({op:'CLOSE',id:f.id});});}
  else if(f.op==='DATA'){const p=peers.get(f.id);if(p&&!p.destroyed)p.write(Buffer.from(f.data,'base64'));}
  else peers.get(f.id)?.destroy();
 }catch{failure=Error('TUNNEL_FRAME_REJECTED');rejectReady(failure);void stop();}});
 child.once('error',()=>{failure??=Error('TUNNEL_EXEC_FAILED');rejectReady(failure);void stop();});child.once('close',()=>{if(!stopped){failure??=Error('TUNNEL_CLOSED');rejectReady(failure);}void stop();});
 async function stop(){if(stopped)return;stopped=true;clearTimeout(timer);for(const p of peers.values())p.destroy();lines.close();child.stdin.end();if(child.exitCode===null){child.kill();await Promise.race([new Promise(ok=>child.once('close',ok)),new Promise(ok=>setTimeout(ok,3000))]);}}
 await pending;return {stop,ensure(){if(failure)throw failure;},containerId,listenPort:18745,target:'127.0.0.1:18099'};
}
