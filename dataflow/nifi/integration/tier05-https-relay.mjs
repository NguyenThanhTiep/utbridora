import https from 'node:https';
import {createHash,randomUUID} from 'node:crypto';
import {safeObservation} from './tier05-policy.mjs';
// Host-side endpoint for the private byte tunnel. Never bind LAN or disable TLS verification.
export async function startHttpsRelay({port,pfx,passphrase,ca,backendPort,observe=()=>{},fault=async()=>false,before=async()=>null,capture=async()=>{},onFailure=()=>{}}){
 if(![18089,18099].includes(port)||![18089,18099].includes(backendPort)||port===backendPort)throw Error('UNAPPROVED_OR_COLLIDING_RELAY_PORT');
 const sockets=new Set();let active=0;
 const server=https.createServer({pfx,passphrase,minVersion:'TLSv1.2',requestTimeout:15000,headersTimeout:10000},(req,res)=>{
  if(req.method!=='POST'||!['/internal/v1/raw-files:prepare','/internal/v1/ingest-chunks'].includes(req.url)||active>=4){res.writeHead(403);res.end();return;}
  active++;let released=false;const release=()=>{if(!released){active--;released=true;}};res.once('close',release);
  const digest=createHash('sha256'),input=[];let bytes=0,upstream,rejected=false;
  req.on('data',b=>{bytes+=b.length;if(bytes>4*1024*1024){rejected=true;upstream?.destroy();res.destroy();req.destroy();return;}digest.update(b);input.push(b);});
  req.once('aborted',()=>upstream?.destroy());req.once('error',()=>upstream?.destroy());
  req.once('end',()=>{if(rejected)return;void(async()=>{
  const body=Buffer.concat(input),base={...safeObservation(req,{statusCode:0}),wireId:randomUUID(),bodyHash:digest.digest('hex'),inputBytes:bytes,originalUuid:req.headers['x-dataflow-trace-uuid']};
  await capture(base,body);const injected=await before(base,body);
  if(injected){if(![429,503].includes(injected.status))throw Error('Unsupported controlled transport fault');await observe({...base,status:injected.status,forwarded:false,controlledFault:true});res.writeHead(injected.status,{'Content-Type':'application/json'});res.end(JSON.stringify({code:'CONTROLLED_TEST_TRANSPORT_FAULT'}));return;}
  upstream=https.request({host:'127.0.0.1',servername:'localhost',port:backendPort,path:req.url,method:'POST',ca,rejectUnauthorized:true,timeout:10000,headers:{...req.headers,host:'localhost:'+backendPort,connection:'close'}},reply=>{
   const tlsAuthorized=reply.socket.authorized;const chunks=[];let size=0;reply.on('data',b=>{size+=b.length;if(size>4*1024*1024){upstream.destroy();res.destroy();return;}chunks.push(b);});
   reply.once('error',()=>res.destroy());reply.once('end',()=>{void(async()=>{
    const row={...base,status:reply.statusCode,tlsAuthorized,forwarded:true,responseHeaders:Object.fromEntries(Object.entries(reply.headers).filter(([k])=>['df-run-id','df-connection-id','df-record-count','df-expected-chunks','content-type'].includes(k)))};
    // Fault hook must independently SELECT proof of commit before choosing to drop the ACK.
    const drop=await fault(row,Buffer.concat(chunks));await observe({...row,responseDropped:drop,responseHash:createHash('sha256').update(Buffer.concat(chunks)).digest('hex')});
    if(drop){res.destroy();return;}res.writeHead(reply.statusCode,reply.headers);res.end(Buffer.concat(chunks));
   })().catch(error=>{onFailure(error);res.destroy();});});
  });
  upstream.once('timeout',()=>upstream.destroy());upstream.once('error',()=>{void Promise.resolve(observe({...base,status:502,forwarded:true,transportError:true})).catch(onFailure).finally(()=>{if(!res.headersSent)res.writeHead(502);res.end();});});upstream.end(body);
  })().catch(error=>{onFailure(error);res.destroy();});});
 });
 server.on('connection',s=>{sockets.add(s);s.once('close',()=>sockets.delete(s));s.setTimeout(20000,()=>s.destroy());});
 await new Promise((ok,no)=>{server.once('error',no);server.listen({host:'127.0.0.1',port,exclusive:true},ok);});
 return {port,async stop(){for(const s of sockets)s.destroy();await new Promise(ok=>server.close(ok));}};
}
