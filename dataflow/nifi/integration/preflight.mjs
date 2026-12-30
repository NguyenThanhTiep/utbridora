import { fs, path, assert, exec, root, runDir, save, load, hash, docker, protectedInventory, listeners } from './common.mjs';
const dir = runDir(process.argv[2]), baseline = load(dir, 'source-baseline.json');
assert.equal((await exec('git', ['--no-optional-locks', 'branch', '--show-current'], { cwd: root })).stdout.trim(), 'feature/utb-dataflow');
const protectedBefore = await protectedInventory();
assert(!protectedBefore.some(c => c.project === load(dir, 'checkpoint.json').project), 'Namespace conflict');
const images = {};
for (const [name, expected, index] of [
 ['apache/nifi@sha256:bc4f695c6ae29c51b68062a16463fb4f6c93ccac8609e774d5097af0be034672','2a5dfd6edfe780ac2cfce75db5532edc988f0e566f17fa9e426c37a79284003c','bc4f695c6ae29c51b68062a16463fb4f6c93ccac8609e774d5097af0be034672'],
 ['mysql:8.4','ef9038553b7ea407704f16770e407ffd32f5566f125d0d94f63ff736af1d43f8','c831a0f11348d402b43d77453e17d770be2eef356615a2823fe0f5a0d6c8b9af']
]) {
  const info = JSON.parse(await docker(['image', 'inspect', '--platform', 'linux/amd64', '--format', '{"id":{{json .Id}},"os":{{json .Os}},"arch":{{json .Architecture}},"repoDigests":{{json .RepoDigests}},"descriptor":{{json .Descriptor}},"layers":{{json .RootFS.Layers}}}', name]));
  assert.equal(info.os, 'linux'); assert.equal(info.arch, 'amd64'); assert.equal(info.id,'sha256:'+expected); assert.equal(info.descriptor.digest,info.id); assert(info.repoDigests.some(d=>d.endsWith('@sha256:'+index))); images[name] = {...info,approvedIndex:'sha256:'+index};
}
for (const [file, expected] of Object.entries({ 'core-flow.json': 'b8fd583e06b34b35e2fad6863b95ef7001b13da5e24767b20a4e6ee9ec3023d9', 'pg02-flow.json': '95530b536aa5bb048f6feb9406ed90b819aed9e4b3cdfae0b4085d78072c5855' })) assert.equal(hash(fs.readFileSync(path.join(root, 'dataflow/nifi', file))), expected);
const nets = (await docker(['network', 'ls', '-q'])).split(/\r?\n/).filter(Boolean);
const networks = (await docker(['network', 'inspect', '--format', '{{json .}}', ...nets])).split(/\r?\n/).map(JSON.parse).map(n => ({ id: n.Id, name: n.Name, internal: n.Internal, ipam: n.IPAM.Config, endpoints: Object.keys(n.Containers ?? {}) }));
const [routes, vmRoutes, memory, disk, hostDisks, cpu] = await Promise.all([
  exec('powershell.exe', ['-NoProfile', '-Command', 'Get-NetRoute -AddressFamily IPv4 | Select-Object DestinationPrefix,NextHop,InterfaceAlias | ConvertTo-Json -Compress']),
  exec('wsl.exe', ['-d', 'docker-desktop', '--exec', 'cat', '/proc/net/route']), exec('wsl.exe', ['-d', 'docker-desktop', '--exec', 'free', '-b']),
  exec('wsl.exe', ['-d', 'docker-desktop', '--exec', 'df', '-B1', '/mnt/docker-desktop-disk']),
  exec('powershell.exe', ['-NoProfile', '-Command', 'Get-PSDrive C,D | Select-Object Name,Free | ConvertTo-Json -Compress']),
  exec('wsl.exe', ['-d', 'docker-desktop', '--exec', 'sh', '-ec', 'cat /proc/loadavg; head -n1 /proc/stat'])
]);
const drives = JSON.parse(hostDisks.stdout); assert(drives.every(d => d.Free >= 10 * 1073741824));
save(dir, 'preflight.json', { at: new Date().toISOString(), status: 'PASS_READ_ONLY_PREFLIGHT', protectedBefore, passive8080Before: await listeners(), images, networks, hostRoutes: JSON.parse(routes.stdout), vmRoutes: vmRoutes.stdout, vmMemory: memory.stdout, vmDisk: disk.stdout, hostDisks: drives, vmCpu: cpu.stdout, baselineFiles: baseline.files.length, noOldRuntimeAccess: true, newResourcesCreated: 0 });
console.log(JSON.stringify({ status: 'PASS_READ_ONLY_PREFLIGHT', protectedContainers: protectedBefore.length, baselineFiles: baseline.files.length, cachedImages: 2 }));
