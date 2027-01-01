"""Explicit owner-authorized G7 DEV registry provisioning. No production security changes."""
from __future__ import annotations
import argparse,datetime as dt,getpass,hashlib,json,os,subprocess,time
from pathlib import Path
from g7 import current,write_json,now,no_links

PREFIX='dataflow.service-security.clients[0].'
EXPIRY=PREFIX+'credentials[0].expires-at'
DUY_APPROVED_END='2027-01-02T17:00:00Z' # exclusive: last VN second23:59:59 is covered

def instant(value):
    parsed=dt.datetime.fromisoformat(value.replace('Z','+00:00'))
    if parsed.tzinfo is None: raise ValueError('Timezone required')
    return parsed.astimezone(dt.timezone.utc)

def props(path):
    no_links(path)
    return dict(line.split('=',1) for line in path.read_text(encoding='utf-8').splitlines() if '=' in line and not line.startswith('#'))

def plan_change(current_expiry,target,version,expected,lease_end,anchor_end,clock=None):
    clock=clock or dt.datetime.now(dt.timezone.utc)
    end=instant(target);old=instant(current_expiry)
    if expected!=version: raise ValueError('STALE_VERSION: inspect status and dry-run again')
    if end<=clock: raise ValueError('Approved target is past; explicit future authorization required')
    if end>min(instant(lease_end),instant(anchor_end)): raise ValueError('Target exceeds independent lease/anchor authority')
    if old>end: return 'LONGER_CURRENT_EXPIRY_PRESERVED'
    if old==end: return 'NO_OP'
    return 'EXTEND_GATEWAY_ONLY'

def status():
    intent,run=current(); folder=run/'FINAL-R1';folder.mkdir(exist_ok=True)
    config=run/'private/dataflow-app/application.properties';p=props(config)
    assert p[PREFIX+'client-id']=='g7-native-gateway' and p[PREFIX+'kind']=='GATEWAY'
    assert p[PREFIX+'enabled']=='true' and p[PREFIX+'credentials[0].enabled']=='true'
    operations=sorted(v for k,v in p.items() if k.startswith(PREFIX+'operations['))
    assert operations==sorted(['WORK_PREVIEW','CONFIRMATION','CONFIRMED_SNAPSHOT','REPORT_OBSERVATION'])
    operators=props(run/'private/dataflow-app/operators.properties')
    leases=[v for k,v in operators.items() if k.endswith('.expiresAt')]
    anchor_ends=[v for k,v in p.items() if k.startswith('dataflow.g4-authority.anchors[') and k.endswith('.expires-at')]
    assert leases and anchor_ends
    statefile=run/'gateway-provisioning-state.json'
    state=json.loads(statefile.read_text(encoding='utf-8')) if statefile.exists() else {'version':1,'ownerId':intent['ownerId'],'runId':intent['runId']}
    assert state['ownerId']==intent['ownerId'] and state['runId']==intent['runId']
    value={'at':now(),'version':state['version'],'ownerId':intent['ownerId'],'runId':intent['runId'],
       'actor':'LOCAL_DEV_OWNER','actorOsUser':getpass.getuser(),'clientId':p[PREFIX+'client-id'],
       'credentialId':p[PREFIX+'credentials[0].credential-id'],'gatewayExpiresAt':p[EXPIRY],
       'gatewayExpiresAtVN':instant(p[EXPIRY]).astimezone(dt.timezone(dt.timedelta(hours=7))).isoformat(),
       'leaseExpiresAt':min(leases,key=instant),'anchorExpiresAt':min(anchor_ends,key=instant),
       'operations':operations,'builderExpiresAt':p['dataflow.service-security.clients[1].credentials[0].expires-at'],
       'configSha256':hashlib.sha256(config.read_bytes()).hexdigest(),'registrySource':'OWNED_PROTECTED_LOCAL_DEV_CONFIGURATION',
       'pendingCatalog':bool(state.get('catalogApplyRequired')),'pendingCatalogTransaction':state.get('catalogRole'),
       'expirySemantics':'EXCLUSIVE; reject at expiresAt; no host/service clock changes'}
    if statefile.exists() and state.get('configSha256')!=value['configSha256']: raise ValueError('Registry drift: preserve and review')
    return intent,run,config,value

