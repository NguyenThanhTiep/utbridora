// Read-only document verification. Does not run APIs, DB, migrations or QA cases.
import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';import {execFileSync} from 'node:child_process';import {fileURLToPath} from 'node:url';
const dir=path.dirname(fileURLToPath(import.meta.url)),repo=path.resolve(dir,'../../../..'),root=path.resolve(repo,'../../..'),out=path.join(root,'outputs/partner-directory-contract-review-20261129');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8').replace(/^\uFEFF/,'')),load=n=>read(path.join(dir,n));
const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const checks=[];function ck(name,ok){checks.push({name,satisfied:!!ok});if(!ok)throw Error(name);}
const schemas=load('schemas.json'),api=load('openapi.json'),ops=load('operations.json'),accept=load('acceptance.json'),trace=load('TRACEABILITY.json'),metrics=load('metrics.json');
for(const [name,j] of [['schemas',schemas],['openapi',api]]){let missing=[];function walk(x){if(!x||typeof x!=='object')return;if(x.$ref){let t=j;for(const k of x.$ref.slice(2).split('/'))t=t?.[k];if(!t)missing.push(x.$ref);}for(const v of Object.values(x))walk(v);}walk(j);ck(name+' local refs resolve',missing.length===0);}
ck('operation IDs unique',new Set(ops.map(o=>o.operationId)).size===ops.length);
ck('22 operations',ops.length===22);ck('53 definitions',Object.keys(schemas.$defs).length===53);
for(const o of ops){const x=api.paths[o.path]?.[o.method];ck('OpenAPI operation '+o.operationId,x?.operationId===o.operationId);ck('guard exists '+o.operationId,!!load('permissions.json').guards[o.guard]);ck('request schema '+o.operationId,!o.request||!!schemas.$defs[o.request]);ck('response schema '+o.operationId,o.binary||!!schemas.$defs[o.response]);ck('session required '+o.operationId,x.security?.[0]?.session?.length===0);}
function resolve(ref){return schemas.$defs[ref.split('/').at(-1)];}
// Limited structural evaluator for keywords used by this bundle, not an external JSON Schema/OpenAPI linter.
function valid(s,v){if(s.$ref)return valid(resolve(s.$ref),v);if(s.oneOf)return s.oneOf.filter(x=>valid(x,v)).length===1;if(s.anyOf)return s.anyOf.some(x=>valid(x,v));if(Object.hasOwn(s,'const')&&JSON.stringify(s.const)!==JSON.stringify(v))return false;if(s.enum&&!s.enum.includes(v))return false;
 const t=s.type;if(t==='null')return v===null;if(t==='boolean')return typeof v==='boolean';if(t==='integer'&&(!Number.isSafeInteger(v)))return false;if(t==='number'&&(!Number.isFinite(v)))return false;
 if((t==='integer'||t==='number')&&(s.minimum!==undefined&&v<s.minimum||s.maximum!==undefined&&v>s.maximum))return false;
 if(t==='string'){if(typeof v!=='string')return false;const n=[...v].length;if(s.minLength!==undefined&&n<s.minLength||s.maxLength!==undefined&&n>s.maxLength)return false;if(s.pattern&&!new RegExp(s.pattern,'u').test(v))return false;if(s.format==='date'&&!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;if(s.format==='date-time'&&!Number.isFinite(Date.parse(v)))return false;}
 if(t==='array'){if(!Array.isArray(v))return false;if(s.minItems!==undefined&&v.length<s.minItems||s.maxItems!==undefined&&v.length>s.maxItems)return false;if(s.uniqueItems&&new Set(v.map(x=>JSON.stringify(x))).size!==v.length)return false;if(s.items&&!v.every(x=>valid(s.items,x)))return false;}
 if(t==='object'){if(v===null||typeof v!=='object'||Array.isArray(v))return false;if(s.required?.some(k=>!Object.hasOwn(v,k)))return false;if(s.additionalProperties===false&&Object.keys(v).some(k=>!Object.hasOwn(s.properties,k)))return false;for(const [k,x] of Object.entries(v))if(s.properties?.[k]&&!valid(s.properties[k],x))return false;}
 return true;}
for(const ex of load('examples.json').examples)ck('schema example '+ex.id,valid(schemas.$defs[ex.schema],ex.value)===ex.valid);
ck('early DTO lacks contacts and source private IDs',!Object.hasOwn(schemas.$defs.DiscoveryProfile.properties,'contacts')&&!JSON.stringify(schemas.$defs.Signal).includes('sourceRef'));
ck('hidden metric is null only',schemas.$defs.MetricHidden.properties.value.type==='null');
ck('deferred numeric branch absent',schemas.$defs.MetricAvailable.properties.metricKey.const==='platformActivatedSince');
ck('87 acceptance cases unique and NOT_RUN',accept.cases.length===87&&new Set(accept.cases.map(c=>c.id)).size===87&&accept.cases.every(c=>c.status==='NOT_RUN'));
ck('future AI case excluded',!accept.cases.some(c=>c.id==='DP-AC-45')&&trace.backlog.ai==='OUT_OF_CURRENT_DELTA');
ck('113 inherited requirements unique',trace.inheritedRequirements.length===113&&new Set(trace.inheritedRequirements.map(r=>r.id)).size===113);
for(const d of trace.decisions){ck('decision cases '+d.id,d.caseIds.length>0&&d.caseIds.every(id=>accept.cases.some(c=>c.id===id)));ck('decision operations '+d.id,d.operationIds.every(id=>ops.some(o=>o.operationId===id)));ck('decision mapped to delivery '+d.id,d.workPackages.length>0);}
ck('5 metric definitions, only two source-ready',metrics.metrics.length===5&&metrics.metrics.filter(m=>m.classification.startsWith('READY')).length===2);
const spec=path.join(repo,'docs/srs/extensions/ORGANIZATION_NETWORK_SRS_v1.1_REVIEW_03.md'),srs=fs.readFileSync(spec,'utf8');
ck('SRS review03 status correct',srs.includes('PRODUCT_DECIDED_CONTRACT_PENDING')&&!srs.includes('| Trạng thái | REVIEW_02_NOT_EFFECTIVE'));
ck('SRS 8.3 no target authority gate',srs.includes('Không yêu cầu người đã publish còn mandate hoặc target còn primary'));
ck('SRS all NET requirements retained',trace.inheritedRequirements.filter(r=>r.id.startsWith('NET-')).every(r=>srs.includes('| '+r.id+' |')));
for(const f of load('SOURCES.json').sources)ck('source preserved '+f.path,sha(path.join(repo,f.path))===f.sha256);
const prior=read(path.join(root,'outputs/partner-directory-review-02-20261129/REVIEW_RECEIPT.json'));
for(const f of prior.artifacts)ck('review02 preserved '+path.basename(f.path),sha(f.path)===f.sha256);
const base=read(path.join(repo,'docs/contracts/extensions/organization-network-v1/MANIFEST.json'));
for(const f of base.files)ck('sealed contract preserved '+f.path,sha(path.join(repo,f.path))===f.sha256);
const b2=read(path.join(repo,'docs/implementation/organization-network/BATCH_02_RESULT.json'));
for(const f of b2.sourceFiles)ck('application source preserved '+f.path,sha(path.join(repo,f.path))===f.sha256);
const modified=execFileSync('git',['-c','safe.directory='+repo.replaceAll('\\','/'),'ls-files','--modified','--others','--exclude-standard'],{cwd:repo,encoding:'utf8'}).trim().split(/\r?\n/).filter(p=>/^(src\/|web-demo\/src\/|web-demo\/tests\/|web-demo\/nginx\.conf$|pom\.xml$)/.test(p));
ck('application path set unchanged',JSON.stringify([...new Set(modified)].sort())===JSON.stringify(b2.sourceFiles.map(f=>f.path).sort()));
for(const n of ['01','02']){const p=path.join(root,'outputs/organization-onboarding-batch-'+n+'-20261129');for(const f of read(path.join(p,'ARTIFACTS.json')))ck('batch '+n+' preserved '+f.file,sha(path.join(p,f.file))===f.sha256);}
const plan=read(path.join(repo,'docs/implementation/organization-network/IMPLEMENTATION_BATCHES.json'));
ck('four batches preserved, 3/4 NOT_STARTED',plan.batches.length===4&&plan.batches.slice(2).every(b=>b.status==='NOT_STARTED'));
ck('source .env absent',!fs.existsSync(path.join(repo,'.env.local')));
const files=[...fs.readdirSync(dir).filter(n=>n.endsWith('.md')).map(n=>path.join(dir,n)),spec,path.join(out,'README.md')];
const missing=[];for(const f of files)for(const m of fs.readFileSync(f,'utf8').matchAll(/\]\(([^)]+)\)/g)){if(/^(https?:|#)/.test(m[1]))continue;const p=path.resolve(path.dirname(f),m[1].split('#')[0]);if(!fs.existsSync(p)&&!['MANIFEST.json','REVIEW_RECEIPT.json','DOCUMENT_REVIEW_CHECKS.json'].includes(path.basename(p)))missing.push({file:f,target:p});}
ck('Markdown links resolve',missing.length===0);
const render=read(path.join(out,'MOCKUP_RENDER_REVIEW.json'));ck('32 design renders only',render.renders.length===32&&!render.qaCasesExecuted&&!render.applicationCodeExecuted&&!render.backendUsed);
ck('render no HTTP JS errors or horizontal overflow',render.pageErrors.length===0&&render.httpRequests.length===0&&render.renders.every(r=>!r.horizontalOverflow));
if(fs.existsSync(path.join(dir,'MANIFEST.json')))for(const f of load('MANIFEST.json').files)ck('RC1 sealed file '+f.file,sha(path.join(dir,f.file))===f.sha256);
const result={status:'DOCUMENT_CONSISTENCY_ONLY_NOT_QA',checks,checkCount:checks.length,externalOpenApiLinterRun:false,fullJsonSchemaValidatorRun:false,mysqlDdlExecuted:false,qaCasesExecuted:false,applicationSourceFilesPreserved:b2.sourceFiles.length,missingLinks:missing};
if(process.argv.includes('--json'))console.log(JSON.stringify(result,null,2));else console.log(JSON.stringify({status:result.status,checks:checks.length,qaCasesExecuted:false,sourceFilesPreserved:b2.sourceFiles.length}));
