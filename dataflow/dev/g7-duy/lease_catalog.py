"""Explicit one-ROOT G4 catalog re-provision after signed lease generation changes."""
import json,shutil,subprocess,uuid
from pathlib import Path
from g7 import write_json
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
