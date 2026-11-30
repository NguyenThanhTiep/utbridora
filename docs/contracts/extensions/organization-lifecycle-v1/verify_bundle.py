"""Offline document checks only. Does not execute SQL, app code, Docker or network."""
from pathlib import Path
import csv, datetime, json, re, hashlib, sys
from urllib.parse import urlparse

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[3]
checks=[]
def check(name,condition):
    checks.append({'name':name,'pass':bool(condition)})
    if not condition:raise AssertionError(name)
def strict_load(p):
    def pairs(values):
        out={}
        for k,v in values:
            if k in out:raise ValueError('Duplicate JSON key '+k)
            out[k]=v
        return out
    return json.loads(p.read_text(encoding='utf-8-sig'),object_pairs_hook=pairs,parse_constant=lambda n:(_ for _ in ()).throw(ValueError(n)))
def walk(x):
    yield x
    if isinstance(x,dict):
        for v in x.values():yield from walk(v)
    if isinstance(x,list):
        for v in x:yield from walk(v)
def resolve(root,pointer):
    if not pointer.startswith('#/'):raise ValueError('Not local '+pointer)
    out=root
    for token in pointer[2:].split('/'):out=out[token.replace('~1','/').replace('~0','~')]
    return out

def valid(schema,value,root):
    """Check the exact JSON Schema subset emitted here; not a generic OAS conformance suite."""
    if '$ref' in schema:return valid(resolve(root,schema['$ref']),value,root)
    if 'anyOf' in schema:return any(valid(s,value,root) for s in schema['anyOf'])
    typ=schema.get('type')
    if typ=='null':return value is None
    if typ=='object':
        if not isinstance(value,dict):return False
        if not set(schema.get('required',[])).issubset(value):return False
        if schema.get('additionalProperties') is False and not set(value).issubset(schema['properties']):return False
        return all(valid(schema['properties'][k],v,root) for k,v in value.items())
    if typ=='array':
        if not isinstance(value,list) or not schema.get('minItems',0)<=len(value)<=schema.get('maxItems',sys.maxsize):return False
        return all(valid(schema['items'],v,root) for v in value)
    if typ=='integer':return type(value) is int and schema.get('minimum',-sys.maxsize)<=value<=schema.get('maximum',sys.maxsize)
    if typ=='boolean':return type(value) is bool
    if typ=='string':
        if not isinstance(value,str) or not schema.get('minLength',0)<=len(value)<=schema.get('maxLength',sys.maxsize):return False
        if 'enum' in schema and value not in schema['enum']:return False
        if 'pattern' in schema and not re.search(schema['pattern'],value):return False
        f=schema.get('format')
        try:
            if f=='uuid' and not re.fullmatch(r'[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}',value):return False
            if f=='email' and not re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+',value):return False
            if f=='uri' and urlparse(value).scheme not in ['https','http']:return False
            if f=='date':datetime.date.fromisoformat(value)
            if f=='date-time':
                dt=datetime.datetime.fromisoformat(value.replace('Z','+00:00'))
                if dt.tzinfo is None:return False
        except ValueError:return False
        return True
    raise ValueError('Unsupported schema type '+str(typ))

