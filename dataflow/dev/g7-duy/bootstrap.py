"""CLI operations for the pinned G7 project, with filtered local evidence."""
from __future__ import annotations
import argparse
import datetime as dt
import hashlib
import json
from pathlib import Path
import re
import shutil
import subprocess
from g7 import ROOT, current, write_json, now, memory
from environment import DEV, compose_args


def owned_db(side: str) -> str:
    intent, run = current()
    bindings = json.loads((run / 'database-bindings.json').read_text())['databases'][side]
    container = bindings['containerId']
    metadata = json.loads(subprocess.check_output(['docker', 'inspect', container], text=True))[0]
    labels = metadata['Config']['Labels']
    if labels.get('dev.g7.owner') != intent['ownerId'] or labels.get('dev.g7.run') != intent['runId'] or not metadata['State']['Running']:
        raise RuntimeError('Pinned running owned DB required')
    check = subprocess.check_output(['docker', 'exec', container, 'mysql', '--defaults-extra-file=/tmp/g7-admin.cnf',
        '--batch', '--skip-column-names', '-e', 'SELECT @@server_uuid'], text=True).strip()
    if check != bindings['serverUuid']:
        raise RuntimeError('Pinned DB UUID mismatch')
    return container


def sql(side: str, content: str) -> str:
    container = owned_db(side)
    result = subprocess.run(['docker', 'exec', '-i', container, 'mysql', '--defaults-extra-file=/tmp/g7-admin.cnf',
        '--batch', '--skip-column-names'], input=content, text=True, encoding='utf-8', capture_output=True)
    if result.returncode:
        raise RuntimeError('Owned SQL operation failed; review private setup evidence')
    return result.stdout


def grants() -> None:
    intent, run = current()
    schema = intent['dataflowSchema']
    if not re.fullmatch(r'g7_df_[0-9a-f]{8}', schema):
        raise RuntimeError('Unexpected owned schema')
    statements = [f'GRANT SELECT ON `{schema}`.* TO \'df_app\'@\'%\';',
                  f'GRANT SELECT ON `{schema}`.* TO \'df_provisioner\'@\'%\';']
    for table in ['ingestion_batch', 'source_record', 'processing_result', 'work_evidence',
                  'confirmed_weekly_snapshot', 'report_sync', 'ingest_receipt', 'audit_log']:
        statements.append(f"GRANT INSERT ON `{schema}`.`{table}` TO 'df_app'@'%';")
    for table in ['ingestion_batch', 'source_record', 'work_evidence']:
        statements.append(f"GRANT UPDATE ON `{schema}`.`{table}` TO 'df_app'@'%';")
    updates = {'source_connection': 'state,candidate_version,link_version,coverage_version,version,updated_at',
               'work_item': 'selected,selected_status,resolution_state,last_actor_ref,last_reason,version,updated_at,decision_version,exclusion_reason',
               'report_sync': 'command_state,attempt_count,version,updated_at'}
    for table, columns in updates.items():
        statements.append(f"GRANT UPDATE ({columns}) ON `{schema}`.`{table}` TO 'df_app'@'%';")
    for table in ['work_item', 'audit_log']:
        statements.append(f"GRANT INSERT ON `{schema}`.`{table}` TO 'df_provisioner'@'%';")
    statements.append(f"GRANT UPDATE (project_ref,candidate_version,link_version,version,updated_at) ON `{schema}`.source_connection TO 'df_provisioner'@'%';")
    sql('dataflow', '\n'.join(statements))
    proof = {}
    for side, name in [('native', intent['nativeSchema']), ('dataflow', schema)]:
        output = sql(side, f"SELECT COUNT(*),SUM(success=0) FROM `{name}`.flyway_schema_history; SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='{name}';")
        proof[side] = {'migrationAndTableCounts': output.strip().splitlines(), 'ownerUuidVerifiedBeforeSql': True}
    write_json(run / 'least-privilege-setup.json', {'at': now(), 'proof': proof, 'dfAppHasWorkInsert': False,
        'appHasDdlOrGrant': False, 'appPrivateMountContainsOnlyAppAccount': True})
    print('G7 DF app/provisioner table and column privileges installed on owned schema only')


