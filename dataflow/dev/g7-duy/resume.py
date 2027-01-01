"""Resume only the exact paused, owned G7 containers; preserve existing volumes/identities."""
import datetime as dt
import hashlib
import json
import subprocess
import time
from g7 import ROOT, current, now, write_json, memory
from bootstrap import owned_db
from environment import compose_args

intent, run = current()
pause = json.loads((run / 'pause-runtime.json').read_text(encoding='utf-8'))
pin_file = run / 'resume-source-inventory.json'
if not pin_file.exists():
    pin_file = run / 'pause-source-inventory.json'
pins = json.loads(pin_file.read_text(encoding='utf-8'))
assert subprocess.check_output(['git', 'branch', '--show-current'], cwd=ROOT, text=True).strip() == intent['branch']
assert subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=ROOT, text=True).strip() == intent['commit']
for pin in pins['files']:
    if hashlib.sha256((ROOT / pin['path']).read_bytes()).hexdigest() != pin['sha256']:
        raise RuntimeError('Source differs from pause checkpoint: ' + pin['path'])
configured = json.loads((run / 'configured.json').read_text(encoding='utf-8'))
for key in ['credentialExpiresAt', 'leaseExpiresAt', 'anchorExpiresAt']:
    if dt.datetime.now(dt.timezone.utc) >= dt.datetime.fromisoformat(configured[key].replace('Z', '+00:00')):
        raise RuntimeError('Explicit audited renewal required: ' + key)

def inspect(pin):
    value = json.loads(subprocess.check_output(['docker', 'inspect', pin['id']], text=True))[0]
    labels = value['Config']['Labels']
    assert labels.get('dev.g7.owner') == intent['ownerId']
    assert labels.get('dev.g7.run') == intent['runId']
    assert labels.get('com.docker.compose.project') == intent['project']
    assert labels.get('com.docker.compose.service') == pin['service']
    assert value['Image'] == pin['image']
    mounts = [{key: item.get(key) for key in ['Type', 'Name', 'Source', 'Destination', 'RW']} for item in value['Mounts']]
    assert mounts == pin['mounts'], 'Mount identity changed'
    assert value['HostConfig']['Memory'] == pin['memoryCap']
    return value

by_service = {value['service']: value for value in pause['after']}
for pin in by_service.values():
    inspect(pin)
if (run / 'resume-runtime.json').exists():
    write_json(run / 'resume-history' / (dt.datetime.now(dt.timezone.utc).strftime('%Y%m%dT%H%M%S%fZ') + '.json'),
               json.loads((run / 'resume-runtime.json').read_text(encoding='utf-8')))
proof = {'at': now(), 'phase': 'RESUMING_EXACT_PAUSED_CONTAINERS', 'memory': memory(), 'steps': []}
write_json(run / 'resume-runtime.json', proof)
for service in ['native-db', 'dataflow-db', 'native', 'dataflow', 'frontend']:
    pin = by_service[service]
    if not inspect(pin)['State']['Running']:
        subprocess.run(['docker', 'start', pin['id']], check=True, stdout=subprocess.DEVNULL)
    deadline = time.monotonic() + 180
    while True:
        value = inspect(pin)
        if not value['State']['Running'] or value['State'].get('OOMKilled'):
            raise RuntimeError('Owned service failed: ' + service)
        if value['State'].get('Health', {}).get('Status') == 'healthy':
            break
        if time.monotonic() > deadline:
            raise RuntimeError('Bounded health deadline reached: ' + service)
        time.sleep(2)
    if service.endswith('-db'):
        side = service.removesuffix('-db')
        owned_db(side)
        log = run / (side + '-migration-resume-' + dt.datetime.now(dt.timezone.utc).strftime('%Y%m%dT%H%M%S%fZ') + '.log')
        command = compose_args(intent, run) + ['-f', str(run / ('mode-' + side + '-migrator.json')), 'run', '--rm', '--no-deps', side, 'migrate']
        with log.open('w', encoding='utf-8') as stream:
            result = subprocess.run(command, cwd=ROOT, stdout=stream, stderr=subprocess.STDOUT)
        if result.returncode:
            raise RuntimeError('Resume migration validation failed; see ' + log.name)
    proof['steps'].append({'service': service, 'healthyAt': now(), 'containerId': pin['id']})
    write_json(run / 'resume-runtime.json', proof)
    print(service + ' healthy; original image/mount/cap/owner retained', flush=True)
proof.update(phase='FIVE_EXISTING_SERVICES_HEALTHY', finishedAt=now(), memoryAfter=memory())
write_json(run / 'resume-runtime.json', proof)
