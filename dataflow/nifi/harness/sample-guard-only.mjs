import assert from 'node:assert/strict';
import {readPhysical} from './memory-sampling.mjs';
export async function run(ctx){const samples=[];for(let i=0;i<3;i++){if(i)await ctx.sleep(10000);samples.push(await readPhysical(ctx.home));}
 const deltas=samples.slice(1).map((r,i)=>Date.parse(r.utc)-Date.parse(samples[i].utc));assert(deltas.every(x=>x>=10000));
 const historical=ctx.evidence.screens.map(s=>({label:s.label,intervals:s.samples.slice(1).map((r,i)=>Date.parse(r.utc)-Date.parse(s.samples[i].utc))}));
 const proof={status:'PASS_FRESH_SAMPLER_ONLY',samples,deltas,historical,initialIntervalLimitation:'One initial interval8034ms; initial last monitor sample2sec before start; F04-06 before-start reused the lastscreen sample; historical protocol not fully satisfied',fixed:'Fresh GlobalMemoryStatusEx per sample and an additional fresh reading immediately before start; no monitor-snapshot reuse',newNiFiStarts:0,newRuntimeAcceptance:'NOT_RUN; do not upgrade historical guard protocol',at:new Date().toISOString()};ctx.save('ram-sampling-audit.json',proof);return{status:proof.status,deltas,newNiFiStarts:0};}
