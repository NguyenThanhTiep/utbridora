"""Owner-authorized, explicit and journaled DEV lease/anchor renewal; keep independent expiries."""
import base64,datetime as dt,hashlib,json,ssl,subprocess,uuid
from authority import status,instant,PREFIX
from environment import OPENSSL,quiet,properties,compose_args
from g7 import write_json,now

def renewed_payload(payload,target,issued=None):
    return {**payload,'version':payload['version']+1,'issuedAt':instant(issued or now()).isoformat().replace('+00:00','Z'),
        'expiresAt':instant(target).isoformat().replace('+00:00','Z')}

def _renew_document(kind,target,expected,apply=False,root=None,purpose=None):
    intent,run,config,info=status();end=instant(target);clock=dt.datetime.now(dt.timezone.utc)
    if info.get('pendingCatalog'):raise ValueError('Pending catalog transaction: use lease_catalog.py resume --transaction ... --expected-version ...; no new renewal')
    target=end.isoformat().replace('+00:00','Z') # SignedAuthorityDocuments requires canonical UTC Z.
    if expected!=info['version']:raise ValueError('STALE_VERSION')
    if end<=clock:raise ValueError('Target is past; no backdating')
    p=dict(line.split('=',1) for line in config.read_text(encoding='utf-8').splitlines() if '=' in line)
    ca_end=subprocess.check_output([str(OPENSSL),'x509','-in',str(run/'private/ca/ca.pem'),'-noout','-enddate'],text=True).strip().split('=',1)[1]
    if end.timestamp()>ssl.cert_time_to_seconds(ca_end):raise ValueError('Target exceeds live local CA authorization period')
    result={'at':now(),'kind':kind,'ownerId':intent['ownerId'],'runId':intent['runId'],'actor':'LOCAL_DEV_OWNER',
        'expectedVersion':expected,'target':target,'root':root,'purpose':purpose,'apply':apply,'scopeChanged':False,'keyChanged':False}
    folder=run/'FINAL-R1'/('renew-'+kind+'-'+dt.datetime.now(dt.timezone.utc).strftime('%Y%m%dT%H%M%S%fZ'))
    folder.mkdir(parents=True,exist_ok=False)
    if kind=='anchor':
        if purpose not in ['SOURCE_OWNERSHIP','CATALOG','GATEWAY_GRANT']:raise ValueError('Choose exactly one existing --purpose')
        prefixes=[k.removesuffix('purpose') for k,v in p.items() if k.startswith('dataflow.g4-authority.anchors[') and k.endswith('.purpose') and v==purpose]
        if len(prefixes)!=1:raise ValueError('Anchor purpose ambiguous')
        key=prefixes[0]+'expires-at';old=p[key]
        result['before']=old
        result['action']='EXTEND_ANCHOR_ONLY' if end>instant(old) else 'NO_OP_PRESERVE_CURRENT'
        write_json(folder/'plan.json',result)
        if not apply or result['action'].startswith('NO_OP'):return result
        old_content=config.read_text(encoding='utf-8');changed=old_content.replace(key+'='+old,key+'='+target,1)
        if changed==old_content:raise ValueError('Anchor CAS failed')
        private_backup=run/'private'/('anchor-registry-before-v'+str(expected)+'.properties');private_backup.write_text(old_content,encoding='utf-8')
        pending=config.with_suffix('.pending');pending.write_text(changed,encoding='utf-8');pending.replace(config)
    elif kind=='lease':
        scopes=json.loads((run/'fixture-intent.json').read_text(encoding='utf-8'))['scopes']
        selected=next((s for s in scopes if s['root']==root),None)
        if not selected:raise ValueError('Select exactly one existing --root; never bulk renew')
        operator_file=run/'private/dataflow-app/operators.properties'
        op=dict(line.split('=',1) for line in operator_file.read_text(encoding='utf-8').splitlines() if '=' in line)
        op_prefix='operator.'+selected['operator']+'.'
        if op.get(op_prefix+'enabled')!='true':raise ValueError('Revoked operator is not renewable')
        documents=[]
        for name,purpose_name,key_name in [('source_ownership','SOURCE_OWNERSHIP','source'),('catalog','CATALOG','catalog')]:
            source=run/'private/native-app/authority-public'/(name+'-'+root+'.json')
            envelope=json.loads(source.read_text(encoding='utf-8'));payload=json.loads(base64.b64decode(envelope['payload']))
            if payload['revoked'] or payload['scope']['root']!=root or envelope['purpose']!=purpose_name:raise ValueError('Revoked/wrong-scope lease')
            anchor_prefix=next(k.removesuffix('purpose') for k,v in p.items() if k.endswith('.purpose') and v==purpose_name)
            if instant(p[anchor_prefix+'expires-at'])<=clock or end>instant(p[anchor_prefix+'expires-at']):raise ValueError('Renew independent trust anchor explicitly first; expired anchor cannot self-authorize')
            actual_public=base64.b64encode((run/f'private/ca/{key_name}-public.der').read_bytes()).decode()
            if actual_public!=p[anchor_prefix+'public-key']:raise ValueError('Issuer key is not the independently trusted anchor')
            documents.append((source,envelope,payload,key_name,actual_public))
        olds=[d[2]['expiresAt'] for d in documents]+[op[op_prefix+'expiresAt']]
        result.update(before=olds,action='EXTEND_SINGLE_ROOT_LEASE' if all(end>instant(old) for old in olds) else 'NO_OP_PRESERVE_CURRENT')
        result['catalogImpact']={'candidateAndLinkVersionsAdvanceOnce':result['action']=='EXTEND_SINGLE_ROOT_LEASE','existingOutputsRetained':True,'freshPreviewRequired':result['action']=='EXTEND_SINGLE_ROOT_LEASE','mechanism':'EXISTING_CATALOG_PROVISIONING_SERVICE_WITH_ROOT_CAS'}
        write_json(folder/'plan.json',result)
        if not apply or result['action'].startswith('NO_OP'):return result
        from lease_catalog import prepare_catalog_role,catalog_command
        catalog_role=prepare_catalog_role(intent,run,selected)
        catalog_before=catalog_command(intent,run,catalog_role,'inspect')
        result['catalogImpact']['expectedRootVersion']=catalog_before['rootVersion'];write_json(folder/'plan.json',result)
        # New signed versions are staged privately, then verified and CAS-published by a guarded CLI.
        private=run/'private'/('lease-publication-v'+str(expected)+'-'+root);private.mkdir(exist_ok=False)
        manifest={'ownerId':intent['ownerId'],'runId':intent['runId'],'files':[]}
        for source,envelope,payload,key_name,public in documents:
            original=source.read_bytes();payload=renewed_payload(payload,target)
            raw=json.dumps(payload,ensure_ascii=False,separators=(',',':')).encode();data=private/(key_name+'.bin');data.write_bytes(raw);signature=private/(key_name+'.sig')
            quiet([OPENSSL,'pkeyutl','-sign','-rawin','-inkey',run/f'private/ca/{key_name}.pem','-in',data,'-out',signature])
            updated={**envelope,'payload':base64.b64encode(raw).decode(),'signature':base64.b64encode(signature.read_bytes()).decode()}
            write_json(private/source.name,updated)
            manifest['files'].append({'name':source.name,'publicKey':public,'expectedSha256':hashlib.sha256(original).hexdigest()})
        write_json(private/'manifest.json',manifest)
        source_java=__import__('pathlib').Path(__file__).parent/'java/common/dev/g7/G7AuthorityPublish.java'
        command=compose_args(intent,run)+['run','--rm','--no-deps','--entrypoint','java','--volume',str(private)+':/g7-renew:ro',
            '--volume',str(source_java)+':/g7-source/G7AuthorityPublish.java:ro','native','-Xmx256m','-cp','/app/dev:/app/classes:/app/lib/*','/g7-source/G7AuthorityPublish.java']
        with (folder/'publish.log').open('w',encoding='utf-8') as log:code=subprocess.run(command,stdout=log,stderr=subprocess.STDOUT).returncode
        if code:raise ValueError('Lease publisher failed; retain transaction, inspect, never retry blindly')
        for source,*_ in documents:source.write_bytes((private/source.name).read_bytes())
        op['version']=str(int(op['version'])+1);op[op_prefix+'expiresAt']=target;properties(operator_file,op)
        pending_state={'version':expected+1,'ownerId':intent['ownerId'],'runId':intent['runId'],'configSha256':hashlib.sha256(config.read_bytes()).hexdigest(),'kind':kind,'committedAt':now(),'reloadRequired':True,'catalogApplyRequired':True,'catalogRole':catalog_role.name,'root':root,'expectedRootVersion':catalog_before['rootVersion']}
        write_json(run/'gateway-provisioning-state.json',pending_state)
        result['catalogProvisioning']=catalog_command(intent,run,catalog_role,'apply',catalog_before['rootVersion'])
    else:raise ValueError('Unknown renewal kind')
    state={'version':expected+1,'ownerId':intent['ownerId'],'runId':intent['runId'],'configSha256':hashlib.sha256(config.read_bytes()).hexdigest(),
        'kind':kind,'committedAt':now(),'reloadRequired':True}
    write_json(run/'gateway-provisioning-state.json',state)
    result.update(result='APPLIED_RELOAD_REQUIRED',newVersion=expected+1)
    write_json(folder/'result.json',result)
    # Controlled restart of exact owned DF ID, never recreate or change keys/volumes.
    ids=subprocess.check_output(['docker','ps','-a','-q','--filter','label=com.docker.compose.project='+intent['project'],'--filter','label=com.docker.compose.service=dataflow'],text=True).strip().splitlines()
    if len(ids)!=1:raise ValueError('Exactly one owned DF required')
    meta=json.loads(subprocess.check_output(['docker','inspect',ids[0]],text=True))[0]
    if meta['Config']['Labels'].get('dev.g7.owner')!=intent['ownerId'] or meta['Config']['Labels'].get('dev.g7.run')!=intent['runId']:raise ValueError('DF ownership mismatch')
    subprocess.run(['docker','restart','--time','30',ids[0]],check=True,stdout=subprocess.DEVNULL)
    from lifecycle import healthy
    healthy(ids[0],intent);state['reloadRequired']=False;write_json(run/'gateway-provisioning-state.json',state)
    result['result']='APPLIED_RELOADED_VERIFY_BUSINESS_REQUIRED';result['finishedAt']=now();write_json(folder/'result.json',result)
    return result

def renew_document(kind,target,expected,apply=False,root=None,purpose=None):
    if not apply:return _renew_document(kind,target,expected,False,root,purpose)
    # The same lock serializes Gateway, lease and anchor configuration generations.
    _,run,_,_=status();lock=run/'private/gateway-provisioning.lock'
    with lock.open('x',encoding='ascii') as stream:stream.write('explicit-local-owner-transaction')
    try:return _renew_document(kind,target,expected,True,root,purpose)
    finally:lock.unlink()
