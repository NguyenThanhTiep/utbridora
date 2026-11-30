// Read-only final document verification. No application, DB, provider, SMTP or QA execution.
import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';import {execFileSync} from 'node:child_process';import {fileURLToPath} from 'node:url';
const dir=path.dirname(fileURLToPath(import.meta.url)),repo=path.resolve(dir,'../../../..'),root=path.resolve(repo,'../../..'),out=path.join(root,'outputs/partner-directory-contract-rc2-review-20261129');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8').replace(/^\uFEFF/,'')),load=n=>read(path.join(dir,n)),h=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const checks=[];function ck(name,ok){checks.push({name,satisfied:!!ok});if(!ok)throw Error(name);}
const ext=read(path.join(out,'EXTERNAL_DOCUMENT_AUDIT.json'));
ck('complete external document audit no errors',ext.errors.length===0&&ext.operationCount===22&&ext.schemaCount===53&&ext.checks.every(x=>x.status==='PASS'));
for(const [n,sha] of Object.entries(ext.validatedFileHashes))ck('external validation binds bytes '+n,h(path.join(dir,n))===sha);
for(const [name,j] of [['schemas',load('schemas.json')],['openapi',load('openapi.json')]]){let missing=[];function walk(x){if(!x||typeof x!=='object')return;if(x.$ref){let t=j;for(const k of x.$ref.slice(2).split('/'))t=t?.[k];if(!t)missing.push(x.$ref);}Object.values(x).forEach(walk);}walk(j);ck(name+' local refs',!missing.length);}
const ops=load('operations.json'),schemas=load('schemas.json').$defs,api=load('openapi.json');ck('22 distinct operations',ops.length===22&&new Set(ops.map(o=>o.operationId)).size===22);ck('53 schema declarations',Object.keys(schemas).length===53);
const apiReview=read(path.join(out,'API_REVIEW_MATRIX.json'));ck('all22 operations audited',apiReview.rows.length===22&&apiReview.rows.every(x=>x.status==='PASS_SPEC_REVIEW'));
const schemaReview=read(path.join(out,'SCHEMA_REVIEW_MATRIX.json'));ck('all53 schemas audited and component-identical',schemaReview.rows.length===53&&schemaReview.rows.every(x=>x.draft202012==='PASS'&&x.openApiComponentIdentical));
const legacy=read(path.join(out,'LEGACY_ENDPOINT_REVIEW.json'));ck('101 legacy operations,17 explicit overlays',legacy.rows.length===101&&legacy.changedOperationCount===17);
const ddl=read(path.join(out,'DDL_REVIEW.json'));ck('19 declared FK dependencies resolve, no MySQL run',ddl.foreignKeys.length===19&&ddl.foreignKeys.every(x=>x.resolved)&&!ddl.mysqlExecuted);
ck('effective receiver drives list and filter',load('policy.json').effectiveReception.source==='ConnectionReceiverReadinessPort.current'&&load('policy.json').effectiveReception.draftPreferenceIsNotPublicReadiness===true);
ck('rate60/rolling60 and page25/100 unchanged',load('policy.json').readBudget.maxRequests===60&&load('policy.json').readBudget.windowSeconds===60&&load('policy.json').page.default===25&&load('policy.json').page.max===100);
ck('common Error envelope',Object.keys(schemas.Error.properties).join(',')==='errorCode,error,message,requestId,fieldErrors,retryAfterSeconds');
ck('idempotency UUID on every command',ops.filter(o=>o.idempotency).every(o=>api.paths[o.path][o.method].parameters.find(p=>p.name==='Idempotency-Key')?.schema.$ref==='#/components/schemas/UUID'));
const ac=load('acceptance.json');ck('96 cases remain NOT_RUN',ac.cases.length===96&&new Set(ac.cases.map(c=>c.id)).size===96&&ac.cases.every(c=>c.status==='NOT_RUN'));
const trace=load('TRACEABILITY.json');ck('113 requirement allocations retained',trace.inheritedRequirements.length===113&&new Set(trace.inheritedRequirements.map(x=>x.id)).size===113);
ck('AI/bookmark excluded',trace.backlog.ai==='OUT_OF_CURRENT_DELTA'&&trace.backlog.bookmark==='OUT_OF_CURRENT_DELTA');
for(const q of trace.decisions)ck('decision trace '+q.id,q.caseIds.every(id=>ac.cases.some(c=>c.id===id))&&q.productStatus==='USER_APPROVED');
const render=read(path.join(out,'MOCKUP_RENDER_REVIEW.json'));ck('36 renders without overflow errors or HTTP',render.renders.length===36&&render.renders.every(x=>!x.horizontalOverflow)&&!render.pageErrors.length&&!render.httpRequests.length);
ck('render only, not backend or QA',!render.qaCasesExecuted&&!render.applicationCodeExecuted&&!render.backendUsed);
ck('render binds current mockup HTML bytes',render.mockupSha256===h(path.join(out,'mockup.html')));
const observation=read(path.join(out,'MOCKUP_DESIGN_OBSERVATIONS.json'));ck('receiving/filter/preview design observations',observation.observations.every(x=>x.satisfied)&&!observation.qaCasesExecuted);
for(const f of load('SOURCES.json').sources)ck('source preserved '+f.path,h(path.join(repo,f.path))===f.sha256);
const rc1=path.join(repo,'docs/contracts/extensions/partner-directory-v1.1-delta-rc1');ck('RC1 manifest byte-preserved',h(path.join(rc1,'MANIFEST.json'))===load('SOURCES.json').previousRc1ManifestSha256);
for(const n of ['partner-directory-contract-review-20261129','partner-directory-review-02-20261129'])for(const f of read(path.join(root,'outputs',n,'REVIEW_RECEIPT.json')).artifacts)ck(n+' artifact '+path.basename(f.path),h(f.path)===f.sha256);
for(const f of read(path.join(repo,'docs/contracts/extensions/organization-network-v1/MANIFEST.json')).files)ck('sealed baseline '+f.path,h(path.join(repo,f.path))===f.sha256);
const b2=read(path.join(repo,'docs/implementation/organization-network/BATCH_02_RESULT.json'));
for(const f of b2.sourceFiles)ck('app unchanged '+f.path,h(path.join(repo,f.path))===f.sha256);
const git=execFileSync('git',['-c','safe.directory='+repo.replaceAll('\\','/'),'ls-files','--modified','--others','--exclude-standard'],{cwd:repo,encoding:'utf8'}).trim().split(/\r?\n/).filter(p=>/^(src\/|web-demo\/src\/|web-demo\/tests\/|web-demo\/nginx\.conf$|pom\.xml$)/.test(p));ck('app path set unchanged',JSON.stringify([...new Set(git)].sort())===JSON.stringify(b2.sourceFiles.map(f=>f.path).sort()));
for(const n of ['01','02']){const p=path.join(root,'outputs/organization-onboarding-batch-'+n+'-20261129');for(const f of read(path.join(p,'ARTIFACTS.json')))ck('batch '+n+' '+f.file,h(path.join(p,f.file))===f.sha256);}
const plan=read(path.join(repo,'docs/implementation/organization-network/IMPLEMENTATION_BATCHES.json'));ck('batches3/4 not started',plan.batches.length===4&&plan.batches.slice(2).every(b=>b.status==='NOT_STARTED'));
const missing=[];for(const p of [...fs.readdirSync(dir).filter(n=>n.endsWith('.md')).map(n=>path.join(dir,n)),...fs.readdirSync(out).filter(n=>n.endsWith('.md')).map(n=>path.join(out,n))])for(const m of fs.readFileSync(p,'utf8').matchAll(/\]\(([^)]+)\)/g)){if(/^(https?:|#)/.test(m[1]))continue;const target=path.resolve(path.dirname(p),m[1].split('#')[0]);if(!fs.existsSync(target)&&!['MANIFEST.json','REVIEW_RECEIPT.json','DOCUMENT_REVIEW_CHECKS.json'].includes(path.basename(target)))missing.push({file:p,target});}ck('all local review links resolve',!missing.length);
if(fs.existsSync(path.join(dir,'MANIFEST.json')))for(const f of load('MANIFEST.json').files)ck('RC2 hash '+f.file,h(path.join(dir,f.file))===f.sha256);
const result={status:'PASS_SPEC_REVIEW_NOT_RUNTIME_QA',checkCount:checks.length,checks,externalChecks:ext.checks.length,qaCasesExecuted:false,applicationSourceFilesPreserved:b2.sourceFiles.length,mysqlExecuted:false,missingLinks:missing};console.log(process.argv.includes('--json')?JSON.stringify(result,null,2):JSON.stringify({...result,checks:undefined}));
