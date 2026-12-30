import path from 'node:path';import assert from 'node:assert/strict';import{execFile}from'node:child_process';import{promisify}from'node:util';
const exec=promisify(execFile);
export async function run(ctx){const r=await exec('powershell.exe',['-NoProfile','-File',path.join(ctx.home,'producer-path-cases.ps1'),'-Run',ctx.dir],{windowsHide:true,timeout:15000,maxBuffer:2**20});const proof=JSON.parse(r.stdout.trim());assert(proof.targetPreserved);ctx.save('producer-path-results.json',proof);return proof;}
