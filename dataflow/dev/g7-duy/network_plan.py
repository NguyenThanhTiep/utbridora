"""Plan small, non-overlapping networks for this owned DEV; never change Docker daemon pools."""
import ipaddress,json,os,subprocess
from g7 import write_json,now

def choose_subnets(occupied,count):
    blocked=[ipaddress.ip_network(value,strict=False) for value in occupied if value and ipaddress.ip_network(value,strict=False).version==4 and ipaddress.ip_network(value,strict=False).prefixlen>0]
    chosen=[]
    for candidate in ipaddress.ip_network('10.253.0.0/16').subnets(new_prefix=28):
        if not any(candidate.overlaps(other) for other in blocked):
            chosen.append(str(candidate));blocked.append(candidate)
            if len(chosen)==count:return chosen
    raise RuntimeError('No collision-free R2 DEV subnet; keep checkpoint and request a network plan, never prune or alter daemon pools')

def plan_networks(intent,run):
    target=run/'mode-network-ipam.json'
    if target.exists():return
    ids=subprocess.check_output(['docker','network','ls','-q'],text=True).split()
    networks=json.loads(subprocess.check_output(['docker','network','inspect',*ids],text=True)) if ids else []
    occupied=[c.get('Subnet') for n in networks for c in (n.get('IPAM',{}).get('Config') or [])]
    if os.name=='nt':
        routes=json.loads(subprocess.check_output(['powershell.exe','-NoProfile','-NonInteractive','-Command','@(Get-NetRoute -AddressFamily IPv4 | Select-Object -ExpandProperty DestinationPrefix -Unique) | ConvertTo-Json -Compress'],text=True))
        if isinstance(routes,str):routes=[routes]
    else:
        rows=json.loads(subprocess.check_output(['ip','-j','-4','route','show','table','all'],text=True))
        routes=[row['dst'] for row in rows if row.get('dst') and row['dst']!='default']
    occupied+=routes
    plan={};existing=[]
    for key,suffix in [('edge','edge-browser'),('gateway-hop','gateway-hop'),('native-data','native-data'),('df-data','df-data')]:
        name=intent['project']+'_'+suffix
        found=next((n for n in networks if n['Name']==name),None)
        if found:
            labels=found.get('Labels') or {}
            if labels.get('com.docker.compose.project')!=intent['project'] or labels.get('com.docker.compose.network')!=key:raise RuntimeError('Foreign network collision; preserved')
            configs=found.get('IPAM',{}).get('Config') or []
            if len(configs)!=1 or not configs[0].get('Subnet'):raise RuntimeError('Existing owned network IPAM ambiguous; preserved')
            subnet=configs[0]['Subnet'];existing.append({'name':name,'id':found['Id'],'subnet':subnet})
            # Even equivalent explicit IPAM changes Compose's config hash. Keep its original definition.
            continue
        else:subnet=choose_subnets(occupied,1)[0];occupied.append(subnet)
        plan[key]={'ipam':{'config':[{'subnet':subnet}]}}
    write_json(run/'network-ipam-plan.json',{'at':now(),'ownerId':intent['ownerId'],'runId':intent['runId'],'networks':plan,'existingPreserved':existing,'dockerAndHostRoutesChecked':True,'daemonChanged':False,'networksRemoved':0})
    write_json(target,{'networks':plan})
    print('Owned DEV IPAM planned; host/Docker overlap checked, existing networks retained')
