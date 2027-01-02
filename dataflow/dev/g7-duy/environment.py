"""Create only the run declared in intent.json. Secrets never enter source/build contexts."""
from __future__ import annotations
import base64
import datetime as dt
import getpass
import json
import os
from pathlib import Path
import secrets
import shutil
import subprocess
import uuid
from g7 import ROOT, current, write_json, no_links, now, memory

DEV = ROOT / 'dataflow/dev/g7-duy'
JAVA_IMAGE = 'eclipse-temurin@sha256:a23dfdaf46f0fed2a5332565fe504fc02cfe0149ca68f6a58722ab96020cf68d'
def openssl_path():
    found=shutil.which('openssl')
    if found:return Path(found)
    git=shutil.which('git')
    if os.name=='nt' and git:
        candidate=Path(git).resolve().parents[1]/'usr/bin/openssl.exe'
        if candidate.is_file():return candidate
    raise RuntimeError('OpenSSL required: use the OpenSSL shipped with Git for Windows; no global configuration changes')
OPENSSL = openssl_path()


def quiet(args: list[str]) -> None:
    result = subprocess.run([str(value) for value in args], stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
    if result.returncode:
        # Do not echo a command or arbitrary subprocess output around private materials.
        raise RuntimeError('G7 local material generation failed: ' + Path(args[0]).name)


def properties(path: Path, values: dict) -> None:
    path.write_text(''.join(f'{key}={value}\n' for key, value in values.items()), encoding='utf-8')


def prepare() -> None:
    intent, run = current()
    private = run / 'private'
    if (run / 'prepared.json').exists():
        print('G7 private material already prepared; preserved for resume')
        return
    if private.exists():
        raise RuntimeError('Incomplete material attempt retained; inspect checkpoint before continuing')
    private.mkdir()
    if os.name == 'nt':
        quiet(['icacls', str(private), '/inheritance:r', '/grant:r', getpass.getuser() + ':(OI)(CI)F'])
    else:
        private.chmod(0o700)
    ca = private / 'ca'
    ca.mkdir()
    quiet([OPENSSL, 'req', '-x509', '-newkey', 'rsa:3072', '-nodes', '-days', '30',
           '-subj', '/CN=UTB G7 Duy ' + intent['ownerId'][:8], '-keyout', ca / 'key.pem', '-out', ca / 'ca.pem'])
    password = secrets.token_urlsafe(32)
    (ca / 'store-password').write_text(password, encoding='ascii')
    scopes = []
    monday = dt.datetime.now(dt.timezone(dt.timedelta(hours=7))).date()
    monday -= dt.timedelta(days=monday.weekday())
    labels=['COPY_REHEARSAL','COPY_NEGATIVE','OWNER_DEMO']
    for label in labels:
        value = {key: str(uuid.uuid4()) for key in ['root', 'subject', 'caseId', 'term', 'school', 'enterprise',
            'journal', 'task', 'placement', 'mentor', 'coordinator', 'schoolOfficer', 'cohort', 'group',
            'delegation', 'membership', 'verification', 'operator']}
        value.update(label=label, week=json.loads((run/'copy-business-dataset.json').read_text(encoding='utf-8'))['weekStart'], studentEmail=f'g7-{label.lower()}-{intent["ownerId"][:8]}@synthetic.invalid',
            mentorEmail=f'g7-mentor-{label.lower()}-{intent["ownerId"][:8]}@synthetic.invalid')
        scopes.append(value)
    write_json(run / 'fixture-intent.json', {'at': now(), 'runId': intent['runId'], 'scopes': scopes,
        'inputBuilder': 'LOCAL_FIXTURE_BUILDER', 'nativeOutputSeeded': False, 'snapshotOrCommandSeeded': False})
    credentials = {'studentPassword': secrets.token_urlsafe(24), 'mentorPassword': secrets.token_urlsafe(24),
                   'gatewayToken': secrets.token_urlsafe(48), 'builderToken': secrets.token_urlsafe(48),
                   'operatorPassword': secrets.token_urlsafe(32), 'trustPassword': password}
    write_json(private / 'credentials.json', credentials)
    for purpose in ['source', 'catalog', 'gateway']:
        quiet([OPENSSL, 'genpkey', '-algorithm', 'ED25519', '-out', ca / (purpose + '.pem')])
        quiet([OPENSSL, 'pkcs8', '-topk8', '-nocrypt', '-in', ca / (purpose + '.pem'), '-outform', 'DER', '-out', ca / (purpose + '.der')])
        quiet([OPENSSL, 'pkey', '-in', ca / (purpose + '.pem'), '-pubout', '-outform', 'DER', '-out', ca / (purpose + '-public.der')])
    accounts = {}
    for service in ['native', 'dataflow', 'native-db', 'dataflow-db', 'frontend']:
        folder = private / service
        folder.mkdir()
        shutil.copy2(ca / 'ca.pem', folder / 'ca.pem')
        dns = [service]
        if service == 'frontend':
            dns += ['localhost']
        san = ','.join('DNS:' + host for host in dns)
        if service == 'frontend':
            san += ',IP:127.0.0.1'
        (folder / 'extension.cnf').write_text('subjectAltName=' + san + '\nextendedKeyUsage=serverAuth\n', encoding='ascii')
        quiet([OPENSSL, 'req', '-new', '-newkey', 'rsa:3072', '-nodes', '-subj', '/CN=' + service,
               '-keyout', folder / 'key.pem', '-out', folder / 'request.csr'])
        quiet([OPENSSL, 'x509', '-req', '-in', folder / 'request.csr', '-CA', ca / 'ca.pem', '-CAkey', ca / 'key.pem',
               '-CAcreateserial', '-days', '14', '-extfile', folder / 'extension.cnf', '-out', folder / 'cert.pem'])
        quiet([OPENSSL, 'verify', '-CAfile', ca / 'ca.pem', '-verify_hostname', service, folder / 'cert.pem'])
        if service in ['native', 'dataflow']:
            quiet([OPENSSL, 'pkcs12', '-export', '-inkey', folder / 'key.pem', '-in', folder / 'cert.pem',
                   '-certfile', ca / 'ca.pem', '-out', folder / 'server.p12', '-passout', 'file:' + str(ca / 'store-password')])
            tool_image=os.environ.get('G7_MATERIAL_IMAGE',JAVA_IMAGE)
            if tool_image not in [JAVA_IMAGE,intent['project']+'-native:dev']:raise RuntimeError('Unapproved material tool image')
            quiet(['docker','run','--rm','--network','none','--memory','256m','--cpus','1','--user','0',
                   '--label','dev.g7.owner='+intent['ownerId'],'--label','dev.g7.run='+intent['runId'],
                   '--volume',folder.as_posix()+':/material','--volume',ca.as_posix()+':/authority:ro',
                   '--entrypoint','keytool',tool_image,'-importcert','-noprompt','-alias','g7-ca',
                   '-file','/material/ca.pem','-keystore','/material/trust.p12','-storetype','PKCS12',
                   '-storepass:file','/authority/store-password'])
        if service.endswith('-db'):
            side = service[:-3]
            root_password = secrets.token_urlsafe(32)
            (folder / 'root-password').write_text(root_password, encoding='ascii')
            # Local socket is used only by the owned DB bootstrap/observer; app hops require TLS identity.
            (folder / 'admin.cnf').write_text('[client]\nuser=root\npassword=' + root_password + '\nprotocol=socket\n', encoding='ascii')
            schema = intent['nativeSchema' if side == 'native' else 'dataflowSchema']
            collation = 'utf8mb4_0900_ai_ci' if side == 'native' else 'utf8mb4_0900_bin'
            sql = [f'CREATE DATABASE `{schema}` CHARACTER SET utf8mb4 COLLATE {collation};']
            accounts[side] = {}
            for role in ['migrator', 'app', 'observer'] + (['provisioner'] if side == 'dataflow' else []):
                username = 'df_app' if side == 'dataflow' and role == 'app' else 'df_provisioner' if role == 'provisioner' else f'g7_{side}_{role}'
                secret = secrets.token_urlsafe(32)
                accounts[side][role] = {'user': username, 'password': secret}
                sql.append(f"CREATE USER '{username}'@'%' IDENTIFIED BY '{secret}' REQUIRE SSL;")
                if role == 'migrator':
                    sql.append(f"GRANT SELECT,INSERT,UPDATE,DELETE,CREATE,ALTER,DROP,INDEX,REFERENCES,CREATE VIEW,SHOW VIEW,TRIGGER ON `{schema}`.* TO '{username}'@'%';")
                elif role == 'observer':
                    sql.append(f"GRANT SELECT ON `{schema}`.* TO '{username}'@'%';")
                elif side == 'native':
                    sql.append(f"GRANT SELECT,INSERT,UPDATE,DELETE ON `{schema}`.* TO '{username}'@'%';")
                # DF per-table grants are installed after migrations, before any app/fixture starts.
            (folder / 'init.sql').write_text('\n'.join(sql) + '\n', encoding='ascii')
    write_json(private / 'database-accounts.json', accounts)
    context=str(run/'contexts')
    if (run/'compose.env').exists():
        context=next((line.split('=',1)[1] for line in (run/'compose.env').read_text(encoding='utf-8').splitlines() if line.startswith('G7_CONTEXT=')),context)
    environment = {'G7_PROJECT': intent['project'], 'G7_OWNER_ID': intent['ownerId'], 'G7_RUN_ID': intent['runId'],
                   'G7_NATIVE_DB_VOLUME': intent['project'] + '_native-db',
                   'G7_PRIVATE': private.as_posix(), 'G7_CONTEXT': context, 'G7_SOURCE': ROOT.as_posix(),
                   'G7_FRONTEND_PORT':str(intent['frontendPort'])}
    if (run/'compose.env').exists():
        mysql=next((line.split('=',1)[1] for line in (run/'compose.env').read_text(encoding='utf-8').splitlines() if line.startswith('G7_MYSQL_IMAGE=')),None)
        if mysql:environment['G7_MYSQL_IMAGE']=mysql
    properties(run / 'compose.env', environment)
    write_json(run / 'prepared.json', {'at': now(), 'ownerId': intent['ownerId'], 'certificatesNew': True,
        'privateAclAppliedBeforeSecrets': True, 'scopeCount': len(scopes), 'memory': memory()})
    print('G7 owned TLS, separate identities, fixture intent and protected material created; no database accessed')


def copy_source(source: Path, target: Path, pins: list[dict]) -> None:
    no_links(source)
    if source.is_dir():
        for child in source.iterdir():
            if child.name in ['target', 'node_modules', '.git', 'private', 'raw', 'backups', '.env', '.env.local']:
                raise RuntimeError('Disallowed build context member: ' + child.name)
            copy_source(child, target / child.name, pins)
    else:
        import hashlib
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, target)
        pins.append({'path': str(source.relative_to(ROOT)).replace('\\', '/'),
                     'sha256': hashlib.sha256(source.read_bytes()).hexdigest()})


