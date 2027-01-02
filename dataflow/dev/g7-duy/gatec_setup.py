import sys,os,json,subprocess,datetime,time
from pathlib import Path
import gatec_adapter as adapter
from g7 import write_json,now
from environment import DEV,compose_args,prepare,bind_databases
from lifecycle import healthy,ids,migrate
RUN=adapter.RUN;ROOT=adapter.ROOT

def ensure():
 adapter.current()
 if (RUN/'admission-stop.json').exists():raise RuntimeError('MONITOR_STOPPED_ADMISSION')
 if not (RUN/'monitor-ready.json').exists() or (RUN/'monitor-final.json').exists():raise RuntimeError('MONITOR_MUST_BE_LIVE')
def step(name,args):
 ensure();log=RUN/(name+'.log')
 if log.exists():raise RuntimeError('RETAIN_EXISTING_STEP_AND_RECONCILE:'+name)
 write_json(RUN/(name+'-intent.json'),{'owner':adapter.EXPECTED_OWNER,'at':now(),'operation':name})
 with log.open('w',encoding='utf-8') as f:r=subprocess.run([str(x) for x in args],cwd=ROOT,stdout=f,stderr=subprocess.STDOUT)
 write_json(RUN/(name+'-result.json'),{'at':now(),'exitCode':r.returncode});print(name+' exit='+str(r.returncode),flush=True)
 if r.returncode:raise RuntimeError('FAILED_STEP:'+name)
 ensure()
def main():
 intent,run=adapter.current();ensure()
 from network_plan import plan_networks
 plan_networks(intent,run)
 # No protected resources, no FRESH replay, new project only.
 for side in ['native','dataflow']:
  name=intent['project']+'-'+side+'-db-1'
  if subprocess.run(['docker','container','inspect','--format','{{.Id}}',name],capture_output=True).returncode==0:raise RuntimeError('NEW_DATABASE_ALREADY_EXISTS;RESUME_MUST_VERIFY_IDS_FIRST')
 for side in ['native','dataflow']:
  step(side+'-db-create',compose_args(intent,run)+['up','-d','--no-deps',side+'-db'])
  healthy(ids(intent,run,side+'-db'),intent)
 bind_databases();intent,run=adapter.current()
 for side in ['native','dataflow']:
  ensure();migrate(side,intent,run);ensure()
 step('material-verifiers',compose_args(intent,run)+['run','--rm','--no-deps','--user','0','--entrypoint','java','--volume',(run/'private').as_posix()+':/material','native','-Xmx256m','-cp','/app/dev:/app/classes:/app/lib/*','dev.g7.G7MaterialTool','/material'])
 from configure import configure
 configure()
 from bootstrap import grants,operation
 ensure();grants()
 for side in ['native','dataflow']:ensure();operation(side,'storage')
 ensure();operation('native','seed')
 from bootstrap import owned_db,prepare_inputs
 owned_db('dataflow');prepare_inputs()
 helper=DEV/'java/dataflow/dev/g7/GateCDataflowInputs.java'
 step('gatec-input-only',compose_args(intent,run)+['-f',str(run/'mode-dataflow-seed.json'),'run','--rm','--no-deps','--entrypoint','java','--volume',helper.as_posix()+':/g7-source/GateCDataflowInputs.java:ro','dataflow','-Xmx256m','-cp','/app/dev:/app/classes:/app/lib/*','/g7-source/GateCDataflowInputs.java'])
 write_json(run/'gatec-inputs-ready.json',{'at':now(),'inputOnly':True,'ingestionCalled':False,'snapshotReportCommandOutputSeeded':False,'next':'Wire real NiFi before starting producer; do not call G7DataflowSeed'})
 print('INPUT_PREREQUISITES_READY_NO_INGESTION',flush=True)
if __name__=='__main__':main()
