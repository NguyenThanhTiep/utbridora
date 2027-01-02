"""Explicit setup of fresh synthetic authority/configuration from protected G7 material."""
from __future__ import annotations
import base64
import datetime as dt
import json
from pathlib import Path
import shutil
import subprocess
import uuid
from g7 import current, write_json, now
from environment import DEV, OPENSSL, properties, quiet


def configure() -> None:
    intent, run = current()
    private = run / 'private'
    if (run / 'configured.json').exists():
        print('G7 explicit configuration already exists; preserved for resume')
        return
    credentials = json.loads((private / 'credentials.json').read_text(encoding='utf-8'))
    verifiers = dict(line.split('=', 1) for line in (private / 'verifiers.properties').read_text(encoding='utf-8').splitlines())
    plan = json.loads((run / 'fixture-intent.json').read_text(encoding='utf-8'))
    for scope in plan['scopes']:
        for name in ['foreignOwner', 'admin', 'hr', 'coordinatorAssignment', 'hrAssignment', 'mentorAssignment']:
            if name not in scope:
                scope[name] = str(uuid.uuid4())
    write_json(run / 'fixture-intent.json', plan)
    start = dt.datetime.now(dt.timezone.utc).replace(microsecond=0)
    stamp = lambda value: value.isoformat().replace('+00:00', 'Z')
    begin, end, lease_end = stamp(start - dt.timedelta(minutes=5)), stamp(start + dt.timedelta(days=7)), stamp(start + dt.timedelta(days=2))
    credential_end = stamp(start + dt.timedelta(days=1))
    common = {'spring.main.banner-mode': 'off', 'server.address': '0.0.0.0', 'server.ssl.enabled': 'true',
        'server.ssl.key-store-type': 'PKCS12', 'server.ssl.key-store-password': credentials['trustPassword'],
        'spring.flyway.enabled': 'false', 'spring.sql.init.mode': 'never', 'logging.level.root': 'INFO',
        'server.error.include-message': 'never', 'server.error.include-stacktrace': 'never'}
    native = {**common, 'server.port': 19461, 'server.ssl.key-store': 'file:/run/g7/native/server.p12',
        'spring.application.name': 'g7-duy-native', 'spring.jpa.hibernate.ddl-auto': 'validate',
        'spring.jpa.open-in-view': 'false', 'spring.jpa.properties.hibernate.jdbc.time_zone': 'UTC',
        'spring.session.jdbc.initialize-schema': 'never', 'spring.session.jdbc.cleanup-cron': '-', 'spring.session.timeout': '30m',
        'server.servlet.session.cookie.name': 'SESSION', 'server.servlet.session.cookie.secure': 'true',
        'server.servlet.session.cookie.http-only': 'true', 'server.servlet.session.cookie.same-site': 'lax',
        'app.public-url': 'https://localhost:'+str(intent['frontendPort']), 'app.mail-from': 'no-reply@g7.synthetic.invalid',
        'app.files.storage-root': '/g7/attachments', 'app.files.scan.enabled': 'false',
        'app.dataflow.g4.enabled': 'true', 'app.dataflow.g5.enabled': 'true', 'app.dataflow.g6.enabled': 'true',
        'app.t3.week3.http.enabled': 'true', 'app.dataflow.g5.backend': 'https://dataflow:19462',
        'app.dataflow.g5.credential-file': '/run/g7/native/gateway-token',
        'app.dataflow.g4.state': '/g7/native-state', 'app.ai.external-llm-enabled': 'false',
        # Existing shell capabilities on this isolated DEV; no production defaults changed.
        'app.collaboration.enabled': 'true', 'app.partner-directory.enabled': 'true',
        'app.cooperation.tax-verification.automatic.enabled': 'false', 'app.cooperation.tax-verification.mode': 'live',
        'app.cooperation.tax-verification.live.app-id': '', 'app.cooperation.tax-verification.live.app-secret': '',
        'app.cooperation.signature-verification.mode': 'off', 'app.onboarding.import-worker-enabled': 'false',
        'app.onboarding.activation-events-enabled': 'false', 'app.onboarding.mail.worker-enabled': 'false',
        'app.onboarding.check-worker-enabled': 'false',
        'spring.mail.host': '127.0.0.1', 'spring.mail.port': 9, 'spring.mail.test-connection': 'false',
        'management.health.mail.enabled': 'false'}
    for generation in ['g4', 'g5']:
        prefix = 'app.dataflow.' + generation + '.'
        native.update({prefix + 'issuer': 'g7-duy-native', prefix + 'client-id': 'g7-native-gateway',
            prefix + 'credential-id': 'g7-native-key', prefix + 'private-key-file': '/run/g7/native/gateway.der',
            prefix + 'exchange': '/g7/exchange'})
        for index, scope in enumerate(plan['scopes']):
            native.update({prefix + f'bindings[{index}].root': scope['root'], prefix + f'bindings[{index}].case-id': scope['caseId'],
                           prefix + f'bindings[{index}].week': scope['week']})
    properties(private / 'native-app/application.properties', native)
    shutil.copyfile(private / 'ca/gateway.der', private / 'native-app/gateway.der')
    (private / 'native-app/gateway-token').write_text(credentials['gatewayToken'], encoding='ascii')
    authority = private / 'native-app/authority-public'
    authority.mkdir(exist_ok=True)
    purposes = [('source', 'SOURCE_OWNERSHIP', 'g7-duy-source'), ('catalog', 'CATALOG', 'g7-duy-catalog'), ('gateway', 'GATEWAY_GRANT', 'g7-duy-native')]
    dataflow = {**common, 'server.port': 19462, 'server.ssl.key-store': 'file:/run/g7/dataflow/server.p12',
        'spring.application.name': 'g7-duy-dataflow', 'dataflow.database.enabled': 'false',
        'dataflow.ingestion.enabled': 'true', 'dataflow.ingestion.raw-root': '/g7/raw',
        'dataflow.ingestion.storage-owner': intent['ownerId'], 'dataflow.confirmation.enabled': 'true',
        'dataflow.reports.enabled': 'true', 'dataflow.g4-authority.enabled': 'true',
        'dataflow.g4-authority.documents': '/g7/exchange', 'dataflow.g4-authority.archive': '/g7/df-archive',
        'dataflow.g4-authority.state': '/g7/df-state', 'dataflow.g4-authority.operators': '/run/g7/dataflow/operators.properties'}
    for index, (name, purpose, issuer) in enumerate(purposes):
        prefix = f'dataflow.g4-authority.anchors[{index}].'
        dataflow.update({prefix + 'issuer': issuer, prefix + 'purpose': purpose,
            prefix + 'public-key': base64.b64encode((private / f'ca/{name}-public.der').read_bytes()).decode(),
            prefix + 'minimum-version': 1, prefix + 'not-before': begin, prefix + 'expires-at': end})
        for j, scope in enumerate(plan['scopes']):
            dataflow[prefix + f'roots[{j}]'] = scope['root']
    gateway = 'dataflow.service-security.clients[0].'
    dataflow.update({gateway + 'client-id': 'g7-native-gateway', gateway + 'kind': 'GATEWAY', gateway + 'enabled': 'true'})
    for index, operation in enumerate(['WORK_PREVIEW', 'CONFIRMATION', 'CONFIRMED_SNAPSHOT', 'REPORT_OBSERVATION']):
        dataflow[gateway + f'operations[{index}]'] = operation
    for index, scope in enumerate(plan['scopes']):
        dataflow[gateway + f'case-ids[{index}]'] = scope['caseId']
    builder = 'dataflow.service-security.clients[1].'
    dataflow.update({builder + 'client-id': 'gatec-nifi', builder + 'kind': 'NIFI', builder + 'enabled': 'true',
        builder + 'operations[0]': 'RAW_PREPARE', builder + 'operations[1]': 'INGEST_CHUNK'})
    for index, connection in enumerate([scope[kind] for scope in plan['scopes'] for kind in ['journal', 'task']]):
        dataflow[builder + f'connection-ids[{index}]'] = connection
    for prefix, key, secret in [(gateway, 'g7-native-key', 'gatewayToken'), (builder, 'gatec-nifi-key', 'builderToken')]:
        dataflow.update({prefix + 'credentials[0].credential-id': key, prefix + 'credentials[0].enabled': 'true',
            prefix + 'credentials[0].expires-at': credential_end, prefix + 'credentials[0].verifier': verifiers[secret]})
    opaque = 'dataflow.ingestion-grants.bindings[0].'
    dataflow.update({opaque + 'alias': 'gatec-ingest', opaque + 'client-id': 'gatec-nifi',
        opaque + 'credential-id': 'gatec-nifi-key', opaque + 'enabled': 'true'})
    operators = {'format': 'g4-operators-v1', 'version': 1, 'operatorIds': ','.join(scope['operator'] for scope in plan['scopes'])}
    titles = [x['title'] for x in json.loads((run/'copy-business-dataset.json').read_text(encoding='utf-8'))['tasks']]
    for scope in plan['scopes']:
        prefix = 'operator.' + scope['operator'] + '.'
        operators.update({prefix + 'enabled': 'true', prefix + 'roots': scope['root'], prefix + 'expiresAt': lease_end,
            prefix + 'verifier': verifiers['operatorPassword']})
        wire_scope = {key: scope[key] for key in ['root', 'subject', 'caseId', 'term', 'school', 'enterprise', 'week']}
        accounts = [{'connectionId': scope['journal'], 'alias': 'AN01', 'sourceSystem': None, 'project': 'ABC', 'ownerSubject': scope['subject'], 'revoked': False},
                    {'connectionId': scope['task'], 'alias': 'TASK-AN', 'sourceSystem': 'TASKSYS', 'project': 'ABC', 'ownerSubject': scope['subject'], 'revoked': False},
                    {'connectionId': scope['journal'], 'alias': 'OTHER-STUDENT', 'sourceSystem': None, 'project': 'ABC', 'ownerSubject': scope['foreignOwner'], 'revoked': False}]
        for name, purpose, issuer in purposes[:2]:
            body = {'accounts': accounts} if name == 'source' else {'operatorId': scope['operator'], 'project': 'ABC',
                'works': [{'workRef': 'UTH-' + str(42 + i), 'title': title} for i, title in enumerate(titles)],
                'journalBindings': [{'connectionId': scope['journal'], 'project': 'ABC'}]}
            payload = {'format': 'g4-authority-v1', 'issuer': issuer, 'purpose': purpose, 'evidenceId': str(uuid.uuid4()),
                'version': 1, 'scope': wire_scope, 'issuedAt': stamp(start), 'expiresAt': lease_end, 'revoked': False, 'body': body}
            content = json.dumps(payload, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
            to_sign = private / ('signed-' + name + '-' + scope['root'] + '.bin')
            signature = to_sign.with_suffix('.sig')
            to_sign.write_bytes(content)
            quiet([OPENSSL, 'pkeyutl', '-sign', '-rawin', '-inkey', private / f'ca/{name}.pem', '-in', to_sign, '-out', signature])
            write_json(authority / (purpose.lower() + '-' + scope['root'] + '.json'), {'issuer': issuer, 'purpose': purpose,
                'payload': base64.b64encode(content).decode(), 'signature': base64.b64encode(signature.read_bytes()).decode()})
    for folder in [private / 'dataflow-app', private / 'dataflow-provisioner']:
        properties(folder / 'application.properties', dataflow)
        properties(folder / 'operators.properties', operators)
    # Input bootstrap CLI has its own protected mount. The web app has no migrator/provisioner password.
    for side in ['native', 'dataflow']:
        seed = private / (side + '-seed')
        seed.mkdir(exist_ok=True)
        shutil.copytree(private / (side + '-migrator'), seed, dirs_exist_ok=True)
        if side == 'dataflow':
            with (seed / 'database.properties').open('a', encoding='utf-8') as output:
                for role in ['app', 'provisioner']:
                    values = json.loads((private / 'database-accounts.json').read_text())[side][role]
                    output.write(role + '.user=' + values['user'] + '\n' + role + '.password=' + values['password'] + '\n')
            properties(seed / 'application.properties', dataflow)
            properties(seed / 'operators.properties', operators)
            (seed / 'operator-password').write_text(credentials['operatorPassword'], encoding='ascii')
        write_json(seed / 'seed-input.json', {'runId': intent['runId'], 'ownerId': intent['ownerId'], 'scopes': plan['scopes'],
            'studentVerifier': verifiers['studentPassword'], 'mentorVerifier': verifiers['mentorPassword'], 'copyTermStart': json.loads((run/'copy-business-dataset.json').read_text(encoding='utf-8'))['termStart'], 'copyTermEnd': json.loads((run/'copy-business-dataset.json').read_text(encoding='utf-8'))['termEnd']})
        write_json(run / ('mode-' + side + '-seed.json'), {'services': {side: {'volumes': [
            {'type': 'bind', 'source': str(seed), 'target': '/run/g7/' + side, 'read_only': True}]}}})
    write_json(run / 'configured.json', {'at': now(), 'credentialExpiresAt': credential_end, 'gatewayCredentialExpiresAt':credential_end, 'leaseExpiresAt': lease_end,
        'anchorExpiresAt': end, 'sourceCatalogGatewayKeysSeparate': True, 'appHasMigratorOrRootCredential': False})
    print('G7 explicit app configs and independently signed source/catalog envelopes prepared; no business output seeded')
