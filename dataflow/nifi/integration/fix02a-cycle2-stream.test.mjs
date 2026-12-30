import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {root,sleep} from './common.mjs';
import {AuditedOps} from './fix02a-cycle2-ops.mjs';
import {RetryOps} from './fix02a-retry01-ops.mjs';
import {EventEmitter} from 'node:events';
import {consumeTrustedResponse} from './fix02a-cycle2-core.mjs';
test('HTTPS response remains trusted when Node detaches its socket before end',async()=>{const r=new EventEmitter();r.socket={authorized:true};r.statusCode=201;const promise=consumeTrustedResponse(r,{destroy(){}});r.emit('data',Buffer.from('synthetic'));r.socket=null;r.emit('end');const value=await promise;assert.equal(value.status,201);assert.equal(value.bytes.toString(),'synthetic');});
test('untrusted, aborted and oversized HTTPS responses reject without uncaught callback errors',async()=>{
 const r=new EventEmitter();r.socket={authorized:false};const p=consumeTrustedResponse(r,{destroy(){}});r.socket=null;r.emit('end');await assert.rejects(p,/TLS_NOT_TRUSTED/);
 const r2=new EventEmitter();r2.socket={authorized:true};const p2=consumeTrustedResponse(r2,{destroy(){}},1);r2.emit('data',Buffer.from('xx'));await assert.rejects(p2,/RESPONSE_LIMIT/);
 const r3=new EventEmitter();r3.socket={authorized:true};const p3=consumeTrustedResponse(r3,{destroy(){}});r3.emit('aborted');await assert.rejects(p3,/RESPONSE_ABORTED/);
});
test('binary relay forwards a small live packet before stdin EOF; audited EOF closes helper',async()=>{
 const parent=process.env.DF_FIX02A_TEST_OUTPUT_DIRECTORY?path.resolve(process.env.DF_FIX02A_TEST_OUTPUT_DIRECTORY):path.join(root,'dataflow/runtime/target/g3b2b-fix02a-cycle2-20261229T043706749Z-63465944');if(process.env.DF_FIX02A_TEST_OUTPUT_DIRECTORY){assert.equal(path.dirname(parent),path.join(root,'dataflow/runtime/target'));assert(path.basename(parent).startsWith('g3b2b-fix02a-cycle2-retry01-'));}const dir=path.join(parent,'live-stream-test-'+Date.now());fs.mkdirSync(dir);const ops=process.env.DF_FIX02A_TEST_RETRY_WORKER?new RetryOps(dir):new AuditedOps(dir);
 const job=ops.launch('offline-incremental-byte-echo','node.exe',['-e','process.stdin.on("data",b=>process.stdout.write(b));'],{hold:true,timeoutMs:15000});const chunks=[];job.child.stdout.on('data',b=>chunks.push(b));
 try{job.child.stdin.write(Buffer.from([0,22,3,1,255]));const deadline=Date.now()+7000;while(Buffer.concat(chunks).length<5&&Date.now()<deadline)await sleep(25);assert.deepEqual(Buffer.concat(chunks),Buffer.from([0,22,3,1,255]));assert.equal(job.closed,false,'Must arrive while input remains open');}finally{job.end('TEST_STDIN_EOF_AFTER_LIVE_PACKET');await ops.wait(job);}
 assert.equal(job.code,0);const audit=ops.audit()[0];assert.equal(audit.audit.observedExitCode,0);assert.equal(audit.audit.requestedTermination,'STDIN_EOF_NO_SIGNAL');
});