def stage() -> None:
    intent, run = current()
    version = dt.datetime.now(dt.timezone.utc).strftime('%Y%m%dT%H%M%S%fZ')
    parent = run / ('contexts-' + version)
    parent.mkdir()
    manifests = {}
    for side in ['native', 'dataflow']:
        folder = parent / side
        folder.mkdir()
        pins = []
        source = ROOT if side == 'native' else ROOT / 'dataflow/backend'
        for path in ['pom.xml', 'src/main']:
            copy_source(source / path, folder / path, pins)
        for path in ['mvnw', '.mvn']:
            copy_source(ROOT / path, folder / path, pins)
        copy_source(DEV / 'java/common', folder / 'dev/common', pins)
        copy_source(DEV / ('java/' + side), folder / ('dev/' + side), pins)
        copy_source(DEV / ('Dockerfile.' + side), folder / 'Dockerfile', pins)
        manifests[side] = pins
    front = parent / 'frontend'
    front.mkdir()
    pins = []
    for path in ['package.json', 'package-lock.json', 'tsconfig.json', 'index.html', 'vite.dataflow-dev.config.ts', 'src', 'public']:
        file = ROOT / 'web-demo' / path
        if file.exists():
            copy_source(file, front / path, pins)
    copy_source(DEV / 'Dockerfile.frontend', front / 'Dockerfile', pins)
    manifests['frontend'] = pins
    env_file = run / 'compose.env'
    if not env_file.exists():
        raise RuntimeError('Prepare owned material before staging')
    content = env_file.read_text(encoding='utf-8')
    import re
    content = re.sub(r'^G7_CONTEXT=.*$', 'G7_CONTEXT=' + parent.as_posix(), content, flags=re.M)
    env_file.write_text(content, encoding='utf-8')
    write_json(run / ('build-context-' + version + '.json'), {'at': now(), 'contexts': manifests,
        'privateFilesIncluded': 0, 'targetDirectoriesIncluded': 0})
    print('G7 allowlisted build contexts staged: ' + str(parent))


