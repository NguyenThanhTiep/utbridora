"""Portable G7 entrypoint, sharing the original guarded setup/fixtures and five-service Compose."""
from __future__ import annotations
import argparse,datetime as dt,hashlib,json,os,shutil,socket,subprocess,sys,time
from pathlib import Path
from g7 import ROOT,ACTIVE,current,initialize,write_json,now,memory,no_links
from environment import DEV,JAVA_IMAGE,prepare,stage,bind_databases,compose_args,properties

def run_checked(args,log=None,cwd=ROOT):
    if log:
        with Path(log).open('w',encoding='utf-8') as output: result=subprocess.run([str(a) for a in args],cwd=cwd,stdout=output,stderr=subprocess.STDOUT)
    else: result=subprocess.run([str(a) for a in args],cwd=cwd)
    if result.returncode:raise RuntimeError('Step failed ('+Path(str(args[0])).name+'); inspect local filtered log/checkpoint')

def output(args):return subprocess.check_output([str(a) for a in args],text=True,encoding='utf-8').strip()

def doctor():
    no_links(ROOT)
    if sys.version_info<(3,11):raise RuntimeError('Python3.11+ required; see local-tools.ps1')
    for name in ['git','docker']:
        if not shutil.which(name):raise RuntimeError(name+' required on PATH')
    context=output(['docker','context','show'])
    metadata=json.loads(output(['docker','context','inspect',context]))[0]
    endpoint=metadata['Endpoints']['docker']['Host']
    if not (endpoint.startswith('npipe://') or endpoint.startswith('unix://')):raise RuntimeError('Local Docker context required; remote endpoints rejected')
    info=json.loads(output(['docker','info','--format','{{json .}}']))
    if info['OSType']!='linux' or info['Architecture'] not in ['x86_64','amd64']:raise RuntimeError('This verified package requires Linux amd64 Docker engine')
    compose=output(['docker','compose','version','--short'])
    value={'at':now(),'repository':str(ROOT),'python':sys.version.split()[0],'dockerContext':context,'dockerOs':info['OSType'],
           'architecture':info['Architecture'],'compose':compose,'diskFreeBytes':shutil.disk_usage(ROOT).free,'memory':memory(),
           'hostJavaRequired':False,'hostNodeRequiredForBrowser':True,'hostOpenSsl':'Git for Windows or OpenSSL on PATH',
           'secretsPrinted':False}
    print(json.dumps(value,ensure_ascii=False));return value

def inspect_owned(container,intent):
    m=json.loads(output(['docker','inspect',container]))[0];labels=m['Config']['Labels']
    if labels.get('dev.g7.owner')!=intent['ownerId'] or labels.get('dev.g7.run')!=intent['runId'] or labels.get('com.docker.compose.project')!=intent['project']:
        raise RuntimeError('Foreign/unmarked Docker resource rejected')
    return m

def ids(intent,run,service):
    values=output(['docker','ps','-a','-q','--filter','label=com.docker.compose.project='+intent['project'],
        '--filter','label=com.docker.compose.service='+service,'--filter','label=com.docker.compose.oneoff=False']).splitlines()
    if len(values)!=1:raise RuntimeError('Expected one existing owned '+service+'; no recreate during resume')
    inspect_owned(values[0],intent);return values[0]

def healthy(container,intent,seconds=180):
    end=time.monotonic()+seconds
    while True:
        m=inspect_owned(container,intent)
        if not m['State']['Running'] or m['State'].get('OOMKilled'):raise RuntimeError('Owned service stopped/OOM; preserve failed attempt')
        if m['State'].get('Health',{}).get('Status')=='healthy':return m
        if time.monotonic()>end:raise RuntimeError('Bounded service readiness deadline; not automatically a RAM error')
        time.sleep(2)

