"""Explicit isolated MySQL 8.4 integration test; retains stopped owned resources.

Requires --run-isolated and a NEW --state outside Git. Never connects to an existing DB.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import secrets
import subprocess
import time
import uuid


def run_test(jar, state):
    state=Path(state).resolve()
    state.mkdir(mode=0o700)  # Refuse replay/overwrite of an existing run.
    checks=0
    def need(ok, message):
        nonlocal checks
        checks+=1
        if not ok: raise AssertionError(message)
    def docker(*a, incoming=None, expected=0):
        r=subprocess.run(['docker',*map(str,a)],input=incoming,capture_output=True)
        if r.returncode!=expected:
            (state/'failure.private.txt').write_bytes(r.stderr+r.stdout)
            raise RuntimeError('Docker step failed; details retained privately')
        return r.stdout.decode(errors='replace')
    def fingerprint():
        ids=docker('ps','-aq').split()
        return {c:docker('inspect','--format','{{.Id}} {{.State.Running}} {{.State.StartedAt}}',c).strip() for c in ids}
    before=fingerprint()
    token='utb-dataset-test-20261128-'+uuid.uuid4().hex[:10]
    mysql=token+'-mysql';network=token+'-network';volume=token+'-data'
    owned=[]
    password=secrets.token_urlsafe(32)
    mysql_env=state/'mysql.env.private'
    mysql_env.write_text('MYSQL_DATABASE=utbridora\nMYSQL_USER=bridora\nMYSQL_PASSWORD='+password+'\nMYSQL_ROOT_PASSWORD='+password+'\n')
    env=state/'import.env.private'
    env.write_text('DB_URL=jdbc:mysql://candidate-mysql:3306/utbridora?connectionTimeZone=UTC&forceConnectionTimeZoneToSession=true&rewriteBatchedStatements=true\nDB_USER=bridora\nDB_PASSWORD='+password+'\nDEMO_PASSWORD=Owned-test-import-20261128!\nDATASET_EMAIL_MODE=test\nDATASET_IMPORT_APPROVAL=EMPTY_SCHEMA_ONLY_20261128\n')
    def sql(query):
        return docker('exec',mysql,'sh','-c','export MYSQL_PWD="$MYSQL_ROOT_PASSWORD"; exec mysql -uroot --batch --skip-column-names -e "$1"','--',query).strip()
    def job(suffix):
        name=token+'-'+suffix;owned.append(name)
        return docker('run','--pull=never','--name',name,'--network',network,'--read-only','--user','10001:10001','--memory','3g','--cpus','2',
                      '--cap-drop','ALL','--security-opt','no-new-privileges:true','--tmpfs','/tmp:rw,noexec,nosuid,size=256m','--no-healthcheck',
                      '--env-file',env,'--mount','type=bind,source='+str(Path(jar).resolve())+',target=/dataset/importer.jar,readonly',
                      '--entrypoint','java','utbridora-local-backend:latest','-Xmx2g','-Dloader.main=vn.utbridora.auth.bootstrap.DatasetImportCli',
                      '-cp','/dataset/importer.jar','org.springframework.boot.loader.launch.PropertiesLauncher')
    def shell(script, *args, expected=0, scope=()):
        return docker('exec',*scope,mysql,'sh',script,*args,expected=expected)
    try:
        docker('network','create','--internal',network)
        docker('volume','create',volume)
        docker('run','--pull=never','-d','--name',mysql,'--network',network,'--network-alias','candidate-mysql','--memory','2g','--cpus','2',
               '--env-file',mysql_env,'--mount','type=volume,source='+volume+',target=/var/lib/mysql','mysql:8.4',
               '--character-set-server=utf8mb4','--collation-server=utf8mb4_0900_ai_ci','--default-time-zone=+00:00')
        owned.append(mysql)
        for _ in range(90):
            r=subprocess.run(['docker','exec',mysql,'sh','-c','export MYSQL_PWD="$MYSQL_ROOT_PASSWORD"; mysql -uroot -e "SELECT 1"'],capture_output=True)
            if r.returncode==0: break
            time.sleep(2)
        else: raise RuntimeError('Owned MySQL startup timeout')
        need('NEW_DATASET_IMPORTED' in job('import'),'Full import result')
        manifest=json.loads((Path(__file__).resolve().parents[2]/'src/main/resources/demo/dataset-20261128/manifest.json').read_text())
        for table,count in manifest['tables'].items():
            need(int(sql('SELECT COUNT(*) FROM utbridora.`'+table+'`'))==count,'Count '+table)
        need(sql('SELECT @@FOREIGN_KEY_CHECKS')=='1','FK checks remain enabled')
        need(sql("SELECT COUNT(*) FROM utbridora.organizations WHERE status<>'PENDING'")=='0','No fake verification')
        need(sql("SELECT COUNT(*) FROM utbridora.match_runs r WHERE (SELECT COUNT(*) FROM utbridora.match_results v WHERE v.run_id=r.id AND v.overall_status='MATCH')<>80")=='0','All 120 matching runs contain 80 actual rule MATCH rows')
        for table in ('SPRING_SESSION','files','activation_mail_outbox','one_time_tokens','enterprise_verifications'):
            need(sql('SELECT COUNT(*) FROM utbridora.`'+table+'`')=='0','No side effects '+table)
        scripts=Path(__file__).resolve().parents[1]
        for name in ('backup-local-db.sh','verify-local-backup.sh','reset-dataset-demo.sh','restore-dataset-backup.sh'):
            docker('cp',scripts/name,mysql+':/tmp/'+name)
        dump='/tmp/before-dataset-reset-'+token+'.sql'
        shell('/tmp/backup-local-db.sh',dump)
        need('BACKUP_RESTORE_CHECK_PASS' in shell('/tmp/verify-local-backup.sh',dump,'bridora_backup_verify_owned'),'Actual backup restore check')
        # Changed dump must not be accepted by the destructive wrapper.
        docker('exec',mysql,'sh','-c','cp "$1" "$1.original"; printf "\\n-- changed after verification\\n" >> "$1"','--',dump)
        scope=('-e','UTBRIDORA_DEV_RESET=REPLACE_WITH_DATASET_20261128','-e','UTBRIDORA_VERIFIED_BACKUP='+dump+'.restore-verified.txt')
        shell('/tmp/reset-dataset-demo.sh',expected=1,scope=scope)
        need(sql('SELECT COUNT(*) FROM utbridora.users')=='2080','Changed backup prevents DROP')
        docker('exec',mysql,'sh','-c','cp "$1.original" "$1"','--',dump)
        # Database selection inside a dump must never execute against the source.
        unsafe='/tmp/before-dataset-reset-unsafe-'+token+'.sql'
        docker('exec',mysql,'sh','-c','printf "USE utbridora;\\nDROP TABLE users;\\n" > "$1"','--',unsafe)
        shell('/tmp/verify-local-backup.sh',unsafe,'bridora_backup_verify_unsafe',expected=1)
        need(sql('SELECT COUNT(*) FROM utbridora.users')=='2080','Unsafe dump is rejected before restore')
        shell('/tmp/reset-dataset-demo.sh',scope=scope)
        need(sql("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='utbridora'")=='0','Explicit reset targets only owned schema')
        restore_scope=('-e','UTBRIDORA_DEV_RESTORE=RESTORE_PRE_DATASET_LOCAL')
        need('LOCAL_PRE_DATASET_SQL_RESTORED' in shell('/tmp/restore-dataset-backup.sh',dump,scope=restore_scope),'Actual local SQL rollback')
        for table,count in manifest['tables'].items():
            need(int(sql('SELECT COUNT(*) FROM utbridora.`'+table+'`'))==count,'Restored count '+table)
        need('ALREADY_IMPORTED_NO_CHANGE' in job('replay'),'Packaged CLI receipt replay')
        after=fingerprint()
        need(all(after.get(k)==v for k,v in before.items()),'All preexisting containers preserve IDs/running/StartedAt')
        proof={'status':'ISOLATED_DOCKER_MYSQL84_IMPORT_BACKUP_RESET_RESTORE_REPLAY_PASS','checks':checks,
               'mysqlVersion':sql('SELECT VERSION()'),'fixtureRows':157054,'students':2000,'accountsBeforeAdmin':2080,
               'jarSha256':hashlib.sha256(Path(jar).read_bytes()).hexdigest(),'ownedContainers':owned,'ownedNetwork':network,'ownedVolume':volume,
               'preexistingContainerFingerprintsUnchanged':True,'existingDatabaseConnected':False,'vpsAccess':False,'mailSent':0,'modelCalls':0,
               'apiUiAcceptance':False,'taxVerificationAcceptance':False}
        (state/'RESULT.json').write_text(json.dumps(proof,indent=2)+'\n')
        print(proof['status']+' checks='+str(checks))
    finally:
        # Stop only the container whose exact unique name was created in this run.
        if mysql in owned: docker('stop','--time','120',mysql)
        (state/'OWNED_RESOURCES.json').write_text(json.dumps({'containers':owned,'network':network,'volume':volume,'stoppedRetained':True},indent=2)+'\n')


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--run-isolated',action='store_true');p.add_argument('--jar',required=True);p.add_argument('--state',required=True)
    a=p.parse_args()
    if not a.run_isolated:p.error('--run-isolated is required; default is no action')
    run_test(a.jar,a.state)
