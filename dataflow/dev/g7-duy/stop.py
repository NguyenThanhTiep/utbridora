"""Gracefully stop exact pinned G7 service IDs, retaining all volumes/data/evidence."""
import datetime as dt
import json
import subprocess
from g7 import current, now, write_json, memory
from bootstrap import owned_db

intent, run = current()
pins = json.loads((run / ('resources.json' if (run/'resources.json').exists() else 'pause-runtime.json')).read_text(encoding='utf-8'))['after']
services = ['frontend', 'native', 'dataflow', 'native-db', 'dataflow-db']
by_service = {pin['service']: pin for pin in pins}
assert set(by_service) == set(services)

def inspect(pin):
    value = json.loads(subprocess.check_output(['docker', 'inspect', pin['id']], text=True))[0]
    labels = value['Config']['Labels']
    assert labels.get('dev.g7.owner') == intent['ownerId']
    assert labels.get('dev.g7.run') == intent['runId']
    assert labels.get('com.docker.compose.project') == intent['project']
    assert labels.get('com.docker.compose.service') == pin['service']
    return value

for pin in pins:
    inspect(pin)
for side in ['native','dataflow']:
    if inspect(by_service[side+'-db'])['State']['Running']:
        owned_db(side)
proof = {'at': now(), 'ownerId': intent['ownerId'], 'runId': intent['runId'], 'memoryBefore': memory(), 'services': []}
stamp = dt.datetime.now(dt.timezone.utc).strftime('%Y%m%dT%H%M%S%fZ')
for service in services:
    pin = by_service[service]
    value = inspect(pin)
    if value['State']['Running']:
        subprocess.run(['docker', 'stop', '--time', '30', pin['id']], check=True, stdout=subprocess.DEVNULL)
    value = inspect(pin)
    assert not value['State']['Running']
    proof['services'].append({'service': service, 'containerId': pin['id'], 'image': value['Image'],
        'state': {key:value['State'].get(key) for key in ['Status','Running','ExitCode','OOMKilled','FinishedAt']},
        'restartCount': value['RestartCount']})
    write_json(run / ('stop-runtime-' + stamp + '.json'), proof)
    print(service + ': stopped; data retained', flush=True)
proof.update(finishedAt=now(), status='FIVE_OWNED_SERVICES_STOPPED_DATA_RETAINED', memoryAfter=memory(), volumesRemoved=False)
write_json(run / ('stop-runtime-' + stamp + '.json'), proof)
write_json(run / 'stop-runtime.json', proof)