def snapshot(intent,run):
    after=[]
    for service in ['frontend','native','dataflow','native-db','dataflow-db']:
        m=inspect_owned(ids(intent,run,service),intent)
        after.append({'id':m['Id'],'service':service,'image':m['Image'],
            'mounts':[{k:x.get(k) for k in ['Type','Name','Source','Destination','RW']} for x in m['Mounts']],
            'memoryCap':m['HostConfig']['Memory'],'state':{'Running':m['State']['Running']},'health':m['State'].get('Health',{}).get('Status')})
    write_json(run/'resources.json',{'at':now(),'ownerId':intent['ownerId'],'runId':intent['runId'],'after':after})
    return after

def migrate(side,intent,run):
    stamp=dt.datetime.now(dt.timezone.utc).strftime('%Y%m%dT%H%M%S%fZ')
    run_checked(compose_args(intent,run)+['-f',run/('mode-'+side+'-migrator.json'),'run','--rm','--no-deps',side,'migrate'],run/(side+'-migration-'+stamp+'.log'))

def check_expiry():
    from authority import status
    value=status()[3]
    if dt.datetime.now(dt.timezone.utc)>=dt.datetime.fromisoformat(value['gatewayExpiresAt'].replace('Z','+00:00')):
        raise RuntimeError('Gateway expired; explicit renew --until --expected-version --apply required, never automatic')
    return value

def choose_port():
    for port in range(19460,19501):
        with socket.socket() as probe:
            try:probe.bind(('127.0.0.1',port));return port
            except OSError:pass
    raise RuntimeError('No free G7 loopback port19460–19500; no foreign process was stopped')

