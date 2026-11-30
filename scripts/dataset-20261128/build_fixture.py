"""Compile the reviewed synthetic graph to the existing local snapshot format.

Build-time only. Never connects to a DB, sends mail or invokes a model.
Inputs remain immutable. No real Gmail or password is embedded in the fixture.
"""
import argparse
import copy
import gzip
import hashlib
import json
import subprocess
import unicodedata
import uuid
from collections import defaultdict
from datetime import datetime,timedelta,timezone
from pathlib import Path

REPO=Path(__file__).resolve().parents[2]
NS='utb-synth-20261128-v1'
ID='UTBRIDORA_DATASET_20261128_V1'
SOURCE_SHA='426f38c3ec84ce945ee7a642892cd47be422fd58c7622ffda993267487a6a3fe'
ACADEMIC=NS+'-catalog-v1'
UUID_NS=uuid.uuid5(uuid.NAMESPACE_URL,NS)
def uid(kind,key):return str(uuid.uuid5(UUID_NS,f'mysql/{kind}/{key}'))
def sha(b):return hashlib.sha256(b).hexdigest()
def js(x):return json.dumps(x,ensure_ascii=False,sort_keys=True,separators=(',',':'),allow_nan=False)
def read(p):return json.loads(Path(p).read_text(encoding='utf-8-sig'))
def emit(p,b):
    p=Path(p);p.parent.mkdir(parents=True,exist_ok=True)
    if p.exists():
        if p.read_bytes()==b:return
        raise FileExistsError('Use a new build output: '+str(p))
    p.write_bytes(b)
def norm(s):return ''.join(c for c in unicodedata.normalize('NFKD',s.casefold()) if not unicodedata.combining(c)).replace('đ','d')
def instant(s):return datetime.fromisoformat(s.replace('Z','+00:00'))
def sqltime(s):return instant(s).astimezone(timezone.utc).strftime('%Y-%m-%d %H:%M:%S.%f') if s else None

def prepare(source):
    b=Path(source).read_bytes()
    if sha(b)!=SOURCE_SHA:raise ValueError('REVIEWED_SOURCE_SHA_MISMATCH')
    data=json.loads(b);g=data['graph'];canonical={};mapping={}
    for s in g['skills']:
        key=norm(s['name']);canonical.setdefault(key,s);mapping[s['code']]=canonical[key]['code']
    for p in g['profiles']:
        for s in p['data']['skills']:s['skillCode']=mapping[s['skillCode']]
        for project in p['data']['projects']:project['skillCodes']=[mapping[c] for c in project['skillCodes']]
    for p in g['projects']:p['skillCodes']=[mapping[c] for c in p['skillCodes']]
    for d in g['demands']:
        d['data']['academicCatalogVersion']=ACADEMIC;d['data']['taxonomyVersion']='skills-v2'
        for s in d['data']['required']['skills']+d['data']['preferred']:s['skillCode']=mapping[s['skillCode']]
    terms={t['id']:t for t in g['terms']};plans={p['id']:p['demandId'] for p in g['matchingPlans']};captured={}
    for p in g['proposalItems']:
        d=plans[p['matchingPlanId']];t=instant(p['nominatedAt'])-timedelta(minutes=1)
        captured[d]=min(captured.get(d,t),t)
    specs={}
    for d in g['demands']:
        specs[d['id']]=dict(datasetId=uid('snapshot-set',d['id']),runId=uid('run',d['id']),
            capturedAt=captured.get(d['id'],instant(data['asOf'])).isoformat().replace('+00:00','Z'),
            profileSnapshotIds={p['studentUserId']:uid('snapshot',d['id']+'/'+p['studentUserId']) for p in g['profiles'] if p['schoolOrgId']==d['schoolOrgId']})
    data['mysqlBridge']=dict(academicVersion=ACADEMIC,skillMapping=mapping,canonicalSkills=list(canonical.values()),demands=specs)
    return data

