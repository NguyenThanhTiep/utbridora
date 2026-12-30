import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';import{createHash}from'node:crypto';import{setTimeout as sleep}from'node:timers/promises';import{fileURLToPath}from'node:url';
import{readPhysical,sampleDeltaMs}from'./memory-sampling.mjs';
const home=path.dirname(fileURLToPath(import.meta.url)),dir=path.resolve(process.argv[2]);assert(path.basename(dir).startsWith('g3b1-fix01-'));
const samples=[];for(let i=0;i<3;i++){if(i)await sleep(10000);samples.push(await readPhysical(home));}
const deltas=samples.slice(1).map((s,i)=>({utcMs:Date.parse(s.utc)-Date.parse(samples[i].utc),monotonicMs:sampleDeltaMs(samples[i],s)}));assert(deltas.every(d=>d.utcMs>=10000&&d.monotonicMs>=10000));assert(new Set(samples.map(x=>x.samplerPid)).size===3);
const hash=f=>createHash('sha256').update(fs.readFileSync(path.join(home,f))).digest('hex');
const result={status:'PASS_SAMPLER_ONLY_NO_START',at:new Date().toISOString(),samples,deltas,helperSha256:hash('memory-sampling.mjs'),windowsSamplerSha256:hash('windows-memory.ps1'),newRuntimeStarts:0,requiredExample:Math.ceil(Math.max(5.5*2**30,.2*samples[0].total+2*2**30+512*2**20))};fs.writeFileSync(path.join(dir,'sampler-preflight.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({status:result.status,deltas,available:samples.map(x=>x.available),required:result.requiredExample}));