def setup(images=None,cold=False,test_fixtures=False):
    doctor()
    if ACTIVE.exists():
        intent,run=current()
        if (run/'setup-complete.json').exists() or (run/'configured.json').exists():
            print('Existing initialized run retained: use start/status; no fresh seed');return
        raise RuntimeError('Incomplete existing setup retained; inspect checkpoint before resuming exact step')
    initialize();intent,run=current();intent['frontendPort']=choose_port();intent['devProfile']='g7-local-v1-credential24h-lease48h-anchor7d';intent['testFixtures']=test_fixtures
    write_json(run/'intent.json',intent)
    # FRESH must never adopt a same-named unmarked volume/network/container.
    names=[intent['project']+'_'+suffix for suffix in ['native-db','dataflow-db','exchange','native-state','attachments','df-state','df-archive','raw']]
    for name in names:
        if subprocess.run(['docker','volume','inspect',name],capture_output=True).returncode==0:
            raise RuntimeError('FRESH volume-name collision; existing resource preserved')
    for suffix in ['edge-browser','gateway-hop','native-data','df-data']:
        if subprocess.run(['docker','network','inspect',intent['project']+'_'+suffix],capture_output=True).returncode==0:
            raise RuntimeError('FRESH network-name collision; existing resource preserved')
    for service in ['native-db','dataflow-db','native','dataflow','frontend']:
        if subprocess.run(['docker','container','inspect',intent['project']+'-'+service+'-1'],capture_output=True).returncode==0:
            raise RuntimeError('FRESH container-name collision; existing resource preserved')
    properties(run/'compose.env',{'G7_PROJECT':intent['project'],'G7_OWNER_ID':intent['ownerId'],'G7_RUN_ID':intent['runId'],
        'G7_NATIVE_DB_VOLUME':intent['project']+'_native-db','G7_PRIVATE':(run/'private').as_posix(),
        'G7_CONTEXT':(run/'contexts').as_posix(),'G7_SOURCE':ROOT.as_posix(),'G7_FRONTEND_PORT':str(intent['frontendPort'])})
    stage();intent,run=current()
    if images:
        manifest=json.loads(Path(images).read_text(encoding='utf-8'))
        from source_identity import source_digest
        if manifest.get('sourceDigest')!=source_digest():raise RuntimeError('Image bundle/application and DEV source digest mismatch')
        for side in ['native','dataflow','frontend']:
            image=manifest['images'][side]
            actual=json.loads(output(['docker','image','inspect',image]))[0]['Id']
            if actual!=image:raise RuntimeError('Loaded image identity mismatch')
            run_checked(['docker','tag',image,intent['project']+'-'+side+':dev'])
        mysql=manifest['images']['native-db']
        if mysql!=manifest['images']['dataflow-db']:raise RuntimeError('Unexpected two MySQL image identities')
        run_checked(['docker','tag',mysql,intent['project']+'-mysql:bundle'])
        with (run/'compose.env').open('a',encoding='utf-8') as stream:stream.write('G7_MYSQL_IMAGE='+intent['project']+'-mysql:bundle\n')
    else:
        for side in ['native','dataflow','frontend']:
            print('Building '+side+' sequentially (see run log)',flush=True)
            flags=['--no-cache','--build-arg','G7_BUILD_CACHE_NAMESPACE='+intent['runId']] if cold else []
            run_checked(compose_args(intent,run)+['build',*flags,side],run/('build-'+side+'.log'))
    os.environ['G7_MATERIAL_IMAGE']=intent['project']+'-native:dev'
    prepare()
    from network_plan import plan_networks
    plan_networks(intent,run)
    for side in ['native','dataflow']:
        run_checked(compose_args(intent,run)+['up','-d','--no-deps',side+'-db'],run/(side+'-db-create.log'))
        healthy(ids(intent,run,side+'-db'),intent)
    bind_databases();intent,run=current()
    for side in ['native','dataflow']:migrate(side,intent,run)
    # The only whole-private mount is a bounded one-shot material tool, never a web process.
    run_checked(compose_args(intent,run)+['run','--rm','--no-deps','--user','0','--entrypoint','java',
       '--volume',(run/'private').as_posix()+':/material','native','-Xmx256m','-cp','/app/dev:/app/classes:/app/lib/*','dev.g7.G7MaterialTool','/material'],run/'material-tool.log')
    from configure import configure
    configure()
    if test_fixtures:
        scope=next(s for s in json.loads((run/'fixture-intent.json').read_text(encoding='utf-8'))['scopes'] if s['label']=='PENDING_REHEARSAL')
        faults=run/'private/native-faults';faults.mkdir(exist_ok=False)
        for name,value in [('.g7-owner',intent['ownerId']),('.g7-run',intent['runId']),('allowed-case',scope['caseId'])]:
            (faults/name).write_text(value,encoding='ascii')
        write_json(run/'mode-test-faults.json',{'services':{'native':{'environment':{'G7_FAULT_TESTS_ENABLED':'true'},'volumes':[
            {'type':'bind','source':str(faults),'target':'/g7/faults','read_only':False}]}}})
    from bootstrap import grants,operation
    grants()
    for side in ['native','dataflow']:operation(side,'storage')
    for side in ['native','dataflow']:operation(side,'seed')
    for side in ['native','dataflow','frontend']:
        run_checked(compose_args(intent,run)+['up','-d','--no-deps',side],run/(side+'-create.log'))
        healthy(ids(intent,run,side),intent)
    resources=snapshot(intent,run)
    write_json(run/'setup-complete.json',{'at':now(),'sourceCommit':intent['commit'],'sourceTree':intent['tree'],
       'ownerId':intent['ownerId'],'input':'LOCAL_FIXTURE_BUILDER_NOT_NIFI','services':resources,'noBusinessOutputsSeeded':True})
    print('Setup complete. URL https://localhost:'+str(intent['frontendPort']),flush=True)

def start():
    doctor();intent,run=current();check_expiry()
    path=run/('resources.json' if (run/'resources.json').exists() else 'pause-runtime.json')
    pins=json.loads(path.read_text(encoding='utf-8'))['after']
    by={p['service']:p for p in pins}
    for service in ['native-db','dataflow-db','native','dataflow','frontend']:
        pin=by[service];m=inspect_owned(pin['id'],intent)
        mounts=[{k:x.get(k) for k in ['Type','Name','Source','Destination','RW']} for x in m['Mounts']]
        if m['Image']!=pin['image'] or mounts!=pin['mounts'] or m['HostConfig']['Memory']!=pin['memoryCap']:raise RuntimeError('Pinned runtime image/mount/cap drift')
        if not m['State']['Running']:run_checked(['docker','start',pin['id']],run/(service+'-start.log'))
        healthy(pin['id'],intent)
        if service.endswith('-db'):
            from bootstrap import owned_db
            side=service.removesuffix('-db');owned_db(side);migrate(side,intent,run)
    snapshot(intent,run);print('Ready https://localhost:'+str(intent['frontendPort']),flush=True)

