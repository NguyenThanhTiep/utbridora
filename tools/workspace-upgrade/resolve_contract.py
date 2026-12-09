"""Build the CT125 technical delta without changing the frozen BA/Word bundle.

Usage: python resolve_contract.py --baseline PATH --output PATH
The output is a design contract, never runtime configuration or user approval.
"""
from pathlib import Path
from copy import deepcopy as cp
import argparse, hashlib, json, re

def read(p): return json.loads(p.read_text(encoding='utf8'))
def dump(p, value):
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(value, ensure_ascii=False, indent=2)+'\n', encoding='utf8')
def sha(p): return hashlib.sha256(p.read_bytes()).hexdigest()
U={'type':'string','format':'uuid'}
V={'type':'integer','minimum':0,'maximum':9007199254740991}
DT={'type':'string','format':'date-time'}
def text(n=2000): return {'type':'string','minLength':1,'maxLength':n}
def enum(*v): return {'type':'string','enum':list(v)}
def nullable(v): return {'anyOf':[cp(v),{'type':'null'}]}
def ref(n): return {'$ref':'#/components/schemas/'+n}
def array(v,lo=0,hi=100): return {'type':'array','items':cp(v),'minItems':lo,'maxItems':hi,'uniqueItems':True}

def build(baseline, out, approval=None):
    schemas=read(baseline/'schemas-v1.0.json'); s=schemas['components']['schemas']
    api=read(baseline/'api-catalog.json'); states=read(baseline/'states.json')
    permissions=read(baseline/'permissions.json'); ports=read(baseline/'owner-ports.json')
    transactions=read(baseline/'transactions.json'); entities=read(baseline/'data-dictionary.json')
    def obj(n,p,required=None,description=''):
        s[n]={'type':'object','additionalProperties':False,'properties':cp(p),
              'required':list(p) if required is None else required,'description':description}
    def fields(n,p):
        s[n]['properties'].update(cp(p));s[n]['required']=list(dict.fromkeys(s[n]['required']+list(p)))
    def command(n,p,description=''): obj(n,{'expectedVersion':V,**p},description=description)
    def change(id,**v): next(a for a in api if a['id']==id).update(v)
    def add(id,method,path,request,response,permission,uc,fr,note,success=200):
        api.append(dict(id=id,method=method,path=path,request=request,response=response,
                        permission=permission,uc=uc,fr=fr,note=note,status='DESIGN_NEW',success=success))
    def machine(entity): return next(m for m in states if m['entity']==entity)
    def transition(m,f,c,t,g): m['transitions'].append(dict(zip(['from','command','to','guard'],[f,c,t,g])))

    # CT125-03: three distinct versions: room, own cursor, own preference.
    fields('Conversation',{'readCursorVersion':V})
    s['Conversation']['description']='UnreadCount counts visible persisted messages with sequence>own lastReadSequence and senderId!=subject. Own send does not silently mark unseen older messages read. Read cursor membership is not a grant.'
    change('API06',note='expectedVersion is own readCursorVersion, never Conversation.version. Lock (conversation,user); validate 0<=throughSequence<=latest committed first. throughSequence<=stored is no-op even with stale version; advancement needs CAS or409. Return fresh own cursor/version/unread; no room version bump. Recheck current access on replay.')
    fields('Notification',{'version':V})
    obj('NotificationPreferences',{'importantEmail':{'type':'boolean'},'chatDigest':{'type':'boolean'},'digestMinutes':{'type':'integer','const':15},'version':V})
    change('API63',response='NotificationPreferences',note='expectedVersion is preference version. Initial GET virtual default importantEmail=true/chatDigest=false/digestMinutes=15/version=0, no write. First PUT inserts version1 under unique user fence; concurrent stale PUT409; no effect on security/account mail.')
    add('API84','GET','/notifications/preferences',None,'NotificationPreferences','SELF','UC17','FR-N04','Get own persisted preference or virtual default/version0. No mutation or email.')
    change('API62',note='expectedVersion is Notification.version from GET; lock own notification. Already read is no-op even if stale; first read CAS, server timestamp/version++. No permission grant from notification; recheck linked resource separately.')
    change('API07',note='Recipient-scoped metadata only, recheck current owner per event/replay. Last-Event-ID opaque and bound to subject/generation; forged or other-user cursor rejected. Replay7days then CURSOR_EXPIRED/REST snapshot; heartbeat25s. Close/filter revoked subscriptions; read cursor or SSE never grants room access. No message/answer/score/credential payload.')

    # CT125-04: persist the end request before provider I/O.
    s['Meeting']['properties']['state']=enum('SCHEDULED','OPEN','ENDING','ENDED','CANCELLED')
    fields('Meeting',{'mediaDesiredState':enum('PRESENT','ABSENT')})
    fields('Admission',{'requestedAt':DT,'approvedAt':nullable(DT),'scheduleVersion':V})
    m=machine('Meeting');m['states'].insert(2,'ENDING')
    m['transitions']=[t for t in m['transitions'] if not(t['from']=='OPEN' and t['command']=='end')]
    transition(m,'OPEN','end-request','ENDING','Same DB transaction: desired ABSENT, joinDisabled, version++, fence++, invalidate WAITING/APPROVED admissions, persist media operation/outbox. No network in TX.')
    transition(m,'ENDING','provider-reconciled','ENDED','Provider acknowledged revocation of every issued identity AND room absent; matching generation/fence; never infer from HTTP202/webhook alone.')
    transition(m,'SCHEDULED','source-end','CANCELLED','Source revoke/timeout cancels schedule, admissions/reminders; desired ABSENT; enqueue cleanup if any issued credential/provider room.')
    change('API17',note='expectedVersion is Meeting.version. 202 means persisted ENDING + desired ABSENT/PENDING, join blocked immediately. Retry original key returns operation. Provider timeout records DEGRADED, never reopens. GET meeting shows actual enforcement.')
    change('API13',note='WAITING expires min(requestedAt+300s,joinCutoff,sourceUntil). APPROVED expires min(approvedAt+60s,joinCutoff,sourceUntil); waiting time does not spend the60s approval. One live admission/user/schedule; no token while WAITING.')
    change('API15',note='Only OPEN/PRESENT and current invitation/window/source/fence; APPROVED now<expiresAt. Consume once and mint90s token. Exact idempotent retry returns same encrypted ephemeral credential within original TTL, never a new TTL; after expiry request fresh admission. Credentials excluded from ordinary24h ledger/audit/cache. No media admin/create/list/record/data grants.')
    admission=machine('Admission')
    for f in ['WAITING','APPROVED']:
        transition(admission,f,'schedule-or-source-invalid','EXPIRED','Cancel/end/participant removal/schedule generation mismatch invalidates admission before further join.')
    transactions.append(['TX09','Media enforcement','Lock meeting then user admission/issued identity; issue stores iat+schedule+fence before releasing boundary. Revoke stores desired ABSENT/cutoff/fence before provider I/O.',
        'Remove every identity ever issued in this generation, including disconnected identities. Cloud revoke_token_ts >= lastIssuedIat+1 and within60s of provider current time; clock skew => DEGRADED. DeleteRoom alone is insufficient because unused credentials can recreate room. Retry1/5/15/60s then DEGRADED; reconcile every30s with a new bounded job until verified; stale jobs cannot mark confirmed.'])

    # CT125-05: template authority exists before a plan.
    scope={'enterpriseOrgId':U,'schoolOrgId':U}
    fields('AssessmentTemplateInput',scope);fields('AssessmentTemplate',scope)
    # Scope cannot change via DRAFT update; a different scope needs a new template.
    permissions.append(['SCREEN_TEMPLATE_MANAGE','Quản lý đề theo enterprise và school',
        'Create requires explicit SCREENING_TEMPLATE_MANAGE organization mandate + same school relation; existing template derives scope from persisted owner. No plan/role-only grant; deny until runtime mapping exists. Published immutable; student only own pinned template.'])
    for id in ['API28','API29','API82']: change(id,permission='SCREEN_TEMPLATE_MANAGE')
    permissions.append(['SCREEN_TEMPLATE_READ','Đọc đề theo owner hoặc bản được giao',
                        'Template manager in persisted enterprise/school scope OR own student with exact published template pinned to current eligible case; no plan/global role fallback.'])
    change('API72',permission='SCREEN_TEMPLATE_READ')
    change('API28',note='Server validates enterpriseOrgId/schoolOrgId against explicit mandate and current relation. Persist owner scope before any plan exists. No bootstrap via client planId/globalHR.')
    change('API72',note='Template manager in persisted enterprise/school scope or student reading exact published template pinned to own eligible case. Separate predicates; SCREEN_READ never grants template browsing.')
    entities.append(['TemplateOwnership','NEW','templateId; enterpriseOrgId; schoolOrgId; createdBy; version','Template publish/use checks immutable owner scope; plan same scope. No student answers or cooperation grant copied into template.'])

    # CT125-07: obligation survives a closed/replaced plan.
    obj('ScreeningRequirement',{'proposalItemId':U,'originPlanId':U,'originPlanVersion':V,'currentCaseId':nullable(U),'version':V,'required':{'const':True}})
    ports=[p if p[0]!='PORT04' else [p[0],p[1],p[2],p[3],
        'Under cooperation->proposal->requirement->case/result lock order, read persisted per-proposal requirement regardless of active plan. If required: latest applicable case must be live with immutable published PASS and current source. Closing/replacing plan, cancelling case or deleting activeSlot never clears required. Legacy only if no obligation ever attached. Publish binds current undecided SHARED proposals; new SHARED binds under same cooperation fence. A concurrent ACCEPT/publish serializes. No waive endpoint in v1.0.1.'] for p in ports]
    entities.append(['ScreeningRequirement','NEW','proposalItemId UNIQUE; originPlanId/version; currentCaseId; version; attachedAt; sourceVersion',
                     'Append requirement lineage/supersession, never delete on plan close. ACCEPT cannot look only at current active plan. No result mutation after T5 ENTERPRISE_ACCEPTED/PLACED.'])
    change('API37',note='Close prevents new invites, cancels unfinished rounds with reason; retains per-proposal screening requirement and immutable results. It never converts an already-bound proposal to legacy ACCEPT. Replacement explicitly links requirement to new eligible round under lock.')

    # CT125-08: result/case concurrency is explicit, corrections remain pending.
    grade=cp(s['ScreeningGrade']['properties']);grade.pop('expectedVersion')
    obj('ScreeningGrade',{'expectedCaseVersion':V,'expectedResultVersion':V,**grade},description='First draft expectedResultVersion=0; existing draft exact result version. Case and result both CAS; no mutation after publish.')
    obj('PublishScreeningResult',{'expectedCaseVersion':{**V,'minimum':1},'expectedResultVersion':{**V,'minimum':1},'reasonCode':text(64),'decisionRef':text(120)})
    for n in ['ScreeningResult','StaffScreeningResult']: fields(n,{'caseVersion':V})
    change('API34',request='ScreeningGrade',response='StaffScreeningResult',note='Check expectedCaseVersion AND expectedResultVersion atomically. First resultVersion0. InternalNote staff only. INTERVIEW requires HELD; NO_SHOW alone cannot grade. NO_SHOW/reschedule/correction exceptions pending PD01/PD02.')
    change('API35',request='PublishScreeningResult',note='Atomic CAS on case and result separately; source eligible, submitted artifact/HELD proof current. Public immutable result + caseVersion. Published correction/regrade endpoint disabled pending PD02; never PUT over published result.')

    # CT125-10: immutable revisions; resume does not silently change deadline.
    change('API39',note='Only current DRAFT revision editable. NEEDS_CHANGES snapshot remains immutable; create successor with API40, then submit that DRAFT. expectedVersion is aggregate project version.')
    change('API40',note='expectedVersion is project aggregate. Create one successor DRAFT from current revision; preserve reviewed snapshots/applications/offers/agreements. Submission closes old recruitment atomically; no silent changes to old terms. Same key replay same revision.')
    project=machine('FreelanceProjectRevision')
    project['transitions']=[t for t in project['transitions'] if t['command']!='resubmit']
    obj('AgreementResumeInput',{'expectedVersion':V,'reasonCode':text(64)},description='Persisted prior REVISION_REQUIRED; original dueAt still enforced, no automatic extension; cannot resume while cancellation pending.')
    change('API57',request='AgreementResumeInput',note='REVISION_REQUIRED->ACTIVE; CAS agreement; unchanged terms/dueAt, owner enrollment/source guard. No implicit acceptance or fee change.')
    for a in api:
        if a['method']=='POST' and a['path'].endswith('/withdraw'):
            a['note']+=' expectedVersion is the persisted case/application being withdrawn; reasonCode/decisionRef required by ReasonCommand. No JSON-free mutation or resource deletion.'

    # CT125-11: leases cannot resurrect suppressed deliveries.
    d=machine('NotificationDelivery')
    transition(d,'LEASED','source-invalid','SUPPRESSED','Current lease+fence; recheck recipient/source/preferences immediately before SMTP. No provider call if invalid; if SMTP already accepted keep SENT with access revocation audit, cannot unsend.')
    transition(d,'LEASED','lease-expired','RETRY','CAS fence++, clear lease; nextAttemptAt; old worker cannot update. If attempts>=5, DEAD instead. Ambiguous SMTP delivery remains possible and visible.')
    transition(d,'LEASED','lease-expired-at-limit','DEAD','attemptCount>=5; no new send budget from reclaim or manual retry.')
    change('API65',note='Only DEAD/RETRY and attemptCount<5, no live lease, current source/recipient; metadata operator+reason; same delivery key, no reset of attemptCount. Five total SMTP call starts maximum INCLUDING manual retries/reclaims. Exhausted=409 DELIVERY_RETRY_EXHAUSTED; a new logical send requires a separately authorized business event.')
    transactions.append(['TX10','Email lease','Claim increments attemptCount immediately before SMTP start under valid lease/fence; no network in transaction. Lease expiry increments fence and requeues only remaining budget.',
                         'Recheck access+event generation+expiry+preferences after claim and before call. Suppression is terminal; old lease cannot resurrect. SMTP timeout after acceptance may duplicate even with stable Message-ID; never call this exactly-once or inbox proof.'])

    # PLAN-01: reply/mention are scoped references, never another access grant.
    for n in ['MessageInput','Message']:
        fields(n,{'replyToMessageId':nullable(U),'mentionUserIds':array(U,0,20)})
    s['MessageInput']['description']+=' Reply target must be same conversation and readable now. Mentions must be unique current owner members; snapshot labels redacted on current read policy. No mention private preview/email-per-message; stable clientMessageId hashes include reply/mentions.'
    obj('ConversationMember',{'userId':U,'displayLabel':nullable(text(255)),'canMention':{'type':'boolean'}})
    obj('ConversationMemberPage',{'content':array(ref('ConversationMember')),'nextCursor':nullable(text(512))})
    add('API85','GET','/collaboration/conversations/{conversationId}/members',None,'ConversationMemberPage','OWNER_READ','UC16','FR-C02','Current mentionable members only, owner identity projection; no organization directory. Cursor scoped to conversation/subject, recheck every page.')
    entities.append(['MessageReplyMention','NEW','message.replyToMessageId FK nullable; message_mentions(messageId,userId) UNIQUE',
                     'Reply same conversation; no copied source text; references checked inside send TX. Mention set bounded20/current members; no contact discovery or access grant.'])

    # PLAN-01: immutable final submissions and explicit supplement cycle.
    obj('AssessmentSubmission',{'id':U,'attemptId':U,'versionNo':{'type':'integer','minimum':1},'answer':ref('Answer'),'submittedAt':DT})
    fields('AssessmentAttempt',{'latestSubmissionVersion':V,'supplementDueAt':nullable(DT)})
    s['AssessmentAttempt']['properties']['state']=enum('IN_PROGRESS','SUBMITTED','REVISION_REQUIRED','SUPPLEMENT_IN_PROGRESS','EXPIRED','CANCELLED')
    command('SupplementRequestInput',{'expectedCaseVersion':V,'submissionId':U,'dueAt':DT,'comment':text(2000)},'expectedVersion is attempt version; exact latest submission, submitted/unpublished case, current source. dueAt explicitly >now and <=activityClosesAt/reviewBuffer/source deadline, no automatic extension.')
    command('SupplementResumeInput',{'expectedCaseVersion':V},'Own student accepts pending supplement; server pins existing supplementDueAt, no new timer from retry.')
    obj('AssessmentSubmissionPage',{'content':array(ref('AssessmentSubmission')),'nextCursor':nullable(text(512))})
    for entity in ['AssessmentAttempt','ScreeningCase']:
        m=machine(entity)
        for value in ['REVISION_REQUIRED','SUPPLEMENT_IN_PROGRESS']:
            if value not in m['states']:m['states'].append(value)
        if entity=='AssessmentAttempt':m['terminal'].remove('SUBMITTED')
        transition(m,'SUBMITTED','request-supplement','REVISION_REQUIRED','ASSESS; CAS case+attempt+latest submission; explicit bounded dueAt; no published result; preserve old final; one pending supplement.')
        transition(m,'REVISION_REQUIRED','resume-supplement','SUPPLEMENT_IN_PROGRESS','Own student, source live, now<supplementDueAt; same attempt, immutable prior submissions.')
        transition(m,'SUPPLEMENT_IN_PROGRESS','submit-supplement','SUBMITTED','Append immutable submissionVersion++; CLEAN all-or-nothing; now<supplementDueAt; no grading from draft.')
        for f in ['REVISION_REQUIRED','SUPPLEMENT_IN_PROGRESS']:
            transition(m,f,'source-expire','EXPIRED','Deadline server/source; never auto-submit draft or automatically FAIL.')
            transition(m,f,'cancel','CANCELLED','Owner withdrawal/revoke/close, record reason; preserve all submissions.')
        s[entity]['properties']['state']=enum(*m['states'])
    change('API32',note='Student only IN_PROGRESS or SUPPLEMENT_IN_PROGRESS; CAS attempt version; source/deadline current. Never edit previous immutable final.')
    change('API33',note='Initial submitBy or persisted supplementDueAt according to state. CAS attempt; final answer mode/CLEAN; append immutable submission version, case SUBMITTED/outbox atomically. Stable retry cannot create extra version; original submissions remain readable through history.')
    obj('AssessmentAttemptMetadata',{k:v for k,v in s['AssessmentAttempt']['properties'].items() if k!='answer'})
    add('API86','POST','/screening/attempts/{attemptId}/supplements','SupplementRequestInput','AssessmentAttemptMetadata','SCREEN_ASSESS','UC25','FR-R07,FR-R08','Before result publish; return attempt metadata without student draft answer. dueAt within remaining activity/review/source window, no reservation extension.')
    add('API87','POST','/screening/attempts/{attemptId}/supplements:resume','SupplementResumeInput','AssessmentAttempt','SCREEN_STUDENT','UC25','FR-R07','CAS case+attempt; fixed supplementDueAt; student owns attempt; no new attempt/timer.')
    add('API88','GET','/screening/attempts/{attemptId}/submissions',None,'AssessmentSubmissionPage','ANSWER_READ','UC25','FR-R07','Student own immutable finals; assigned assessor only submitted finals. No draft visibility. Cursor history/version order, current access on each read.')
    entities.append(['AssessmentSupplement','NEW','id; attemptId; submissionId; requestedBy; comment; dueAt; state; version',
                     'One pending supplement/attempt; latest final immutable. Attempt final FK replaced by submission history + latest pointer; grade pins latest submission. Prior finals not overwritten.'])

    pending=[
        {'id':'PD01','issues':['CT125-06'],'status':'PROPOSED_NOT_APPROVED','proposal':'NO_SHOW chỉ ghi nhận vắng, không tự FAIL; MANAGE hẹn lại, ứng viên RSVP lại; không giới hạn số lần trong cửa sổ nguồn hiện hành, không gia hạn quota/reservation. Hết cửa sổ -> EXPIRED, không tự REJECT T5.','alternative':'Chỉ cho phép một lần hẹn lại; sau đó người phụ trách đóng case có lý do.'},
        {'id':'PD02','issues':['CT125-08'],'status':'PROPOSED_NOT_APPROVED','proposal':'Sửa kết quả đã công bố bằng revision mới có lý do/thông báo; khóa ACCEPT trong lúc chấm lại; giữ kết quả cũ. Chỉ trước T5 ENTERPRISE_ACCEPTED/PLACED; sau đó chuyển quy trình xử lý riêng, không sửa ngầm.','alternative':'Không sửa/chấm lại trong v1; giữ kết quả công bố và dùng quy trình ngoại lệ riêng.'},
        {'id':'PD03','issues':['CT125-09'],'status':'PROPOSED_NOT_APPROVED','proposal':'Được ứng tuyển lại sau từ chối offer khi dự án còn tuyển và đủ điều kiện; đóng tuyển chặn offer mới, offer đã gửi vẫn được phản hồi tới hạn. Thu hồi offer PENDING có lý do -> application REJECTED, giải phóng chỗ; đổi offer phải sinh bản mới và sinh viên xem/xác nhận lại, tổng giữ chỗ tối đa48h từ offer đầu và trước workStart. Agreement đã nhận chỉ thay qua thỏa thuận riêng, không đơn phương sửa.','alternative':'Một lần ứng tuyển/dự án; đóng tuyển thu hồi mọi offer chưa nhận.'},
        {'id':'PD04','issues':['CT125-12'],'status':'PROPOSED_NOT_APPROVED','proposal':'Chưa bật tự xóa nội dung chat/hồ sơ mới khi chưa duyệt retention; 180/365 ngày vẫn là DESIGN_DEFAULT. SSE replay7 ngày là cửa sổ đồng bộ kỹ thuật; cursor hết hạn buộc REST resync. Trước dữ liệu thật phải chốt chính sách lưu/xóa.','alternative':'Chốt riêng thời hạn và phạm vi lưu/xóa trước khi bật module mới với dữ liệu thật.'},
    ]
    registry={
        'status':'DESIGN_REGISTRY_NOT_RUNTIME_ENABLED','schemaVersion':1,
        'capabilities': ['SCREENING_MANAGE','SCREENING_DELEGATE','SCREENING_TEMPLATE_MANAGE','SCREENING_INTERVIEW','SCREENING_ASSESS','FREELANCE_PROJECT_MANAGE','FREELANCE_PROJECT_DELEGATE','PROJECT_REVIEW','PROJECT_CANCELLATION_RESOLVE','NOTIFICATION_DELIVERY_OPERATE'],
        'filePolicies':[
            {'resourceType':'CONVERSATION','purpose':'CHAT_ATTACHMENT','maxFiles':5,'maxBytes':10485760,'mime':['application/pdf','image/png','image/jpeg'],'ownerPort':'PORT05'},
            {'resourceType':'ASSESSMENT_ATTEMPT','purpose':'ASSESSMENT_ANSWER','maxFiles':5,'maxBytes':20971520,'mime':['application/pdf','application/zip'],'ownerPort':'SCREEN_STUDENT/ANSWER_READ'},
            {'resourceType':'FREELANCE_APPLICATION','purpose':'FREELANCE_APPLICATION_EVIDENCE','maxFiles':5,'maxBytes':10485760,'mime':['application/pdf','image/png','image/jpeg'],'ownerPort':'APPLICATION_SELF/APPLICATION_PARTY'},
            {'resourceType':'FREELANCE_AGREEMENT','purpose':'FREELANCE_DELIVERY','maxFiles':5,'maxBytes':20971520,'mime':['application/pdf','application/zip'],'ownerPort':'AGREEMENT_STUDENT/AGREEMENT_READ'}],
        'eventEnvelope':['eventId','schemaVersion','aggregateType','aggregateId','aggregateVersion','ownerRef','occurredAt','requestId','eventType'],
        'domainEvents':['MessageCreated','ReadCursorAdvanced','NotificationRead','NotificationPreferenceChanged','MeetingScheduled','MeetingRescheduled','MeetingCancelled','MeetingEndRequested','MediaEnforcementChanged','ScreeningRequirementAttached','ScreeningInvited','ScreeningSubmitted','AssessmentSupplementRequested','ScreeningResultPublished','ProjectSubmitted','ProjectReviewed','ProjectPublished','OfferCreated','OfferExpired','OfferRevoked','OfferReplaced','OfferDecided','AgreementCreated','DeliverySubmitted','DeliveryReviewed','AgreementClosed','AgreementCancelled','OwnerAccessChanged'],
        'eventRules':'Versioned payload IDs/source versions only. Consumer dedup(eventId,consumer); recipient projection from current owner; no private text/answer/internalNote/JWT. Unknown schema version to metadata DLQ, never permissive dispatch.',
        'errorMappings':{'INVALID_REQUEST':'SCHEMA_VALIDATION','UNAUTHENTICATED':'SESSION_EXPIRED','ACCESS_DENIED':'FORBIDDEN','VALIDATION_FAILED':'BUSINESS_VALIDATION','FILE_NOT_READY':'DEPENDENCY_UNAVAILABLE'},
        'newErrorCodes':{'SOURCE_EXPIRED':410,'CURSOR_EXPIRED':410,'DELIVERY_RETRY_EXHAUSTED':409,'SCREENING_REQUIRED':409},
        'gates':'New names are proposed registry entries. Add backend enum/validators/owner file policies+atomic binding+download/cleanup before enable. Map error envelope to existing C.0 handler; logical Error schema is not an instruction to replace runtime baseline. No global role or broad demo grant.'}
    migration={'status':'DESIGN_ONLY_NO_SQL_EXECUTED','flywaySourceHead':'V49 in source; runtime must be checked before choosing a new version',
        'stages':['Add tables/unique constraints and typed capability/event/file/error registry with all new module/worker flags OFF.',
                  'Wire owner membership and existing assignment/mandate chains; no automatic capability grant to existing global HR/Admin.',
                  'Backfill only valid owners idempotently with source generation. No historical email fanout/import delivery.',
                  'Test fresh+upgrade DB, concurrent uniqueness, rollback flags and restore on isolated environment. Preserve old migration bytes.',
                  'Enable module only after runtime adapters and gate tests pass. Product PD01..04 remain disabled/unimplemented until decision.',
                  'Rollback disables new routes/worker flags first; do not down-migrate/drop tables/history or reset user data.'],
        'retention':{'businessContent':'UNDECIDED_NO_AUTOMATIC_PURGE','designDefaultsDays':[180,365],'sseReplayDays':7,'sseExpired':'REST_RESYNC_REQUIRED'},
        'ai':'Existing AI code/data ports remain; model/renderer/flags unchanged; human labels/quality/pilot acceptance still pending. No AI scoring rule added by this delta.'}
    source_reconciliation={'CT125-01':{'status':'SOURCE_RECONCILED_NOT_RUNTIME_RETESTED',
        'source':'src/main/java/vn/utbridora/auth/partner/PartnerConnections.java',
        'states':['PENDING','NEEDS_INFORMATION','ACCEPTED','DECLINED','WITHDRAWN','EXPIRED','CLOSED'],
        'terminal':['DECLINED','WITHDRAWN','EXPIRED','CLOSED'],
        'rules':['Only DECLINED sets pair declined_until=decision+7d; withdraw/expire/close do not create a new cooldown. Existing pair fence still applies.',
                 'ACCEPTED blocks new connection until explicit CLOSE; requests expire after30d without extending on supplement.',
                 'Resend needs current publications/readiness/authority, pair lock, sender10/24h quota and any unexpired decline cooldown; receipt rechecks current access.']},
        'CT125-02':{'status':'BASELINE_DEFERRALS_PRESERVED','source':'docs/contracts/extensions/partner-directory-v1.1-delta-final/METRIC_DICTIONARY.md',
                    'rules':['Only source/release-gated activation date and activation timeline; partner/activity counts remain deferred; no invented zeros.']},
        'CT125-13':{'status':'EXISTING_AI_PRESERVED_QUALITY_PENDING','source':'docs/contracts/extensions/ai-advisory-v1/EVALUATION_PLAN.md'}}

    decisions=cp(pending)
    if approval is not None:
        receipt=read(approval)
        if receipt.get('status')!='USER_CONFIRMED' or set(receipt.get('approvedDecisionIds',[]))!={'PD01','PD02','PD03','PD04'}:
            raise ValueError('A scoped PD01..04 user approval receipt is required')
        # Bind approval to the exact reviewable proposal bytes, not a new paraphrase.
        approved={x['id']:x['proposal'] for x in receipt['approvedProposals']}
        if any(approved.get(x['id'])!=x['proposal'] for x in decisions):raise ValueError('Approval proposal mismatch')
        for x in decisions:x.update(status='USER_CONFIRMED',approvalReceiptSha256=sha(approval))
        pending=[]
        # PD01: keep case/timer, use new meeting when earlier meeting is terminal.
        fields('AttendanceInput',{'meetingId':U,'scheduleVersion':{**V,'minimum':1}})
        change('API69',note='Assigned INTERVIEW+ASSESS; expectedVersion is case version, meetingId belongs to same case/current scheduleVersion. Human HELD proof -> SUBMITTED, never inferred from provider presence. NO_SHOW recorded only at/after scheduled endsAt; append attendance and return case CONFIRMED, never automatic FAIL. MANAGE may reschedule while full activity+review fits source; candidate RSVP again. Terminal meeting immutable: create another meeting for same case. No cap within source, no timer/reservation extension. Source expiry -> EXPIRED, not auto T5 rejection. PD01 USER_CONFIRMED.')
        change('API10',note='expectedVersion Meeting.version. Only SCHEDULED; increment scheduleVersion, invalidate old RSVP/admissions/reminders. For an ENDED/CANCELLED interview create a new meeting under same eligible case; never reopen terminal meeting. Full source window revalidated.')
        case=machine('ScreeningCase')
        transition(case,'IN_PROGRESS','record-no-show','CONFIRMED','Assigned interviewer records NO_SHOW; no published result/automatic FAIL; scheduling uses remaining source window.')
        transition(case,'CONFIRMED','record-no-show','CONFIRMED','Same-case/current-schedule meeting ended; append no-show/version++, no implicit FAIL or T5 rejection.')
        # PD02: a correction draft blocks ACCEPT while preserving published history.
        case['states'].append('RESULT_CORRECTION_PENDING')
        s['ScreeningCase']['properties']['state']=enum(*case['states'])
        obj('ResultCorrectionInput',{'expectedCaseVersion':{**V,'minimum':1},'expectedResultVersion':{**V,'minimum':1},'reasonCode':text(64),'decisionRef':text(120),'reason':text(2000)})
        fields('ScreeningResult',{'supersedesResultId':nullable(U),'correctionPending':{'type':'boolean'},'effectiveForDecision':{'type':'boolean'}})
        fields('StaffScreeningResult',{'supersedesResultId':nullable(U),'correctionPending':{'type':'boolean'},'effectiveForDecision':{'type':'boolean'}})
        add('API89','POST','/screening/cases/{screeningCaseId}/result-corrections','ResultCorrectionInput','StaffScreeningResult','SCREEN_ASSESS','UC26','FR-R08',
            'Under cooperation/proposal/requirement/case/result locks: before T5 ENTERPRISE_ACCEPTED/PLACED only; current source live; no correction already pending. Append new result revision DRAFT/version1 and reason; preserve previous published result, set correctionPending and block ACCEPT atomically, emit safe notification. PD02 approved.',201)
        transition(case,'RESULT_PUBLISHED','request-result-correction','RESULT_CORRECTION_PENDING','ASSESS + both versions + reason; before T5 accepted/placed, source current; prior published snapshot preserved, PASS guard blocked.')
        transition(case,'RESULT_CORRECTION_PENDING','publish-correction','RESULT_PUBLISHED','Both case+current draft CAS; publish new immutable revision/supersedes chain; current source; unblocks only if latest effective outcome PASS.')
        transition(case,'RESULT_CORRECTION_PENDING','source-expire','EXPIRED','Preserve all result revisions, no effective PASS for T5.')
        change('API34',note='CAS expectedCaseVersion and expectedResultVersion; first draft0. Editable result draft only, including new correction draft. No overwrite of published revision. NO_SHOW alone cannot grade. InternalNote staff only.')
        change('API35',note='CAS case+draft result separately; publish immutable revision and supersedesResultId; if correction pending atomically supersede effective pointer. Source/submission-or-HELD proof current; forbid after T5 accepted/placed. Safe student notification, no internalNote.')
        change('API36',note='Latest published student projection only. While correction pending, old snapshot remains readable with correctionPending=true/effectiveForDecision=false. Latest published revision effective only when case/source live and no pending correction. Internal notes excluded.')
        entities.append(['ResultCorrection','NEW','resultId; screeningCaseId; revision; supersedesResultId; reason; createdBy; publishedAt; state; version',
                         'Published immutable; current draft/effective result pointers separate. Pending correction invalidates T5 PASS gate; publishing new revision and supersession atomic. No corrections after T5 accepted/placed.'])
        # PD03: close blocks new offers; existing offers retain their exact deadline.
        for a in api:
            if a['path'].endswith('/select'):
                a['note']+=' Project current revision PUBLISHED/open and now<applyUntil; closed recruitment denies new offers. firstOfferedAt fixed for hold budget.'
        change('API83',note='Pending offer only; expectedVersion old offer. Same application/pending seat; revoke old immutable offer and create replacement. confirmBy<=firstOfferedAt+48h and <=workStart; budget never restarts. Student must view/confirm new version; rejected old version cannot ACCEPT. RECRUITMENT_CLOSED forbids replacement/new offer. Accepted agreement terms cannot change here.')
        change('API52',note='Offer pending/version and now<confirmBy plus source/enrollment; original approved terms. RECRUITMENT_CLOSED does not revoke an already-issued pending offer; it may still be accepted/declined until original deadline. ACCEPT201 agreement, DECLINE200 application; atomic pending--/accepted++ or release. No extended hold.')
        command('OfferRevokeInput',{'expectedApplicationVersion':{**V,'minimum':1},'reasonCode':text(64),'decisionRef':text(120)})
        add('API90','POST','/freelance/offers/{offerId}/revoke','OfferRevokeInput','FreelanceApplication','PROJECT_MANAGE','UC29','FR-F05,FR-F06',
            'expectedVersion is offer version. Lock project->application->offer; PENDING only, CAS both. Offer REVOKED, application REJECTED, release pending seat once, audit reason and notify. No revoke of accepted agreement; use cancellation workflow.')
        application=machine('FreelanceApplication')
        transition(application,'SELECTED_PENDING_CONFIRM','revoke-offer','REJECTED','Manager reason, offer/application CAS, release one pending seat; history preserved. Reapply only if project still open.')
        entities.append(['OfferHoldBudget','NEW','applicationId; firstOfferedAt; currentOfferId; pendingSeat; version',
                         'Replacement cannot reset firstOfferedAt; all confirmBy<=firstOfferedAt+48h/workStart. Close recruitment blocks new/replace offers; existing pending offers retain original confirmBy.'])
        transactions.append(['TX11','Freelance exceptions','Close/select/replace/revoke/accept serialized under project->application->offer locks.',
                             'Reapply permitted from DECLINED/REJECTED/WITHDRAWN/OFFER_EXPIRED only when current project revision open, window/enrollment/consent valid. Prior histories remain; one live application/student/project. ACCEPTED keeps unique occupied slot even after agreement close/cancel. No unilateral accepted-terms edit.'])
        # PD04 approves deferral, not a retention duration or AI quality result.
        migration['retention']['decision']='PD04 USER_CONFIRMED: do not enable automatic purge until retention policy separately approved'
        migration['stages'][4]='Enable only after runtime adapters and gate tests pass. PD01..04 user-approved design rules must be implemented and tested; approval is not implementation.'
        registry['domainEvents'].append('ScreeningResultCorrectionRequested')
        dump(out/'PRODUCT_APPROVAL.json',receipt)

    trace=read(baseline/'traceability.json')
    acceptance=read(baseline/'acceptance-cases.json')
    for t in trace:
        t['apis']=[a['id'] for a in api if t['requirement'] in a['fr'].split(',')]
        if not t['requirement'].startswith('FR-B'):
            t['contractLocator']='contracts/openapi-upgrade-v1.0.1.json, states.json, owner-ports.json, registry.json'
    planned=[
        ('CT03-CURSOR','CT125-03','UC17','FR-C06','Two devices advance cursor concurrently; stale lower cursor/no-op, beyond latest rejects; room version independent.'),
        ('CT03-PREF','CT125-03','UC17','FR-N04','GET virtual default/version0 then two concurrent PUTs; one advances, other409; security mail unaffected.'),
        ('CT04-END','CT125-04','UC21','FR-M05','End while provider down: persisted ENDING/ABSENT, join blocked, PENDING/DEGRADED until every identity revoked and room absent.'),
        ('CT04-ADMISSION','CT125-04','UC20','FR-M03','Wait near300s then approve:60s starts at approval; reschedule/revoke invalidates; no token during WAITING.'),
        ('CT05-TEMPLATE','CT125-05','UC22','FR-R06','Create template before plan with correct mandate/scope; wrong school/global HR denied; published immutable.'),
        ('CT07-OBLIGATION','CT125-07','UC26','FR-R09','Close/replace active plan and race T5 ACCEPT; persisted requirement still demands latest live PASS; no quota increase.'),
        ('CT08-VERSION','CT125-08','UC26','FR-R08','Case fresh/result stale or result fresh/case stale: publish409; neither overwritten.'),
        ('CT10-REVISION','CT125-10','UC27','FR-F02','NEEDS_CHANGES snapshot not edited; successor DRAFT reviewed independently; old applications/agreements unchanged.'),
        ('CT11-LEASE','CT125-11','UC33','FR-N06','Access revoke after claim suppresses before SMTP; old fence cannot resurrect; reclaim/manual never exceed5 call starts.'),
        ('PLAN01-REPLY','PLAN-01','UC16','FR-C02','Cross-room reply/foreign mention reject whole send; replay hash includes both; no copied private preview.'),
        ('PLAN01-SUPPLEMENT','PLAN-01','UC25','FR-R07','Latest submitted answer requests bounded supplement; old final immutable; assessor never sees draft; retry adds no extra version.'),
    ]
    if approval is not None:
        planned += [('PD01-NOSHOW','CT125-06','UC24','FR-R05','NO_SHOW from exact ended meeting preserves case/reservation; new meeting/RSVP within source; expiry not automatic T5 rejection.'),
                    ('PD02-CORRECTION','CT125-08','UC26','FR-R08','Correction locks ACCEPT while preserving previous published result; new immutable revision notifies student; after T5 accepted/placed409.'),
                    ('PD03-OFFER','CT125-09','UC29','FR-F06','Close/select/revoke/replace/accept races preserve one pending seat and first-offer48h budget; existing offer survives recruitment close.'),
                    ('PD04-RETENTION','CT125-12','UC18','FR-C08','No automated180/365day content purge; SSE expiry requests resync; approved deferral does not become duration/AI quality acceptance.')]
    delta_cases=[dict(id=id,issue=issue,useCase=uc,requirement=fr,scenario=scenario,executionStatus='NOT_EXECUTED_RUNTIME_ACCEPTANCE') for id,issue,uc,fr,scenario in planned]

    # Apply to cloned OpenAPI, preserving baseline endpoints and auth details.
    openapi=read(baseline/'openapi-upgrade-v1.0.json')
    openapi['info']['version']='1.0.1-technical-delta'
    openapi['info']['description']='CT125 technical design; PD01..04 '+('USER_CONFIRMED' if approval else 'pending')+'. Not runtime/deployed/QA acceptance. Frozen Word/SRS baseline unchanged.'
    openapi['components']['schemas']=s
    for a in api:
        path=openapi['paths'].setdefault(a['path'],{})
        op=path.get(a['method'].lower(),{})
        if not op:
            params=[{'in':'path','name':n,'required':True,'schema':U} for n in re.findall(r'{(.*?)}',a['path'])]
            if a['method']!='GET':
                params += [{'in':'header','name':'Idempotency-Key','required':True,'schema':text(128)},
                           {'in':'header','name':'X-CSRF-Token','required':True,'schema':text(512)}]
            op={'operationId':a['id'],'parameters':params,'responses':{},'tags':[a['path'].split('/')[1]]}
            for code in ['400','401','403','404','409','410','422','429','503']:
                op['responses'][code]={'description':'Existing C.0 envelope; see registry mapping','content':{'application/json':{'schema':ref('Error')}}}
        op.update({'summary':a['method']+' '+a['path'],'description':a['note'],
                   'x-implementation-status':a['status'],'x-permission':a['permission'],
                   'x-use-case':a['uc'],'x-requirements':a['fr'].split(',')})
        if a['request']:op['requestBody']={'required':True,'content':{'application/json':{'schema':ref(a['request'])}}}
        if a['response']:
            kind='text/event-stream' if a['id']=='API07' else 'application/json'
            op['responses'][str(a['success'])]={'description':a['note'] or 'Success','content':{kind:{'schema':ref(a['response'])}}}
        if a['id'] in ['API85','API88']:
            op['parameters'] += [{'in':'query','name':'cursor','schema':text(512)}, {'in':'query','name':'limit','schema':{'type':'integer','minimum':1,'maximum':100,'default':25}}]
        path[a['method'].lower()]=op
    payloads={'schemas-v1.0.1':schemas,'openapi-upgrade-v1.0.1':openapi,'api-catalog':api,'states':states,
              'permissions':permissions,'owner-ports':ports,'transactions':transactions,'data-dictionary':entities,
              'registry':registry,'migration-and-retention':migration,'product-decisions-pending':pending,'product-decisions':decisions,
              'source-reconciliation':source_reconciliation,'traceability':trace,'acceptance-cases':acceptance,'technical-delta-tests':delta_cases}
    for name,value in payloads.items():dump(out/(name+'.json'),value)
    dump(out/'MANIFEST.json',{'version':'1.0.1-technical-delta','status':'DESIGN_PRODUCT_EXCEPTIONS_APPROVED_IMPLEMENTATION_PENDING' if approval else 'DESIGN_TECHNICAL_DELTA_WITH_PRODUCT_GATES',
        'baseline':[{'path':p.name,'sha256':sha(p)} for p in sorted(baseline.glob('*.json'))],
        'files':[{'path':p.name,'sha256':sha(p)} for p in sorted(out.glob('*.json')) if p.name not in ['MANIFEST.json','VERIFICATION.json']],
        'runtimeAcceptance':False,'deploymentChanged':False,'pendingProductDecisions':[x['id'] for x in pending]})
    return out

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--baseline',type=Path,required=True);p.add_argument('--output',type=Path,required=True);p.add_argument('--approval',type=Path)
    args=p.parse_args();build(args.baseline,args.output,args.approval);print('CT125 design generated; product status follows scoped approval receipt.')