def main():
    files={p.name:strict_load(p) for p in HERE.glob('*.json') if p.name not in ['VALIDATION.json','manifest.json']}
    req=files['requirements.json']['requirements'];reqids={r['id'] for r in req}
    check('unique_requirement_ids',len(reqids)==len(req))
    for name,sha in files['requirements.json']['baselineHashes'].items():check('frozen_sha256:'+name,hashlib.sha256((ROOT/name).read_bytes()).hexdigest()==sha)
    api=files['openapi.json'];operations=files['operations.json'];opids={o['operationId'] for o in operations}
    check('unique_operation_ids',len(opids)==len(operations))
    for filename in ['openapi.json','schemas.json']:
        root=files[filename]
        refs=[n['$ref'] for n in walk(root) if isinstance(n,dict) and '$ref' in n]
        check('all_local_refs_resolve:'+filename,all(isinstance(resolve(root,r),dict) for r in refs))
    declared=[]
    for path,methods in api['paths'].items():
        for method,op in methods.items():
            declared.append(op['operationId'])
            check('op_requirements:'+op['operationId'],set(op['x-requirements']).issubset(reqids))
            expected=set(re.findall(r'{(\w+)}',path));actual={p['name'] for p in op['parameters'] if p['in']=='path'}
            check('path_parameters:'+op['operationId'],expected==actual)
            if method!='get':check('csrf:'+op['operationId'],any(p['name']=='X-XSRF-TOKEN' and p['required'] for p in op['parameters']))
    check('openapi_matches_operation_registry',set(declared)==opids and len(declared)==len(opids))
    with (HERE/'authority_matrix.csv').open(encoding='utf-8-sig',newline='') as f:authority=list(csv.DictReader(f))
    check('authority_matrix_covers_every_operation',len(authority)==len(operations) and {r['operation'] for r in authority}==opids)
    defs=api['components']['schemas']
    for name,s in defs.items():
        if s.get('type')=='object':check('closed_object:'+name,s.get('additionalProperties') is False and set(s.get('required',[])).issubset(s['properties']))
    for e in files['examples.json']['examples']:check('schema_example:'+e['id'],valid(defs[e['schema']],e['data'],api)==e['valid'])
    check('applicant_projection_excludes_admin_notes',not {'internalNote','checks','securityVersion','passwordHash'}&set(defs['ApplicationView']['properties']))
    cases=files['acceptance.json']['cases'];caseids={c['id'] for c in cases}
    check('acceptance_ids_unique',len(caseids)==len(cases))
    check('every_requirement_has_positive_negative',all({'POSITIVE','NEGATIVE'}.issubset({c['kind'] for c in cases if c['requirement']==r}) for r in reqids))
    check('runtime_evidence_not_fabricated',all(c['runtimeStatus']=='NOT_RUN' for c in cases))
    with (HERE/'traceability.csv').open(encoding='utf-8-sig',newline='') as f:trace=list(csv.DictReader(f))
    check('trace_covers_requirements',set(t['requirement'] for t in trace)==reqids)
    check('trace_links_real_operations_and_cases',all(set(filter(None,t['operations'].split('|'))).issubset(opids) and set(t['acceptance'].split('|')).issubset(caseids) for t in trace))
    srs=(ROOT/'docs/srs/extensions/ORGANIZATION_LIFECYCLE_SRS_v1.0.md').read_text(encoding='utf-8')
    check('srs_contains_each_requirement_heading',all('### '+r['id']+' '+r['title'] in srs for r in req))
    for file,key in [('permissions.csv','code'),('audit.csv','action'),('errors.csv','code')]:
        with (HERE/file).open(encoding='utf-8-sig',newline='') as f:rows=list(csv.DictReader(f))
        check('registry_unique:'+file,len({r[key] for r in rows})==len(rows))
    sql=(HERE/'schema.contract.sql').read_text(encoding='utf-8')
    created=set(re.findall(r'CREATE TABLE (\w+)',sql))
    baseline=set()
    for p in (ROOT/'src/main/resources/db').rglob('*.sql'):baseline.update(re.findall(r'CREATE TABLE(?: IF NOT EXISTS)?\s+`?(\w+)',p.read_text(encoding='utf-8'),re.I))
    referenced=set(re.findall(r'REFERENCES (\w+)\(',sql))
    check('ddl_reference_tables_known',referenced.issubset(created|baseline))
    check('trace_tables_known',all(set(r['tables'].split('|')).issubset(created|baseline|{'flyway_schema_history'}) for r in trace))
    check('ddl_is_not_runtime_migration',(HERE/'schema.contract.sql').parent==HERE and not list((ROOT/'src/main/resources/db').rglob('*org_lifecycle*')))
    policy=files['policy.json'];source='\n'.join(p.read_text(encoding='utf-8') for p in (ROOT/'src/main/resources/db').rglob('*.sql'))
    check('delegable_permission_codes_exist',all("'"+p+"'" in source for p in policy['schoolDelegableCeiling']))
    for p in [HERE/'CONTRACT.md',HERE/'IMPLEMENTATION.md',ROOT/'docs/srs/extensions/ORGANIZATION_LIFECYCLE_SRS_v1.0.md',ROOT/'docs/guides/ORGANIZATION_ONBOARDING_FULL_FLOW.md']:
        text=p.read_text(encoding='utf-8')
        check('utf8_and_fences:'+p.name,'\ufffd' not in text and text.count('```')%2==0)
        for link in re.findall(r'\]\(([^)]+)\)',text):
            if not re.match(r'https?://|#',link):check('relative_link:'+p.name+':'+link,(p.parent/link.split('#')[0]).exists())
    report={'status':'DOCUMENT_CONSISTENCY_PASS','requirements':len(req),'operations':len(operations),'schemas':len(defs),'acceptanceCasesDesigned':len(cases),'checksPassed':len(checks),'scope':'Offline structural references, emitted-schema subset examples, registries, traceability and baseline hashes only','openapiExternalLinterRun':False,'sqlExecuted':False,'applicationTestsRun':False,'runtimeAcceptance':False,'checks':checks}
    (HERE/'VALIDATION.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print(json.dumps({k:v for k,v in report.items() if k!='checks'},ensure_ascii=False))

if __name__=='__main__':main()
