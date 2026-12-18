import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

// Read-only consistency checker. Not an external OpenAPI validator, SQL engine or API test.
const here=path.dirname(fileURLToPath(import.meta.url));
const root=path.resolve(here,'../../../..');
const read=file=>fs.readFileSync(file,'utf8');
const load=name=>JSON.parse(read(path.join(here,name)));
const sha=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
let checks=0;
function check(name,ok){checks++;if(!ok)throw new Error('Contract document check failed: '+name);}
function at(file){const p=path.resolve(root,file);check('local path '+file,p.startsWith(root+path.sep));return p;}
const schemas=load('schemas.json'),defs=schemas.$defs,api=load('openapi.json'),ops=load('operations.json');
const permissions=load('permissions.json'),trace=load('TRACEABILITY.json'),sources=load('SOURCES.json');
const policy=load('policy.json'),states=load('states.json'),audit=load('AUDIT_ERRORS.json');
const extra=load('ACCEPTANCE.json'),examples=load('examples.json'),delivery=load('DELIVERY.json');
const approved=JSON.parse(read(at('docs/srs/extensions/organization-network-v1.0/TRACEABILITY.json')));
const srsCases=JSON.parse(read(at(trace.srsAcceptance)));
check('correct version/status',api.openapi==='3.1.0'&&api.info.version==='1.0.0'&&delivery.status==='G1_SPECIFIED_PENDING_IMPLEMENTATION');
check('approval remains by delegation',sources.srsApprovalStatus==='APPROVED_FOR_CONTRACT_DESIGN_BY_DELEGATION'&&delivery.userDirectSignatureClaimed===false);
check('not runtime acceptance',delivery.applicationImplementedByThisTask===false&&delivery.runtimeTestsRun===false&&delivery.qaAcceptance===false&&delivery.providerLiveCalled===false&&delivery.deployed===false);
const ids=ops.map(o=>o.operationId),keys=ops.map(o=>o.method+' '+o.path);
check('unique operations',new Set(ids).size===ids.length&&new Set(keys).size===keys.length&&ids.length===101);
const apiOps=Object.entries(api.paths).flatMap(([p,methods])=>Object.entries(methods).map(([m,o])=>({path:p,method:m,...o})));
check('OpenAPI exact operation set',apiOps.length===ops.length&&apiOps.every(o=>ids.includes(o.operationId)));
check('cookie auth unchanged',api.components.securitySchemes.cookieAuth.type==='apiKey'&&api.components.securitySchemes.cookieAuth.in==='cookie'&&api.components.securitySchemes.cookieAuth.name==='SESSION');
function walk(value,fn){if(value&&typeof value==='object'){fn(value);for(const child of Object.values(value))walk(child,fn);}}
walk(schemas,node=>{if(node.$ref)check('schema reference '+node.$ref,node.$ref.startsWith('#/$defs/')&&Boolean(defs[node.$ref.slice(8)]));});
walk(api,node=>{if(node.$ref){const parts=node.$ref.replace(/^#\//,'').split('/');let target=api;for(const part of parts)target=target?.[part];check('OpenAPI reference '+node.$ref,node.$ref.startsWith('#/')&&target!==undefined);}});
for(const o of ops){
  check('request schema '+o.operationId,o.request===null||Boolean(defs[o.request]));
  check('response schema '+o.operationId,o.response===null||Boolean(defs[o.response]));
  const wire=api.paths[o.path][o.method];
  check('wire operation '+o.operationId,wire.operationId===o.operationId&&wire.responses[String(o.successStatus)]);
  const paths=[...o.path.matchAll(/\{([^}]+)\}/g)].map(m=>m[1]);
  check('path params '+o.operationId,paths.every(p=>wire.parameters.some(q=>q.name===p&&q.in==='path'&&q.required===true)));
  if(o.origin!=='INHERITED_SPECIFIED'){
    check('guard '+o.operationId,Boolean(permissions.guards[o.guard]));
    check('authenticated network API '+o.operationId,wire.security?.some(s=>Array.isArray(s.cookieAuth)));
    check('network requirement '+o.operationId,o.requirements.length>0&&o.requirements.every(id=>approved.requirements.some(r=>r.id===id)));
    if(o.method!=='get')check('CSRF '+o.operationId,wire.parameters.some(p=>p.name==='X-CSRF-TOKEN'&&p.in==='header'&&p.required));
    if(o.idempotency)check('ledger key '+o.operationId,wire.parameters.some(p=>p.name==='Idempotency-Key'&&p.required));
    if(o.workspaceHeader)check('workspace header '+o.operationId,wire.parameters.some(p=>p.name==='X-Organization-Id'&&p.required));
  }
}
check('133 effective schemas',Object.keys(defs).length===133);
const refs=trace.requirements.map(r=>r.id);
check('65 requirements exact',refs.length===65&&new Set(refs).size===65&&approved.requirements.every(r=>refs.includes(r.id)));
for(const r of trace.requirements){
  const old=approved.requirements.find(o=>o.id===r.id);
  check('requirement owner '+r.id,r.owner===old.owner);
  check('designed tests preserved '+r.id,JSON.stringify(r.acceptanceIds)===JSON.stringify(old.acceptanceIds)&&r.acceptanceIds.every(id=>srsCases.cases.some(c=>c.id===id)));
  check('implementation surface '+r.id,r.operations.length>0||r.inheritedOperations?.length>0||r.surfaces?.length>0);
  check('operation mapping '+r.id,[...r.operations,...(r.inheritedOperations||[])].every(id=>ids.includes(id)));
  check('status '+r.id,r.implementationStatus==='NOT_IMPLEMENTED_BY_THIS_CONTRACT'&&r.runtimeStatus==='NOT_RUN');
  if(r.section){const [name,anchor]=r.section.split('#');const text=read(path.join(here,name));const anchors=[...text.matchAll(/^#{1,6} (.+)$/gm)].map(m=>m[1].toLowerCase().replace(/[^\p{L}\p{N} _-]/gu,'').replaceAll(' ','-'));check('section link '+r.id,!anchor||anchors.includes(anchor));}
}
check('36 lifecycle requirements retained',trace.inheritedRequirements.length===36&&approved.inheritedLifecycleRequirementIds.every(id=>trace.inheritedRequirements.includes(id)));
check('130 SRS cases and 7 E2E unrun',srsCases.cases.length===130&&srsCases.endToEndScenarios.length===7&&[...srsCases.cases,...srsCases.endToEndScenarios].every(c=>c.runtimeStatus==='NOT_RUN'&&c.evidence===null));
check('30 contract cases unrun',extra.cases.length===30&&new Set(extra.cases.map(c=>c.id)).size===30&&extra.cases.every(c=>refs.includes(c.requirement)&&c.runtimeStatus==='NOT_RUN'&&c.evidence===null));
check('8 unique new permissions not runtime',permissions.added.length===8&&new Set(permissions.added.map(p=>p.code)).size===8&&permissions.added.every(p=>p.runtimeCatalogImplemented===false));
check('new policies not overwrite old',policy.applications.newPolicyIds.join(',')==='ORG-DEMO-2,ORG-OPERATIONAL-2'&&defs.ApplicationData.properties.policyVersion.enum.includes('ORG-OPERATIONAL-1'));
check('approved connection bounds',policy.connection.expirySeconds===2592000&&policy.connection.declinedCooldownSeconds===604800&&policy.connection.newPerSenderRolling86400Seconds===10&&policy.connection.reminderOffsetsSeconds.join(',')==='604800,1814400');
check('dual/emergency approved bounds',policy.sensitive.reviewDueSeconds===86400&&policy.sensitive.overdueAutoLift===false&&policy.sensitive.emergencyMayGrant===false);
check('reviewers can inspect typed plan and evidence',defs.NetSensitiveDecisionDetail.required.includes('plan')&&defs.NetSensitiveDecisionDetail.required.includes('evidenceRefs')&&defs.NetEmergencyDetail.required.includes('reason')&&defs.NetEmergencyDetail.required.includes('evidenceRefs'));
check('file bounds',policy.files.profile.maxBytes===2097152&&policy.files.submission.maxBytes===20971520&&policy.files.submission.maxCount===20);
check('check history limits',policy.checks.attemptsPerGeneration===4&&policy.checks.retryDelaysSeconds.join(',')==='30,120,600'&&policy.checks.leaseSeconds===120);
check('production purge safe default',policy.retention.productionPurge==='DRY_RUN_UNTIL_APPROVED_RETENTION_POLICY'&&policy.retention.referencedFilesPurge===false);
check('finite exact connection transition set',states.transitions.filter(t=>t.entity==='connection').length===11&&states.transitions.filter(t=>t.entity==='connection'&&t.event==='EXPIRE').every(t=>t.from!=='ACCEPTED'));
check('audit and error registry unique',new Set(audit.events.map(e=>e.action)).size===audit.events.length&&new Set(audit.errors.map(e=>e.code)).size===audit.errors.length);
const ports=load('ports.json').ports;
check('typed internal ports unique',new Set(ports.map(p=>p.name)).size===ports.length&&ports.every(p=>p.visibility==='INTERNAL_ONLY_NOT_HTTP'&&p.transaction.length>0));
// Subset used by this bundle: $ref, type, enum/const, anyOf/oneOf, object/array/scalar bounds and formats.
function valid(schema,value,depth=0){
  if(depth>60)return false;
  if(schema.$ref)return valid(defs[schema.$ref.slice(8)],value,depth+1);
  if(schema.anyOf&&!schema.anyOf.some(s=>valid(s,value,depth+1)))return false;
  if(schema.oneOf&&schema.oneOf.filter(s=>valid(s,value,depth+1)).length!==1)return false;
  if(schema.const!==undefined&&JSON.stringify(schema.const)!==JSON.stringify(value))return false;
  if(schema.enum&&!schema.enum.includes(value))return false;
  const type=schema.type;
  if(type==='null')return value===null;
  if(type==='object'){
    if(value===null||Array.isArray(value)||typeof value!=='object')return false;
    if((schema.required||[]).some(k=>!Object.hasOwn(value,k)))return false;
    if(schema.additionalProperties===false&&Object.keys(value).some(k=>!Object.hasOwn(schema.properties,k)))return false;
    return Object.entries(schema.properties).every(([k,s])=>!Object.hasOwn(value,k)||valid(s,value[k],depth+1));
  }
  if(type==='array'){
    if(!Array.isArray(value)||value.length<(schema.minItems||0)||value.length>(schema.maxItems??Infinity))return false;
    if(schema.uniqueItems&&new Set(value.map(v=>JSON.stringify(v))).size!==value.length)return false;
    return value.every(v=>valid(schema.items,v,depth+1));
  }
  if(type==='integer')return Number.isSafeInteger(value)&&value>=(schema.minimum??-Infinity)&&value<=(schema.maximum??Infinity);
  if(type==='boolean')return typeof value==='boolean';
  if(type==='string'){
    if(typeof value!=='string'||[...value].length<(schema.minLength||0)||[...value].length>(schema.maxLength??Infinity))return false;
    if(schema.pattern&&!new RegExp(schema.pattern,'u').test(value))return false;
    if(schema.format==='uri'){try{new URL(value);}catch{return false;}}
    if(schema.format==='date'&&!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
    if(schema.format==='date-time'&&!Number.isFinite(Date.parse(value)))return false;
    if(schema.format==='email'&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))return false;
    return true;
  }
  return type===undefined;
}
function bodySemantics(name,value){
  if(name==='NetConnectionReply'&&value.decision!=='ACCEPT'&&!value.reason)return false;
  if(name==='NetProfileDraftInput'&&value.data.periods.some(p=>p.startDate>p.endDate))return false;
  if(name==='NetConnectionSend'&&value.data.period.startDate>value.data.period.endDate)return false;
  if(name==='NetSubmissionInput'&&value.url){try{const u=new URL(value.url);if(u.protocol.toLowerCase()!=='https:'||!u.hostname||u.username||u.password)return false;}catch{return false;}}
  return true;
}
check('27 distinct examples',examples.examples.length===27&&new Set(examples.examples.map(e=>e.id)).size===27);
for(const e of examples.examples){
  const ok=valid(defs[e.schema],e.value);
  check('example schema '+e.id,ok===e.schemaValid);
  check('example body constraints '+e.id,(ok&&bodySemantics(e.schema,e.value))===e.semanticValid&&e.runtimeStatus==='NOT_RUN');
}
check('source snapshot no env',sources.envFilesCopied===false&&sources.files.every(f=>!/(^|\/)\.env(?:\.|$)/.test(f.path)));
for(const file of sources.files)check('source unchanged '+file.path,sha(fs.readFileSync(at(file.path)))===file.sha256);
const ddl=read(path.join(here,'schema.contract.sql'));
const tables=[...ddl.matchAll(/^CREATE TABLE (\w+)/gm)].map(m=>m[1]);
check('unique target tables',new Set(tables).size===tables.length&&tables.length>=20);
const inheritedDdl=read(at('docs/contracts/extensions/organization-lifecycle-v1/schema.contract.sql'));
const existing=new Set([...tables,...[...inheritedDdl.matchAll(/^CREATE TABLE (\w+)/gm)].map(m=>m[1]),'users','organizations','memberships','files','enterprise_verifications','verification_tax_checks']);
for(const [,table] of ddl.matchAll(/REFERENCES (\w+)\(/g))check('target FK source '+table,existing.has(table));
check('no duplicated submission persistence',!/^CREATE TABLE internship_submission/m.test(ddl)&&ddl.includes('internship_submission_files'));
check('no numbered migration or destructive DDL',!/^\s*(?:DROP|TRUNCATE|DELETE|UPDATE)\s/mi.test(ddl)&&!ddl.includes('ON DELETE CASCADE'));
const markdown=fs.readdirSync(here).filter(n=>n.endsWith('.md'));
for(const name of markdown){const text=read(path.join(here,name));check('UTF8 '+name,!text.includes('\uFFFD'));check('fences '+name,(text.match(/^```/gm)||[]).length%2===0);
  for(const [,link] of text.matchAll(/\]\(([^)]+)\)/g)){if(/^(?:https?:|mailto:|#)/.test(link))continue;const target=path.resolve(here,link.split('#')[0]);check('link '+name+':'+link,target.startsWith(root+path.sep)&&fs.existsSync(target));}}
const manifest=load('MANIFEST.json');
const packageFiles=fs.readdirSync(here).filter(n=>!['MANIFEST.json','VALIDATION.json'].includes(n)).map(n=>'docs/contracts/extensions/organization-network-v1/'+n);
const expected=[...packageFiles,'scripts/contracts/build_org_network_spec.mjs'];
check('manifest exact file set',manifest.files.length===expected.length&&new Set(manifest.files.map(f=>f.path)).size===expected.length&&expected.every(p=>manifest.files.some(f=>f.path===p)));
for(const file of manifest.files){const raw=fs.readFileSync(at(file.path));check('manifest hash '+file.path,sha(raw)===file.sha256&&raw.length===file.bytes);
  if(/\.(?:md|mjs|json|sql)$/.test(file.path))check('no credentials '+file.path,!/sec_[A-Za-z0-9_-]{16,}|app_[A-Za-z0-9]{16,}|^(?:DB_PASSWORD|DB_ROOT_PASSWORD|BOOTSTRAP_ADMIN_PASSWORD|TAX_LIVE_APP_SECRET)=.+/m.test(raw.toString('utf8')));}
process.stdout.write(JSON.stringify({status:'CONTRACT_DOCUMENT_CONSISTENCY_PASS',version:'1.0.0',checksPassed:checks,operations:ops.length,inheritedOperations:48,extensionOrAmendedOperations:53,schemas:Object.keys(defs).length,newPermissions:permissions.added.length,ownerPorts:ports.length,targetTables:tables.length,requirements:65,inheritedRequirements:36,srsCasesNotRun:130,extraContractCasesNotRun:30,endToEndNotRun:7,dtoExamplesChecked:examples.examples.length,
  scope:'Local refs/schema subset/examples/policy/mappings/source hashes/DDL names only; not external OpenAPI lint or MySQL execution',applicationTestsRun:false,sqlExecuted:false,providerLiveCalled:false,qaAcceptance:false,networkAccessed:false,filesWritten:false},null,2)+'\n');