def compile_fixture(data,core,old):
    g=data['graph'];bridge=data['mysqlBridge'];idx={k:{x['id']:x for x in v} for k,v in g.items()}
    schema={t['name']:copy.deepcopy(t) for t in old['tables']};rows=defaultdict(list);deferred=[]
    created='2026-08-19 17:00:00.000000';asof=sqltime(data['asOf']);decision=NS+'/SYNTHETIC'
    def row(table,**v):
        definition=schema[table];columns=[c['name'] for c in definition['columns']]
        if set(v)-set(columns):raise ValueError('UNKNOWN_COLUMNS '+table+' '+str(set(v)-set(columns)))
        rows[table].append({c:v.get(c) for c in columns})
    def email(slot):return '${DATASET_EMAIL:'+idx['accountSlots'][slot]['slotKey']+'}'
    staff={s['schoolOrgId']:s['id'] for s in g['accountSlots'] if s['role']=='SCHOOL_STAFF'}
    hr={s['enterpriseOrgId']:s['id'] for s in g['accountSlots'] if s['role']=='HR'}
    delegates={term['id']:uid('delegation',term['id']) for term in g['terms']}
    for a in g['accountSlots']:
        row('users',id=a['id'],email=email(a['id']),password_hash='${LOCAL_DEMO_PASSWORD_HASH}',display_name=a['displayName'],status='ACTIVE',security_version=0,failed_attempts=0,created_at=created,updated_at=created)
    # Legal-entity lookup is not verification. Never manufacture VERIFIED or APPROVED tax records.
    for o in g['organizations']:row('organizations',id=o['id'],name=o['legalName'],type=o['kind'],status='PENDING',created_at=created)
    memberships=set()
    for a in g['accountSlots']:
        if a['role']=='STUDENT':memberships.add((a['id'],a['schoolOrgId'],'STUDENT'))
        elif a['role']=='SCHOOL_STAFF':memberships.add((a['id'],a['schoolOrgId'],'SCHOOL_STAFF'))
        elif a['enterpriseOrgId']:memberships.add((a['id'],a['enterpriseOrgId'],'ENTERPRISE'))
    for a in g['contextAssignments']:memberships.add((a['userId'],a['enterpriseOrgId'],'ENTERPRISE'))
    for u,o,r in sorted(memberships):row('memberships',id=uid('membership',u+'/'+o+'/'+r),user_id=u,organization_id=o,role=r,active=1,created_at=created,updated_at=created)
    for t in g['terms']:
        row('terms',id=t['id'],school_org_id=t['schoolOrgId'],term_code=t['code'],start_date=t['startDate'],end_date=t['endDate'],status=t['state'],version=1,created_at=created,updated_at=created)
        row('academic_catalogs',term_id=t['id'],school_org_id=t['schoolOrgId'],catalog_version=ACADEMIC)
    for m in g['majors']:row('academic_catalog_entries',term_id=m['termId'],kind='MAJOR',code=m['code'],name=m['name'],major_codes='[]',status='ACTIVE')
    row('taxonomy_catalog_state',id=1,taxonomy_version=2,changed_at=created)
    cat=uid('category','practice');row('skill_categories',id=cat,category_code='UTB_SYNTH_PRACTICE',name='Kỹ năng thực hành tổng hợp',normalized_name='ky nang thuc hanh tong hop',status='ACTIVE',version=1,created_at=created,updated_at=created)
    for s in bridge['canonicalSkills']:row('skills',id=s['id'],skill_code=s['code'],name=s['name'],normalized_name=norm(s['name']),category_id=cat,status='ACTIVE',version=1,created_at=created,updated_at=created)
    terms=idx['terms'];profiles={p['studentUserId']:p for p in g['profiles']}
    for s in g['students']:
        row('student_rosters',id=s['id'],school_org_id=s['schoolOrgId'],student_code=s['studentCode'],user_id=s['userId'],full_name=s['fullName'],email=email(s['userId']),major_code=s['majorCode'],term_code=terms[s['termId']]['code'],created_at=created,version=1)
        row('student_roster_terms',roster_id=s['id'],term_id=s['termId'],major_code=s['majorCode'],catalog_version=ACADEMIC,cohort_code=s['cohortCode'],class_code=s.get('classCode'),version=1)
        row('student_term_eligibilities',id=uid('eligibility',s['id']),student_roster_id=s['id'],term_code=terms[s['termId']]['code'],user_id=s['userId'],school_org_id=s['schoolOrgId'],term_id=s['termId'],version=1,approved_by=staff[s['schoolOrgId']],approved_at=created,reason_code='SYNTHETIC_FIXTURE',school_approved=1,created_at=created)
    projects=defaultdict(list)
    for p in g['projects']:projects[p['profileId']].append(p)
    for p in g['profiles']:
        v=p['data'];row('student_profiles',id=p['id'],user_id=p['studentUserId'],phone=None,cv_file_id=None,skills_declared=int(v['skillsDeclared']),profile_version=1,created_at=created,updated_at=created)
        row('student_profile_terms',profile_id=p['id'],term_id=p['termId'],school_org_id=p['schoolOrgId'],major_code=v['majorCode'],availability_declared=int(v['availabilityDeclared']),created_at=created,updated_at=created)
        for i,s in enumerate(v['skills']):row('student_profile_skills',profile_id=p['id'],skill_code=s['skillCode'],ordinal=i,level=s['level'],years_practice=s['yearsPractice'],source='SELF_DECLARED',note=s['note'])
        for i,a in enumerate(v['availablePeriods']):row('student_profile_term_periods',profile_id=p['id'],term_id=p['termId'],ordinal=i,start_date=a['startDate'],end_date=a['endDate'])
        for kind,key in [('SUBJECT','subjectCodes'),('ORIENTATION','orientationCodes')]:
            for i,c in enumerate(v[key]):row('student_profile_term_codes',profile_id=p['id'],term_id=p['termId'],kind=kind,ordinal=i,code=c)
        for i,proj in enumerate(projects[p['id']]):
            row('student_projects',id=proj['id'],profile_id=p['id'],ordinal=i,title=proj['title'],description=proj['description'],role=proj['role'],url=proj['url'])
            for j,c in enumerate(proj['skillCodes']):row('student_project_skills',project_id=proj['id'],ordinal=j,skill_code=c)
    coop_by_demand={c['demandId']:c for c in g['cooperations']};core_demands={d['id']:d for d in core['demands']}
    for d in g['demands']:
        c=coop_by_demand[d['id']];h=core_demands[d['id']]['criteriaHash'];ts=sqltime(c['createdAt'])
        row('demands',id=d['id'],enterprise_org_id=d['enterpriseOrgId'],school_org_id=d['schoolOrgId'],term_id=d['termId'],state=d['state'],validation_state='VALID',version=d['version'],criteria_version=1,criteria_hash=h,data_json=js(d['data']),created_at=ts,updated_at=ts)
        deferred.append(dict(table='demands',key=dict(id=d['id']),values=dict(cooperation_id=c['id'])))
        for version in range(1,d['version']+1):row('demand_revisions',demand_id=d['id'],version=version,criteria_version=1,criteria_hash=h,data_json=js(d['data']),snapshot_json=js(core_demands[d['id']]['snapshot']),actor_id=hr[d['enterpriseOrgId']],operation='CREATE' if version==1 else 'UPDATE',created_at=ts)
        row('cooperations',id=c['id'],demand_id=d['id'],school_org_id=c['schoolOrgId'],enterprise_org_id=c['enterpriseOrgId'],term_id=c['termId'],state=c['state'],submission_no=int(c['submittedAt'] is not None),version=c['version'],submitted_at=sqltime(c['submittedAt']),decision_ref=c['decisionRef'],created_at=ts,published_at=sqltime(c['decidedAt']) if c['state']=='APPROVED' else None,closed_at=sqltime(d['data']['deadline']) if c['state']=='APPROVED' else None)
        row('cooperation_history',id=uid('coop-history',c['id']),cooperation_id=c['id'],submission_no=int(c['submittedAt'] is not None),actor_id=staff[c['schoolOrgId']],operation='SYNTHETIC_FIXTURE',data_json=js(dict(state=c['state'],provenance=decision)),created_at=sqltime(c['decidedAt'] or c['createdAt']))
    for s in core['sets']:row('student_snapshot_sets',id=s['datasetSnapshotId'],school_org_id=s['schoolOrgId'],term_id=s['termId'],data_json=js(s))
    for s in core['snapshots']:
        p=s['snapshot'];row('student_profile_snapshots',id=p['profileSnapshotId'],dataset_id=s['datasetId'],user_id=p['studentUserId'],data_json=js(p))
    for r in core['runs']:
        d=idx['demands'][r['demandId']];row('match_runs',id=r['id'],demand_id=d['id'],school_org_id=d['schoolOrgId'],enterprise_org_id=d['enterpriseOrgId'],term_id=d['termId'],dataset_id=r['datasetId'],data_json=js(r['data']))
    for r in core['results']:
        v=r['result'];row('match_results',run_id=r['runId'],student_user_id=v['studentUserId'],overall_status=v['overallStatus'],fit_score=v['fitScore'],data_json=js(v))
    # The remaining graph is a reviewed local historical fixture, not a replay of API decisions.
    add_workflow(data,row,deferred,uid,email,staff,hr,delegates,created,asof,decision)
    # Metadata from the existing checked fixture describes exact current SQL columns/types.
    # Topological order comes from reviewed explicit table dependencies, then native MySQL enforces FK/CHECK.
    from workflow import ordered_tables
    batches=[];definitions=[]
    for name in ordered_tables(rows):
        values=rows[name];t=schema[name];t['rowCount']=len(values);definitions.append(t)
        columns=[c['name'] for c in t['columns']]
        for start in range(0,len(values),250):batches.append(dict(table=name,rows=[[v[c] for c in columns] for v in values[start:start+250]]))
    fixture=dict(format=1,fixtureId=ID,synthetic=True,provenance='LOCAL_SYNTHETIC_HISTORICAL_FIXTURE_NOT_ACTUAL_VERIFICATION_OR_API_EXECUTION',tables=definitions,batches=batches,deferredUpdates=deferred)
    counts={k:len(v) for k,v in sorted(rows.items())}
    return fixture,counts