def browser(mode):
    # Host tools are local to this checkout. No global npm/Python installs or policy changes.
    if not shutil.which('node'):raise RuntimeError('Node24+ required for isolated browser; see local-tools.ps1')
    version=int(output(['node','--version']).lstrip('v').split('.')[0])
    if version<24:raise RuntimeError('Node24+ required; use local-tools.ps1')
    front=ROOT/'web-demo'
    if not (front/'node_modules/playwright/package.json').is_file():
        print('Installing browser dependencies into this checkout; see browser-npm-ci.log',flush=True)
        npm='npm.cmd' if os.name=='nt' else 'npm'
        run_checked([npm,'ci','--ignore-scripts','--no-audit','--no-fund','--cache',current()[1]/'npm-cache'],current()[1]/'browser-npm-ci.log',front)
    cache=current()[1]/'browser-cache'
    os.environ['PLAYWRIGHT_BROWSERS_PATH']=str(cache)
    family=os.environ.get('G7_BROWSER','chromium')
    if family not in ['chromium','firefox']:raise RuntimeError('Unsupported owned browser')
    os.environ['G7_PYTHON']=sys.executable
    if not any(cache.glob(family+'-*')):
        print('Downloading '+family+' into this run only; see browser-install.log',flush=True)
        run_checked(['node',front/'node_modules/playwright/cli.js','install',family],current()[1]/('browser-install-'+family+'.log'))
    run_checked(['node',DEV/'browser.mjs',mode])

def main():
    parser=argparse.ArgumentParser();parser.add_argument('command',choices=['doctor','setup','start','status','demo','renew','stop','rehearse'])
    parser.add_argument('--images');parser.add_argument('--until');parser.add_argument('--expected-version',type=int);parser.add_argument('--apply',action='store_true');parser.add_argument('--no-browser',action='store_true');parser.add_argument('--cold-build',action='store_true');parser.add_argument('--test-fixtures',action='store_true');parser.add_argument('--kind',choices=['gateway','lease','anchor'],default='gateway');parser.add_argument('--root');parser.add_argument('--purpose')
    args=parser.parse_args()
    if args.command=='doctor':doctor()
    elif args.command=='setup':setup(args.images,args.cold_build,args.test_fixtures)
    elif args.command=='start':start()
    elif args.command=='status':
        intent,run=current();print(json.dumps({'services':snapshot(intent,run),'authority':check_expiry()},ensure_ascii=False))
    elif args.command=='renew':
        from authority import renew
        if not args.until or args.expected_version is None:parser.error('renew needs --until and --expected-version; default dry-run')
        if args.kind=='gateway':result=renew(args.until,args.expected_version,args.apply)
        else:
            from authority_documents import renew_document
            result=renew_document(args.kind,args.until,args.expected_version,args.apply,args.root,args.purpose)
        print(json.dumps(result,ensure_ascii=False))
    elif args.command=='stop':__import__('runpy').run_path(str(DEV/'stop.py'),run_name='__main__')
    elif args.command=='demo':
        if not ACTIVE.exists():setup(args.images,args.cold_build,args.test_fixtures)
        start()
        if not args.no_browser:browser('demo')
    elif args.command=='rehearse':start();browser('rehearse')

if __name__=='__main__':
    try:main()
    except Exception as error:
        # Never dump subprocess args/config, Playwright headers or private payloads.
        print('G7: '+str(error) if isinstance(error,(RuntimeError,ValueError)) else 'G7 step failed; inspect owned checkpoint (private details withheld)',file=sys.stderr)
        raise SystemExit(1)
