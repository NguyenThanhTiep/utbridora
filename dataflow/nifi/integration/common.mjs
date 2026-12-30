import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { readPhysical, sampleDeltaMs } from '../harness/memory-sampling.mjs';
export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
export const home = path.join(root, 'dataflow/nifi/harness');
export const GiB = 1073741824, MiB = 1048576;
export const hash = bytes => createHash('sha256').update(bytes).digest('hex');
export const exec = promisify(execFile);
export { fs, path, assert, sleep, readPhysical };
export function runDir(input) {
  const dir = path.resolve(input);
  assert.equal(path.dirname(dir), path.join(root, 'dataflow/runtime/target'));
  assert(path.basename(dir).startsWith('g3b2b-'));
  assert.equal(fs.realpathSync(dir), dir);
  return dir;
}
export const save = (dir, name, value) => fs.writeFileSync(path.join(dir, name), JSON.stringify(value, null, 2) + '\n');
export const load = (dir, name) => JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'));
export const dockerArgs = ['--config=' + path.join(root, 'dataflow/runtime/.g1b-docker-config'), '--host=npipe:////./pipe/dockerDesktopLinuxEngine'];
export async function docker(args, options = {}) {
  const { stdout } = await exec('docker.exe', [...dockerArgs, ...args], { cwd: root, windowsHide: true, timeout: 20000, maxBuffer: 16 * MiB, ...options });
  return stdout.trim();
}
export async function protectedInventory(exclude = []) {
  const ids = (await docker(['ps', '-aq', '--no-trunc'])).split(/\r?\n/).filter(id => id && !exclude.includes(id));
  const format = '{"id":{{json .Id}},"name":{{json .Name}},"image":{{json .Image}},"project":{{json (index .Config.Labels "com.docker.compose.project")}},"state":{{json .State.Status}},"started":{{json .State.StartedAt}},"finished":{{json .State.FinishedAt}},"restart":{{.RestartCount}},"oom":{{.State.OOMKilled}},"ports":{{json .HostConfig.PortBindings}},"networks":{{json .NetworkSettings.Networks}},"mounts":{{json .Mounts}}}';
  return ids.length ? (await docker(['inspect', '--format', format, ...ids])).split(/\r?\n/).map(JSON.parse).sort((a,b) => a.id.localeCompare(b.id)) : [];
}
// Docker may reorder Mounts between reads; retain every field and compare mounts by destination.
export function canonicalInventory(rows) {
  const object = value => Array.isArray(value) ? value.map(object) : value && typeof value==='object' ? Object.fromEntries(Object.keys(value).sort().map(k=>[k,object(value[k])])) : value;
  return rows.map(row=>object({...row,mounts:[...row.mounts].sort((a,b)=>a.Destination.localeCompare(b.Destination)||a.Source.localeCompare(b.Source))})).sort((a,b)=>a.id.localeCompare(b.id));
}
export async function listeners() {
  const { stdout } = await exec('netstat.exe', ['-ano', '-p', 'tcp'], { windowsHide: true });
  return stdout.split(/\r?\n/).map(s => s.trim()).filter(s => /:8080\s+\S+\s+LISTENING/.test(s)).sort();
}
export async function helperBudget() {
  const { stdout } = await exec('powershell.exe', ['-NoProfile', '-File', path.join(home, 'pg02-helper-memory.ps1'), '-OwnerPid', String(process.pid)], { windowsHide: true, timeout: 15000 });
  const observed = JSON.parse(stdout);
  return { ...observed, budget: Math.max(.75 * GiB, Math.ceil((observed.workingSetBytes + 256 * MiB) / MiB) * MiB) };
}
export async function screen(dir, label, additionalBytes, options = {}) {
  const samples = [], started = Date.now(), deadline = options.waitMs ?? 180000;
  let streak = 0, helper;
  while (true) {
    helper = await helperBudget();
    const sample = await readPhysical(home), previous = samples.at(-1);
    const delta = previous ? sampleDeltaMs(previous, sample) : null;
    const required = Math.ceil(.2 * sample.total + additionalBytes + helper.budget);
    const intervalOk = !previous || (delta >= 10000 && Date.parse(sample.utc) - Date.parse(previous.utc) >= 10000);
    streak = sample.available >= required && intervalOk ? streak + 1 : 0;
    samples.push({ ...sample, additionalBytes, helperBudgetBytes: helper.budget, helperWorkingSetBytes: helper.workingSetBytes, requiredBytes: required, deltaMs: delta, intervalOk, streak });
    save(dir, 'screen-' + label + '.json', { label, status: 'SCREENING', samples });
    console.log(label + ' available=' + sample.available + ' required=' + required + ' streak=' + streak);
    if (streak >= 3) {
      const fourth = await readPhysical(home), currentRequired = Math.ceil(.2 * fourth.total + additionalBytes + helper.budget);
      const result = { label, status: fourth.available >= currentRequired ? 'PASS_FRESH_FOUR_SAMPLES' : 'BLOCKED_INSUFFICIENT_RAM', samples, immediateBeforeStart: { ...fourth, requiredBytes: currentRequired }, helper, additionalBytes, deficitMiB: Math.max(0, currentRequired - fourth.available) / MiB };
      save(dir, 'screen-' + label + '.json', result); return result;
    }
    if (Date.now() - started + 10000 > deadline) {
      const last = samples.at(-1), result = { label, status: 'BLOCKED_INSUFFICIENT_RAM', samples, additionalBytes, helper, deficitMiB: Math.max(0, last.requiredBytes - last.available) / MiB };
      save(dir, 'screen-' + label + '.json', result); return result;
    }
    await sleep(10000);
  }
}