def main():
    p=argparse.ArgumentParser();p.add_argument('--dataset',type=Path,required=True);p.add_argument('--work',type=Path,required=True);p.add_argument('--core',type=Path);p.add_argument('--out',type=Path);a=p.parse_args()
    data=prepare(a.dataset);emit(a.work/'BOUND_INPUT.json',(js(data)+'\n').encode())
    if not a.core:print('BOUND_INPUT_PREPARED; next run FixtureCoreExport');return
    if not a.out:p.error('--out required for compiled fixture')
    old=json.loads(gzip.decompress((REPO/'src/main/resources/demo/portable/full-cycle-v1.json.gz').read_bytes()))
    from workflow import add_workflow as workflow_builder
    global add_workflow;add_workflow=workflow_builder
    fixture,counts=compile_fixture(data,read(a.core),old)
    content=(js(fixture)+'\n').encode();packed=gzip.compress(content,compresslevel=9,mtime=0)
    emit(a.out/'dataset-v1.json.gz',packed)
    manifest=dict(fixtureId=ID,format=1,sha256=sha(packed),synthetic=True,sourceDatasetSha256=SOURCE_SHA,
        sourceNamespace=NS,accounts=2080,students=2000,schools=5,enterprises=30,projects=4976,demands=120,
        placements=200,cases=200,groups=40,tables=counts,uncompressedBytes=len(content),compressedBytes=len(packed),
        organizationVerification='PENDING; no VERIFIED or APPROVED tax lookup manufactured',
        accountEmailSource='Runtime test-domain default, optional private controlled Gmail alias binding',
        workflow='Synthetic historical fixture; no assertion that service/API decisions or deliveries happened',
        sourceFiles={x.name:sha(x.read_bytes()) for x in Path(__file__).parent.glob('*.py')})
    emit(a.out/'manifest.json',(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n').encode());print('MYSQL_FIXTURE_COMPILED tables='+str(len(counts))+' rows='+str(sum(counts.values())))

if __name__=='__main__':main()
