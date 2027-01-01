"""Explicit one-ROOT G4 catalog re-provision after signed lease generation changes."""
import argparse,json,re,shutil,subprocess,uuid
from pathlib import Path
from g7 import write_json,no_links,now
from environment import compose_args,properties

def prepare_catalog_role(intent,run,selected):
    folder=run/'private'/('catalog-renewal-'+str(uuid.uuid4()))
    shutil.copytree(run/'private/dataflow-provisioner',folder)
    for name in ['application.properties','operators.properties']:shutil.copyfile(run/'private/dataflow-app'/name,folder/name)
    p=dict(line.split('=',1) for line in (folder/'database.properties').read_text(encoding='utf-8').splitlines() if '=' in line)
    app=json.loads((run/'private/database-accounts.json').read_text(encoding='utf-8'))['dataflow']['app']
    p.update({'app.user':app['user'],'app.password':app['password']});properties(folder/'database.properties',p)
    secret=json.loads((run/'private/credentials.json').read_text(encoding='utf-8'))['operatorPassword']
    (folder/'operator-password').write_text(secret,encoding='ascii')
    write_json(folder/'renewal.json',{'ownerId':intent['ownerId'],'runId':intent['runId'],'operatorId':selected['operator'],
        'scope':{k:selected[k] for k in ['root','subject','caseId','term','school','enterprise','week']}})
    return folder

def catalog_command(intent,run,folder,mode,expected=None):
    if mode=='apply':
        p=folder/'renewal.json';plan=json.loads(p.read_text(encoding='utf-8'));plan['expectedRootVersion']=expected;write_json(p,plan)
        shutil.copyfile(run/'private/dataflow-app/operators.properties',folder/'operators.properties')
    override=folder/'compose.json';write_json(override,{'services':{'dataflow':{'volumes':[{'type':'bind','source':str(folder),'target':'/run/g7/dataflow','read_only':True}]}}})
    source=Path(__file__).parent/'probes/G7LeaseCatalog.java'
    command=compose_args(intent,run)+['-f',override,'run','--rm','--no-deps','--entrypoint','java','--volume',str(source)+':/g7-source/G7LeaseCatalog.java:ro',
        'dataflow','-Xmx256m','-cp','/app/dev:/app/classes:/app/lib/*','/g7-source/G7LeaseCatalog.java',mode]
    result=subprocess.run([str(x) for x in command],stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True,encoding='utf-8')
    (folder/(mode+'.log')).write_text(result.stdout,encoding='utf-8')
    rows=[line.split('=',1)[1] for line in result.stdout.splitlines() if line.startswith('G7_CATALOG_RESULT=')]
    if result.returncode or len(rows)!=1:raise ValueError('Catalog renewal '+mode+' failed; retain private transaction, no blind retry')
    return json.loads(rows[0])

def resume(transaction,expected,apply=False):
    from authority import status
    intent,run,_,info=status()
    if expected!=info['version']:raise ValueError('STALE_VERSION')
    if not info['pendingCatalog']:return {'action':'NO_PENDING_CATALOG','version':expected}
    if not re.fullmatch(r'catalog-renewal-[0-9a-f-]{36}',transaction):raise ValueError('Use the retained transaction folder name only')
    folder=run/'private'/transaction;no_links(folder)
    plan=json.loads((folder/'renewal.json').read_text(encoding='utf-8'));statefile=run/'gateway-provisioning-state.json';state=json.loads(statefile.read_text(encoding='utf-8'))
    if plan['ownerId']!=intent['ownerId'] or plan['runId']!=intent['runId'] or state.get('kind')!='lease':raise ValueError('Pending owner/kind mismatch')
    if state.get('catalogRole',transaction)!=transaction or state.get('root',plan['scope']['root'])!=plan['scope']['root']:raise ValueError('Pending ROOT/transaction mismatch')
    observed=catalog_command(intent,run,folder,'inspect')
    result={'at':now(),'action':'RESUME_PENDING_CATALOG','version':expected,'root':plan['scope']['root'],'expectedRootVersion':plan['expectedRootVersion'],'currentRootVersion':observed['rootVersion'],'apply':apply,'expiryChanged':False,'keyChanged':False}
    if not apply:return result
    lock=run/'private/gateway-provisioning.lock'
    with lock.open('x',encoding='ascii') as stream:stream.write('explicit-catalog-reconciliation')
    try:
        if status()[3]['version']!=expected:raise ValueError('STALE_VERSION')
        result['catalog']=catalog_command(intent,run,folder,'apply',plan['expectedRootVersion'])
        state.update(catalogApplyRequired=False,reloadRequired=True,catalogRole=transaction,root=plan['scope']['root']);write_json(statefile,state)
        pins=json.loads((run/'resources.json').read_text(encoding='utf-8'))['after'];pin=next(p for p in pins if p['service']=='dataflow')
        from lifecycle import inspect_owned,healthy
        inspect_owned(pin['id'],intent);subprocess.run(['docker','restart','--time','30',pin['id']],check=True,stdout=subprocess.DEVNULL);healthy(pin['id'],intent)
        state.update(reloadRequired=False,catalogReconciledAt=now());write_json(statefile,state)
        result['result']='RECONCILED_RELOADED_VERIFY_BUSINESS_REQUIRED';write_json(run/('FINAL-R1/catalog-recovery-'+str(uuid.uuid4())+'.json'),result)
        return result
    finally:lock.unlink()

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('command',choices=['resume']);parser.add_argument('--transaction',required=True);parser.add_argument('--expected-version',type=int,required=True);parser.add_argument('--apply',action='store_true');args=parser.parse_args()
    try:print(json.dumps(resume(args.transaction,args.expected_version,args.apply)))
    except Exception as error:
        print('G7 catalog: '+str(error) if isinstance(error,ValueError) else 'G7 catalog recovery failed; protected transaction retained',file=__import__('sys').stderr);raise SystemExit(1)
