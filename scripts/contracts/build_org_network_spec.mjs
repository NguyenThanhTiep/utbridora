import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

// Documentation generator only. No SQL, application, network or old generator execution.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const base = 'docs/contracts/extensions/organization-lifecycle-v1';
const dir = 'docs/contracts/extensions/organization-network-v1';
const out = path.join(root, dir);
const srsDir = 'docs/srs/extensions/organization-network-v1.0';
const load = file => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
const bytes = file => fs.readFileSync(path.join(root, file));
const sha = data => crypto.createHash('sha256').update(data).digest('hex');
const save = (name, value) => fs.writeFileSync(path.join(out, name), JSON.stringify(value, null, 2) + '\n', 'utf8');
const trace = load(srsDir + '/TRACEABILITY.json');
const approval = load(srsDir + '/DESIGN_APPROVAL.json');
for (const file of approval.artifacts) if (sha(bytes(file.path)) !== file.sha256) throw new Error('Approved source changed: ' + file.path);
fs.mkdirSync(out, { recursive: true });
const inheritedSchemas = load(base + '/schemas.json').$defs;
const inheritedOpenApi = load(base + '/openapi.json');
const defs = structuredClone(inheritedSchemas);
const ref = name => ({ $ref: '#/$defs/' + name });
const str = (max, min = 1) => ({ type: 'string', minLength: min, maxLength: max });
const en = (...values) => ({ type: 'string', enum: values });
const arr = (items, max = 20, min = 0) => ({ type: 'array', items, minItems: min, maxItems: max });
const unique = (items, max = 20, min = 0) => ({ ...arr(items, max, min), uniqueItems: true });
const nullable = schema => ({ anyOf: [schema, { type: 'null' }] });
const obj = (properties, required = Object.keys(properties)) => ({ type: 'object', additionalProperties: false, properties, required });
const V = ref('Version'), U = ref('UUID'), I = ref('Instant');
const integer = (min, max = 9007199254740991) => ({ type: 'integer', minimum: min, maximum: max });
const ids = (max = 20, min = 0) => unique(U, max, min);
const textList = (max, length = 200) => unique(str(length), max);
const https = { ...str(2048), format: 'uri', pattern: '^https://[^\\s@]+$' };
const hash = { type: 'string', pattern: '^[a-f0-9]{64}$' };
const orgType = en('UNIVERSITY', 'ENTERPRISE');
const connectionState = en('PENDING', 'NEEDS_INFORMATION', 'ACCEPTED', 'DECLINED', 'WITHDRAWN', 'EXPIRED', 'CLOSED');
const reviewState = en('DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'NEEDS_INFORMATION', 'RESOLVED', 'DISMISSED');
defs.NetConnectionConflictError=obj({...defs.Error.properties,errorCode:{type:'string',const:'CONNECTION_EXISTS'},error:{type:'string',const:'CONNECTION_EXISTS'},existingId:U});
defs.ApplicationData.properties.policyVersion.enum.push('ORG-DEMO-2', 'ORG-OPERATIONAL-2');
for (const name of ['DecisionInput', 'SuspendInput', 'RevokeInput']) {
  if (!defs[name]) throw new Error('Missing inherited schema ' + name);
  defs[name].properties.approvalId = { ...nullable(U), description: 'Optional for wire compatibility. Sensitive effects require an APPLIED matching dual-review receipt; omission never bypasses review.' };
}
defs.NetVersion = obj({ expectedVersion: V });
defs.NetReason = obj({ expectedVersion: V, reason: str(1000) });
defs.NetCodeRef = obj({ namespace: str(64), code: str(64) });
defs.NetPeriod = obj({ startDate: ref('Date'), endDate: ref('Date') });
defs.NetContact = obj({ label: str(100), kind: en('EMAIL', 'PHONE', 'WEBSITE'), value: str(2048) });
defs.NetProfileData = obj({ summary: str(300), description: str(5000), conditions: str(3000, 0),
  locationCodes: textList(20, 64), sectorRefs: unique(ref('NetCodeRef'), 50), periods: arr(ref('NetPeriod'), 20),
  workItems: textList(20), mentorSupport: nullable(str(1000)), expectedPlaces: nullable(integer(1, 10000)),
  website: nullable(https), contacts: arr(ref('NetContact'), 10), acceptingConnections: { type: 'boolean' },
  logoFileId: nullable(U), coverFileId: nullable(U) });
defs.NetProfileDraftInput = obj({ expectedVersion: V, data: ref('NetProfileData') });
defs.NetProfileDraftData=structuredClone(defs.NetProfileData);
defs.NetProfileDraftData.properties.summary.minLength=0;
defs.NetProfileDraftData.properties.description.minLength=0;
defs.NetProfileDraftInput.properties.data=ref('NetProfileDraftData');
defs.NetEmpty = obj({});
defs.NetLabel = obj({ type: en('SELF_DECLARED', 'PLATFORM_ACTIVATION', 'SCHOOL_APPROVAL', 'COOPERATION_EVENT'), text: str(300), sourceRef: nullable(U), checkedAt: nullable(I) });
defs.NetPartner = obj({ organizationId: U, organizationType: orgType, legalName: str(200), organizationVersion: V,
  publicationVersion: V, data: ref('NetProfileData'), labels: arr(ref('NetLabel'), 20),
  publishedAt: I, actions: unique(en('SEND_CONNECTION', 'OPEN_CONNECTION', 'OPEN_T5', 'NO_ACTION'), 4) });
defs.NetProfilePreview = obj({ preview: {type:'boolean',const:true}, draftVersion:V, organizationId:U, legalName:str(200), organizationType:orgType, data:ref('NetProfileDraftData'),missingFields:textList(20,64), labels:arr(ref('NetLabel'),20) });
defs.NetOwnProfile = obj({ profileId: U, organizationId: U, draftVersion: V, draft: nullable(ref('NetProfileDraftData')),
  publicationState: en('UNPUBLISHED', 'PUBLISHED'), publishedVersion: nullable(V), publishedAt: nullable(I) });
defs.NetPublish = obj({ expectedVersion: V, expectedOrganizationVersion: V });
defs.NetConnectionData = obj({ purpose: str(200), message: str(3000), workItems: textList(20), sectorRefs: unique(ref('NetCodeRef'), 20),
  period: ref('NetPeriod'), expectedPlaces: nullable(integer(1, 10000)), location: str(500) });
defs.NetConnectionSend = obj({ receiverOrganizationId: U, expectedSenderPublicationVersion: V,
  expectedReceiverPublicationVersion: V, data: ref('NetConnectionData') });
defs.NetConnectionReply = obj({ expectedVersion: V, decision: en('ACCEPT', 'REQUEST_INFO', 'DECLINE'), reason: nullable(str(1000)) });
defs.NetConnectionSupplement = obj({ expectedVersion: V, data: ref('NetConnectionData') });
defs.NetConnection = obj({ id: U, schoolOrganizationId: U, enterpriseOrganizationId: U, senderOrganizationId: U,
  receiverOrganizationId: U, state: connectionState, version: V, submissionNo: integer(1), data: ref('NetConnectionData'),
  policyVersion: en('NET-CONNECTION-1'), createdAt: I, expiresAt: I, lastReason: nullable(str(1000)), previousRequestId: nullable(U) });
defs.NetConnectionHistory = obj({ id: U, requestId: U, sequence: integer(1), event: en('SENT', 'SUPPLEMENTED', 'ACCEPTED', 'REQUEST_INFO', 'DECLINED', 'WITHDRAWN', 'EXPIRED', 'CLOSED'),
  state: connectionState, actorOrganizationId: nullable(U), reason: nullable(str(1000)), data: nullable(ref('NetConnectionData')), occurredAt: I });
defs.NetRelation = obj({ counterpartOrganizationId: U, connectionId: nullable(U), connectionState: nullable(connectionState),
  schoolVerificationId: nullable(U), schoolVerificationState: nullable(str(32)), cooperationIds: ids(100),
  cooperationsTruncated:{type:'boolean'}, nextAction: en('OPEN_T5', 'OPEN_CONNECTION', 'NO_ACTION') });
defs.NetCheckContext = obj({ type: en('APPLICATION', 'SCHOOL_VERIFICATION'), contextId: U,
  inputKind: en('DRAFT', 'SUBMISSION'), inputVersion: V, submissionNo: nullable(integer(1)), fingerprint: hash });
defs.NetCheckRequest = obj({ expectedVersion: V });
defs.NetCheckOutcome = obj({ checkType: en('STRUCTURE', 'LEGAL_IDENTITY', 'NAME_ADDRESS', 'CONTACT', 'FILE_SAFETY', 'REPRESENTATIVE_AUTHORITY'),
  outcome: en('PASS', 'MISMATCH', 'NEEDS_REVIEW', 'UNAVAILABLE', 'NOT_APPLICABLE'), reasonCode: str(80),
  sourceMode: en('LIVE', 'MOCK', 'MANUAL', 'LEGACY_UNKNOWN'), provider: nullable(str(64)), checkedAt: nullable(I),
  sourceReference: nullable(str(500)), summary: str(1000), normalizedCode: nullable(str(64)), sourceName: nullable(str(200)), sourceAddress: nullable(str(500)) });
defs.NetCheck = obj({ id: U, context: ref('NetCheckContext'), generation: integer(1), state: en('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED'),
  attemptCount: integer(0, 4), nextAttemptAt: nullable(I), completedAt: nullable(I), results: arr(ref('NetCheckOutcome'), 6) });
defs.NetCheckAttempt = obj({ id: U, jobId: nullable(U), kind:en('ATTEMPT','LEGACY_SNAPSHOT'), sourceLegacyId:nullable(U), attemptNo: nullable(integer(1, 4)), startedAt: nullable(I), finishedAt: nullable(I),
  errorCode: nullable(str(80)), results: arr(ref('NetCheckOutcome'), 6) });
defs.NetEvidenceLink = obj({ fileId: U, category: en('CONCERN_EVIDENCE', 'RESPONSE_EVIDENCE') });
defs.NetReviewDraftCreate = obj({ kind: en('APPLICATION', 'CONNECTION', 'ORGANIZATION'), contextId: U, message: str(3000) });
defs.NetReviewDraftUpdate = obj({ expectedVersion: V, message: str(3000), evidence: unique(ref('NetEvidenceLink'), 10) });
defs.NetReviewCase = obj({ id: U, kind: en('APPLICATION', 'CONNECTION', 'ORGANIZATION'), contextId: U, state: reviewState,
  version: V, message: nullable(str(3000)), evidence: unique(ref('NetEvidenceLink'), 10), redacted:{type:'boolean'}, publicReason: nullable(str(1000)), createdAt: I, updatedAt: I });
defs.NetReviewQueueItem=obj({id:U,kind:en('APPLICATION','CONNECTION','ORGANIZATION'),state:reviewState,version:V,createdAt:I,assignedToCurrentActor:{type:'boolean'}});
defs.NetReviewEntry=obj({sequence:integer(1),visibility:en('REQUESTER_REVIEWER','AFFECTED_REVIEWER','REVIEWER_ONLY','RELATED_PARTIES'),message:str(3000),evidence:unique(ref('NetEvidenceLink'),10),createdAt:I});
defs.NetAdminReviewCase=obj({...defs.NetReviewCase.properties,requesterUserId:U,internalNote:str(2000,0),entries:arr(ref('NetReviewEntry'),100),entriesTruncated:{type:'boolean'}});
defs.NetReviewResponse = obj({ expectedVersion: V, message: str(3000), evidence: unique(ref('NetEvidenceLink'), 10) });
defs.NetReviewAction = obj({ expectedVersion: V, action: en('TAKE', 'REQUEST_INFO', 'RESOLVE', 'DISMISS'), publicReason: str(1000), internalNote: str(2000, 0),requestedParty:en('REQUESTER','AFFECTED'),recipientOrganizationId:nullable(U) });
defs.NetReviewAssignment=obj({expectedVersion:V,assigneeUserId:U,reason:str(1000)});
for (const name of ['DecisionInput','SuspendInput','RevokeInput']) {
  defs['NetPlan'+name]=structuredClone(defs[name]);
  delete defs['NetPlan'+name].properties.approvalId;
}
defs.NetDecisionPlan = {oneOf:[['APPLICATION_DECISION','NetPlanDecisionInput'],['SUSPEND_ORGANIZATION','NetPlanSuspendInput'],['REVOKE_PRIMARY_MANDATE','NetPlanRevokeInput'],['LIFT_EMERGENCY_RESTRICTION','NetReason']].map(([action,payload])=>obj({action:{type:'string',const:action},targetId:U,payload:ref(payload)}))};
defs.NetEvidenceRef={oneOf:[['FILE',false],['AUDIT_EVENT',false],['REVIEW_CASE_ENTRY',true]].map(([referenceType,entry])=>obj({referenceType:{type:'string',const:referenceType},referenceId:U,entrySequence:entry?integer(1):{type:'null'}}))};
defs.NetSensitiveProposal = obj({ plan: ref('NetDecisionPlan'), evidenceRefs: unique(ref('NetEvidenceRef'),20,1), reason: str(1000) });
defs.NetSensitiveConfirm = obj({ expectedVersion: V, snapshotSha256: hash, decision: en('CONFIRM', 'DECLINE'), reason: str(1000) });
defs.NetSensitiveDecision = obj({ id: U, action: en('APPLICATION_DECISION','SUSPEND_ORGANIZATION','REVOKE_PRIMARY_MANDATE','LIFT_EMERGENCY_RESTRICTION'), targetId: U, state: en('PROPOSED', 'APPLIED', 'DECLINED', 'CANCELLED', 'STALE', 'EXPIRED'),
  version: V, snapshotSha256: hash, makerUserId: U, checkerUserId: nullable(U), createdAt: I, expiresAt: I, appliedAt: nullable(I), effectRef: nullable(U) });
defs.NetSensitiveDecisionDetail=obj({...defs.NetSensitiveDecision.properties,plan:ref('NetDecisionPlan'),reason:str(1000),evidenceRefs:unique(ref('NetEvidenceRef'),20,1)});
defs.NetEmergencyInput = obj({ targetType: en('ACCOUNT', 'MANDATE', 'ORGANIZATION'), targetId: U, expectedTargetVersion: V,
  reason: str(1000), evidenceRefs: unique(ref('NetEvidenceRef'),20,1), affectedReviewCaseId: nullable(U) });
defs.NetEmergencyReview = obj({ expectedVersion: V, conclusion: en('CONFIRM_RESTRICTION', 'REQUEST_LIFT', 'ESCALATE'), reason: str(1000) });
defs.NetEmergency = obj({ id: U, targetType: defs.NetEmergencyInput.properties.targetType, targetId: U, version: V,
  restrictionState: en('ACTIVE', 'LIFTED'), reviewState: en('PENDING', 'REVIEWED', 'OVERDUE'), appliedBy: U, reviewedBy: nullable(U),
  appliedAt: I, reviewDueAt: I, reviewedAt: nullable(I), liftedAt: nullable(I), conclusion: nullable(defs.NetEmergencyReview.properties.conclusion) });
defs.NetEmergencyDetail=obj({...defs.NetEmergency.properties,reason:str(1000),evidenceRefs:unique(ref('NetEvidenceRef'),20,1),affectedReviewCaseId:nullable(U)});
defs.NetNotification = obj({ id: U, eventType: str(80), targetType: str(64), targetId: U, createdAt: I, readAt: nullable(I),
  message: str(500), deliveryState: en('QUEUED', 'SENDING', 'SENT', 'FAILED', 'CANCELLED') });
defs.NetReadiness = obj({ organizationId: U, grantsVersion: V, ready: { type: 'boolean' },
  blockers: arr(obj({ code: str(80), label: str(300), action: en('OPEN_SETUP', 'OPEN_APPLICATION', 'OPEN_T5', 'CONTACT_SUPPORT', 'NO_ACTION'), targetId: nullable(U) }), 30) });
defs.NetReference = obj({ namespace: str(64), code: str(64), label: str(200), kind: en('LOCATION', 'SECTOR', 'MAJOR_MAPPING'), source: str(200) });
// Existing CP-WS2 request and response shape; keep URL/file XOR at service boundary as well.
const artifactHttps = {...str(2048),format:'uri',pattern:'^[Hh][Tt][Tt][Pp][Ss]://[^\\s]+$'};
const artifact = (fileMin, fileMax, url) => obj({ expectedAssignmentVersion: V, fileIds: ids(fileMax, fileMin), url, note: nullable(str(2000, 0)) });
defs.NetSubmissionInput = { oneOf: [artifact(0, 0, artifactHttps), artifact(1, 20, { type: 'null' })] };
defs.NetSubmission = obj({ submissionId: U, assignmentId: U, versionNo: integer(1, 2147483647), fileIds: ids(20), url: nullable(https), note: nullable(str(2000, 0)), submittedAt: I, lateFlag: { type: 'boolean' } });
defs.NetFileDto = obj({ fileId: U, resource: obj({ resourceType: str(64), resourceId: U }), purpose: str(64), originalName: str(255), contentType: str(100), sizeBytes: integer(1), sha256: hash, scanStatus: en('PENDING', 'CLEAN', 'REJECTED'), createdAt: I, deletedAt: nullable(I) });
defs.NetUpload = obj({ resourceType: en('STUDENT_PROFILE','TASK_ASSIGNMENT','WEEKLY_REPORT','EVALUATION','ENTERPRISE_VERIFICATION','IMPORT_JOB','COHORT','ORGANIZATION_APPLICATION','PARTNER_PROFILE','REVIEW_CASE'), resourceId: U,
  purpose: en('CV','EVIDENCE','SUBMISSION','WEEKLY_REPORT','VERIFICATION','ROSTER_IMPORT','PLACEMENT_IMPORT','PARTNER_MEDIA','CONCERN_EVIDENCE'), file: { type: 'string', format: 'binary' } });
for (const name of ['NetPartner', 'NetConnection', 'NetConnectionHistory', 'NetCheckAttempt', 'NetReviewCase', 'NetReviewQueueItem','NetReviewEntry', 'NetSensitiveDecision', 'NetEmergency', 'NetNotification', 'NetReference', 'NetSubmission']) {
  defs['Page' + name] = obj({ content: arr(ref(name), 100), page: integer(0, 1000000), size: integer(1, 100), totalElements: integer(0), totalPages: integer(0) });
}

const perms = [
  ['partner:directory:read','SCHOOL_STAFF|ENTERPRISE','ORGANIZATION','T5','ACTIVE membership; organization VERIFIED and unrestricted; valid representative mandate with this capability'],
  ['partner:profile:manage','SCHOOL_STAFF|ENTERPRISE','ORGANIZATION','T5','Own org; current representative mandate; no HR/Mentor inference'],
  ['partner:connection:manage','SCHOOL_STAFF|ENTERPRISE','ORGANIZATION','T5','Current representative mandate; sender/receiver relation and transition scope'],
  ['organization:concern:review','ADMIN','GLOBAL_CASE','T1','Assigned independent reviewer; purpose and conflict-of-interest check'],
  ['organization:sensitive:propose','ADMIN','GLOBAL_TARGET','T1','Existing action-specific administration permission also required'],
  ['organization:sensitive:confirm','ADMIN','GLOBAL_TARGET','T1','Different user from maker; both current action-specific authority; no conflict'],
  ['organization:emergency:restrict','ADMIN','GLOBAL_TARGET','T1','Explicit emergency grant plus target-specific administration authority; evidence; no conflict'],
  ['organization:emergency:review','ADMIN','GLOBAL_TARGET','T1','Independent current reviewer; purpose; cannot lift by review'],
].map(([code,roles,scope,owner,guard])=>({code,roles:roles.split('|'),scope,owner,guard,runtimeCatalogImplemented:false}));
const guards = {
  SELF: 'Current ACTIVE authenticated identity; own projection only',
  APP_OWNER: 'T1 application owner/email proof; may operate before organization/role activation; never require ENTERPRISE role',
  APP_REVIEWER: 'organization:admin:review plus independent application scope, not applicant/nominee/beneficiary',
  ORG_PROFILE: 'partner:profile:manage via current representative mandate; header/path organization equal; VERIFIED and unrestricted',
  ORG_DIRECTORY: 'partner:directory:read via mandate; ACTIVE membership, current org; only published unrestricted target projections',
  ORG_CONNECTION: 'partner:connection:manage via mandate; current sender/receiver relation; both operational organizations for mutation',
  CONCERN_OWNER: 'Own draft/case, or related party explicitly allowed by case projection; possession of ID is insufficient',
  CONCERN_REVIEWER: 'organization:concern:review; independent conflict check; queue metadata/TAKE/assignment allowed within admin purpose, private dossier only assigned current reviewer',
  SENSITIVE_MAKER: 'organization:sensitive:propose AND underlying action authority; no personal interest',
  SENSITIVE_CHECKER: 'organization:sensitive:confirm AND underlying action authority; different user from maker; both still authorized at apply',
  SENSITIVE_READER: 'Maker/checker or independent assigned administrator with target-purpose authority',
  EMERGENCY: 'organization:emergency:restrict AND underlying target authority, current target version, evidence; no conflict',
  EMERGENCY_REVIEWER: 'organization:emergency:review, independent from restricting actor, valid target purpose',
  EMERGENCY_READER: 'Current restricting actor with target authority, or independent emergency reviewer with current target-purpose authority; exact evidence only',
  T5_REVIEWER: 'enterprise_verification:school:review through current school/term delegation and submitted school-enterprise scope',
  T5_OWNER: 'Existing enterprise verification owner/current enterprise permission; no cross-school access',
  SUBMISSION_STUDENT: 'Existing T3 student self/assignment/Case/Placement guard; file mode adds real T1 validation',
  SUBMISSION_READER: 'Existing current student/Mentor/authorized handover read policy for exact assignment/version',
  FILE_POLICY: 'Existing FileResourceAuthorizer + explicit resource adapter + attachment membership + CLEAN + current scope; no ADMIN bypass',
};
const newOps=[];
function op(operationId,method,url,request,response,guard,requirements,options={}) {
  newOps.push({operationId,method,path:'/api/v1'+url,request,response,guard,requirements,successStatus:method==='post'?201:200,
    workspaceHeader:['ORG_PROFILE','ORG_DIRECTORY','ORG_CONNECTION','T5_REVIEWER','T5_OWNER'].includes(guard),
    idempotency:method!=='get',origin:'NETWORK_EXTENSION',...options});
}
op('networkCreateProfile','post','/organizations/{organizationId}/partner-profile','NetEmpty','NetOwnProfile','ORG_PROFILE',['NET-PRF-01']);
op('networkOwnProfile','get','/organizations/{organizationId}/partner-profile',null,'NetOwnProfile','ORG_PROFILE',['NET-PRF-01','NET-PRF-05']);
op('networkSaveProfile','put','/organizations/{organizationId}/partner-profile/draft','NetProfileDraftInput','NetOwnProfile','ORG_PROFILE',['NET-PRF-02','NET-PRF-03','NET-PRF-04','NET-PRF-07']);
op('networkPreviewProfile','post','/organizations/{organizationId}/partner-profile/preview','NetVersion','NetProfilePreview','ORG_PROFILE',['NET-PRF-05'],{successStatus:200,idempotency:false});
op('networkPublishProfile','post','/organizations/{organizationId}/partner-profile/publish','NetPublish','NetOwnProfile','ORG_PROFILE',['NET-PRF-01','NET-PRF-04','NET-PRF-05'],{successStatus:200});
op('networkUnpublishProfile','post','/organizations/{organizationId}/partner-profile/unpublish','NetVersion','NetOwnProfile','ORG_PROFILE',['NET-PRF-06'],{successStatus:200});
op('networkListPartners','get','/partners',null,'PageNetPartner','ORG_DIRECTORY',['NET-DIR-01','NET-DIR-02','NET-DIR-03','NET-DIR-04','NET-DIR-05','NET-PRF-08'],{page:true,query:['name','organizationType','locationCode','sectorNamespace','sectorCode','fromDate','toDate','acceptingConnections']});
op('networkPartnerDetail','get','/partners/{organizationId}',null,'NetPartner','ORG_DIRECTORY',['NET-PRF-03','NET-PRF-06','NET-DIR-01','NET-PRF-07','NET-GOV-07']);
op('networkReferences','get','/partner-references',null,'PageNetReference','ORG_DIRECTORY',['NET-DIR-02'],{page:true,query:['kind','namespace']});
op('networkSendConnection','post','/connections','NetConnectionSend','NetConnection','ORG_CONNECTION',['NET-CON-01','NET-CON-02','NET-CON-03','NET-CON-05']);
op('networkListConnections','get','/connections',null,'PageNetConnection','ORG_CONNECTION',['NET-CON-07'],{page:true,query:['direction','state']});
op('networkReadConnection','get','/connections/{connectionId}',null,'NetConnection','ORG_CONNECTION',['NET-CON-04','NET-CON-07']);
op('networkConnectionHistory','get','/connections/{connectionId}/history',null,'PageNetConnectionHistory','ORG_CONNECTION',['NET-CON-02','NET-CON-07'],{page:true});
op('networkRespondConnection','post','/connections/{connectionId}/response','NetConnectionReply','NetConnection','ORG_CONNECTION',['NET-CON-04','NET-CON-08'],{successStatus:200});
op('networkSupplementConnection','post','/connections/{connectionId}/supplements','NetConnectionSupplement','NetConnection','ORG_CONNECTION',['NET-CON-02','NET-CON-04'],{successStatus:200});
op('networkWithdrawConnection','post','/connections/{connectionId}/withdraw','NetReason','NetConnection','ORG_CONNECTION',['NET-CON-04'],{successStatus:200});
op('networkCloseConnection','post','/connections/{connectionId}/close','NetReason','NetConnection','ORG_CONNECTION',['NET-CON-06','NET-CON-07'],{successStatus:200});
op('networkReadRelation','get','/organization-relations/{counterpartOrganizationId}',null,'NetRelation','ORG_CONNECTION',['NET-CON-06'],{description:'Read link references only through existing T5 authority. Connection is optional; never creates verification/cooperation/Placement.'});
op('networkApplicationLookup','post','/organization-applications/{applicationId}/tax-lookups','NetCheckRequest','NetCheck','APP_OWNER',['NET-VER-01','NET-VER-03','NET-VER-05'],{successStatus:202});
op('networkApplicationCheck','get','/organization-applications/{applicationId}/checks/current',null,'NetCheck','APP_OWNER',['NET-VER-02','NET-VER-04','NET-VER-06']);
op('networkApplicantAttempts','get','/organization-applications/{applicationId}/check-attempts',null,'PageNetCheckAttempt','APP_OWNER',['NET-VER-07'],{page:true});
op('networkReviewerCheck','get','/admin/organization-applications/{applicationId}/checks/current',null,'NetCheck','APP_REVIEWER',['NET-VER-02','NET-VER-04','NET-VER-06']);
op('networkReviewerRecheck','post','/admin/organization-applications/{applicationId}/checks/recheck','NetCheckRequest','NetCheck','APP_REVIEWER',['NET-VER-07','NET-VER-10'],{successStatus:202});
op('networkSchoolCheckHistory','get','/school/verifications/{verificationId}/tax-check-history',null,'PageNetCheckAttempt','T5_REVIEWER',['NET-VER-06','NET-VER-07'],{page:true});
op('networkEnterpriseCheckHistory','get','/enterprise/verifications/{verificationId}/tax-check-history',null,'PageNetCheckAttempt','T5_OWNER',['NET-VER-06','NET-VER-07'],{page:true});
op('networkCreateConcernDraft','post','/review-cases','NetReviewDraftCreate','NetReviewCase','CONCERN_OWNER',['NET-GOV-04']);
op('networkSaveConcernDraft','put','/review-cases/{caseId}/draft','NetReviewDraftUpdate','NetReviewCase','CONCERN_OWNER',['NET-GOV-04']);
op('networkSubmitConcern','post','/review-cases/{caseId}/submit','NetVersion','NetReviewCase','CONCERN_OWNER',['NET-GOV-04'],{successStatus:200});
op('networkReadConcern','get','/review-cases/{caseId}',null,'NetReviewCase','CONCERN_OWNER',['NET-GOV-04','NET-GOV-05']);
op('networkListConcerns','get','/review-cases',null,'PageNetReviewCase','CONCERN_OWNER',['NET-GOV-04'],{page:true});
op('networkConcernSupplement','post','/review-cases/{caseId}/responses','NetReviewResponse','NetReviewCase','CONCERN_OWNER',['NET-GOV-05'],{successStatus:200});
op('networkAdminConcerns','get','/admin/review-cases',null,'PageNetReviewQueueItem','CONCERN_REVIEWER',['NET-GOV-05'],{page:true,query:['state']});
op('networkAdminConcern','get','/admin/review-cases/{caseId}',null,'NetAdminReviewCase','CONCERN_REVIEWER',['NET-GOV-05']);
op('networkConcernEntries','get','/review-cases/{caseId}/entries',null,'PageNetReviewEntry','CONCERN_OWNER',['NET-GOV-05'],{page:true});
op('networkAdminConcernEntries','get','/admin/review-cases/{caseId}/entries',null,'PageNetReviewEntry','CONCERN_REVIEWER',['NET-GOV-05'],{page:true});
op('networkDecideConcern','post','/admin/review-cases/{caseId}/actions','NetReviewAction','NetAdminReviewCase','CONCERN_REVIEWER',['NET-GOV-05','NET-GOV-03'],{successStatus:200});
op('networkAssignConcern','post','/admin/review-cases/{caseId}/assignment','NetReviewAssignment','NetAdminReviewCase','CONCERN_REVIEWER',['NET-GOV-05'],{successStatus:200});
op('networkProposeSensitive','post','/admin/sensitive-decisions','NetSensitiveProposal','NetSensitiveDecision','SENSITIVE_MAKER',['NET-GOV-02','NET-ONB-04']);
op('networkReadSensitive','get','/admin/sensitive-decisions/{decisionId}',null,'NetSensitiveDecisionDetail','SENSITIVE_READER',['NET-GOV-02','NET-GOV-03']);
op('networkConfirmSensitive','post','/admin/sensitive-decisions/{decisionId}/confirmation','NetSensitiveConfirm','NetSensitiveDecision','SENSITIVE_CHECKER',['NET-GOV-02','NET-GOV-06'],{successStatus:200});
op('networkCancelSensitive','post','/admin/sensitive-decisions/{decisionId}/cancel','NetReason','NetSensitiveDecision','SENSITIVE_MAKER',['NET-GOV-02'],{successStatus:200});
op('networkRestrictEmergency','post','/admin/emergency-restrictions','NetEmergencyInput','NetEmergency','EMERGENCY',['NET-GOV-08','NET-GOV-06']);
op('networkReadEmergency','get','/admin/emergency-restrictions/{restrictionId}',null,'NetEmergencyDetail','EMERGENCY_READER',['NET-GOV-08']);
op('networkReviewEmergency','post','/admin/emergency-restrictions/{restrictionId}/review','NetEmergencyReview','NetEmergency','EMERGENCY_REVIEWER',['NET-GOV-08'],{successStatus:200});
op('networkOverdueEmergencies','get','/admin/emergency-restrictions',null,'PageNetEmergency','EMERGENCY_REVIEWER',['NET-GOV-08'],{page:true,query:['reviewState']});
op('networkNotifications','get','/network-notifications',null,'PageNetNotification','SELF',['NET-CON-08','NET-UX-01'],{page:true});
op('networkMarkNotification','post','/network-notifications/{notificationId}/read','NetEmpty','NetNotification','SELF',['NET-UX-01'],{successStatus:200});
op('networkReadiness','get','/organizations/{organizationId}/network-readiness',null,'NetReadiness','SELF',['NET-ONB-05','NET-ONB-06','NET-UX-03']);
op('networkSubmitTaskArtifact','post','/t3/assignments/{assignmentId}/submissions','NetSubmissionInput','NetSubmission','SUBMISSION_STUDENT',['NET-SUB-01','NET-SUB-02','NET-SUB-03','NET-SUB-04'],{origin:'EXISTING_RUNTIME_AMENDMENT'});
op('networkTaskArtifactHistory','get','/t3/assignments/{assignmentId}/submissions',null,'PageNetSubmission','SUBMISSION_READER',['NET-SUB-04','NET-SUB-05'],{page:true,origin:'EXISTING_RUNTIME_AMENDMENT'});
op('networkUploadFile','post','/files','NetUpload','NetFileDto','FILE_POLICY',['NET-VER-08','NET-PRF-04','NET-GOV-04','NET-SUB-02'],{successStatus:202,contentType:'multipart/form-data',origin:'EXISTING_RUNTIME_AMENDMENT',idempotency:false});
op('networkFileMetadata','get','/files/{fileId}/metadata',null,'NetFileDto','FILE_POLICY',['NET-VER-08','NET-SUB-05'],{origin:'EXISTING_RUNTIME_AMENDMENT'});
op('networkFileContent','get','/files/{fileId}/content',null,null,'FILE_POLICY',['NET-VER-08','NET-PRF-04','NET-PRF-06','NET-SUB-05'],{origin:'EXISTING_RUNTIME_AMENDMENT',binary:true});
const overrides = new Set(newOps.map(o=>o.method+' '+o.path));
const inheritedOps = load(base+'/operations.json').filter(o=>!overrides.has(o.method+' '+o.path)).map(o=>({...o,
  guard:'INHERITED_'+o.actor,successStatus:o.status,workspaceHeader:false,idempotency:(inheritedOpenApi.paths[o.path][o.method].parameters||[]).some(p=>p.name==='Idempotency-Key'),page:o.response?.startsWith('Page'),origin:'INHERITED_SPECIFIED',requirements:[],inheritedRequirements:o.requirements}));
const operations=[...inheritedOps,...newOps];
save('schemas.json',{$schema:'https://json-schema.org/draft/2020-12/schema',$id:'urn:utbridora:organization-network:1.0',type:'object',$defs:defs});
save('operations.json',operations);
save('permissions.json',{status:'SPECIFIED_NOT_RUNTIME_CATALOG',added:perms,inheritedSource:base+'/permissions.csv',guards});
const errorRows = [
  ['INVALID_REQUEST',400,'Schema, unknown/duplicate field or invalid scalar'],['UNAUTHENTICATED',401,'No active session'],
  ['FORBIDDEN',403,'Authenticated actor has no capability; do not disclose target'],['RESOURCE_NOT_FOUND',404,'Missing or outside visible resource scope'],
  ['VERSION_CONFLICT',409,'Expected version stale; no effect'],['STATE_CONFLICT',409,'Invalid transition'],['POLICY_VERSION_CONFLICT',409,'Immutable policy mismatch'],
  ['IDEMPOTENCY_KEY_REUSED',409,'Same key different canonical payload'],['SECOND_APPROVAL_REQUIRED',409,'Sensitive command not backed by matching applied receipt'],
  ['REVIEW_CONFLICT_OF_INTEREST',409,'Maker/checker/beneficiary conflict'],['REVIEW_SNAPSHOT_STALE',409,'Input, authority or underlying target version changed'],
  ['CONNECTION_EXISTS',409,'Open pair already exists; disclose existing ID only to authorized counterpart'],
  ['CONNECTION_EXPIRED',409,'Server now at or after deadline'],['PROFILE_NOT_PUBLISHED',409,'New send requires current published profiles'],
  ['SUBMISSION_ARTIFACT_INVALID',422,'Exactly one artifact mode; duplicates/count invalid'],['SUBMISSION_LATE',422,'Late submit forbidden by task'],
  ['FILE_NOT_CLEAN',422,'At least one file not CLEAN'],['FILE_BINDING_INVALID',422,'Wrong root/purpose/attachment; no partial success'],
  ['VALIDATION_FAILED',422,'Cross-field or bound not satisfied'],['RATE_LIMITED',429,'Shared rate/cooldown; Retry-After seconds required'],
  ['DEPENDENCY_UNAVAILABLE',503,'Missing authoritative port/schema/provider configuration; no success fallback'],['RETRYABLE_CONFLICT',503,'Bounded transaction retries exhausted'],
];
const events = [
  'PARTNER_PROFILE_CREATED','PARTNER_PROFILE_DRAFT_SAVED','PARTNER_PROFILE_PUBLISHED','PARTNER_PROFILE_UNPUBLISHED',
  'CONNECTION_SENT','CONNECTION_SUPPLEMENTED','CONNECTION_ACCEPTED','CONNECTION_INFO_REQUESTED','CONNECTION_DECLINED','CONNECTION_WITHDRAWN','CONNECTION_EXPIRED','CONNECTION_CLOSED',
  'CONNECTION_REMINDER_DUE','VERIFICATION_CHECK_QUEUED','VERIFICATION_CHECK_COMPLETED','REVIEW_CASE_SUBMITTED','REVIEW_CASE_UPDATED','REVIEW_CASE_RESOLVED',
  'SENSITIVE_DECISION_PROPOSED','SENSITIVE_DECISION_APPLIED','SENSITIVE_DECISION_DECLINED','SENSITIVE_DECISION_CANCELLED','SENSITIVE_DECISION_STALE',
  'EMERGENCY_RESTRICTION_APPLIED','EMERGENCY_REVIEW_RECORDED','EMERGENCY_REVIEW_OVERDUE','EMERGENCY_RESTRICTION_LIFTED',
  'SUBMISSION_CREATED','SUBMISSION_REVISED',
].map(action=>({action,owner:action.startsWith('SUBMISSION')?'T3':action.startsWith('PARTNER')||action.startsWith('CONNECTION')?'T5':'T1',
  metadataAllowlist:['targetId','version','policyVersion','scopeOrganizationId','relatedTargetId','submissionNo','decisionId','reasonCode'],
  forbidden:['message','internalNote','contactEmail','contactPhone','providerBody','token','secret','fileStorageKey','evidenceBytes'],
  semantics:'Append audit with business mutation. Notifications use event UUID and scope-specific projection; SMTP may duplicate after ACK/crash.'}));
save('AUDIT_ERRORS.json',{errors:errorRows.map(([code,httpStatus,condition])=>({code,httpStatus,condition})),events,
  errorShape:'Inherited Error schema; errorCode and error equal; fieldErrors contain field/code/safe message, never rejected secret values',
  compatibility:'Existing runtime adapters retain their baseline error envelope/code where already contracted; map semantic errors at new endpoints, never rename established codes silently.'});
const policy = {
  version:'1.0',status:'SPECIFIED', immutable:true,
  connection:{id:'NET-CONNECTION-1',expirySeconds:2592000,declinedCooldownSeconds:604800,newPerSenderRolling86400Seconds:10,
    reminderOffsetsSeconds:[604800,1814400],openStates:['PENDING','NEEDS_INFORMATION','ACCEPTED'],expiryAppliesTo:['PENDING','NEEDS_INFORMATION'],
    reminderState:'PENDING',reminderRecipient:'Current receiver capable representatives; do not remind NEEDS_INFORMATION or already accepted',
    repeatPolicy:'Terminal reopen keeps previousRequestId; DECLINED cooldown pair-wide whichever side sends; fresh request consumes sender quota. Idempotent replay/existing pair does not consume quota.'},
  applications:{newPolicyIds:['ORG-DEMO-2','ORG-OPERATIONAL-2'],immutablePriorIds:['ORG-DEMO-1','ORG-OPERATIONAL-1'],automaticLegalLookup:true,
    requiredEvidence:['REGISTRATION','REPRESENTATIVE_AUTHORITY'],requiredChecks:['IDENTITY_MATCH','REPRESENTATIVE_AUTHORITY','CONTACT_CONFIRMED','EVIDENCE_CLEAN','DUPLICATE_RESOLVED'],
    autoChecksDoNotApprove:true,sourceUnavailable:'Manual independent evidence or NEEDS_REVIEW; never auto-fail organization',
    manualCheckFreshnessSeconds:2592000,mandateMaxSeconds:31536000},
  checks:{attemptsPerGeneration:4,retryDelaysSeconds:[30,120,600],leaseSeconds:120,recheckCooldownSeconds:30,
    sourceModes:['LIVE','MOCK','MANUAL','LEGACY_UNKNOWN'],liveMissingConfig:'UNAVAILABLE_CONFIG_NOT_MOCK',
    providerTimeoutDefaultMs:2500,providerTimeoutMaxMs:10000,cacheMaxSeconds:86400,
    cacheKey:['sourceMode','provider','normalizedCode','adapterSchemaVersion'],appDraftInput:'Read current owned application data, no arbitrary lookup code in HTTP body',
    requestLimitPerActorPerMinute:30,requestLimitPerApplicationPerMinute:30,providerSharedRequestsPerMinute:30},
  sensitive:{proposalTtlSeconds:86400,reviewDueSeconds:86400,reviewDueComparison:'reviewedAt <= reviewDueAt is timely; overdue worker requires now > reviewDueAt and no timely review',
    actions:['APPLICATION_DECISION','SUSPEND_ORGANIZATION','REVOKE_PRIMARY_MANDATE','LIFT_EMERGENCY_RESTRICTION'],
    mandatoryDualApplicationPurposes:['CHANGE_REPRESENTATIVE','RESTORE'],ordinaryFirstActivationReviewers:1,
    emergencyTargets:['ACCOUNT','MANDATE','ORGANIZATION'],emergencyEffect:'Deny-only restriction checked by existing T1 authoritative guards; never writes a second organization lifecycle status',
    overdueAutoLift:false,emergencyMayGrant:false,emergencyMayReplacePrimary:false},
  files:{application:{types:['application/pdf','image/png','image/jpeg'],maxBytes:10485760,maxCount:20},
    profile:{types:['image/png','image/jpeg'],maxBytes:2097152,maxCount:2},
    concern:{types:['application/pdf','image/png','image/jpeg'],maxBytes:10485760,maxCount:10},
    submission:{types:['application/pdf','application/zip'],maxBytes:20971520,maxCount:20},
    serverMustDetectType:true,allRequireClean:true,metadataStripProfile:true,requestTransportMaxBytes:22020096,uploadPerRequest:1},
  concern:{createPerActorPerRolling86400:5,draftInactiveExpirySeconds:7776000},
  lists:{pageDefault:0,sizeDefault:25,sizeMax:100,sort:'createdAt DESC,id ASC; directory legalName ASC,organizationId ASC; history sequence ASC'},
  notifications:{outboxLeaseSeconds:60,attempts:4,backoffSeconds:[60,300,1800],emailExactlyOnce:false},
  concurrency:{maxDeadlockRetries:3,authorizationBeforeReplay:true,replayPayloadCacheSeconds:86400,effectIdentityPermanent:true},
  retention:{productionPurge:'DRY_RUN_UNTIL_APPROVED_RETENTION_POLICY',holdsOverridePurge:true,referencedFilesPurge:false,noAutomaticHistoryDelete:true},
  release:{applicationFeatureFlagsDefault:'OFF_UNTIL_SCHEMA_PORTS_SCANNER_READY',realProviderCallsByGenerator:false,oldSchemasMutable:false}
};
save('policy.json',policy);
const transitions = [];
const transition = (entity,event,from,to,actor,guard)=>transitions.push({entity,event,from,to,actor,guard});
transition('connection','SEND','NONE','PENDING','sender','Both orgs VERIFIED/unrestricted, both publications current, receiver accepting; pair/cooldown/quota');
transition('connection','ACCEPT','PENDING','ACCEPTED','receiver','Version, now < expiresAt, current counterpart scope');
transition('connection','REQUEST_INFO','PENDING','NEEDS_INFORMATION','receiver','Reason required');
transition('connection','SUPPLEMENT','NEEDS_INFORMATION','PENDING','sender','New immutable snapshot, original expiresAt unchanged');
for(const from of ['PENDING','NEEDS_INFORMATION']) {
  transition('connection','DECLINE',from,'DECLINED','receiver','Reason, version, not expired');
  transition('connection','WITHDRAW',from,'WITHDRAWN','sender','Reason, version, not expired');
  transition('connection','EXPIRE',from,'EXPIRED','worker','now >= expiresAt under pair lock');
}
transition('connection','CLOSE','ACCEPTED','CLOSED','either capable counterpart','Reason; no T5 effects');
for(const event of ['CONFIRM','DECLINE','CANCEL','INVALIDATE','EXPIRE']) transition('sensitiveDecision',event,'PROPOSED',({CONFIRM:'APPLIED',DECLINE:'DECLINED',CANCEL:'CANCELLED',INVALIDATE:'STALE',EXPIRE:'EXPIRED'})[event],event==='CONFIRM'||event==='DECLINE'?'checker':event==='CANCEL'?'maker':'worker','Current target/authority; same snapshot; CONFIRM applies whole effect in same transaction');
for(const [event,from,to] of [['SUBMIT','DRAFT','SUBMITTED'],['TAKE','SUBMITTED','UNDER_REVIEW'],['REQUEST_INFO','UNDER_REVIEW','NEEDS_INFORMATION'],['SUPPLEMENT','NEEDS_INFORMATION','UNDER_REVIEW'],['RESOLVE','UNDER_REVIEW','RESOLVED'],['DISMISS','UNDER_REVIEW','DISMISSED']]) transition('reviewCase',event,from,to,['SUBMIT','SUPPLEMENT'].includes(event)?'owner':'assigned reviewer','Version/scope/CLEAN evidence; response version immutable');
transition('reviewCase','EXPIRE_DRAFT','DRAFT','DISMISSED','worker','90 days inactive draft only; reason DRAFT_EXPIRED; no allegation reviewed or publicized');
save('states.json',{enums:{connection:connectionState.enum,sensitiveDecision:defs.NetSensitiveDecision.properties.state.enum,reviewCase:reviewState.enum},transitions,
  emergency:'restrictionState ACTIVE -> LIFTED only by APPLIED dual-review action. reviewState PENDING -> REVIEWED or OVERDUE -> REVIEWED; review and overdue do not lift restriction.',
  inherited:base+'/states.json'});
const ports = [
  ['NetworkAuthorityPort.require','T1',['ActorContext','organizationId','capability','action'],['AuthorityStamp(user,membership,mandate,org versions; restriction stamp; validUntil)'],'Current source guard in caller transaction, deny absent. Lock source authority through commit. Read revalidates every request.'],
  ['ApplicationCheckContextPort.capture','T1',['ActorContext','applicationId','inputKind','expectedVersion'],['ImmutableCheckContext'],'Owner/reviewer authorization; capture normalized data and fingerprint in submit TX, no network I/O.'],
  ['TaxAuthorityLookupPort.lookup','T5',['normalizedCode','sourceMode','provider'],['Found|NotFound|Unavailable'],'Reuse existing lookup/normalizer; execute outside business transaction; source-qualified cache; no authorization granted by lookup.'],
  ['VerificationAttemptPort.append','T1/T5',['CheckContext','jobGeneration','leaseToken','attempt result'],['AttemptRef'],'Typed owner contexts; CAS lease; append only; never arbitrary cross-module FK.'],
  ['PartnerProfilePort.publish','T5',['ActorContext','organizationId','expectedVersion','orgVersion'],['PublicationRef'],'T1 authority + profile lock + T1 media validation, same TX; one current publication.'],
  ['ConnectionPort.transition','T5',['ActorContext','workspace','ConnectionCommand'],['ConnectionView'],'Pair fence then sender quota fence, domain/version/expiry, append snapshot, audit/outbox same TX.'],
  ['OrganizationRelationReadPort.read','T5',['ActorContext','workspace','counterpart'],['AuthorizedLinkRefs'],'No write; delegate existing verification/cooperation read policy; never shares student PII or bypasses T5.'],
  ['SensitiveDecisionPort.confirmAndApply','T1',['ActorContext','decisionId','expectedVersion','snapshotSha256'],['DecisionReceipt'],'GLOBAL_ADMIN and all current authority/target locks, maker+checker independent, current plan; effect/audit/outbox/receipt atomic.'],
  ['DecisionEvidencePort.resolve','T1',['ActorContext','reviewContext','typed evidence refs'],['ImmutableEvidenceStamps'],'Validate exact target/purpose, source type and permissions; FILE CLEAN+root, audit event authoritative, concern entry visible; reject student profile/task artifacts as verification proof. No external URL fetch.'],
  ['EmergencyRestrictionPort.requireUnrestricted','T1',['ActorContext','resource/authority ancestry'],['RestrictionStamp|DENY'],'Every authoritative T1 access chain and worker revalidate; source lock prevents concurrent unvalidated grant. Missing adapter deny.'],
  ['EmergencyRestrictionPort.applyOrLift','T1',['ActorContext','typed target','expectedVersion','decision proof'],['RestrictionReceipt'],'Apply may only deny. Lift requires applied dual decision; no identity/mandate grant or org lifecycle restoration.'],
  ['NetworkFilePolicy.check','T1 with T5/T3 providers',['ActorContext','resourceRef','purpose','fileId','action','ReviewContext|null'],['FileAuthorization'],'Root policy, attached snapshot, CLEAN and current visibility on metadata/content/Range; optional typed review context checked by DecisionEvidencePort, never a global ADMIN bypass.'],
  ['PartnerMediaTransformPort.sanitize','T1',['BoundUpload','PNG_OR_JPEG_BYTES','maxBytes'],['SanitizedMedia(bytes,mime,sha256,size)'],'Before immutable file metadata is committed; finite decode/memory limits, strip metadata, scan final bytes; no network or public original.'],
  ['SubmissionFilesPort.requireAndBindAll','T1','ActorContext assignmentId submissionId orderedFileIds'.split(' '),['ValidatedFileSetStamp'],'Called by T3 in same transaction after current Placement/Case/assignment locks; lock file IDs sorted, validate whole set, persist ordered bindings; one failure rolls all back.'],
  ['SubmissionArtifactPort.append','T3',['ActorContext','assignmentVersion','URL_OR_FILES'],['SubmissionDto'],'Reuse existing CP-WS2 ledger, guards/review version and tables; ordered immutable file refs reconstructed on read.'],
  ['NetworkNotificationPort.append','T1',['eventId','eventType','recipient scope','targetRef'],['OutboxRef'],'Business transaction outbox dedupe; dispatcher rechecks recipient scope; retry finite; no token needed.'],
  ['NetworkReadinessPort.read','T1/T5',['ActorContext','organizationId'],['ReadinessView'],'Self membership/history for blocked org; grants/blockers only, not directory or PII authorization.'],
].map(([name,owner,input,output,transaction])=>({name,owner,input,output,transaction,visibility:'INTERNAL_ONLY_NOT_HTTP'}));
save('ports.json',{inherited:base+'/ports.json',ports});

// Explicit links for UI-only and inherited behaviors; every approved requirement gets a concrete implementation surface.
const manualMap = {
 'NET-ONB-01':{inheritedOperations:['registerApplicant','verifyApplicantEmail','createApplication','submitApplication','decideApplication','createSchoolTerm'],section:'CONTRACT.md#3-onboarding-và-đối-chiếu'},
 'NET-ONB-02':{inheritedOperations:['getOnboardingStatus','startOwnEmailProof','acceptMemberInvitation'],section:'CONTRACT.md#3-onboarding-và-đối-chiếu'},
 'NET-ONB-03':{inheritedOperations:['createApplication','updateApplication','submitApplication','listOwnSubmissions'],section:'CONTRACT.md#3-onboarding-và-đối-chiếu'},
 'NET-ONB-04':{inheritedOperations:['decideApplication','consentNomination'],section:'CONTRACT.md#7-quyết-định-hai-người'},
 'NET-ONB-05':{inheritedOperations:['getOrganizationReadiness','createSchoolTerm'],section:'UI_CONTRACT.md'},
 'NET-ONB-06':{inheritedOperations:['getOnboardingStatus','getOrganizationReadiness'],section:'UI_CONTRACT.md'},
 'NET-VER-09':{inheritedOperations:['saveReviewChecks','decideApplication'],section:'CONTRACT.md#3-onboarding-và-đối-chiếu'},
 'NET-GOV-01':{section:'UI_CONTRACT.md',surfaces:['PublicPlatformInformation: configured operator/support/verification explanation, no invented facts']},
 'NET-UX-01':{section:'UI_CONTRACT.md',surfaces:['ActionTargetResolver: typed target and current grants; no fallback to first row']},
 'NET-UX-02':{section:'UI_CONTRACT.md',surfaces:['DirtyFormGuard: route/tab/workspace/back/reload; preserve failed input, no PII localStorage']},
 'NET-UX-03':{section:'UI_CONTRACT.md',surfaces:['StatusPresenter: current source state, responsible actor, blocker and next CTA']},
 'NET-UX-04':{section:'UI_CONTRACT.md',surfaces:['Existing T3 authorized Case/Placement selector independent of task existence; no UUID input']},
 'NET-UX-05':{section:'UI_CONTRACT.md',surfaces:['Student preference dashboard/opportunity explanation; no new nomination/consent mutation']},
 'NET-UX-06':{section:'UI_CONTRACT.md',surfaces:['School matching report existing scoped API/menu; no fixture metrics']},
 'NET-UX-07':{section:'UI_CONTRACT.md',surfaces:['Asia/Ho_Chi_Minh formatter and business-week boundaries; API instants UTC']},
 'NET-UX-08':{section:'UI_CONTRACT.md',surfaces:['Responsive forms/upload/keyboard/focus/reduced motion at 320px,390x844,1366x768']},
};
for (const id of idsOf('NFR',7)) manualMap[id]={section:'CONTRACT.md#2-transport-và-tính-nhất-quán',surfaces:['policy.json','IMPLEMENTATION.md']};
function idsOf(group,count){return Array.from({length:count},(_,i)=>'NET-'+group+'-'+String(i+1).padStart(2,'0'));}
const mappings=trace.requirements.map(requirement=>({id:requirement.id,owner:requirement.owner,
  operations:newOps.filter(op=>op.requirements.includes(requirement.id)).map(op=>op.operationId),
  ...(manualMap[requirement.id]||{section:'CONTRACT.md'}),acceptanceIds:requirement.acceptanceIds,implementationStatus:'NOT_IMPLEMENTED_BY_THIS_CONTRACT',runtimeStatus:'NOT_RUN'}));
save('TRACEABILITY.json',{srsSha256:approval.artifacts[0].sha256,requirements:mappings,inheritedRequirements:trace.inheritedLifecycleRequirementIds,
  srsAcceptance:srsDir+'/ACCEPTANCE.json',status:'SPECIFIED_TECHNICAL_CONTRACT'});
const caseSpecs = [
 ['CTX01','NET-VER-01','Roleless applicant checks own draft; changing applicationId to another owner denies before provider call'],
 ['CTX02','NET-VER-06','Draft lookup completes after new draft version/submission: stale result never shown as current'],
 ['CTX03','NET-VER-02','LIVE configuration absent while matching mock exists: UNAVAILABLE, sourceMode LIVE; no mock adapter selection'],
 ['CTX04','NET-VER-07','Recheck generation increments; old results retained, stale lease cannot append accepted assessment'],
 ['CTX05','NET-VER-08','School reviewer with current delegation reads submitted CLEAN evidence; uploader-only default does not block authorized reviewer'],
 ['CTX06','NET-VER-08','Revoke delegation before metadata/content/Range: every request denies bytes'],
 ['PRF01','NET-PRF-05','Draft save and publish race on same version: one winner; published snapshot remains immutable'],
 ['PRF02','NET-PRF-06','Unpublish between list and image request: direct API and image request deny; no public CDN cache'],
 ['PRF03','NET-PRF-04','Image extension/magic mismatch, EXIF metadata and decompression limit: reject or sanitized CLEAN output; never publish original metadata'],
 ['CON01','NET-CON-03','Simultaneous opposite sends: one open pair, existing record response only to authorized party, no auto-accept'],
 ['CON02','NET-CON-05','Concurrent 11th send on two nodes with 9 prior unique sends: exactly one extra request commits'],
 ['CON03','NET-CON-05','Declined pair: t < declinedAt+7 days denied, t = boundary allowed with quota; switching sender cannot evade'],
 ['CON04','NET-CON-04','Accept/withdraw and accept/expiry races: one valid transition; server now>=expiresAt never accepts'],
 ['CON05','NET-CON-05','Supplement at day29 preserves initial expiresAt; policy update does not rewrite old deadlines'],
 ['CON06','NET-CON-08','Reminder worker retry/crash and state change: one outbox event per request/day7/day21, no reminder after accept'],
 ['GOV01','NET-GOV-02','Maker confirms own decision with second session: denied by userId, not session identifier'],
 ['GOV02','NET-GOV-02','Maker loses authority or target/snapshot changes before checker confirms: STALE/no domain effect'],
 ['GOV03','NET-GOV-02','Direct legacy suspend/revoke/RESTORE/CHANGE_REPRESENTATIVE call without dual receipt: no bypass'],
 ['GOV04','NET-GOV-02','Two checkers confirm same proposal: one applied effect, one terminal result/conflict, one audit/outbox effect'],
 ['GOV05','NET-GOV-08','Emergency restriction only denies target; FILE/AUDIT/entry proof must be current and scoped. Unrelated audit or student-private file cannot become proof; no new role, primary or read permission'],
 ['GOV06','NET-GOV-08','Review at 24h boundary, worker restart and delayed delivery: overdue escalation deduped; never auto-lift'],
 ['GOV07','NET-GOV-08','Independent emergency review REQUEST_LIFT does not lift; dual lift still respects expired mandate/other restrictions'],
 ['GOV08','NET-GOV-05','Requester cannot read reviewer note/reporter identity; RESOLVED concern cannot suspend or grant rights itself'],
 ['SUB01','NET-SUB-03','One of 20 files wrong binding or not CLEAN: no artifact, pointer, version, audit or history committed'],
 ['SUB02','NET-SUB-04','Revision writes v2 ordered refs while v1 remains exact, immutable and readable under current access'],
 ['SUB03','NET-SUB-05','Old URL artifact still reconstructs with empty fileIds; corrupt mixed artifact fails closed, never silently drops refs'],
 ['NFR01','NET-NFR-02','Current authorization checked before idempotent replay, including after unpublish/revoke/emergency restriction'],
 ['NFR02','NET-NFR-06','Clean and upgrade supported lineages: V45 retained, no existing submission_files/table checksum changes'],
 ['NFR03','NET-NFR-04','Provider/SMTP/scanner unavailable: finite workers, no lock across I/O, no unrelated Placement dispatcher starvation'],
 ['NFR04','NET-NFR-05','Production cleanup defaults dry-run; referenced submission/publication/evidence/history files never purged'],
];
save('ACCEPTANCE.json',{status:'DESIGNED_NOT_RUN',inheritedSrsCases:srsDir+'/ACCEPTANCE.json',cases:caseSpecs.map(([id,requirement,scenario])=>({id:'CT-NET-'+id,requirement,scenario,runtimeStatus:'NOT_RUN',evidence:null}))});
// All source snapshots used by this contract are pinned; mutable navigation catalogs are deliberately not sealed.
const sourcePaths = ['docs/srs/extensions/ORGANIZATION_NETWORK_SRS_v1.0.md',srsDir+'/DESIGN_APPROVAL.json',srsDir+'/TRACEABILITY.json',srsDir+'/ACCEPTANCE.json',
  ...Object.keys(trace.baselineHashes),...['CONTRACT.md','schemas.json','operations.json','ports.json','policy.json','states.json','permissions.csv','schema.contract.sql','acceptance.json'].map(name=>base+'/'+name),
  'src/main/java/vn/utbridora/auth/files/FileContracts.java','src/main/java/vn/utbridora/auth/files/FileResourcePolicy.java',
  'src/main/java/vn/utbridora/auth/modules/cooperation/integration/TaxVerificationConfiguration.java',
  'src/main/java/vn/utbridora/auth/modules/internship/api/SubmissionDtos.java','src/main/java/vn/utbridora/auth/modules/internship/api/SubmissionController.java',
  'src/main/java/vn/utbridora/auth/modules/internship/infrastructure/JdbcSubmissionSession.java',
  'src/main/resources/db/migration/base/V45__verification_tax_checks.sql','src/main/resources/db/migration/main/V29__t3_submission_review_comment.sql',
  'src/main/java/vn/utbridora/auth/security/SecurityConfig.java','src/main/java/vn/utbridora/auth/api/AuthController.java','src/main/resources/application.yml','web-demo/src/api.ts'];
save('SOURCES.json',{baseCommit:trace.baseCommit,integrationBranch:'feature/organization-onboarding-partners',srsApprovalStatus:approval.status,
  envFilesCopied:false,files:sourcePaths.map(file=>({path:file,sha256:sha(bytes(file))})),runtimeSourceProves:'Source/API/table shapes only; no runtime execution by this task'});

function oasRefs(value){ if(Array.isArray(value))return value.map(oasRefs);if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([key,v])=>[key,key==='$ref'&&typeof v==='string'?v.replace('#/$defs/','#/components/schemas/'):oasRefs(v)]));return value; }
const paths={};
for(const row of operations){
  if(row.origin==='INHERITED_SPECIFIED'){
    const inherited=structuredClone(inheritedOpenApi.paths[row.path][row.method]);
    for(const p of inherited.parameters||[])if(p.in==='header'&&p.name==='X-XSRF-TOKEN'){p.name='X-CSRF-TOKEN';p.description='Use headerName returned by auth/csrf. Current HttpSessionCsrfTokenRepository default is X-CSRF-TOKEN.';}
    inherited['x-origin']=row.origin;
    paths[row.path]??={};paths[row.path][row.method]=inherited;continue;
  }
  const parameters=[...row.path.matchAll(/\{([^}]+)\}/g)].map(([,name])=>({name,in:'path',required:true,schema:oasRefs(U)}));
  if(row.method!=='get')parameters.push({name:'X-CSRF-TOKEN',in:'header',required:true,schema:str(256),description:'Use actual headerName returned by GET /api/v1/auth/csrf; current session repository default shown.'});
  if(row.workspaceHeader)parameters.push({name:'X-Organization-Id',in:'header',required:true,schema:oasRefs(U),description:'Workspace selector only; must match current authority and organization path if present.'});
  if(row.guard==='FILE_POLICY')parameters.push({name:'X-Organization-Id',in:'header',required:false,schema:oasRefs(U),description:'Conditionally required for PARTNER_MEDIA upload/read. Viewer workspace checked as directory/profile current authority. Other existing resource policies retain baseline scope transport.'});
  if(row.guard==='FILE_POLICY'&&row.method==='get')parameters.push({name:'reviewContextType',in:'query',schema:en('SENSITIVE_DECISION','EMERGENCY_RESTRICTION','REVIEW_CASE'),description:'Optional paired selector with reviewContextId, never a grant; exact attached FILE proof and current reviewer purpose required.'},{name:'reviewContextId',in:'query',schema:oasRefs(U)});
  if(row.idempotency)parameters.push({name:'Idempotency-Key',in:'header',required:true,schema:oasRefs(U)});
  if(row.page){parameters.push({name:'page',in:'query',schema:integer(0,1000000)},{name:'size',in:'query',schema:integer(1,100)});}
  for(const q of row.query||[])parameters.push({name:q,in:'query',required:false,schema:oasRefs(querySchema(q))});
  const response = row.binary?{description:'Private CLEAN authorized bytes; supports single Range',content:{'application/octet-stream':{schema:{type:'string',format:'binary'}}}}:{description:'Success',content:{'application/json':{schema:oasRefs(ref(row.response))}}};
  const responses={ [String(row.successStatus)]:response,default:{description:'Error; baseline wire envelope for existing runtime operations, Error schema for new operations',content:{'application/json':{schema:oasRefs(ref('Error'))}}} };
  if(row.operationId==='networkSendConnection')responses['409']={description:'Existing authorized pair supplies existingId; other state/version conflicts use Error',content:{'application/json':{schema:{anyOf:[oasRefs(ref('NetConnectionConflictError')),oasRefs(ref('Error'))]}}}};
  if(row.binary){responses['206']=structuredClone(response);responses['416']={description:'Invalid/unsatisfiable single range after authorization'};parameters.push({name:'Range',in:'header',schema:str(100)});}
  const entry={operationId:row.operationId,summary:row.operationId,description:row.description||guards[row.guard]||'Inherited lifecycle contract; see original actor guard and amendments.',parameters,responses,
    security:[{cookieAuth:[]}], 'x-origin':row.origin,'x-current-authorization':row.guard,'x-requirements':row.requirements||[]};
  if(row.request)entry.requestBody={required:true,content:{[row.contentType||'application/json']:{schema:oasRefs(ref(row.request))}}};
  paths[row.path]??={}; paths[row.path][row.method]=entry;
}
function querySchema(q){
  if(q==='organizationType')return orgType;
  if(q==='acceptingConnections')return {type:'boolean'};
  if(q==='fromDate'||q==='toDate')return ref('Date');
  if(q==='direction')return en('INCOMING','OUTGOING');
  if(q==='reviewState')return en('PENDING','REVIEWED','OVERDUE');
  if(q==='state')return str(32);
  if(q.endsWith('Id'))return oasRefs(U);
  return str(q==='name'?200:64);
}
save('openapi.json',{openapi:'3.1.0',info:{title:'UTBridora organization network technical contract',version:'1.0.0',description:'SPECIFIED_FOR_IMPLEMENTATION; inherited lifecycle endpoints plus network extension and explicit runtime amendments. Current runtime does not implement this bundle.'},
  servers:[{url:'/'}],paths,components:{securitySchemes:inheritedOpenApi.components.securitySchemes,schemas:oasRefs(defs)},
  'x-browser-transport':'Existing SESSION cookie and headerName/token from GET /api/v1/auth/csrf. Corrects inherited documentation literal X-XSRF-TOKEN to current session default; no new authentication scheme.'});