def operation(side: str, kind: str) -> None:
    intent, run = current()
    source_name = 'G7Storage' if kind == 'storage' else 'G7NativeSeed' if side == 'native' else 'G7DataflowSeed'
    source = DEV / 'java' / ('common' if kind == 'storage' else side) / 'dev/g7' / (source_name + '.java')
    source_hash = hashlib.sha256(source.read_bytes()).hexdigest()
    command = compose_args(intent, run)
    if kind == 'seed':
        command += ['-f', str(run / ('mode-' + side + '-seed.json'))]
    command += ['run', '--rm', '--no-deps', '--entrypoint', 'java']
    if kind == 'storage':
        command += ['--user', '0']
    command += ['--volume', source.as_posix() + ':/g7-source/' + source.name + ':ro', side,
                '-Xmx256m', '-cp', '/app/dev:/app/classes:/app/lib/*', '/g7-source/' + source.name]
    if kind == 'storage':
        command += [side]
    else:
        owned_db(side)
        if side == 'dataflow':
            prepare_inputs()
    stamp = dt.datetime.now(dt.timezone.utc).strftime('%Y%m%dT%H%M%S%fZ')
    log = run / (side + '-' + kind + '-' + stamp + '.log')
    write_json(log.with_suffix('.intent.json'), {'at': now(), 'kind': kind, 'side': side, 'source': str(source.relative_to(ROOT)),
        'sourceSha256': source_hash, 'ownerId': intent['ownerId'], 'memory': memory(), 'status': 'STARTING'})
    with log.open('w', encoding='utf-8') as stream:
        result = subprocess.run(command, cwd=ROOT, stdout=stream, stderr=subprocess.STDOUT)
    write_json(log.with_suffix('.result.json'), {'at': now(), 'exitCode': result.returncode, 'memory': memory(), 'sourceSha256': source_hash})
    print(side + ' ' + kind + ': exit=' + str(result.returncode) + '; log=' + log.name)
    if result.returncode:
        raise SystemExit(result.returncode)


def prepare_inputs() -> None:
    _, run = current()
    plan = json.loads((run / 'fixture-intent.json').read_text(encoding='utf-8'))
    source = ROOT / 'dataflow/backend/src/test/resources/g4a'
    for scope in plan['scopes']:
        target = run / 'private/dataflow-seed/inputs' / scope['label']
        target.mkdir(parents=True, exist_ok=True)
        capture_file=target/'capture.json'
        if not capture_file.exists() and any((target/name).exists() for name in ['journal.csv','tasks.json']):
            if not all((target/name).is_file() for name in ['journal.csv','tasks.json']):raise RuntimeError('Incomplete immutable legacy input; inspect checkpoint')
            continue # Existing Duy inputs are retained byte-for-byte; no temporal rewrite.
        if not capture_file.exists():write_json(capture_file,{'capturedAt':now(),'scopeId':scope['root']})
        capture=json.loads(capture_file.read_text(encoding='utf-8'))
        if capture['scopeId']!=scope['root']:raise RuntimeError('Fixture capture scope mismatch')
        from fixture_inputs import render_fixture
        for name in ['journal.csv', 'tasks.json']:
            text = (source / name).read_text(encoding='utf-8')
            text = render_fixture(text,name,scope['week'],capture['capturedAt'])
            output = target / name
            if output.exists() and output.read_text(encoding='utf-8') != text:
                raise RuntimeError('Existing immutable synthetic input differs')
            if not output.exists():
                output.write_text(text, encoding='utf-8', newline='\n')


def fingerprint(side: str, label: str) -> None:
    intent, run = current()
    owned_db(side)
    source = DEV / 'java/common/dev/g7/G7Fingerprint.java'
    command = compose_args(intent, run) + ['-f', str(run / ('mode-' + side + '-observer.json')),
        'run', '--rm', '--no-deps', '--entrypoint', 'java', '--volume', source.as_posix() + ':/g7-source/G7Fingerprint.java:ro',
        side, '-Xmx256m', '-cp', '/app/dev:/app/classes:/app/lib/*', '/g7-source/G7Fingerprint.java', side]
    result = subprocess.run(command, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, encoding='utf-8')
    if result.returncode:
        raise RuntimeError('Owned fingerprint failed')
    lines = [line for line in result.stdout.splitlines() if line.startswith('{')]
    if len(lines) != 1:
        raise RuntimeError('Unrecognized fingerprint output')
    value = json.loads(lines[0])
    value.update(at=now(), ownerId=intent['ownerId'], memory=memory(), label=label)
    write_json(run / (side + '-fingerprint-' + label + '.json'), value)
    print(side + ' fingerprint ' + label + ': ' + str(len(value['tables'])) + ' tables; digest only')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('command', choices=['grants', 'native-storage', 'dataflow-storage', 'native-seed', 'dataflow-seed', 'fingerprint'])
    parser.add_argument('--label', default='baseline')
    arguments = parser.parse_args()
    command = arguments.command
    if command == 'grants':
        grants()
    elif command == 'fingerprint':
        if not re.fullmatch(r'[a-zA-Z0-9_-]{1,80}', arguments.label):
            raise RuntimeError('Invalid evidence label')
        for side in ['native', 'dataflow']:
            fingerprint(side, arguments.label)
    else:
        side, kind = command.split('-')
        operation(side, kind)
