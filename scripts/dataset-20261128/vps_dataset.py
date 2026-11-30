#!/usr/bin/env python3
"""Isolated dataset preparation and volume cutover. Python stdlib; no SSH or downloads.

Run on the VPS as sudo through utbadmin. Configuration and all results stay private.
No live schema DROP, docker down, volume deletion, mail, model or verification calls.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shlex
import shutil
import subprocess
import time
import uuid

IDENTITY = 'UTBRIDORA_DATASET_20261128_V1'
SOURCE_JAR = '0b3c6efef6408519b28f481dfe32383b8db1ea450bcccbafaa83d0d27b104f7c'


def sha(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for block in iter(lambda: f.read(1024*1024), b''): h.update(block)
    return h.hexdigest()


def save(path, value):
    temporary = Path(str(path)+'.tmp')
    temporary.write_text(json.dumps(value, ensure_ascii=False, indent=2)+'\n')
    temporary.chmod(0o600)
    temporary.replace(path)


class Deployment:
    def __init__(self, config):
        self.config_path = Path(config).resolve(strict=True)
        if os.geteuid() != 0 or self.config_path.stat().st_mode & 0o077:
            raise RuntimeError('Use sudo and a mode 600 private configuration')
        self.cfg = json.loads(self.config_path.read_text())
        for key in ('demoPassword','adminPassword'):
            value=self.cfg[key]
            if len(value)<12 or len(value.encode('utf-8'))>72 or 'REPLACE' in value:
                raise ValueError('Use valid private passwords: at least 12 characters, at most 72 UTF-8 bytes')
        if self.cfg['demoPassword']==self.cfg['adminPassword']: raise ValueError('Use a separate admin password')
        self.args = self.cfg['composeArgs']
        if not isinstance(self.args, list) or not all(isinstance(s, str) for s in self.args):
            raise ValueError('composeArgs must be an explicit argument array')
        # Restrict this runner to configuration flags, never a supplied subcommand.
        for i in range(0, len(self.args), 2):
            if i+1 == len(self.args) or self.args[i] not in ('--project-name','--env-file','-f','--project-directory'):
                raise ValueError('Unsupported Compose configuration argument')
        if '--project-name' not in self.args or '-f' not in self.args or '--env-file' not in self.args:
            raise ValueError('Explicit project, files and environment are required')
        self.work = Path(self.cfg['stateDir'])
        if not self.work.is_absolute() or self.work.exists() and self.work.is_symlink():
            raise ValueError('Use an absolute private state directory without symlinks')
        if any(p.is_symlink() for p in [self.work, *self.work.parents]):
            raise ValueError('State path must not contain symlinks')
        self.state_path = self.work/'STATE.private.json'
        self.state = json.loads(self.state_path.read_text()) if self.state_path.exists() else {}

    def call(self, args, *, incoming=None, output=None):
        # Never print command arguments, environment, SQL, stderr or credentials.
        result = subprocess.run(args, stdin=incoming, stdout=output or subprocess.PIPE, stderr=subprocess.PIPE)
        if result.returncode:
            if self.work.exists():
                error=self.work/'LAST_ERROR.private.txt'
                error.write_bytes(result.stderr);error.chmod(0o600)
            raise RuntimeError('Command failed: '+args[0]+' '+str(result.returncode)+'; private state retained')
        return result.stdout.decode() if output is None else ''

    def docker(self, *args, **kw): return self.call(['docker', *args], **kw)
    def compose(self, *args, override=None):
        return self.docker('compose', *self.args, *(['-f',str(override)] if override else []), *args)
    def inspect(self, name): return json.loads(self.docker('inspect',name))[0]
    def persist(self, phase):
        self.state['phase']=phase
        save(self.state_path,self.state)

    def discover(self):
        containers = {}
        project = self.args[self.args.index('--project-name')+1]
        expected_files=[str(Path(self.args[i+1]).resolve(strict=True)) for i in range(0,len(self.args),2) if self.args[i]=='-f']
        model=json.loads(self.compose('config','--format','json'))
        for service in ('mysql','backend','frontend'):
            container = self.compose('ps','-q',service).strip()
            if not re.fullmatch('[0-9a-f]{64}',container): raise RuntimeError('One running container per service is required')
            item = self.inspect(container)
            if item['Config']['Labels'].get('com.docker.compose.project') != project or not item['State']['Running']:
                raise RuntimeError('Container scope does not match the configured project')
            actual_files=item['Config']['Labels'].get('com.docker.compose.project.config_files','').split(',')
            if [str(Path(f).resolve(strict=True)) for f in actual_files]!=expected_files:
                raise RuntimeError('Compose file list differs from the running deployment')
            config_hash=self.compose('config','--hash',service).strip().split()
            if len(config_hash)!=2 or config_hash[0]!=service or config_hash[1]!=item['Config']['Labels'].get('com.docker.compose.config-hash'):
                raise RuntimeError('Compose configuration differs from the running container')
            effective=dict(v.split('=',1) for v in item['Config']['Env'] if '=' in v)
            if any(effective.get(k)!=str(v) for k,v in model['services'][service].get('environment',{}).items()):
                raise RuntimeError('Rendered environment differs from the running container')
            containers[service]={'id':container,'image':item['Image']}
        for service,target in (('mysql','/var/lib/mysql'),('backend','/data/files')):
            mounts=[m for m in self.inspect(containers[service]['id'])['Mounts'] if m['Destination']==target]
            if len(mounts)!=1 or mounts[0]['Type']!='volume': raise RuntimeError('Expected named runtime volume')
            containers[service]['volume']=mounts[0]['Name']
        if self.inspect(containers['mysql']['id'])['HostConfig'].get('PortBindings'):
            raise RuntimeError('VPS MySQL must have no published ports')
        return containers

    def files(self):
        return {str(Path(self.args[i+1]).resolve(strict=True)):sha(self.args[i+1])
                for i in range(0,len(self.args),2) if self.args[i] in ('-f','--env-file')}

    def guard(self):
        if self.files()!=self.state['configHashes'] or sha(self.config_path)!=self.state['privateConfigHash']:
            raise RuntimeError('Configuration changed since preparation; preserve all volumes and review')
        current=self.discover()
        if current!=self.state['old']: raise RuntimeError('Runtime changed since preparation')

    def sql(self, container, statement=None, *, incoming=None, output=None):
        shell='export MYSQL_PWD="$MYSQL_ROOT_PASSWORD"; exec mysql --protocol=TCP -h127.0.0.1 -uroot --batch --skip-column-names'
        return self.docker('exec','-i',container,'sh','-c',shell,incoming=incoming,output=output) if statement is None else self.docker('exec',container,'sh','-c',shell+' -e "$1"','--',statement)

    def counts(self, container, schema):
        if not re.fullmatch('[a-z0-9_]+',schema): raise ValueError('Invalid schema')
        tables=self.sql(container,"SELECT TABLE_NAME FROM information_schema.tables WHERE TABLE_SCHEMA='"+schema+"' AND TABLE_TYPE='BASE TABLE' ORDER BY TABLE_NAME").splitlines()
        if any(not re.fullmatch('[A-Za-z0-9_]+',t) for t in tables): raise RuntimeError('Unexpected SQL identifier')
        if not tables: return {}
        query=' UNION ALL '.join("SELECT '"+t+"',COUNT(*) FROM `"+schema+'`.`'+t+'`' for t in tables)
        return {line.split('\t')[0]:int(line.split('\t')[1]) for line in self.sql(container,query).splitlines()}

    def wait_mysql(self, container):
        for _ in range(90):
            try:
                if self.sql(container,'SELECT 1').strip()=='1': return
            except RuntimeError: pass
            time.sleep(2)
        raise RuntimeError('New MySQL did not become ready')

    def stop_mysql(self):
        self.docker('stop','--time','120',self.state['candidate'])
        if self.inspect(self.state['candidate'])['State']['ExitCode']!=0:
            raise RuntimeError('Candidate MySQL did not shut down cleanly; preserve its volume')

    def check_dataset(self, container, admin=False):
        counts=self.counts(container,'utbridora')
        manifest=json.loads(Path(self.cfg['manifest']).read_text())
        if manifest['fixtureId']!=IDENTITY: raise RuntimeError('Unexpected manifest')
        for table,expected in manifest['tables'].items():
            if counts.get(table)!=expected+(1 if admin and table in ('users','memberships') else 0):
                raise RuntimeError('New dataset count differs: '+table)
        receipt=self.sql(container,"SELECT COUNT(*) FROM utbridora.portable_demo_receipts WHERE fixture_id='"+IDENTITY+"' AND state='DONE'").strip()
        if receipt!='1' or counts.get('portable_demo_receipts')!=1: raise RuntimeError('New dataset receipt missing')
        if self.sql(container,"SELECT COUNT(*) FROM utbridora.users WHERE id LIKE 'd3142026-%'").strip()!='0':
            raise RuntimeError('Legacy IDs found')
        if not admin and any(counts.get(t,0) for t in ('SPRING_SESSION','files','activation_mail_outbox','enterprise_verifications')):
            raise RuntimeError('Unexpected sessions, files, mail or tax verification')

    def backup(self, label):
        folder=self.work/label;folder.mkdir(mode=0o700)
        old=self.state['old']; db=old['mysql']['id']
        # Stop all app writers first; external IDE or maintenance clients must disconnect.
        self.docker('stop',old['frontend']['id'],old['backend']['id'])
        if self.sql(db,"SELECT COUNT(*) FROM information_schema.processlist WHERE DB='utbridora' AND ID<>CONNECTION_ID()").strip()!='0':
            raise RuntimeError('Other database clients remain connected; source was preserved')
        counts=self.counts(db,'utbridora')
        with (folder/'database.sql').open('xb') as output:
            self.docker('exec',db,'sh','-c',': "${MYSQL_ROOT_PASSWORD:?}"; export MYSQL_PWD="$MYSQL_ROOT_PASSWORD"; exec mysqldump -uroot --single-transaction --no-tablespaces --set-gtid-purged=OFF utbridora',output=output)
        # Do not follow existing private file symlinks; Docker cp preserves them.
        (folder/'files').mkdir(mode=0o700)
        self.docker('cp',old['backend']['id']+':/data/files/.',str(folder/'files'))
        for index,path in enumerate(self.state['configHashes']): shutil.copyfile(path,folder/('configuration-'+str(index)+'.private'))
        save(folder/'COUNTS.private.json',counts)
        save(folder/'BACKUP.private.json',{'sqlSha256':sha(folder/'database.sql'),'sourceFilesVolume':old['backend']['volume'],'consistentWritersStopped':True})
        return folder,counts

    def verify_backup(self, folder, expected):
        dump=folder/'database.sql'
        # Our mysqldump form emits no schema selection or source-qualified statements.
        forbidden=re.compile(rb'^\s*(USE\s|CREATE\s+DATABASE|DROP\s+DATABASE)|`utbridora`\.',re.I)
        with dump.open('rb') as f:
            if any(forbidden.search(line) for line in f): raise RuntimeError('Unsafe database-qualified dump')
        db=self.state['candidate']; scratch='utb_backup_verify'
        if self.sql(db,"SELECT COUNT(*) FROM information_schema.schemata WHERE schema_name='"+scratch+"'").strip()!='0':
            raise RuntimeError('Prior restore check exists; preserve it')
        self.sql(db,'CREATE DATABASE `'+scratch+'` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci')
        shell='export MYSQL_PWD="$MYSQL_ROOT_PASSWORD"; exec mysql -uroot --database='+scratch
        with dump.open('rb') as f: self.docker('exec','-i',db,'sh','-c',shell,incoming=f)
        if self.counts(db,scratch)!=expected: raise RuntimeError('Backup table or row counts differ')
        self.sql(db,'DROP DATABASE `'+scratch+'`')
        save(folder/'RESTORE_CHECK.private.json',{'status':'TABLE_AND_ROW_COUNTS_PASS','sqlSha256':sha(dump),'fullApplicationRecoveryAcceptance':False})

    def resume_old(self):
        old=self.state['old']
        self.docker('start',old['backend']['id'],old['frontend']['id'])

    def environment_file(self, name, values):
        if any('\n' in v or '\r' in v for v in values.values()): raise ValueError('Multiline environment value rejected')
        path=self.work/name
        path.write_text(''.join(k+'='+v+'\n' for k,v in values.items()));path.chmod(0o600)
        return path

    def prepare(self):
        if self.work.exists(): raise RuntimeError('Use a new state directory; existing results are never overwritten')
        if sha(self.cfg['importerJar'])!=self.cfg['importerJarSha256']: raise RuntimeError('Importer JAR hash mismatch')
        available=int(next(s.split()[1] for s in Path('/proc/meminfo').read_text().splitlines() if s.startswith('MemAvailable:')))*1024
        disk_parent=next(p for p in self.work.parents if p.exists())
        if available<6*1024**3 or shutil.disk_usage(disk_parent).free<5*1024**3:
            raise RuntimeError('Need at least 6 GiB available RAM and 5 GiB free disk before preparation')
        old=self.discover()
        self.work.parent.mkdir(mode=0o700,parents=True,exist_ok=True)
        self.work.mkdir(mode=0o700)
        self.state={'old':old,'configHashes':self.files(),'privateConfigHash':sha(self.config_path)}
        token='utb-dataset-20261128-'+uuid.uuid4().hex[:12]
        self.state.update(candidate=token+'-mysql',job=token+'-import',network=token+'-network',mysqlVolume=token+'-db',filesVolume=token+'-files')
        self.persist('PREPARING')
        stopped=False
        try:
            oldjar=self.work/'previous-backend.jar'
            self.docker('cp',old['backend']['id']+':/app/app.jar',str(oldjar))
            if sha(oldjar)!=SOURCE_JAR: raise RuntimeError('This package supports only the reviewed deployed V44 backend JAR')
            env=dict(v.split('=',1) for v in self.inspect(old['mysql']['id'])['Config']['Env'] if '=' in v)
            mysqlenv={k:env[k] for k in ('MYSQL_DATABASE','MYSQL_USER','MYSQL_PASSWORD','MYSQL_ROOT_PASSWORD')}
            if mysqlenv['MYSQL_DATABASE']!='utbridora': raise RuntimeError('Unexpected source database')
            backendenv=dict(v.split('=',1) for v in self.inspect(old['backend']['id'])['Config']['Env'] if '=' in v)
            if backendenv.get('FILE_STORAGE_ROOT')!='/data/files': raise RuntimeError('Unexpected backend private storage path')
            if backendenv.get('DB_USER')!=mysqlenv['MYSQL_USER'] or backendenv.get('DB_PASSWORD')!=mysqlenv['MYSQL_PASSWORD']:
                raise RuntimeError('Backend and MySQL credential mapping requires review')
            jobenv={'DB_URL':'jdbc:mysql://candidate-mysql:3306/utbridora?connectionTimeZone=UTC&forceConnectionTimeZoneToSession=true&rewriteBatchedStatements=true',
                    'DB_USER':mysqlenv['MYSQL_USER'],'DB_PASSWORD':mysqlenv['MYSQL_PASSWORD'],
                    'DEMO_PASSWORD':self.cfg['demoPassword'],'DATASET_EMAIL_MODE':'gmail','DATASET_GMAIL_BASE':self.cfg['gmailBase'],
                    'BOOTSTRAP_ADMIN_EMAIL':self.cfg['adminEmail'],'DATASET_IMPORT_APPROVAL':'EMPTY_SCHEMA_ONLY_20261128'}
            jobenv['SPRING_FLYWAY_LOCATIONS']=backendenv.get('SPRING_FLYWAY_LOCATIONS','classpath:db/migration')
            mysqlfile=self.environment_file('mysql.env.private',mysqlenv)
            jobfile=self.environment_file('import.env.private',jobenv)
            importer=self.work/'importer.jar'
            shutil.copyfile(self.cfg['importerJar'],importer)
            importer.chmod(0o644)  # Public code only; bind-mounted without the private parent directory.
            self.docker('network','create','--internal',self.state['network'])
            for volume in ('mysqlVolume','filesVolume'): self.docker('volume','create',self.state[volume])
            self.docker('run','--pull=never','--name',self.state['candidate'],'-d','--network',self.state['network'],'--network-alias','candidate-mysql',
                        '--memory','2g','--cpus','2','--env-file',str(mysqlfile),'--mount','type=volume,source='+self.state['mysqlVolume']+',target=/var/lib/mysql',
                        old['mysql']['image'],'--character-set-server=utf8mb4','--collation-server=utf8mb4_0900_ai_ci','--default-time-zone=+00:00')
            self.wait_mysql(self.state['candidate'])
            self.docker('run','--pull=never','--name',self.state['job'],'--network',self.state['network'],'--read-only','--user','10001:10001',
                        '--memory','3g','--cpus','2','--cap-drop','ALL','--security-opt','no-new-privileges:true','--tmpfs','/tmp:rw,noexec,nosuid,size=256m',
                        '--no-healthcheck','--env-file',str(jobfile),'--mount','type=bind,source='+str(importer)+',target=/dataset/importer.jar,readonly',
                        '--entrypoint','java',old['backend']['image'],'-Xmx2g','-Dloader.main=vn.utbridora.auth.bootstrap.DatasetImportCli',
                        '-cp','/dataset/importer.jar','org.springframework.boot.loader.launch.PropertiesLauncher')
            self.check_dataset(self.state['candidate'])
            stopped=True
            folder,counts=self.backup('before-prepare')
            self.verify_backup(folder,counts)
            self.resume_old();stopped=False
            images={s:{'image':v['image']} for s,v in old.items()}
            save(self.work/'rollback.compose.private.json',{'services':images})
            images['mysql']['volumes']=['dataset_mysql:/var/lib/mysql']
            images['backend'].update(volumes=['dataset_files:/data/files'],environment={
                'APP_DEMO_LOCAL_ENABLED':'false','APP_DEMO_PORTABLE_ENABLED':'false','APP_DEMO_DATASET_ENABLED':'false',
                'BOOTSTRAP_ADMIN_EMAIL':self.cfg['adminEmail'],'BOOTSTRAP_ADMIN_PASSWORD':self.cfg['adminPassword']})
            override={'services':images,'volumes':{'dataset_mysql':{'external':True,'name':self.state['mysqlVolume']},'dataset_files':{'external':True,'name':self.state['filesVolume']}}}
            save(self.work/'cutover.compose.private.json',override)
            self.validate_override()
            active=self.work/'compose-new-dataset.sh'
            active.write_text('#!/bin/sh\nset -eu\n'+
                'python3 -c '+shlex.quote('import json,sys;from pathlib import Path;sys.exit(0 if json.loads(Path('+repr(str(self.state_path))+').read_text())["phase"]=="APPLIED_NEW_DATASET" else "New dataset is not active")')+'\n'+
                'exec '+shlex.join(['docker','compose',*self.args,'-f',str(self.work/'cutover.compose.private.json')])+' "$@"\n')
            active.chmod(0o700)
            self.persist('READY_NOT_APPLIED')
        except Exception:
            if stopped: self.resume_old()
            if self.state.get('candidate'):
                try: self.docker('stop',self.state['candidate'])
                except RuntimeError: pass
            self.persist('PREPARATION_FAILED_RESOURCES_RETAINED')
            raise

    def validate_override(self):
        model=json.loads(self.compose('config','--format','json',override=self.work/'cutover.compose.private.json'))
        for service,target,logical in (('mysql','/var/lib/mysql','dataset_mysql'),('backend','/data/files','dataset_files')):
            mounts=[v for v in model['services'][service]['volumes'] if v['target']==target]
            if len(mounts)!=1 or mounts[0]['source']!=logical: raise RuntimeError('Compose did not replace the intended mount')
        for service in ('mysql','backend','frontend'):
            if model['services'][service]['image']!=self.state['old'][service]['image']: raise RuntimeError('Application image changed')

    def start_compose(self, override):
        self.compose('stop','frontend','backend',override=override)
        for service in ('mysql','backend','frontend'):
            self.compose('up','-d','--no-deps','--no-build','--pull','never','--force-recreate',service,override=override)
            for _ in range(150):
                identity=self.compose('ps','-q',service).strip()
                item=self.inspect(identity)
                health=item['State'].get('Health',{}).get('Status')
                if item['State']['Running'] and (health=='healthy' or health is None and service=='frontend'): break
                if not item['State']['Running']: raise RuntimeError('Replacement service stopped: '+service)
                time.sleep(2)
            else: raise RuntimeError('Service readiness timeout: '+service)

    def apply(self):
        if self.state.get('phase')!='READY_NOT_APPLIED': raise RuntimeError('Only a fully prepared candidate may be applied')
        self.guard();self.validate_override();self.check_dataset(self.state['candidate'])
        changed=False
        try:
            folder,counts=self.backup('before-apply')
            self.verify_backup(folder,counts)
            self.stop_mysql()
            changed=True;self.persist('CUTOVER_STARTED')
            self.start_compose(self.work/'cutover.compose.private.json')
            mysql=self.compose('ps','-q','mysql').strip()
            self.check_dataset(mysql,admin=True)
            for service,target,key in (('mysql','/var/lib/mysql','mysqlVolume'),('backend','/data/files','filesVolume')):
                item=self.inspect(self.compose('ps','-q',service).strip())
                if [m.get('Name') for m in item['Mounts'] if m['Destination']==target]!=[self.state[key]]:
                    raise RuntimeError('Runtime mount did not switch to the new volume')
            self.persist('APPLIED_NEW_DATASET')
        except Exception:
            if changed:
                try:
                    self.start_compose(self.work/'rollback.compose.private.json')
                    self.persist('CUTOVER_FAILED_ROLLED_BACK')
                except Exception:
                    try: self.compose('stop','frontend','backend')
                    except RuntimeError: pass
                    self.persist('ROLLBACK_REQUIRED_KEEP_ALL_VOLUMES')
                    raise RuntimeError('Cutover and rollback failed; use the retained private rollback override')
            else:
                self.resume_old()
                self.persist('APPLY_PRECHECK_FAILED_OLD_DATA_RETAINED')
            raise

    def rollback(self):
        if self.state.get('phase') not in ('APPLIED_NEW_DATASET','CUTOVER_STARTED','ROLLBACK_REQUIRED_KEEP_ALL_VOLUMES'):
            raise RuntimeError('No applied cutover is available to roll back')
        if self.files()!=self.state['configHashes']: raise RuntimeError('Original configuration changed; review before rollback')
        for service in ('mysql','backend'): self.docker('volume','inspect',self.state['old'][service]['volume'])
        self.start_compose(self.work/'rollback.compose.private.json')
        self.persist('ROLLED_BACK_TO_OLD_DATASET')


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('action',choices=['plan','prepare','apply','rollback'])
    p.add_argument('--config',required=True)
    p.add_argument('--replace-all-data',action='store_true')
    p.add_argument('--restore-old-data',action='store_true')
    a=p.parse_args();os.umask(0o077)
    d=Deployment(a.config)
    if a.action=='plan':
        old=d.discover()
        print(json.dumps({'status':'PLAN_ONLY_NO_MUTATIONS','services':list(old),'newStudents':2000,'mailSent':0,'oldVolumesRetained':True}))
    elif a.action=='prepare': d.prepare();print('READY_NOT_APPLIED; private state: '+str(d.state_path))
    elif a.action=='apply':
        if not a.replace_all_data: p.error('apply requires --replace-all-data')
        d.apply();print('APPLIED_NEW_DATASET; use the cutover override for ALL future Compose commands')
    else:
        if not a.restore_old_data: p.error('rollback requires --restore-old-data')
        d.rollback();print('ROLLED_BACK_TO_OLD_DATASET')


if __name__=='__main__':
    try: main()
    except Exception as error:
        # SQL, container environment and subprocess stderr can contain secrets.
        print('DATASET_OPERATION_STOPPED '+type(error).__name__+': '+str(error))
        raise SystemExit(1)