const uuid = n => '10000000-0000-4000-8000-' + String(n).padStart(12,'0');
const profile = {summary:'Doanh nghiệp phát triển phần mềm',description:'Tìm đối tác hướng dẫn sinh viên thực tập.',conditions:'',locationCodes:['VN-HCM'],sectorRefs:[{namespace:'UTB-SECTOR-1',code:'SOFTWARE'}],periods:[{startDate:'2027-01-01',endDate:'2027-06-30'}],workItems:['Kiểm thử ứng dụng'],mentorSupport:null,expectedPlaces:5,website:'https://example.test',contacts:[],acceptingConnections:true,logoFileId:null,coverFileId:null};
const connection = {receiverOrganizationId:uuid(2),expectedSenderPublicationVersion:1,expectedReceiverPublicationVersion:2,data:{purpose:'Trao đổi kế hoạch thực tập',message:'Đề nghị trao đổi chương trình hướng dẫn.',workItems:['Kiểm thử'],sectorRefs:[],period:{startDate:'2027-01-01',endDate:'2027-06-30'},expectedPlaces:5,location:'TP Hồ Chí Minh'}};
const examples=[];
const ex=(id,schema,value,schemaValid=true,semanticValid=true)=>examples.push({id,schema,value,schemaValid,semanticValid,runtimeStatus:'NOT_RUN'});
ex('profile-save','NetProfileDraftInput',{expectedVersion:1,data:profile});
ex('profile-save-incomplete-draft','NetProfileDraftInput',{expectedVersion:1,data:{...profile,summary:'',description:''}});
ex('connection-send','NetConnectionSend',connection);
ex('connection-request-info','NetConnectionReply',{expectedVersion:1,decision:'REQUEST_INFO',reason:'Cần làm rõ lịch hướng dẫn.'});
ex('connection-reason-missing','NetConnectionReply',{expectedVersion:1,decision:'REQUEST_INFO',reason:null},true,false);
ex('connection-student-injection','NetConnectionSend',{...connection,studentIds:[uuid(99)]},false,false);
ex('profile-legal-name-injection','NetProfileDraftInput',{expectedVersion:1,data:{...profile,legalName:'Tên tự thay'}},false,false);
ex('url-artifact','NetSubmissionInput',{expectedAssignmentVersion:1,fileIds:[],url:'https://example.test/project',note:null});
ex('file-artifact','NetSubmissionInput',{expectedAssignmentVersion:1,fileIds:[uuid(5),uuid(6)],url:null,note:'Bản nộp đầu'});
ex('both-artifacts','NetSubmissionInput',{expectedAssignmentVersion:1,fileIds:[uuid(5)],url:'https://example.test/project',note:null},false,false);
ex('empty-artifacts','NetSubmissionInput',{expectedAssignmentVersion:1,fileIds:[],url:null,note:null},false,false);
ex('duplicate-files','NetSubmissionInput',{expectedAssignmentVersion:1,fileIds:[uuid(5),uuid(5)],url:null,note:null},false,false);
ex('too-many-files','NetSubmissionInput',{expectedAssignmentVersion:1,fileIds:Array.from({length:21},(_,i)=>uuid(100+i)),url:null,note:null},false,false);
ex('http-artifact','NetSubmissionInput',{expectedAssignmentVersion:1,fileIds:[],url:'http://example.test',note:null},false,false);
ex('url-userinfo','NetSubmissionInput',{expectedAssignmentVersion:1,fileIds:[],url:'https://name:password@example.test',note:null},true,false);
ex('profile-invalid-period','NetProfileDraftInput',{expectedVersion:1,data:{...profile,periods:[{startDate:'2027-06-30',endDate:'2027-01-01'}]}},true,false);
ex('suspend-proposal','NetSensitiveProposal',{plan:{action:'SUSPEND_ORGANIZATION',targetId:uuid(2),payload:{expectedVersion:3,reasonCode:'SECURITY_INCIDENT',decisionRef:'REVIEW-2026-001'}},evidenceRefs:[{referenceType:'FILE',referenceId:uuid(5),entrySequence:null}],reason:'Căn cứ đã được kiểm tra.'});
ex('sensitive-confirm','NetSensitiveConfirm',{expectedVersion:1,snapshotSha256:'a'.repeat(64),decision:'CONFIRM',reason:'Đã kiểm tra độc lập.'});
ex('wrong-plan-payload','NetSensitiveProposal',{plan:{action:'SUSPEND_ORGANIZATION',targetId:uuid(2),payload:{expectedVersion:3,reason:'Không đúng schema action'}},evidenceRefs:[{referenceType:'FILE',referenceId:uuid(5),entrySequence:null}],reason:'Căn cứ.'},false,false);
const emergency={targetType:'MANDATE',targetId:uuid(3),expectedTargetVersion:2,reason:'Có căn cứ chiếm quyền đang tiếp diễn.',evidenceRefs:[{referenceType:'FILE',referenceId:uuid(5),entrySequence:null}],affectedReviewCaseId:null};
ex('emergency-deny','NetEmergencyInput',emergency);
ex('emergency-cannot-grant','NetEmergencyInput',{...emergency,grantRole:'ADMIN'},false,false);
ex('emergency-audit-reference','NetEmergencyInput',{...emergency,evidenceRefs:[{referenceType:'AUDIT_EVENT',referenceId:uuid(9),entrySequence:null}]});
ex('emergency-arbitrary-evidence-type','NetEmergencyInput',{...emergency,evidenceRefs:[{referenceType:'ANY_URL',referenceId:uuid(9),entrySequence:null}]},false,false);
ex('review-case','NetReviewDraftCreate',{kind:'APPLICATION',contextId:uuid(7),message:'Đề nghị xem xét lại quyết định của hồ sơ tôi.'});
ex('review-info','NetReviewAction',{expectedVersion:2,action:'REQUEST_INFO',publicReason:'Cần làm rõ căn cứ.',internalNote:'',requestedParty:'REQUESTER',recipientOrganizationId:null});
ex('lookup-context-only','NetCheckRequest',{expectedVersion:1});
ex('arbitrary-tax-code','NetCheckRequest',{expectedVersion:1,taxCode:'ARBITRARY'},false,false);
save('examples.json',{status:'DTO_EXAMPLES_ONLY_NOT_API_CALLS',examples});
process.stdout.write(JSON.stringify({status:'CONTRACT_REGISTRIES_GENERATED',inheritedOperations:inheritedOps.length,extensionOperations:newOps.length,totalOperations:operations.length,schemas:Object.keys(defs).length,requirements:mappings.length,extraCases:caseSpecs.length,examples:examples.length},null,2)+'\n');