def renew(target,expected,apply=False):
    intent,run,config,value=status()
    if value.get('pendingCatalog'):raise ValueError('Complete explicit pending catalog transaction before another renewal')
    if intent['runId']=='g7-duy-20270101T023718Z-5a621796' and instant(target)!=instant(DUY_APPROVED_END):
        raise ValueError('FINAL-R1 approval on this existing Duy run ends exactly2027-01-02T17:00:00Z')
    action=plan_change(value['gatewayExpiresAt'],target,value['version'],expected,value['leaseExpiresAt'],value['anchorExpiresAt'])
    value.update(action=action,targetExpiresAt=target,apply=apply,scopeChanged=False,keyChanged=False,otherExpiriesChanged=False)
    audit=run/'FINAL-R1'/('gateway-renew-'+dt.datetime.now(dt.timezone.utc).strftime('%Y%m%dT%H%M%S%fZ')+'.json')
    write_json(audit,value)
    if not apply or action!='EXTEND_GATEWAY_ONLY': return value
    # Authorized local trusted configuration owner; private ACL protects this provisioning boundary.
    # Registry version/CAS plus exclusive lock; no incoming web principal can access this command.
    lock=run/'private/gateway-provisioning.lock'
    with lock.open('x',encoding='ascii') as f:f.write(str(os.getpid()))
    try:
        fresh=status()[3]
        if fresh['version']!=expected or fresh['configSha256']!=value['configSha256']: raise ValueError('STALE_VERSION')
        original=config.read_bytes();backup=run/'private'/('gateway-registry-v'+str(expected)+'.properties')
        if backup.exists(): raise ValueError('Prior apply retained; inspect transaction before retry')
        backup.write_bytes(original)
        content=original.decode('utf-8');old=EXPIRY+'='+value['gatewayExpiresAt']
        if content.count(old)!=1: raise ValueError('Ambiguous credential binding')
        changed=content.replace(old,EXPIRY+'='+target,1)
        pending=config.with_suffix('.pending');pending.write_text(changed,encoding='utf-8');pending.replace(config)
        # Record commit before reload, so a crash never retries apply blindly.
        version=expected+1
        state={'version':version,'ownerId':intent['ownerId'],'runId':intent['runId'],
               'configSha256':hashlib.sha256(config.read_bytes()).hexdigest(),'expiresAt':target,'committedAt':now(),'reloadRequired':True}
        write_json(run/'gateway-provisioning-state.json',state)
        pins=json.loads((run/'database-bindings.json').read_text(encoding='utf-8'))
        ids=subprocess.check_output(['docker','ps','-a','-q','--filter','label=com.docker.compose.project='+intent['project'],
            '--filter','label=com.docker.compose.service=dataflow'],text=True).strip().splitlines()
        if len(ids)!=1: raise ValueError('Exactly one owned DF runtime required for apply reload')
        meta=json.loads(subprocess.check_output(['docker','inspect',ids[0]],text=True))[0]
        assert meta['Config']['Labels'].get('dev.g7.owner')==intent['ownerId'] and meta['Config']['Labels'].get('dev.g7.run')==intent['runId']
        subprocess.run(['docker','restart','--time','30',ids[0]],check=True,stdout=subprocess.DEVNULL)
        for attempt in range(90):
            meta=json.loads(subprocess.check_output(['docker','inspect',ids[0]],text=True))[0]
            if meta['State'].get('Health',{}).get('Status')=='healthy':break
            if not meta['State']['Running']:raise ValueError('DF reload failed; transaction retained')
            time.sleep(1)
        else:raise ValueError('DF reload health deadline')
        state['reloadRequired']=False;state['reloadedAt']=now();write_json(run/'gateway-provisioning-state.json',state)
        configured=json.loads((run/'configured.json').read_text(encoding='utf-8'))
        configured['gatewayCredentialExpiresAt']=target;configured['gatewayRegistryVersion']=version
        write_json(run/'configured.json',configured)
        value.update(result='APPLIED_RELOADED_VERIFY_BUSINESS_LOGIN_REQUIRED',newVersion=version,finishedAt=now())
        write_json(audit,value)
        return value
    finally:lock.unlink()

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('command',choices=['status','renew']);parser.add_argument('--until');parser.add_argument('--expected-version',type=int);parser.add_argument('--apply',action='store_true')
    args=parser.parse_args()
    try:
        if args.command=='status':result=status()[3]
        else:
            if args.until is None or args.expected_version is None:parser.error('renew needs --until and --expected-version; default is dry-run')
            result=renew(args.until,args.expected_version,args.apply)
        print(json.dumps(result,ensure_ascii=False))
    except Exception as error:
        print('G7 authority: '+str(error) if isinstance(error,ValueError) else 'G7 authority failed; inspect protected checkpoint (details withheld)',file=__import__('sys').stderr)
        raise SystemExit(1)
