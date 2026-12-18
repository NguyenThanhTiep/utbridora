"""Validate contract structure and example shapes; does not test the application."""
from pathlib import Path
import argparse, json, re
from copy import deepcopy
from jsonschema import Draft202012Validator, FormatChecker
from openapi_spec_validator import validate as validate_openapi

def verify(directory):
    def read(n):return json.loads((directory/n).read_text(encoding='utf8'))
    root=read('schemas-v1.0.1.json');s=root['components']['schemas']
    api=read('api-catalog.json');states=read('states.json');checks=[]
    def check(name,ok):
        checks.append({'name':name,'pass':bool(ok)})
        if not ok: raise AssertionError(name)
    validate_openapi(read('openapi-upgrade-v1.0.1.json'))
    check('External OpenAPI 3.1 validator',True)
    for name,schema in s.items():Draft202012Validator.check_schema(schema)
    check('JSON Schema 2020-12 metaschema for all DTOs',True)
    def refs(v):
        if isinstance(v,dict):
            if '$ref' in v:yield v['$ref']
            for x in v.values():yield from refs(x)
        elif isinstance(v,list):
            for x in v:yield from refs(x)
    check('All schema references resolve locally',all(r.startswith('#/components/schemas/') and r.split('/')[-1] in s for r in refs(s)))
    check('API IDs and method/path pairs unique',len(api)==len({a['id'] for a in api})==len({(a['method'],a['path']) for a in api}))
    permissions={p[0] for p in read('permissions.json')}
    check('API DTOs and permissions resolve',all(a['permission'] in permissions and all(a[k] is None or a[k] in s for k in ['request','response']) for a in api))
    check('Required properties declared',all(set(v.get('required',[]))<=set(v.get('properties',{})) for v in s.values()))
    check('State transitions and terminal sets consistent',all(all(t['from'] in m['states'] and t['to'] in m['states'] for t in m['transitions']) and set(m['terminal'])<=set(m['states']) for m in states))
    check('DTO state enums agree with state machines',all(set(s[m['entity']]['properties']['state']['enum'])==set(m['states']) for m in states if m['entity'] in s))
    check('Assessor supplement response cannot contain draft answer','answer' not in s['AssessmentAttemptMetadata']['properties'])
    meeting=next(m for m in states if m['entity']=='Meeting')
    check('No direct OPEN to ENDED transition',not any(t['from']=='OPEN' and t['to']=='ENDED' for t in meeting['transitions']))
    check('ENDING persisted and not terminal','ENDING' in meeting['states'] and 'ENDING' not in meeting['terminal'])
    delivery=next(m for m in states if m['entity']=='NotificationDelivery')
    check('LEASED can suppress or reclaim',all(any(t['from']=='LEASED' and t['to']==target for t in delivery['transitions']) for target in ['SUPPRESSED','RETRY','DEAD']))
    check('Public result excludes internalNote','internalNote' not in s['ScreeningResult']['properties'] and 'internalNote' in s['StaffScreeningResult']['properties'])
    check('Case/result versions cannot be confused',set(s['PublishScreeningResult']['required'])=={'expectedCaseVersion','expectedResultVersion','reasonCode','decisionRef'})
    check('Cursor has separate own version','readCursorVersion' in s['Conversation']['required'])
    check('Preference GET and response version',any(a['id']=='API84' and a['method']=='GET' for a in api) and 'version' in s['NotificationPreferences']['required'])
    check('Template creation independent of plan','enterpriseOrgId' in s['AssessmentTemplateInput']['required'] and all(a['permission']=='SCREEN_TEMPLATE_MANAGE' for a in api if a['id'] in ['API28','API29','API82']))
    check('No NEEDS_CHANGES edit in place',not any(t['from']=='NEEDS_CHANGES' and t['to']=='UNDER_REVIEW' for m in states if m['entity']=='FreelanceProjectRevision' for t in m['transitions']))
    check('Unapproved product decisions remain pending',all(x['status']=='PROPOSED_NOT_APPROVED' for x in read('product-decisions-pending.json')))
    if (directory/'PRODUCT_APPROVAL.json').exists():
        check('Approved product decisions bind to receipt',set(read('PRODUCT_APPROVAL.json')['approvedDecisionIds'])=={x['id'] for x in read('product-decisions.json') if x['status']=='USER_CONFIRMED'} and not read('product-decisions-pending.json'))
    check('Retention remains undecided',read('migration-and-retention.json')['retention']['businessContent']=='UNDECIDED_NO_AUTOMATIC_PURGE')
    check('Supplement submit preserves history','latestSubmissionVersion' in s['AssessmentAttempt']['required'] and 'AssessmentSubmission' in s)
    check('Reply and mention typed and bounded',s['MessageInput']['properties']['mentionUserIds']['maxItems']==20 and s['MessageInput']['properties']['mentionUserIds']['uniqueItems'])
    trace=read('traceability.json');requirements={t['requirement'] for t in trace}
    check('All API requirement references resolve',all(set(a['fr'].split(','))<=requirements for a in api))
    check('Traceability includes every API for each FR',all(set(t['apis'])=={a['id'] for a in api if t['requirement'] in a['fr'].split(',')} for t in trace))
    check('Delta runtime cases remain unexecuted',all(t['executionStatus']=='NOT_EXECUTED_RUNTIME_ACCEPTANCE' and t['requirement'] in requirements for t in read('technical-delta-tests.json')))
    # Actual validator examples include malformed/unknown/private properties.
    uid='11111111-1111-4111-8111-111111111111';now='2026-12-04T09:00:00Z'
    examples=[
        ('ReadCursor',{'expectedVersion':2,'throughSequence':8},True),
        ('ReadCursor',{'throughSequence':8},False),
        ('ReadCursor',{'expectedVersion':2,'throughSequence':-1},False),
        ('NotificationPreferences',{'importantEmail':True,'chatDigest':False,'digestMinutes':15,'version':0},True),
        ('NotificationPreferences',{'importantEmail':True,'chatDigest':False,'digestMinutes':15},False),
        ('NotificationPreference',{'expectedVersion':0,'importantEmail':True,'chatDigest':True,'digestMinutes':15},True),
        ('NotificationPreference',{'expectedVersion':0,'importantEmail':True,'chatDigest':True,'digestMinutes':30},False),
        ('PublishScreeningResult',{'expectedCaseVersion':3,'expectedResultVersion':2,'reasonCode':'PUBLISH','decisionRef':'review-1'},True),
        ('PublishScreeningResult',{'expectedVersion':3,'reasonCode':'PUBLISH','decisionRef':'review-1'},False),
        ('PublishScreeningResult',{'expectedCaseVersion':3,'reasonCode':'PUBLISH','decisionRef':'review-1'},False),
        ('MessageInput',{'clientMessageId':uid,'text':'Hello','fileIds':[],'replyToMessageId':None,'mentionUserIds':[uid]},True),
        ('MessageInput',{'clientMessageId':uid,'text':'Hello','fileIds':[],'replyToMessageId':None,'mentionUserIds':[uid,uid]},False),
        ('MessageInput',{'clientMessageId':uid,'text':None,'fileIds':[],'replyToMessageId':None,'mentionUserIds':[]},False),
        ('MessageInput',{'clientMessageId':uid,'text':'Hello','fileIds':[],'replyToMessageId':'not-a-uuid','mentionUserIds':[]},False),
        ('Answer',{'kind':'TEXT','text':'solution'},True),
        ('Answer',{'kind':'URL','url':'https://example.test/answer','note':None},True),
        ('Answer',{'kind':'URL','url':'http://example.test/answer','note':None},False),
        ('Answer',{'kind':'FILES','fileIds':[uid],'note':None},True),
        ('Answer',{'kind':'FILES','fileIds':[uid,uid],'note':None},False),
        ('Answer',{'kind':'TEXT','text':'solution','fileIds':[uid]},False),
        ('SupplementRequestInput',{'expectedVersion':2,'expectedCaseVersion':4,'submissionId':uid,'dueAt':now,'comment':'Add evidence'},True),
        ('SupplementRequestInput',{'expectedVersion':2,'submissionId':uid,'dueAt':now,'comment':'Add evidence'},False),
        ('AgreementResumeInput',{'expectedVersion':2,'reasonCode':'REVISION'},True),
        ('AgreementResumeInput',{},False),
    ]
    result={'id':uid,'screeningCaseId':uid,'outcome':'PASS','feedback':'ok','revision':1,'publishedAt':now,'version':2,'caseVersion':4}
    if 'correctionPending' in s['ScreeningResult']['properties']:
        result.update(supersedesResultId=None,correctionPending=False,effectiveForDecision=True)
    examples += [('ScreeningResult',result,True),('ScreeningResult',{**result,'internalNote':'private'},False)]
    template={'title':'task','instructions':'Build a report','durationMinutes':60,'answerMode':'TEXT','criteria':['correctness'],'enterpriseOrgId':uid,'schoolOrgId':uid}
    examples += [('AssessmentTemplateInput',template,True),('AssessmentTemplateInput',{k:v for k,v in template.items() if k!='enterpriseOrgId'},False)]
    for index,(name,payload,expected) in enumerate(examples,1):
        validator=Draft202012Validator({**root,'$ref':'#/components/schemas/'+name},format_checker=FormatChecker())
        ok=validator.is_valid(payload)
        check('Example%02d %s %s'%(index,name,'accept' if expected else 'reject'),ok==expected)
    return {'status':'CONTRACT_STRUCTURE_AND_EXAMPLES_PASS','checks':checks,'counts':{'schemas':len(s),'apis':len(api),'examples':len(examples),'checks':len(checks)},
            'validators':{'jsonschema':'4.26.0','openapi-spec-validator':'0.9.0'},
            'limitations':['Design checks and payload examples only; no application authorization/concurrency/provider/runtime test performed by this verifier.','Approval is read from a separate scoped user receipt; this verifier does not confer approval, deploy or QA acceptance.']}

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('directory',type=Path);p.add_argument('--report',type=Path,required=True)
    args=p.parse_args();result=verify(args.directory);args.report.parent.mkdir(parents=True,exist_ok=True)
    args.report.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
    print(json.dumps({'status':result['status'],**result['counts']}))
