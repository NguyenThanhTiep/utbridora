"""Exact one-run Gate C adapter. Never initialize or adopt another G7 runtime."""
import json,os,sys,subprocess,hashlib
from pathlib import Path
import g7
ROOT=Path(__file__).resolve().parents[3]
RUN=ROOT.parent
EXPECTED_OWNER="0d7222c7-77b4-4b5e-8433-52caebb8361f"
EXPECTED_RUN="g7-copy-demo-r1-20270102T041233Z-0d7222c7"
def current():
    g7.no_links(ROOT);g7.no_links(RUN)
    auth=json.loads((RUN/'authorization.json').read_text(encoding='utf-8-sig'))
    intent=json.loads((RUN/'intent.json').read_text(encoding='utf-8'))
    if auth['task']!='G7-FINAL-UTBRIDORA-COPY-DEMO' or auth['owner']!=EXPECTED_OWNER or auth['runId']!=EXPECTED_RUN or Path(auth['candidate']).resolve()!=ROOT:raise RuntimeError('GateC authorization binding mismatch')
    if intent['ownerId']!=EXPECTED_OWNER or intent['runId']!=EXPECTED_RUN or Path(intent['repositoryRoot']).resolve()!=ROOT or intent['commit']!='7dd44fb951650380a5633c00aa20bb6875a46da4':raise RuntimeError('GateC intent binding mismatch')
    if intent['frontendPort'] in [8080,19460,19470] or not intent['resourceCreationAuthorized']:raise RuntimeError('Protected port or missing authorization')
    return intent,RUN
g7.current=current
g7.ACTIVE=RUN/'gatec-active.json'
def stage_build():
    from environment import stage,properties,compose_args
    intent,run=current()
    properties(run/'compose.env',{'G7_PROJECT':intent['project'],'G7_OWNER_ID':intent['ownerId'],'G7_RUN_ID':intent['runId'],'G7_NATIVE_DB_VOLUME':intent['project']+'_native-db','G7_PRIVATE':(run/'private').as_posix(),'G7_CONTEXT':(run/'contexts').as_posix(),'G7_SOURCE':ROOT.as_posix(),'G7_FRONTEND_PORT':intent['frontendPort']})
    stage()
    for side in ['native','dataflow','frontend']:
        log=run/('gatec-build-'+side+'.log')
        if log.exists():raise RuntimeError('Preserve existing build attempt;review before resume')
        with log.open('w',encoding='utf-8') as out:r=subprocess.run(compose_args(intent,run)+['build','--pull=false',side],cwd=ROOT,stdout=out,stderr=subprocess.STDOUT)
        g7.write_json(run/('gatec-build-'+side+'-result.json'),{'exitCode':r.returncode,'side':side,'at':g7.now(),'runtimeCreated':False})
        print('GATEC BUILD '+side+' exit='+str(r.returncode),flush=True)
        if r.returncode:raise RuntimeError('GateC build failed;see isolated log')
if __name__=='__main__':
    if sys.argv[1:]!=['stage-build']:raise RuntimeError('Only independent build mode implemented;no runtime implicitly started')
    stage_build()