def compose_args(intent: dict, run: Path) -> list[str]:
    command=['docker', 'compose', '--env-file', str(run / 'compose.env'), '-p', intent['project'],
            '-f', str(DEV / 'compose.g7-dev.yaml')]
    if (run/'mode-network-ipam.json').exists():command+=['-f',str(run/'mode-network-ipam.json')]
    if (run/'mode-owned-images.json').exists():command+=['-f',str(run/'mode-owned-images.json')]
    if intent.get('testFixtures') and (run/'mode-test-faults.json').exists():command+=['-f',str(run/'mode-test-faults.json')]
    return command


def bind_databases() -> None:
    intent, run = current()
    accounts = json.loads((run / 'private/database-accounts.json').read_text(encoding='utf-8'))
    evidence = {}
    for side in ['native', 'dataflow']:
        ids = subprocess.check_output(compose_args(intent, run) + ['ps', '-q', side + '-db'], text=True).strip().splitlines()
        if len(ids) != 1:
            raise RuntimeError('Exactly one owned DB container required')
        container = ids[0]
        metadata = json.loads(subprocess.check_output(['docker', 'inspect', container], text=True))[0]
        labels = metadata['Config']['Labels']
        if labels.get('dev.g7.owner') != intent['ownerId'] or labels.get('dev.g7.run') != intent['runId']:
            raise RuntimeError('DB container ownership mismatch')
        mounts = [value for value in metadata['Mounts'] if value['Destination'] == '/var/lib/mysql']
        if len(mounts) != 1 or mounts[0]['Type'] != 'volume':
            raise RuntimeError('Owned named DB volume required')
        volume = json.loads(subprocess.check_output(['docker', 'volume', 'inspect', mounts[0]['Name']], text=True))[0]
        if volume.get('Labels', {}).get('dev.g7.owner') != intent['ownerId']:
            raise RuntimeError('DB volume ownership mismatch')
        output = subprocess.check_output(['docker', 'exec', container, 'mysql', '--defaults-extra-file=/tmp/g7-admin.cnf',
            '--batch', '--skip-column-names', '-e', 'SELECT @@server_uuid,@@character_set_server,@@collation_server'], text=True).strip().split('\t')
        identity = str(uuid.UUID(output[0]))
        key = 'nativeServerUuid' if side == 'native' else 'dataflowServerUuid'
        if intent[key] and intent[key] != identity:
            raise RuntimeError('Previously pinned database UUID changed')
        expected_collation = 'utf8mb4_0900_ai_ci' if side == 'native' else 'utf8mb4_0900_bin'
        if output[1:] != ['utf8mb4', expected_collation]:
            raise RuntimeError('Unexpected server charset/collation')
        intent[key] = identity
        for role in accounts[side]:
            folder = run / 'private' / (side + '-' + role)
            if folder.exists():
                bound = folder / 'database.properties'
                if bound.exists():
                    continue
            else:
                folder.mkdir()
            for name in ['ca.pem', 'trust.p12', 'server.p12']:
                shutil.copyfile(run / 'private' / side / name, folder / name)
            credentials = json.loads((run / 'private/credentials.json').read_text(encoding='utf-8'))
            props = {'enabled': 'true', 'owner': intent['ownerId'], 'run': intent['runId'], 'host': side + '-db',
                     'schema': intent['nativeSchema' if side == 'native' else 'dataflowSchema'],
                     'serverUuid': identity, 'trustPassword': credentials['trustPassword'],
                     role + '.user': accounts[side][role]['user'], role + '.password': accounts[side][role]['password']}
            properties(folder / 'database.properties', props)
            write_json(run / ('mode-' + side + '-' + role + '.json'), {'services': {side: {'volumes': [
                {'type': 'bind', 'source': str(folder), 'target': '/run/g7/' + side, 'read_only': True}]}}})
        evidence[side] = {'containerId': metadata['Id'], 'image': metadata['Image'], 'volume': mounts[0]['Name'],
                          'serverUuid': identity, 'charset': output[1], 'collation': output[2], 'ownerVerified': True}
    if intent['nativeServerUuid'] == intent['dataflowServerUuid']:
        raise RuntimeError('Database UUIDs must differ')
    write_json(run / 'intent.json', intent)
    write_json(run / 'database-bindings.json', {'at': now(), 'databases': evidence})
    print('G7 two database UUIDs/owners pinned; separate role mounts created; migrations not yet run')
