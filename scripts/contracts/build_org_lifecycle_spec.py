from pathlib import Path
import json, csv, hashlib, re, html

ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'docs/contracts/extensions/organization-lifecycle-v1'
SRS=ROOT/'docs/srs/extensions/ORGANIZATION_LIFECYCLE_SRS_v1.0.md'
OUT.mkdir(parents=True,exist_ok=True);SRS.parent.mkdir(parents=True,exist_ok=True)
def write(name,value):
    p=OUT/name;p.write_text(value if isinstance(value,str) else json.dumps(value,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def csvwrite(name,rows):
    with (OUT/name).open('w',encoding='utf-8-sig',newline='') as f:
        w=csv.DictWriter(f,fieldnames=list(rows[0]));w.writeheader();w.writerows(rows)

# One registry drives the SRS, traceability and acceptance catalogue.
req=[]
def R(key,title,actor,rule,accept,owner='T1'):
    req.append(dict(id='ORG-'+key,title=title,actor=actor,rule=rule,accept=accept,owner=owner))
R('01','Đăng ký người nộp','PUBLIC','Email mới chỉ tạo challenge, chưa tạo user, membership hoặc organization. Chấp nhận token kèm tên và mật khẩu mới tạo ACTIVE identity không có business role.','Email chưa xác thực không lập application; sau accept có một identity, không có membership.')
R('02','Email đã tồn tại và claim đang chờ','PUBLIC/SELF','Email canonical là LOWER(TRIM), không bỏ dấu chấm/plus Gmail. ACTIVE identity phải đăng nhập; tài khoản khóa hoặc pending ROSTER/MENTOR/LEGACY không được đăng ký đè.','Response đăng ký chung 202; không đổi password, claim/token mời cũ hoặc membership; race cùng email chỉ một identity.')
R('03','Token và gửi lại','PUBLIC/SELF','ORG_EMAIL_VERIFY và ORG_MEMBER_INVITE là purpose riêng; token 48 giờ, current generation duy nhất, hash SHA-256, entropy 256 bit. Resend 5 phút, tối đa 3 lần/24h/purpose/email.','Token cũ sau rotation bị từ chối; replay accept không tạo hiệu ứng mới; expired/consumed/revoked có lỗi xác định.')
R('04','Hồ sơ và loại yêu cầu','APPLICANT','Owner đã xác thực email tạo NEW_ORGANIZATION, JOIN_REPRESENTATIVE, CHANGE_REPRESENTATIVE, CHANGE_IDENTITY hoặc RESTORE. Không chuyển purpose hoặc owner sau tạo.','Mỗi purpose dùng đúng target/previous/nominee; trường sai schema400; ID ngoài scope404.')
R('05','Soạn và gửi hồ sơ','APPLICANT','DRAFT/NEEDS_CHANGES được sửa; SUBMITTED giữ snapshot bất biến. Submit cần đủ trường, evidence CLEAN đúng binding và consent nhận tư cách/quyền được đề nghị.','Sửa nháp không đổi snapshot đã nộp; submit tăng submissionNo đúng một lần.')
R('06','Rút và nộp lại','APPLICANT','Rút DRAFT/SUBMITTED/NEEDS_CHANGES; APPROVED/REJECTED/WITHDRAWN/EXPIRED bất biến. Nộp lại tạo ID mới có previousApplicationId.','Withdraw với approve chỉ một lệnh thắng; không tái mở bản terminal.')
R('07','Chống trùng và identity key','ADMIN/APPLICANT','Một key (organizationType,namespace,normalizedCode) chỉ thuộc một organization. Tên gần giống chỉ hỗ trợ review; applicant không được tự bind identity người khác.','Hai approval cùng key không tạo hai org; trùng chuyển hồ sơ sang retry purpose đúng, không auto-merge.')
R('08','Xem hồ sơ đúng phạm vi','APPLICANT/ADMIN','Applicant chỉ xem hồ sơ sở hữu và history công bố; reviewer xem qua quyền admin riêng. Không trả reviewer note hoặc check nội bộ trong applicant DTO.','Đổi applicationId/fileId/historyId/replay scope không lấy được dữ liệu người khác.')
R('09','Tiêu chí xét duyệt','ADMIN','PolicyVersion cố định trên application: pháp danh/định danh, liên hệ, căn cứ đại diện, minh chứng theo loại và nguồn kiểm tra. Email hoặc mã hợp lệ định dạng không tự chứng minh quyền đại diện.','Không đủ evidence category hoặc check bắt buộc chưa đạt thì APPROVE422; không có kết quả tra cứu giả.')
R('10','Duyệt bổ sung và từ chối','ADMIN','Chỉ SUBMITTED; expectedVersion/submissionNo; APPROVE, REQUEST_INFO hoặc REJECT. Người nộp/nominee không tự duyệt.','REQUEST_INFO cần missingFields+reason; REJECT cần reason; quyết định gắn đúng snapshot.')
R('11','Approval nguyên tử','ADMIN','Decision, organization, identity key, membership, representative/mandate, history, audit và notification outbox cùng transaction. Không có APPROVED nhưng provisioning chưa xong.','Inject lỗi ở từng bước rollback hết; mail delivery thất bại sau commit không đảo approval.')
R('12','Tư cách đại diện ban đầu','ADMIN/BENEFICIARY','NEW/JOIN beneficiary là owner đã consent. Role chỉ SCHOOL_STAFF cho UNIVERSITY hoặc ENTERPRISE cho ENTERPRISE. Không cấp ADMIN, STUDENT, HR/Mentor bằng approval.','Một membership phù hợp; thay đổi securityVersion buộc phiên cũ đăng nhập lại; không mở PII cho admin.')
R('13','Mandate trường không phụ thuộc kỳ','ADMIN/SCHOOL_LEAD','School mandate gốc có thời hạn, ceiling quyền và field mask, độc lập term; cho thiết lập trường và ủy quyền theo kỳ. Một primary mandate ACTIVE tại một thời điểm/trường.','Trường chưa có term vẫn tạo được term; root hết hạn/revoke khiến descendants mất quyền ngay request sau.')
R('14','Phân công theo kỳ','SCHOOL_LEAD','Delegation được cấp cho người khác theo subset mandate/parent; cùng trường/kỳ; thời hạn con không vượt cha. Cấm tự cấp business delegation.','Vượt ceiling/date/mask, cross-school hoặc self grant bị từ chối; revoke cha chặn cả T3 descendants.')
R('15','Kỳ thực tập','SCHOOL_LEAD','T5 sở hữu DRAFT→ACTIVE→CLOSED; code duy nhất theo trường; startDate<endDate. Chỉ sửa DRAFT; ACTIVE cần danh mục hợp lệ và mandate hiện hành.','Không sửa ngày kỳ ACTIVE; đóng kỳ có dependents nonterminal bị chặn và trả counts không có PII.', 'T5')
R('16','Danh mục học vụ','SCHOOL_LEAD','T2 quản MAJOR/SUBJECT/ORIENTATION của term DRAFT; replacement atomic versioned, codes unique và subject/orientation chỉ tham chiếu major ACTIVE. ACTIVE term chỉ được thêm/deprecate qua version mới, không đổi nghĩa code đã dùng.','Import cầm catalogVersion cũ bị PREVIEW_STALE; không xóa code đã được hồ sơ/demand tham chiếu.', 'T2')
R('17','Quản lý thành viên','ORG_REP','Representative mandate cho mời SCHOOL_STAFF/ENTERPRISE đúng tổ chức; acceptance của người nhận trước membership. Không cấp STUDENT qua màn này.','Không đổi role/org trong invite; token cho org SUSPENDED hoặc mandate revoked bị chặn; không đổi credential ACTIVE user.')
R('18','Thay người đại diện','ORG_REP/APPLICANT/ADMIN','Nominee đăng nhập và consent nomination trước SUBMITTED. Approval recheck nominee, revoke mandate cũ và tạo mới atomic; giữ lịch sử, membership cũ chỉ revoke nếu requested và an toàn.','Nominee rút consent trước approval khiến quyết định fail; không để hai primary school mandates; descendants cũ mất quyền.')
R('19','Đổi identity tổ chức','ORG_REP/ADMIN','CHANGE_IDENTITY phải qua xét duyệt; loại tổ chức immutable. Key cũ thành alias đã giữ chỗ cho cùng org, không tái dùng. Đổi type phải tạo tổ chức mới và không tự chuyển dữ liệu.','Key trùng bị chặn; tên mới không đổi owner/history ID; không auto-migrate placement.')
R('20','Đình chỉ','ADMIN','VERIFIED→SUSPENDED có reason/ref/version. Tăng org version; mọi mutation cần org vận hành đọc trạng thái hiện tại; worker không tin quyền cache.','Sau commit request kế bị chặn, user ở org khác vẫn dùng được; profile/file riêng cũng kiểm org/consent theo policy.')
R('21','Khôi phục','APPLICANT/ADMIN','RESTORE có evidence và review; chỉ SUSPENDED→VERIFIED. Không hồi sinh revoked/expired authority, gia hạn consent hoặc mở case terminal.','Chỉ scope còn mọi điều kiện hợp lệ được dùng lại; lịch sử suspend/restore đọc được theo quyền.')
R('22','Khả năng phục hồi khi mất người phụ trách','APPLICANT/ADMIN','Người mới nộp JOIN/CHANGE_REPRESENTATIVE bằng bằng chứng độc lập; không cần quyền của người đã mất hiệu lực để nộp. Admin hai chủ thể độc lập duyệt.','Trường không có mandate còn hiệu lực vẫn có đường recovery; requester không tự giành quyền bằng email.')
R('23','File application','APPLICANT/ADMIN','Resource ORGANIZATION_APPLICATION có owner capability, tách quyền file theo role. PDF/PNG/JPEG, 1..10MiB/file, 1..20 refs khác nhau/submission. Có ít nhất REGISTRATION và REPRESENTATIVE_AUTHORITY.','Identity không role upload đúng root được; file ngoài root, giả MIME, scan chưa CLEAN, file xóa đều không submit/approve.')
R('24','Thông báo và lỗi gửi thư','SYSTEM/SELF','Token mail dùng outbox hiện hữu qua adapter; thông báo không token dùng notification outbox cùng dispatcher/budget. Decision và mail state tách biệt.','Không gửi SMTP trong DB TX; QUEUED không hiển thị SENT; retry có lease, bounded attempts và idempotency.')
R('25','Idempotency và concurrency','SYSTEM','Mutation mới dùng C.0 ledger; auth hiện tại trước replay; UNIQUE/version bảo vệ độc lập cache. Secret token/password không vào payloadHash/replay.','Cùng key/payload một effect; key khác sameVersion một winner; secret endpoints không lưu response/token vào ledger.')
R('26','Audit và dữ liệu riêng tư','SYSTEM/ADMIN','History snapshot và audit tách riêng. Audit chỉ allowlist IDs/version/reason/ref; file content, contact, password/token không vào audit.','Audit lỗi rollback SUCCESS; applicant không đọc note nội bộ; nội dung mail không lọt log.')
R('27','Rate limit và CSRF','PUBLIC/SELF','Giữ CSRF cho browser mutations kể cả register/accept; limit register5/IP/giờ, recipient3/24h và accept10/IP/phút; shared counters nhiều instance.','429 có Retry-After; generic202 chống dò identity; link token ở fragment, không query/log/referrer.')
R('28','Hết hạn và retention','SYSTEM','Draft/NEEDS_CHANGES không hoạt động90ngày→EXPIRED; không tự expire SUBMITTED. Demo hồ sơ/file giữ30ngày sau kết thúc đợt, audit90ngày; legal hold theo policy vận hành được cấu hình.','Cleanup không xóa file còn binding/history tham chiếu, không xóa evidence đang review; dry-run counts trước purge.')
R('29','Quyền sau đăng nhập','ALL','Me/permissions vẫn trả identity+grants hiện hành; thêm onboarding status/own applications qua API riêng. Account không role có landing riêng; org pending có thông báo nguyên nhân.','Refresh/deep link/back đúng trạng thái; không hiển thị chức năng dựa role do client gửi.')
R('30','Nhiều vai trò và tổ chức','ALL','UI chọn workspace rõ role+org từ grants server; selector không tự cấp quyền. ADMIN đang làm applicant vẫn chịu cấm tự review.','Switch scope xóa cache private; không tự chọn membership đầu tiên; STUDENT không có đường vào PII DN khác.')
R('31','Tương thích dữ liệu và contract cũ','SYSTEM','Giữ hashes baseline, ID và liên kết; additive migration, không fake VERIFIED/CLEAN hoặc schoolApproved. Root DEMO cũ giữ guard cũ; root MANDATE mới có explicit discriminator.','Clean+upgrade lineage tests; dataset2080 và bootstrap admin không bị reset; existing invite/reset/roster/Mentor regression đạt.')
R('32','Triển khai đầy đủ và phân biệt chứng cứ','DEV/QA','Luồng đăng ký tự phục vụ, review, trường, doanh nghiệp, replacement, suspend/restore cùng scope release; contract checks không thay runtime QA.','E2E tạo school và enterprise từ rỗng, file scanner+Mailpit+MySQL thật; không SQL seed quyền/kỳ để vượt điểm nối.')
R('33','Policy và amendment','ADMIN','Policy version bất biến, có hai bộ DEMO/OPERATIONAL. Thay version không đổi application đã gửi; review bổ sung quy định mới phải REQUEST_INFO/rebase có consent rõ.','Không đổi checklist dưới một snapshot để auto-approve; bản DEMO không trở thành xác nhận ngoài đời.')
R('34','Thu hồi và hết hạn đại diện','ADMIN/ORG_REP','Revoke mandate không xóa membership/history, không cho self revoke primary cuối qua màn member; successor qua workflow. Business authority kiểm cả account, membership, org, mandate.','Đại diện bị khóa mất quyền ở request kế; user khác cùng org không được kế thừa mandate ngầm.')
R('35','Chấp thuận thành viên đã có account','MEMBER','ACTIVE invitee đăng nhập accept; người mới dùng purpose ORG_MEMBER_INVITE, password chỉ lúc tạo identity. Đồng ý mời không chấp thuận chức năng khác.','Tài khoản khóa/pending claim khác cần review; không reset password khi nhận membership.')
R('36','PII của trường','SCHOOL_LEAD','Mandate mặc định fieldMask=[]; muốn cấp school profile read phải có mask explicit được admin duyệt và không vượt ceiling. Root không phải quyền đọc trực tiếp.','Root quản lý kỳ không đọc được hồ sơ sinh viên; delegation đọc profile thiếu mask bị422; revoke vẫn chặn download/Range.')

FROZEN={
'docs/srs/UTBridora_SRS_Tong_The_v1.2.4.docx':'92efaaec4efb66bfe0fa69e5de6a706476f93f58f808575982b9d95662438bd4',
'docs/contracts/UTBridora_Contract_Pack_B01_B06_v1.1_Candidate.md':'805b2db30c7a9d4acd76c3d4ed93eeefa149d121a9848f846441294101c68012'}

perms=[
('organization:admin:review','ADMIN','GLOBAL','T1','current global membership; not applicant/nominee'),
('organization:admin:suspend','ADMIN','GLOBAL','T1','AdministrationGuard; expected organization version'),
('organization:admin:restore','ADMIN','GLOBAL','T1','RESTORE submitted application; independent reviewer'),
('school:mandate:admin:manage','ADMIN','GLOBAL','T1','independent reviewer; root ceiling and duration'),
('organization:mandate:admin:manage','ADMIN','GLOBAL','T1','enterprise representative mandate; independent actor'),
('organization:members:manage','SCHOOL_STAFF|ENTERPRISE','ORGANIZATION','T1','current representative mandate; own org'),
('school:term:manage','SCHOOL_STAFF','SCHOOL','T5','current school mandate; org VERIFIED'),
('school:catalog:manage','SCHOOL_STAFF','SCHOOL_TERM','T2','school mandate; term own school; catalog version'),
('school:delegation:root_issue','SCHOOL_STAFF','SCHOOL_TERM','T1','mandate ceiling; other subject; masked subset')]
permissions=[dict(code=c,roles=r,scope=s,owner=o,guard=g,catalogImplemented=False) for c,r,s,o,g in perms]
csvwrite('permissions.csv',permissions)

states={'application':['DRAFT','SUBMITTED','NEEDS_CHANGES','APPROVED','REJECTED','WITHDRAWN','EXPIRED'],
'organization':['PENDING','VERIFIED','SUSPENDED'],'purpose':['NEW_ORGANIZATION','JOIN_REPRESENTATIVE','CHANGE_REPRESENTATIVE','CHANGE_IDENTITY','RESTORE'],
'challenge':['PENDING','CONSUMED','REVOKED','EXPIRED'],'memberInvitation':['PENDING','ACCEPTED','DECLINED','REVOKED','EXPIRED'],'mandate':['ACTIVE','REVOKED'],
'term':['DRAFT','ACTIVE','CLOSED'],'evidenceCategory':['REGISTRATION','REPRESENTATIVE_AUTHORITY','CONTACT','RESTORE_REMEDIATION'],
'emailPurpose':['ORG_EMAIL_VERIFY','ORG_MEMBER_INVITE']}
transitions=[]
def T(entity,event,fr,to,guard,reqid):
    for f in fr:transitions.append(dict(entity=entity,event=event,fromState=f,toState=to,guard=guard,requirement=reqid))
T('application','SAVE',['DRAFT','NEEDS_CHANGES'],None,'owner; version; immutable purpose/owner','ORG-05')
T('application','SUBMIT',['DRAFT','NEEDS_CHANGES'],'SUBMITTED','owner; clean evidence; policy; current consent; snapshot++','ORG-05')
for event,to in [('APPROVE','APPROVED'),('REQUEST_INFO','NEEDS_CHANGES'),('REJECT','REJECTED')]:T('application',event,['SUBMITTED'],to,'admin; not applicant/nominee; version/submission; checks and TX','ORG-10')
T('application','WITHDRAW',['DRAFT','SUBMITTED','NEEDS_CHANGES'],'WITHDRAWN','owner; version; atomic race with decision','ORG-06')
T('application','EXPIRE',['DRAFT','NEEDS_CHANGES'],'EXPIRED','90 days inactive; server clock; current version','ORG-28')
T('application','SAVE_REVIEW',['SUBMITTED'],None,'admin review; version; checks tied to current submission','ORG-09')
T('application','NOMINATION_CHANGED',['SUBMITTED'],'NEEDS_CHANGES','exact nominee; consent changed; invalidate submitted consent snapshot','ORG-18')
T('application','NOMINATION_CHANGED',['DRAFT','NEEDS_CHANGES'],None,'exact nominee; version; no identity or mandate effect','ORG-18')
T('organization','ACTIVATE',['PENDING'],'VERIFIED','approved NEW or JOIN activation; actor permission; no suspend bypass','ORG-11')
T('organization','SUSPEND',['VERIFIED'],'SUSPENDED','admin; reason; decisionRef; version','ORG-20')
T('organization','RESTORE',['SUSPENDED'],'VERIFIED','approved RESTORE; current suspended version','ORG-21')
T('term','ACTIVATE',['DRAFT'],'ACTIVE','school mandate; active major; date range','ORG-15')
T('term','CLOSE',['ACTIVE'],'CLOSED','no nonterminal placement/case or ongoing import/cooperation/proposal; server counts','ORG-15')
T('mandate','REVOKE',['ACTIVE'],'REVOKED','owner administration; version; dependent authority fail-closed','ORG-34')
for event,to in [('ACCEPT','ACCEPTED'),('DECLINE','DECLINED'),('REVOKE','REVOKED'),('EXPIRE','EXPIRED')]:T('memberInvitation',event,['PENDING'],to,'current invitee proof or issuer mandate, or system expiry; exact token/version and no cross-context effect','ORG-17')
for event,to in [('CONSUME','CONSUMED'),('ROTATE','REVOKED'),('EXPIRE','EXPIRED')]:T('challenge',event,['PENDING'],to,'purpose/context/generation/expiry and current proof; serialize with user/claim','ORG-03')
write('states.json',dict(enums=states,creationRules=[{'entity':'application','initialState':'DRAFT','guard':'email-proved owner; schema/purpose valid'},{'entity':'organization','initialState':'VERIFIED','guard':'NEW application approval only; atomic full provisioning'},{'entity':'organization','initialState':'PENDING','guard':'baseline admin create remains compatible'},{'entity':'mandate','initialState':'ACTIVE','guard':'approved beneficiary consent and independent decision'},{'entity':'term','initialState':'DRAFT','guard':'current school mandate'},{'entity':'challenge','initialState':'PENDING','guard':'shared email claim lock and no context takeover'}],transitions=transitions,default='DENY_UNLISTED_TRANSITION'))

# All objects are closed. Nullable references are explicit.
D={}
def ref(n):return {'$ref':'#/components/schemas/'+n}
def obj(props,required=None):return {'type':'object','additionalProperties':False,'properties':props,'required':list(props) if required is None else required}
def txt(a=1,b=200):return {'type':'string','minLength':a,'maxLength':b}
def arr(item,lo=0,hi=100):return {'type':'array','items':item,'minItems':lo,'maxItems':hi}
def enum(vals):return {'type':'string','enum':vals}
def nullable(schema):return {'anyOf':[schema,{'type':'null'}]}
U={'type':'string','format':'uuid','pattern':'^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'}
V={'type':'integer','minimum':1,'maximum':9007199254740991}
I={'type':'string','format':'date-time','pattern':r'^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?Z$'}
DATE={'type':'string','format':'date'}
EMAIL={'type':'string','format':'email','maxLength':254}
CODE={'type':'string','pattern':'^[A-Z0-9][A-Z0-9._:/-]{1,63}$','minLength':2,'maxLength':64}
D.update(UUID=U,Version=V,Instant=I,Email=EMAIL,Date=DATE)
D['Message']=obj({'message':txt(1,240)})
D['Accepted']=obj({'message':txt(1,240),'acceptedAt':I})
D['VersionInput']=obj({'expectedVersion':V})
D['RegisterInput']=obj({'email':EMAIL})
D['VerifyEmailInput']=obj({'token':{'type':'string','minLength':43,'maxLength':43,'pattern':'^[A-Za-z0-9_-]{43}$'},'displayName':nullable(txt(2,150)),'newPassword':nullable(txt(12,128))})
D['EmptyInput']=obj({})
D['OnboardingStatus']=obj({'emailVerifiedForOnboarding':{'type':'boolean'},'canCreateApplication':{'type':'boolean'},'pendingApplications':{'type':'integer','minimum':0},'observedAt':I})
D['ResendInput']=obj({'email':EMAIL})
D['EvidenceRef']=obj({'fileId':U,'category':enum(states['evidenceCategory'])})
D['IdentityKey']=obj({'namespace':enum(['SCHOOL_AUTHORITY_CODE','ENTERPRISE_REG_CODE','INTERNAL_REFERENCE']),'code':CODE})
D['ApplicationData']=obj({'registeredName':txt(1,200),'identityKey':ref('IdentityKey'),'address':txt(1,500),'website':nullable({'type':'string','format':'uri','maxLength':2048,'pattern':r'^https?://[^\s@]+$'}),'contactName':txt(2,150),'contactEmail':EMAIL,'contactPhone':{'type':'string','pattern':'^\\+?[0-9 ()-]{7,25}$'},'representativeBasis':txt(10,2000),'evidence':arr(ref('EvidenceRef'),0,20),'policyVersion':{'type':'string','enum':['ORG-DEMO-1','ORG-OPERATIONAL-1']},'representationConsent':{'type':'boolean'}})
D['CreateApplicationInput']=obj({'purpose':enum(states['purpose']),'organizationType':enum(['UNIVERSITY','ENTERPRISE']),'targetOrganizationId':nullable(U),'previousApplicationId':nullable(U),'nomineeEmail':nullable(EMAIL),'data':ref('ApplicationData')})
D['UpdateApplicationInput']=obj({'expectedVersion':V,'data':ref('ApplicationData')})
D['ApplicationView']=obj({'id':U,'ownerUserId':U,'organizationType':enum(['UNIVERSITY','ENTERPRISE']),'purpose':enum(states['purpose']),'targetOrganizationId':nullable(U),'previousApplicationId':nullable(U),'nomineeUserId':nullable(U),'state':enum(states['application']),'version':V,'submissionNo':{'type':'integer','minimum':0},'data':ref('ApplicationData'),'missingFields':arr(txt(1,64),0,12),'publicReasonCode':nullable(txt(1,64)),'createdAt':I,'updatedAt':I,'submittedAt':nullable(I),'decidedAt':nullable(I)})
D['ReviewCheck']=obj({'code':enum(['IDENTITY_MATCH','REPRESENTATIVE_AUTHORITY','CONTACT_CONFIRMED','EVIDENCE_CLEAN','DUPLICATE_RESOLVED','RESTORE_REMEDIATED']),'result':enum(['PASS','FAIL','NOT_APPLICABLE']),'sourceReference':txt(1,500),'checkedAt':I})
D['AdminApplicationView']=obj({'application':ref('ApplicationView'),'checks':arr(ref('ReviewCheck'),0,6),'internalNote':txt(0,2000),'targetOrganizationVersion':nullable(V)})
D['ReviewInput']=obj({'expectedVersion':V,'resolvedOrganizationId':nullable(U),'expectedOrganizationVersion':nullable(V),'checks':arr(ref('ReviewCheck'),1,6),'internalNote':txt(0,2000)})
D['MandatePlan']=obj({'validFrom':I,'validUntil':I,'schoolPermissionCeiling':arr(txt(1,100),0,50),'profileFieldCeiling':arr(txt(1,64),0,50),'revokePreviousMembership':{'type':'boolean'}})
D['DecisionInput']=obj({'expectedVersion':V,'submissionNo':V,'expectedOrganizationVersion':nullable(V),'decision':enum(['APPROVE','REQUEST_INFO','REJECT']),'decisionRef':txt(1,120),'reasonCode':nullable(enum(['EVIDENCE_ACCEPTED','ADDITIONAL_INFO_REQUIRED','IDENTITY_MISMATCH','AUTHORITY_UNPROVEN','DUPLICATE_ORGANIZATION','RESTORE_NOT_REMEDIATED','POLICY_NOT_MET'])),'missingFields':arr(enum(list(D['ApplicationData']['properties'])),0,12),'mandatePlan':nullable(ref('MandatePlan'))})
D['HistoryItem']=obj({'id':U,'version':V,'submissionNo':{'type':'integer','minimum':0},'event':txt(1,64),'fromState':nullable(enum(states['application'])),'toState':enum(states['application']),'occurredAt':I,'publicReasonCode':nullable(txt(1,64)),'decisionRef':nullable(txt(1,120))})
D['SubmissionView']=obj({'applicationId':U,'submissionNo':V,'data':ref('ApplicationData'),'submittedAt':I,'submittedBy':U})
D['NominationConsentInput']=obj({'expectedVersion':V,'accepted':{'type':'boolean'}})
D['NominationView']=obj({'applicationId':U,'nomineeUserId':U,'organizationName':txt(1,200),'organizationType':enum(['UNIVERSITY','ENTERPRISE']),'applicantDisplayName':txt(2,150),'accepted':nullable({'type':'boolean'}),'version':V})
D['OrganizationView']=obj({'id':U,'name':txt(1,200),'type':enum(['UNIVERSITY','ENTERPRISE']),'status':enum(states['organization']),'version':V,'dataMode':enum(['LEGACY','DEMO','OPERATIONAL'])})
D['SuspendInput']=obj({'expectedVersion':V,'reasonCode':enum(['AUTHORITY_WITHDRAWN','IDENTITY_DISPUTED','POLICY_VIOLATION','SECURITY_INCIDENT']),'decisionRef':txt(1,120)})
D['MandateView']=obj({'id':U,'organizationId':U,'subjectUserId':U,'kind':enum(['SCHOOL_PRIMARY','ENTERPRISE_PRIMARY']),'state':enum(states['mandate']),'version':V,'validFrom':I,'validUntil':I,'permissionCeiling':arr(txt(1,100),0,50),'profileFieldCeiling':arr(txt(1,64),0,50),'decisionRef':txt(1,120),'effective':{'type':'boolean'}})
D['RevokeInput']=obj({'expectedVersion':V,'reasonCode':enum(['AUTHORITY_WITHDRAWN','REPLACED','SECURITY_INCIDENT']),'decisionRef':txt(1,120)})
D['InviteMemberInput']=obj({'email':EMAIL,'role':enum(['SCHOOL_STAFF','ENTERPRISE']),'expectedMandateVersion':V})
D['MemberInviteView']=obj({'id':U,'organizationId':U,'role':enum(['SCHOOL_STAFF','ENTERPRISE']),'state':enum(['PENDING','ACCEPTED','DECLINED','REVOKED','EXPIRED']),'version':V,'expiresAt':I})
D['AcceptMemberInput']=obj({'token':nullable(txt(43,43)),'displayName':nullable(txt(2,150)),'newPassword':nullable(txt(12,128)),'expectedVersion':V})
D['DeclineMemberInput']=obj({'token':nullable(txt(43,43)),'expectedVersion':V})
D['MemberView']=obj({'userId':U,'displayName':txt(2,150),'role':enum(['SCHOOL_STAFF','ENTERPRISE']),'membershipId':U,'active':{'type':'boolean'},'canRevoke':{'type':'boolean'}})
D['MemberRevokeInput']=obj({'expectedMandateVersion':V,'reasonCode':enum(['AUTHORITY_WITHDRAWN','LEFT_ORGANIZATION','SECURITY_INCIDENT']),'decisionRef':txt(1,120)})
D['TermInput']=obj({'schoolOrgId':U,'termCode':CODE,'startDate':DATE,'endDate':DATE,'expectedMandateVersion':V})
D['TermUpdateInput']=obj({'expectedVersion':V,'termCode':CODE,'startDate':DATE,'endDate':DATE,'expectedMandateVersion':V})
D['TermView']=obj({'id':U,'schoolOrgId':U,'termCode':CODE,'startDate':DATE,'endDate':DATE,'status':enum(states['term']),'version':V})
D['CatalogEntry']=obj({'kind':enum(['MAJOR','SUBJECT','ORIENTATION']),'code':CODE,'name':txt(1,200),'majorCodes':arr(CODE,0,100),'status':enum(['ACTIVE','DEPRECATED'])})
D['CatalogInput']=obj({'expectedCatalogVersion':nullable(txt(1,64)),'expectedTermVersion':V,'expectedMandateVersion':V,'entries':arr(ref('CatalogEntry'),1,5000)})
D['CatalogView']=obj({'schoolOrgId':U,'termId':U,'catalogVersion':txt(1,64),'entries':arr(ref('CatalogEntry'),0,5000)})
D['DelegationInput']=obj({'subjectUserId':U,'expectedMandateVersion':V,'permissionCodes':arr(txt(1,100),1,50),'profileReadFields':arr(txt(1,64),0,50),'validFrom':I,'validUntil':I,'decisionRef':txt(1,120)})
D['DelegationAck']=obj({'delegationId':U,'version':V,'termId':U,'rootMandateId':U})
D['ReadinessView']=obj({'organizationId':U,'operational':{'type':'boolean'},'missing':arr(enum(['ORGANIZATION_NOT_VERIFIED','REPRESENTATIVE_MISSING','MANDATE_EXPIRED','TERM_MISSING','CATALOG_MISSING','DELEGATION_MISSING','SCHOOL_VERIFICATION_MISSING']),0,7)})
D['NotificationView']=obj({'id':U,'version':V,'applicationId':nullable(U),'event':txt(1,64),'state':enum(['QUEUED','SENDING','RETRY_WAIT','SENT','FAILED','CANCELLED']),'attempts':{'type':'integer','minimum':0,'maximum':4},'createdAt':I,'sentAt':nullable(I)})
D['MandateStamp']=obj({'mandateId':U,'version':V,'organizationId':U,'subjectUserId':U,'validFrom':I,'validUntil':I,'permissionCeiling':arr(txt(1,100),0,50),'profileFieldCeiling':arr(txt(1,64),0,50)})
D['DependencySnapshot']=obj({'termId':U,'placementsNonterminal':{'type':'integer','minimum':0},'casesNonterminal':{'type':'integer','minimum':0},'openCooperations':{'type':'integer','minimum':0},'openProposals':{'type':'integer','minimum':0},'liveInvitations':{'type':'integer','minimum':0},'liveReservations':{'type':'integer','minimum':0},'importsInFlight':{'type':'integer','minimum':0},'confirmablePreviews':{'type':'integer','minimum':0},'observedAt':I})
D['ProvisionResult']=obj({'organizationId':U,'organizationVersion':V,'membershipId':nullable(U),'mandateId':nullable(U)})
D['FieldError']=obj({'field':txt(1,100),'code':txt(1,64),'message':txt(1,240)})
D['Error']=obj({'errorCode':txt(1,80),'error':txt(1,80),'message':txt(1,240),'requestId':U,'fieldErrors':arr(ref('FieldError'),0,50),'retryAfterSeconds':nullable({'type':'integer','minimum':1})})
for name in ['ApplicationView','AdminApplicationView','HistoryItem','SubmissionView','OrganizationView','MandateView','MemberView','TermView','MemberInviteView','NotificationView','NominationView']:
    D['Page'+name]=obj({'content':arr(ref(name),0,100),'page':{'type':'integer','minimum':0,'maximum':10000},'size':{'type':'integer','minimum':1,'maximum':100},'totalElements':{'type':'integer','minimum':0},'totalPages':{'type':'integer','minimum':0}})

ops=[]
def O(id,method,path,request,response,actor,reqids,status=200,query=None):
    ops.append(dict(operationId=id,method=method,path=path,request=request,response=response,actor=actor,requirements=reqids.split(','),status=status,query=query or []))
B='/api/v1'
O('registerApplicant','post',B+'/onboarding/registrations','RegisterInput','Accepted','PUBLIC','ORG-01,ORG-02,ORG-27',202)
O('verifyApplicantEmail','post',B+'/onboarding/email-verifications/accept','VerifyEmailInput','Message','TOKEN_OR_SELF','ORG-01,ORG-03')
O('resendApplicantEmail','post',B+'/onboarding/email-verifications/resend','ResendInput','Accepted','PUBLIC_OR_SELF','ORG-03,ORG-27',202)
O('startOwnEmailProof','post',B+'/onboarding/email-verifications/start','EmptyInput','Accepted','SELF','ORG-02,ORG-03',202)
O('getOnboardingStatus','get',B+'/onboarding/status',None,'OnboardingStatus','SELF','ORG-01,ORG-29')
O('createApplication','post',B+'/organization-applications','CreateApplicationInput','ApplicationView','APPLICANT','ORG-04,ORG-07,ORG-22',201)
O('listOwnApplications','get',B+'/organization-applications',None,'PageApplicationView','APPLICANT','ORG-08,ORG-29',query=['state','purpose'])
O('getOwnApplication','get',B+'/organization-applications/{applicationId}',None,'ApplicationView','APPLICANT','ORG-08')
O('updateApplication','patch',B+'/organization-applications/{applicationId}','UpdateApplicationInput','ApplicationView','APPLICANT','ORG-05')
O('submitApplication','post',B+'/organization-applications/{applicationId}/submit','VersionInput','ApplicationView','APPLICANT','ORG-05,ORG-09,ORG-23')
O('withdrawApplication','post',B+'/organization-applications/{applicationId}/withdraw','VersionInput','ApplicationView','APPLICANT','ORG-06')
O('listOwnHistory','get',B+'/organization-applications/{applicationId}/history',None,'PageHistoryItem','APPLICANT','ORG-08,ORG-26')
O('listOwnSubmissions','get',B+'/organization-applications/{applicationId}/submissions',None,'PageSubmissionView','APPLICANT','ORG-05')
O('listOwnNotifications','get',B+'/organization-applications/{applicationId}/notifications',None,'PageNotificationView','APPLICANT','ORG-24')
O('getNomination','get',B+'/organization-applications/{applicationId}/nomination',None,'NominationView','NOMINEE','ORG-18')
O('consentNomination','post',B+'/organization-applications/{applicationId}/nomination','NominationConsentInput','NominationView','NOMINEE','ORG-18')
O('resendNominationNotice','post',B+'/organization-applications/{applicationId}/nomination/resend','VersionInput','Accepted','APPLICANT','ORG-18,ORG-24',202)
O('listOwnNominations','get',B+'/organization-nominations/me',None,'PageNominationView','SELF','ORG-18,ORG-22')
O('listAdminApplications','get',B+'/admin/organization-applications',None,'PageAdminApplicationView','ADMIN_REVIEW','ORG-08,ORG-10',query=['state','purpose','organizationType'])
O('getAdminApplication','get',B+'/admin/organization-applications/{applicationId}',None,'AdminApplicationView','ADMIN_REVIEW','ORG-08,ORG-10')
O('saveReviewChecks','patch',B+'/admin/organization-applications/{applicationId}/review','ReviewInput','AdminApplicationView','ADMIN_REVIEW','ORG-09,ORG-33')
O('decideApplication','post',B+'/admin/organization-applications/{applicationId}/decision','DecisionInput','AdminApplicationView','ADMIN_BY_PURPOSE','ORG-10,ORG-11,ORG-12,ORG-18,ORG-19,ORG-21')
O('listAdminHistory','get',B+'/admin/organization-applications/{applicationId}/history',None,'PageHistoryItem','ADMIN_REVIEW','ORG-26')
O('listApplicationNotifications','get',B+'/admin/organization-applications/{applicationId}/notifications',None,'PageNotificationView','ADMIN_REVIEW','ORG-24')
O('retryFailedNotification','post',B+'/admin/organization-notifications/{notificationId}/retry','VersionInput','NotificationView','ADMIN_REVIEW','ORG-24',202)
O('suspendOrganization','post',B+'/admin/organizations/{organizationId}/suspend','SuspendInput','OrganizationView','ADMIN_SUSPEND','ORG-20')
O('listOwnOrganizationReferences','get',B+'/onboarding/organizations',None,'PageOrganizationView','SELF_MEMBERSHIP_OR_REP','ORG-07,ORG-22')
O('getOrganizationReadiness','get',B+'/onboarding/organizations/{organizationId}/readiness',None,'ReadinessView','SELF_MEMBERSHIP_OR_REP','ORG-29')
O('listOwnMandates','get',B+'/organization-mandates',None,'PageMandateView','SELF','ORG-13,ORG-34')
O('listAdminMandates','get',B+'/admin/organization-mandates',None,'PageMandateView','ADMIN_MANDATE','ORG-13,ORG-34',query=['organizationId'])
O('revokeMandate','post',B+'/admin/organization-mandates/{mandateId}/revoke','RevokeInput','MandateView','ADMIN_MANDATE','ORG-13,ORG-34')
O('inviteOrganizationMember','post',B+'/organizations/{organizationId}/member-invitations','InviteMemberInput','MemberInviteView','ORG_REP','ORG-17,ORG-35',201)
O('listMemberInvitations','get',B+'/organizations/{organizationId}/member-invitations',None,'PageMemberInviteView','ORG_REP','ORG-17')
O('acceptMemberInvitation','post',B+'/organization-member-invitations/{invitationId}/accept','AcceptMemberInput','Message','INVITEE_OR_TOKEN','ORG-17,ORG-35')
O('declineMemberInvitation','post',B+'/organization-member-invitations/{invitationId}/decline','DeclineMemberInput','MemberInviteView','INVITEE_OR_TOKEN','ORG-17,ORG-35')
O('listOwnMemberInvitations','get',B+'/organization-member-invitations/me',None,'PageMemberInviteView','SELF','ORG-17,ORG-35')
O('revokeMemberInvitation','post',B+'/organizations/{organizationId}/member-invitations/{invitationId}/revoke','VersionInput','MemberInviteView','ORG_REP','ORG-17')
O('resendMemberInvitation','post',B+'/organizations/{organizationId}/member-invitations/{invitationId}/resend','VersionInput','MemberInviteView','ORG_REP','ORG-03,ORG-17,ORG-24',202)
O('listOrganizationMembers','get',B+'/organizations/{organizationId}/members',None,'PageMemberView','ORG_REP','ORG-17')
O('revokeOrganizationMember','post',B+'/organizations/{organizationId}/members/{membershipId}/revoke','MemberRevokeInput','Message','ORG_REP','ORG-17,ORG-34')
O('createSchoolTerm','post',B+'/school/terms','TermInput','TermView','SCHOOL_MANDATE','ORG-13,ORG-15',201)
O('listSchoolTerms','get',B+'/school/terms',None,'PageTermView','SCHOOL_MANDATE','ORG-15',query=['schoolOrgId'])
O('updateSchoolTerm','patch',B+'/school/terms/{termId}','TermUpdateInput','TermView','SCHOOL_MANDATE','ORG-15')
O('activateSchoolTerm','post',B+'/school/terms/{termId}/activate','VersionInput','TermView','SCHOOL_MANDATE','ORG-15')
O('closeSchoolTerm','post',B+'/school/terms/{termId}/close','VersionInput','TermView','SCHOOL_MANDATE','ORG-15')
O('getSchoolCatalog','get',B+'/school/terms/{termId}/academic-catalog',None,'CatalogView','SCHOOL_CATALOG','ORG-16')
O('replaceSchoolCatalog','put',B+'/school/terms/{termId}/academic-catalog','CatalogInput','CatalogView','SCHOOL_CATALOG','ORG-16')
O('issueRootDelegation','post',B+'/school/terms/{termId}/root-delegations','DelegationInput','DelegationAck','SCHOOL_MANDATE','ORG-14,ORG-36',201)

paths={}
for op in ops:
    operation={'operationId':op['operationId'],'tags':[op['actor']],'summary':op['operationId'],'x-requirements':op['requirements'],'x-authority':op['actor'],'security':[] if op['actor'] in ['PUBLIC','PUBLIC_OR_SELF','TOKEN_OR_SELF','INVITEE_OR_TOKEN'] else [{'cookieAuth':[]}],'responses':{str(op['status']):{'description':'Successful command or scoped query','content':{'application/json':{'schema':ref(op['response'])}}},'default':{'description':'Contract error; see errors.csv','content':{'application/json':{'schema':ref('Error')}}}},'parameters':[]}
    for n in re.findall(r'{(\w+)}',op['path']):operation['parameters'].append({'name':n,'in':'path','required':True,'schema':U})
    if op['method']!='get':
        operation['parameters'] += [{'name':'X-XSRF-TOKEN','in':'header','required':True,'schema':txt(1,256)}]
        # Token/password commands deliberately bypass response-payload ledger.
        if op['operationId'] not in ['registerApplicant','verifyApplicantEmail','resendApplicantEmail','acceptMemberInvitation','declineMemberInvitation']:
            operation['parameters'].append({'name':'Idempotency-Key','in':'header','required':True,'schema':U})
        operation['requestBody']={'required':True,'content':{'application/json':{'schema':ref(op['request'])}}}
    elif op['response'].startswith('Page'):
        operation['parameters'] += [{'name':'page','in':'query','schema':{'type':'integer','minimum':0,'maximum':10000,'default':0}},{'name':'size','in':'query','schema':{'type':'integer','minimum':1,'maximum':100,'default':25}}]
    for q in op['query']:
        qs=enum(states[q]) if q in states else U if q.endswith('Id') else enum(['UNIVERSITY','ENTERPRISE']) if q=='organizationType' else enum(states['application']) if q=='state' else txt(1,64)
        operation['parameters'].append({'name':q,'in':'query','required':q=='schoolOrgId','schema':qs})
    paths.setdefault(op['path'],{})[op['method']]=operation
oas={'openapi':'3.1.0','info':{'title':'UTBridora Organization Lifecycle','version':'1.0.0','description':'Normative design extension; not evidence of implementation. All private responses no-store. Public browser mutations retain CSRF. Full rules in CONTRACT.md.'},'servers':[{'url':'http://localhost:8088','description':'Loopback development; production requires configured HTTPS origin'}],'paths':paths,'components':{'securitySchemes':{'cookieAuth':{'type':'apiKey','in':'cookie','name':'SESSION'}},'schemas':D}}
write('openapi.json',oas)
# JSON Schema bundle shares definitions but uses standalone local references.
standalone=json.loads(json.dumps({'$schema':'https://json-schema.org/draft/2020-12/schema','$id':'urn:utbridora:organization-lifecycle:1.0','type':'object','$defs':D}).replace('#/components/schemas/','#/$defs/'))
write('schemas.json',standalone)
write('operations.json',ops)
authority={
'PUBLIC':('NONE','Exact public route; CSRF and recipient/IP quotas; generic response'),
'PUBLIC_OR_SELF':('NONE','Public generic response; existing proof requires own session branch; no takeover'),
'TOKEN_OR_SELF':('TOKEN_PROOF','Current purpose/context; new identity or exact authenticated expectedUserId'),
'APPLICANT':('OWNER_CAPABILITY','Active identity plus own current email proof and own application; org status not required'),
'NOMINEE':('NOMINEE_CAPABILITY','Principal verified email equals immutable nominee email; no global identity lookup'),
'ADMIN_REVIEW':('organization:admin:review','Current global ADMIN; independent applicant/nominee for decisions'),
'ADMIN_BY_PURPOSE':('organization:admin:review + purpose-specific permission','RESTORE adds restore; school or enterprise mandate adds matching admin-manage permission; not applicant/nominee'),
'ADMIN_SUSPEND':('organization:admin:suspend','Current global ADMIN and organization version; reason/ref'),
'SELF_MEMBERSHIP_OR_REP':('SELF_REFERENCE_CAPABILITY','Own active membership or representative history; basic reference/readiness only'),
'SELF':('AUTHENTICATED_SELF','Current ACTIVE identity; list own records only'),
'ADMIN_MANDATE':('school:mandate:admin:manage OR organization:mandate:admin:manage','Choose exact permission by mandate kind; GLOBAL_ADMIN guard'),
'ORG_REP':('organization:members:manage','Current representative mandate; own organization VERIFIED; role mapping'),
'SCHOOL_MANDATE':('school:term:manage OR school:delegation:root_issue','Exact capability by operation; current school mandate; issue root to another staff only'),
'SCHOOL_CATALOG':('school:catalog:manage','Current school mandate plus school/term/catalog version'),
'INVITEE_OR_TOKEN':('INVITEE_CAPABILITY','Current matching session or bound token; issuer mandate and org current; existing credential unchanged')}
csvwrite('authority_matrix.csv',[dict(operation=o['operationId'],method=o['method'].upper(),path=o['path'],actor=o['actor'],permission=('school:delegation:root_issue' if o['operationId']=='issueRootDelegation' else 'school:term:manage') if o['actor']=='SCHOOL_MANDATE' else authority[o['actor']][0],guard=authority[o['actor']][1]) for o in ops])
write('ports.json',{'boundary':'INTERNAL_ONLY_NOT_HTTP_NOT_BROWSER_ACTOR','ports':[
{'name':'OrganizationApplicationAccessPort.requireOwner','owner':'T1','input':['ActorContext baseline','UUID applicationId','UPLOAD|READ|WRITE|SUBMIT action'],'output':'Version','transaction':'MANDATORY current identity/application lock; no operational org requirement'},
{'name':'OrganizationMandateReadPort.require','owner':'T1','input':['ActorContext baseline','UUID organizationId','PermissionCode capability','UUID|null termId'],'output':'MandateStamp','transaction':'MANDATORY current org/subject/mandate; hold authority through commit'},
{'name':'OrganizationApprovalProvisionPort.apply','owner':'T1','input':['ActorContext baseline','UUID applicationId','Version submissionNo','DecisionInput plan'],'output':'ProvisionResult','transaction':'MANDATORY reviewed workflow only; no external callback'},
{'name':'TermManagementPort.create','owner':'T5','input':['ActorContext baseline','TermInput'],'output':'TermView','transaction':'MANDATORY school mandate checked via T1'},
{'name':'TermManagementPort.transition','owner':'T5','input':['ActorContext baseline','UUID termId','VersionInput','ACTIVATE|CLOSE'],'output':'TermView','transaction':'MANDATORY exclusive term fence; dependencies ports for CLOSE'},
{'name':'AcademicCatalogManagementPort.replace','owner':'T2','input':['ActorContext baseline','UUID termId','CatalogInput'],'output':'CatalogView','transaction':'MANDATORY mandate/term/catalog fences; immutable snapshot'},
{'name':'OrganizationDependencyPort.readCurrent','owner':'T2|T3|T5','input':['ActorContext baseline','UUID termId','CLOSE_TERM purpose'],'output':'DependencySnapshot','transaction':'MANDATORY current authoritative counts under shared term guard; no cross-owner repository writes'},
{'name':'OrganizationApplicationFilePolicy.check','owner':'T1','input':['ActorContext baseline','ResourceRef baseline','FilePurpose baseline','Action baseline'],'output':'FileAuthorization baseline','transaction':'MANDATORY exact ORGANIZATION_APPLICATION binding; applicant owner or admin review'}]})

errors=[('SCHEMA_VALIDATION',400,'Sai kiểu, unknown field, UUID, bound, duplicate refs; không mutate'),('SESSION_EXPIRED',401,'Session hoặc token identity không còn hợp lệ'),('ACCESS_DENIED',403,'Thiếu capability hiện hành; scope ID ngoài quyền dùng404'),('RESOURCE_NOT_FOUND',404,'Ẩn tài nguyên ngoài scope'),('VERSION_CONFLICT',409,'expectedVersion không khớp; reload giữ draft'),('STATE_CONFLICT',409,'Transition không cho phép hoặc wrong purpose'),('APPLICATION_ALREADY_OPEN',409,'Đã có attempt mở của owner+key+purpose'),('IDENTITY_KEY_CONFLICT',409,'Key thuộc identity khác; không auto merge'),('IDENTITY_REVIEW_REQUIRED',409,'Email/claim/membership conflict; không takeover'),('IDEMPOTENCY_KEY_REUSED',409,'Cùng key khác payload'),('IDEMPOTENCY_RESPONSE_EXPIRED',409,'Effect giữ nguyên; không thực hiện lại'),('REQUEST_IN_PROGRESS',409,'Retry-After theo C.0'),('TOKEN_ALREADY_USED',409,'Đã consume; không phát effect mới'),('TOKEN_REVOKED',409,'Obsolete/revoked generation'),('TOKEN_INVALID',422,'Không biết token'),('TOKEN_EXPIRED',422,'now>=expiresAt'),('ACTIVATION_NOT_PENDING',409,'Identity/claim không ở trạng thái accept được'),('APPLICATION_DATA_INVALID',422,'Thiếu evidence/checklist/consent hoặc purpose fields'),('FILE_BINDING_INVALID',422,'Sai root/owner/category/scan'),('MANDATE_SCOPE_INVALID',422,'Vượt quyền/mask/time hoặc self delegation'),('TERM_DEPENDENCIES_EXIST',409,'Kỳ có việc nonterminal; response chỉ counts an toàn'),('CATALOG_CHANGED',409,'Catalog hoặc term version thay đổi'),('DEPENDENCY_UNAVAILABLE',503,'Scanner, storage hoặc provider không sẵn sàng'),('RETRYABLE_CONFLICT',503,'Deadlock retry cùng key3 lần chưa thành công; không commit một phần'),('RESEND_RATE_LIMITED',429,'Cooldown/quota; Retry-After và retryAfterSeconds'),('FILE_TOO_LARGE',413,'Vượt limit transport hoặc resource')]
csvwrite('errors.csv',[dict(code=c,status=s,meaning=m) for c,s,m in errors])
audits=['ORG_APPLICATION_CREATED','ORG_APPLICATION_SUBMITTED','ORG_APPLICATION_WITHDRAWN','ORG_APPLICATION_EXPIRED','ORG_REVIEW_CHECKS_SAVED','ORG_APPLICATION_CHANGES_REQUESTED','ORG_APPLICATION_REJECTED','ORG_OPERATIONAL_ACTIVATED','ORG_IDENTITY_CHANGED','ORG_REPRESENTATIVE_REPLACED','ORG_SUSPENDED','ORG_RESTORED','ORG_MANDATE_GRANTED','ORG_MANDATE_REVOKED','ORG_MEMBER_INVITED','ORG_MEMBER_ACCEPTED','ORG_MEMBER_REVOKED','SCHOOL_TERM_CREATED','SCHOOL_TERM_UPDATED','SCHOOL_TERM_ACTIVATED','SCHOOL_TERM_CLOSED','SCHOOL_CATALOG_REVISED','SCHOOL_ROOT_DELEGATION_GRANTED','ORG_EMAIL_VERIFIED','ORG_NOTIFICATION_FAILED']
audits+=['ORG_EMAIL_CHALLENGE_ISSUED','ORG_MEMBER_INVITATION_REVOKED','ORG_MEMBER_INVITATION_RESENT','ORG_NOMINATION_CONSENTED','ORG_NOMINATION_WITHDRAWN','ORG_NOMINATION_NOTICE_RESENT','ORG_NOTIFICATION_RETRIED']
audits+=['ORG_MEMBER_INVITATION_DECLINED']
csvwrite('audit.csv',[dict(action=a,resourceType='organization_application' if a.startswith('ORG_APPLICATION') or a=='ORG_REVIEW_CHECKS_SAVED' else 'organization_lifecycle',metadata='applicationId,organizationId,version,submissionNo,policyVersion,decisionRef,reasonCode,mandateId,termId',source='USER_OR_SYSTEM',implemented=False) for a in audits])

def mk_srs():
    intro='''# Phụ lục SRS về đăng ký và vòng đời tổ chức

Phiên bản 1.0 ngày 28 tháng 11 năm 2026. Phụ lục bổ sung SRS v1.2.4 theo yêu cầu người dùng về luồng đầy đủ; không xác nhận chức năng đã triển khai hoặc QA nghiệm thu. Phạm vi này được thiết kế để giao phát triển đồng bộ, gồm cả tự đăng ký và phục hồi quyền vận hành.

## 1 Mục tiêu và ranh giới

Đại diện trường và doanh nghiệp tự đăng ký, xác thực email, nộp hồ sơ và được xét duyệt để tổ chức hoạt động trên UTBridora. Trường mới thiết lập kỳ, danh mục và phân công đầu tiên từ giao diện. Doanh nghiệp mới đi tiếp xác minh theo trường và chuỗi Coordinator, HR, Mentor. Vòng đời còn gồm bổ sung, rút, từ chối, thay đại diện, thay identity, đình chỉ, khôi phục và hết hạn authority.

VERIFIED của T1 là trạng thái được kích hoạt vận hành trong UTBridora. Nó không thay school verification APPROVED của T5, không tự schoolApproved sinh viên, không thay consent và không tự cấp quyền đọc PII cho admin. Email xác thực chứng minh kiểm soát hộp thư, không tự chứng minh thẩm quyền đại diện. Sinh viên tiếp tục được trường import/invite; không có self signup STUDENT trong extension này.

## 2 Căn cứ và hiệu lực bổ sung

Baseline SRS v1.2.4 và Contract v1.1 giữ nguyên nội dung/hash. Phụ lục này bổ sung chi tiết cho AZ-08, R05/G05, C-14, D-02, POL-03; giữ VER-04/05/06. §6.6 demo verify tiếp tục chỉ dành cho demo; không là đường kích hoạt vận hành thông thường. Root mandate mới mở rộng CP-AUTHZ; root DEMO cũ giữ tương thích. Không thay canonical owner của identity T1, academic T2 hoặc term/verification T5. Khi cùng phạm vi mới, contract organization-lifecycle-v1 cụ thể hóa phụ lục này; phần khác dùng baseline hiện hành. Không áp dụng các thay đổi này thành quyền ngầm cho dữ liệu cũ.

## 3 Tác nhân và luồng chính

PUBLIC đăng ký challenge → xác thực email và identity → APPLICANT lập DRAFT → upload file vào application root → submit snapshot → ADMIN kiểm tra → bổ sung hoặc approve/reject. Approval cho UNIVERSITY tạo SCHOOL_STAFF cùng primary mandate; ENTERPRISE tạo ENTERPRISE cùng representative mandate. Tư cách đại diện mới phải có acceptance của beneficiary trước approval.

SCHOOL_LEAD có mandate tổ chức → tạo term DRAFT → lập catalog → kích hoạt term → cấp root delegation cho cán bộ khác → import roster → sinh viên kích hoạt → cán bộ duyệt eligibility. ENTERPRISE đại diện → mời thành viên → school verification → cooperation/proposal → consent/share → lời mời chấp nhận → Placement → Coordinator/HR/Mentor theo T3.

Tất cả nhánh xử lý phụ trong yêu cầu dưới đây thuộc cùng phạm vi triển khai, không hoãn tự đăng ký, quản lý kỳ đầu tiên hoặc phục hồi sang một release không xác định.

## 4 Yêu cầu chức năng và tiêu chí chấp nhận
'''
    for r in req:
        intro+=f"\n### {r['id']} {r['title']}\n\nTác nhân: {r['actor']}. Owner: {r['owner']}. Mức: Must.\n\n{r['rule']}\n\nNghiệm thu: {r['accept']}\n"
    intro+='''
## 5 Chất lượng và dữ liệu

Ứng dụng giữ session JDBC, CSRF, password policy, HTTPS trên VPS, private file/scan fail-closed, typed DTO, unknown-field rejection, idempotency và ownership ở backend. Register/resend trả chung202; lỗi có requestId; list áp scope trước count và phân trang. Account không role phải có màn onboarding đầy đủ. Đổi workspace phải xóa state riêng của scope cũ.

Các SLA endpoint hiện hành không tự trở thành số đo của module mới. Bàn giao cần báo cáo thời gian/register, list và approval trong môi trường ghi rõ tài nguyên và số hồ sơ; không tự gán PASS nếu chưa chạy. Mục tiêu thiết kế cho list10000 hồ sơ, page25 là p95 dưới800ms, concurrency10, 20warmup và100measured; approval không bao gồm SMTP/scan network trong DB TX. Đây là tiêu chí mới phải đo, không là benchmark đã đạt.

## 6 Bộ tài liệu triển khai và truy vết

[Contract chuẩn](../../contracts/extensions/organization-lifecycle-v1/CONTRACT.md) quy định API, owner ports, guard, transaction và protocol. Cùng thư mục có openapi.json, schemas.json, schema.contract.sql, permissions.csv, audit.csv, errors.csv, states.json, policy.json, operations.json, examples.json, acceptance.json, traceability.csv và IMPLEMENTATION.md. Các trường được code phải theo schema và quy tắc cross-field; không suy từ mẫu UI.

## 7 Điều kiện nghiệm thu

Tạo trường và doanh nghiệp từ identity chưa có role; scan và email thật trong môi trường thử nghiệm; phê duyệt, cấp mandate, tạo term/catalog và vào luồng thực tập qua API/giao diện, không chèn VERIFIED, root delegation hoặc term bằng SQL. Mọi ca negative, race, failure injection và upgrade trong acceptance.json có runId, commit và evidence riêng. Việc schema checker đạt không đồng nghĩa backend hay QA đã PASS.

Đưa35 tổ chức PENDING hiện có vào hồ sơ target có căn cứ; giữ ID và liên kết. Triển khai migration bổ sung không reset2081 tài khoản local hoặc file volume. Dữ liệu DEMO được ghi nguồn rõ; không gắn nhận định thẩm định thực cho tên/mã tổ chức lấy công khai.
'''
    SRS.write_text(intro,encoding='utf-8')
mk_srs()
write('requirements.json',{'version':'1.0','requirements':req,'baselineHashes':FROZEN})
write('source-map.json',{'baselineHashes':FROZEN,'extensionStatus':'SPECIFIED_NOT_IMPLEMENTED','requestDate':'2026-11-28','userAuthorization':'Design complete organization lifecycle and update SRS/Contract by versioned supplements; no deployment or data rewrite requested','sources':[{'source':'SRS v1.2.4','locators':['AZ-08','R05/G05','VER-04','VER-05','VER-06','C-14','D-02','POL-03','FR-SYS-IMPORT-01'],'effect':'Add operational onboarding and mandate root; preserve independent school verification, eligibility and consent'},{'source':'Contract v1.1','locators':['CP-AUTH1','CP-AUTHZ','BC42','CP-T5UI1','C.0'],'effect':'Extend exact new routes/purposes/resources and authority; leave baseline bytes unchanged'}],'nonClaims':['No runtime implementation','No QA acceptance','No legal verification of actual named organizations','No new VPS deployment','No dataset reset']})

policy={'version':'1.0','policies':[],'bounds':{'fileBytes':10485760,'filesPerSubmission':20,'tokenSeconds':172800,'manualResendCooldownSeconds':300,'manualResendsPer24h':3,'mandateMaxSeconds':31536000,'reviewCheckFreshnessSeconds':2592000,'inactiveDraftDays':90,'listMaxSize':100,'listDefaultSize':25},'rateLimits':{'registerPerIpPerHour':5,'registerPerRecipientPer24h':3,'acceptPerIpPerMinute':10},'profileFields':['displayName','studentCode','majorCode','skills','projects','certificates','cv','evidence','email','phone'],'productionPurgeDefault':'DRY_RUN_UNTIL_APPROVED_RETENTION_POLICY','demoRetentionDays':{'applicationFilesAfterCampaignEnd':30,'auditAfterCampaignEnd':90}}
policy['schoolDelegableCeiling']=['school:delegation:manage','schoolRosterImport:manage','student_profile:school:read','student_profile:share:school:manage','student:eligibility:school:approve','student:preference:school:review','matching:run:execute','matching:school:detail_read','matching:school:nominate','matching:school:advisory_manage','cooperation:school:review','enterprise_verification:school:review','t5:proposal:manage','opportunity:school:publish','placement:school:write','t3:coordinator:confirm','t3:workspace:read','t3:grades:publish','t3:result_policy:manage','t3:cases:close','t3:enterprise_quality:school:write','t3:coordination:manage']
for mode in ['DEMO','OPERATIONAL']:
    policy['policies'].append({'id':'ORG-'+mode+'-1','mode':mode,'immutable':True,'requiredEvidence':['REGISTRATION','REPRESENTATIVE_AUTHORITY'],'restoreAdditionalEvidence':['RESTORE_REMEDIATION'],'requiredChecks':['IDENTITY_MATCH','REPRESENTATIVE_AUTHORITY','CONTACT_CONFIRMED','EVIDENCE_CLEAN','DUPLICATE_RESOLVED'],'restoreAdditionalChecks':['RESTORE_REMEDIATED'],'authority':'Independent global admin; operational owner must record approval-policy reference before enabling public operational registration','automaticLegalLookup':False})
write('policy.json',policy)

uid=lambda n:f'70000000-0000-4000-8000-{n:012d}'
appdata={'registeredName':'Trường Kiểm Thử Tổng Hợp','identityKey':{'namespace':'INTERNAL_REFERENCE','code':'SYNTH-SCHOOL-0001'},'address':'Địa chỉ kiểm thử tổng hợp','website':None,'contactName':'Đại diện Kiểm Thử','contactEmail':'school.owner@demo.utbridora.test','contactPhone':'+84000000000','representativeBasis':'Căn cứ ủy quyền tổng hợp chỉ dùng trong kiểm thử.','evidence':[{'fileId':uid(1),'category':'REGISTRATION'},{'fileId':uid(2),'category':'REPRESENTATIVE_AUTHORITY'}],'policyVersion':'ORG-DEMO-1','representationConsent':True}
examples=[{'id':'EX-REGISTER','schema':'RegisterInput','valid':True,'data':{'email':'school.owner@demo.utbridora.test'}},
{'id':'EX-VERIFY-NEW','schema':'VerifyEmailInput','valid':True,'data':{'token':'A'*43,'displayName':'Đại diện Kiểm Thử','newPassword':'SYNTHETIC_EXAMPLE_ONLY_2026'}},
{'id':'EX-VERIFY-EXISTING','schema':'VerifyEmailInput','valid':True,'data':{'token':'B'*43,'displayName':None,'newPassword':None}},
{'id':'EX-NEW-SCHOOL','schema':'CreateApplicationInput','valid':True,'data':{'purpose':'NEW_ORGANIZATION','organizationType':'UNIVERSITY','targetOrganizationId':None,'previousApplicationId':None,'nomineeEmail':None,'data':appdata}},
{'id':'EX-APPROVE','schema':'DecisionInput','valid':True,'data':{'expectedVersion':3,'submissionNo':1,'expectedOrganizationVersion':None,'decision':'APPROVE','decisionRef':'SYNTH-DECISION-001','reasonCode':'EVIDENCE_ACCEPTED','missingFields':[],'mandatePlan':{'validFrom':'2026-11-28T00:00:00Z','validUntil':'2027-05-28T00:00:00Z','schoolPermissionCeiling':['schoolRosterImport:manage','school:delegation:manage','student:eligibility:school:approve'],'profileFieldCeiling':[],'revokePreviousMembership':False}}},
{'id':'EX-TERM','schema':'TermInput','valid':True,'data':{'schoolOrgId':uid(100),'termCode':'SYNTH-2026-T1','startDate':'2026-12-01','endDate':'2027-03-01','expectedMandateVersion':1}},
{'id':'EX-CATALOG','schema':'CatalogInput','valid':True,'data':{'expectedCatalogVersion':None,'expectedTermVersion':1,'expectedMandateVersion':1,'entries':[{'kind':'MAJOR','code':'SE','name':'Kỹ thuật phần mềm kiểm thử','majorCodes':[],'status':'ACTIVE'}]}},
{'id':'EX-UNKNOWN-FIELD','schema':'RegisterInput','valid':False,'data':{'email':'test@demo.utbridora.test','role':'ADMIN'}},
{'id':'EX-VERSION-FLOAT','schema':'VersionInput','valid':False,'data':{'expectedVersion':1.5}},
{'id':'EX-VERSION-ZERO','schema':'VersionInput','valid':False,'data':{'expectedVersion':0}},
{'id':'EX-VERSION-MISSING','schema':'VersionInput','valid':False,'data':{}},
{'id':'EX-INVALID-EMAIL','schema':'RegisterInput','valid':False,'data':{'email':'not an address'}},
{'id':'EX-TOKEN-LENGTH','schema':'VerifyEmailInput','valid':False,'data':{'token':'bad','displayName':'Test','newPassword':'SYNTHETIC_EXAMPLE_ONLY'}},
{'id':'EX-WRONG-ROLE','schema':'InviteMemberInput','valid':False,'data':{'email':'test@demo.utbridora.test','role':'ADMIN','expectedMandateVersion':1}}]
write('examples.json',{'warning':'All examples are synthetic; token/password strings are not live credentials. Shape-valid does not mean cross-field/state authorization valid.','examples':examples})

cases=[]
for i,r in enumerate(req,1):
    opids=[o['operationId'] for o in ops if r['id'] in o['requirements']]
    for kind in ['POSITIVE','NEGATIVE']:
        cases.append({'id':f'AT-ORG-{i:02d}-'+('P' if kind=='POSITIVE' else 'N'),'requirement':r['id'],'kind':kind,'operations':opids,'given':r['rule'] if kind=='POSITIVE' else 'Cùng fixture positive; thay actor hoặc một guard/state/bound để không đạt điều kiện của yêu cầu. Các ca chuyên biệt phía dưới khóa lỗi cụ thể.','when':r['title'],'then':r['accept'] if kind=='POSITIVE' else 'DENY trước effect; không đổi credential/organization/membership/authority/snapshot; error theo errors.csv và guard cụ thể.','runtimeStatus':'NOT_RUN','evidenceRequired':['commit','runId','actorScope','requestResponseRedacted','databaseEffectCounts']})
extras=[
('IDOR','ORG-08','Applicant B đọc application/evidence/submission của A','GET theo ID của A','404; không trả metadata/contact/review note'),
('SELF-REVIEW','ORG-10','Admin đồng thời là owner/nominee của application SUBMITTED','APPROVE bằng chính identity đó','403; không status/membership/mandate effect'),
('FILE-PENDING','ORG-23','Một file CLEAN và một file PENDING đúng application','submit','422 FILE_BINDING_INVALID; submissionNo không tăng'),
('ROLELESS-FILE','ORG-23','Identity email-proved không membership, own DRAFT','Upload ORGANIZATION_APPLICATION và tải metadata của chính file','202 PENDING; roleless không upload STUDENT_PROFILE của người khác'),
('TOKEN-CROSS-CONTEXT','ORG-03','Email có pending ROSTER generation hiện tại','register, rồi dùng token ORG ở invitations/accept','generic202 không takeover; token purpose sai bị từ chối, invitation cũ nguyên vẹn'),
('APPROVE-RACE','ORG-25','Hai admin độc lập cùng expectedVersion/submissionNo','Hai quyết định khác key đồng thời','Một commit, một409; một organization, membership, mandate và success audit'),
('DUPLICATE-KEY-RACE','ORG-07','Hai owner có SUBMITTED NEW cùng identity key','Approve đồng thời','Một org key; loser409 IDENTITY_KEY_CONFLICT; không duplicate hoặc partial grant'),
('WITHDRAW-RACE','ORG-06','SUBMITTED current version','Owner withdraw đồng thời admin approve','Một transition thắng, bên kia409; không WITHDRAWN kèm grant mới'),
('AUDIT-ROLLBACK','ORG-11','Approval đủ điều kiện; inject lỗi audit persist','Approve','500 rollback toàn bộ org/key/membership/mandate/history/outbox/effect'),
('SMTP-FAIL','ORG-24','Approval đã commit, SMTP timeout','Dispatch notification bốn lần','Application vẫn APPROVED; mail FAILED, không SENT giả hoặc cấp quyền lặp'),
('MANDATE-REVOKE-RACE','ORG-14','Root còn hiệu lực và delegation con đang được issue','Revoke root đồng thời issue','Serialize; sau commit revoke mọi action descendant deny; không leak grant sau parent revoke'),
('SUSPEND-IN-FLIGHT','ORG-20','Business mutation đang kiểm org VERIFIED','Admin suspend cùng lúc','Hoặc mutation commit trước suspend hoặc deny; sau suspend request kế deny'),
('RESTORE-EXPIRED','ORG-21','Org SUSPENDED, consent/mandate expired, case terminal','RESTORE approved','Org VERIFIED nhưng quyền expired không dùng được, case không mở lại'),
('EXISTING-PASSWORD','ORG-35','ACTIVE invitee có password hash hiện tại','Accept member invitation bằng session','Membership mới đúng org; password hash giữ nguyên; securityVersion tăng theo policy'),
('ROOT-SELF-GRANT','ORG-14','School primary A có mandate, term ACTIVE','Issue root delegation cho A','422 MANDATE_SCOPE_INVALID; A chỉ cấp cho staff khác'),
('TERM-CLOSE-RACE','ORG-15','Term ACTIVE, một import còn confirm được','Close đồng thời confirm/import placement create','409 dependency hoặc close serialize và writer deny; không business effect vào CLOSED'),
('CATALOG-STALE','ORG-16','Import preview dùng catalogVersion v1','Publish v2 rồi confirm preview','409 PREVIEW_STALE hoặc baseline catalog error; không provision sai ngành'),
('SCOPE-SWITCH','ORG-30','Một user có hai org/role','Chuyển workspace và reload deep link org cũ ngoài quyền','Xóa dữ liệu cũ; backend scope đúng; header giả không cấp quyền'),
('MIGRATION-UPGRADE','ORG-31','DB local2081 users cùng lineage base+legacy/t5; copy isolated','Chạy migration extension trên copy và kiểm baseline','IDs/counts giữ nguyên, không VERIFIED/CLEAN tự tạo; old invite/reset/roster/Mentor tests vẫn đạt'),
('DECLINE-NEW-INVITEE','ORG-35','Email mới nhận ORG_MEMBER_INVITE, chưa có user','Decline bằng token/version đúng','DECLINED, token revoked; không user/membership; chỉ release đúng ORG_MEMBER claim của lời mời đó để sau này đăng ký được'),
('NEW-SCHOOL-E2E','ORG-32','Chỉ admin bootstrap, taxonomy kỹ thuật; MySQL/scanner/Mailpit thật','Register A→verify→submit2CLEAN→review→approve→login lại→invite B→accept→create term DRAFT→catalog→activate→root delegate B→B import SV→SV activate→B approve eligibility','Tất cả qua API/UI; trường/kỳ/quyền/SV đúng scope; không SQL seed mandate hoặc term'),
('NEW-ENTERPRISE-E2E','ORG-32','Trường mới từ E2E trước; DN chưa có identity','Register→verify→application→approve→member invite→T5 verification submit/review→cooperation→proposal→student consent/share→enterprise accept→Placement→Coordinator/HR/Mentor','Đi được đến student tasks URL flow theo chức năng hiện hữu; không claim file submission đã hoàn tất')]
for key,rid,g,w,t in extras:cases.append({'id':'AT-ORG-'+key,'requirement':rid,'kind':'E2E' if key.endswith('E2E') else 'BOUNDARY_OR_RACE','given':g,'when':w,'then':t,'runtimeStatus':'NOT_RUN','evidenceRequired':['commit','runId','requestResponseRedacted','databaseEffectCounts','browserEvidenceIfApplicable']})
negative_scenarios=[
('Email chưa proof, user chưa có role','POST createApplication','403; không application'),
('Email có pending ROSTER token','POST registerApplicant rồi đọc DB bằng QA','202 chung; claim/token/user/password cũ giữ nguyên'),
('Token generation cũ đã rotate','POST verifyApplicantEmail','409 TOKEN_REVOKED; không user mới'),
('Body có role ADMIN ngoài schema','POST createApplication','400 SCHEMA_VALIDATION; không role'),
('Application SUBMITTED version hiện hành','PATCH updateApplication','409 STATE_CONFLICT; snapshot giữ nguyên'),
('Application APPROVED','POST withdrawApplication','409 STATE_CONFLICT; không xóa grant'),
('Key đã thuộc organization khác','APPROVE NEW_ORGANIZATION','409 IDENTITY_KEY_CONFLICT; không org thứ hai'),
('Applicant B biết ID hồ sơ A','GET getOwnApplication','404 RESOURCE_NOT_FOUND; không leak note/evidence'),
('Thiếu evidence REPRESENTATIVE_AUTHORITY','POST submitApplication hoặc APPROVE','422 APPLICATION_DATA_INVALID; không effect'),
('Admin là nominee của chính application','POST decideApplication APPROVE','403 ACCESS_DENIED; không provision'),
('Audit repository inject failure sau provision','POST decideApplication','500; rollback mọi business write/outbox'),
('UNIVERSITY approval cố role ENTERPRISE trong body','POST decideApplication','400 unknown field; role由server suy từ type'),
('School mandate hết validUntil','POST createSchoolTerm','404 hoặc403 theo scope policy; không term'),
('Mandate A cấp delegation cho A','POST issueRootDelegation','422 MANDATE_SCOPE_INVALID; không self grant'),
('Kỳ ACTIVE có placement nonterminal','POST closeSchoolTerm','409 TERM_DEPENDENCIES_EXIST; giữ ACTIVE'),
('Catalog ACTIVE term sửa nghĩa code đã publish','PUT replaceSchoolCatalog','422 APPLICATION_DATA_INVALID; không đổi code lịch sử'),
('ENTERPRISE rep mời ADMIN','POST inviteOrganizationMember','400 SCHEMA_VALIDATION; không invitation'),
('Nominee đã rút consent sau submit','POST decideApplication','409 VERSION_CONFLICT hoặc422 APPLICATION_DATA_INVALID; không chuyển mandate'),
('CHANGE_IDENTITY đề nghị type khác target','POST submitApplication','422 APPLICATION_DATA_INVALID; không đổi type'),
('Actor chỉ có organization:admin:review','POST suspendOrganization','403 ACCESS_DENIED; org không bị đình chỉ'),
('RESTORE org đang VERIFIED','POST decideApplication APPROVE','409 STATE_CONFLICT; không gia hạn mandate'),
('Recovery requester chỉ biết mã tổ chức','GET member/history nghiệp vụ của target','404/403; chưa được cấp quyền trước xét duyệt'),
('File từ application khác hoặc scan PENDING','POST submitApplication','422 FILE_BINDING_INVALID; không submission mới'),
('Notification FAILED đã hết3retry cycles','POST retryFailedNotification','429 RESEND_RATE_LIMITED; không business duplicate'),
('Cùng Idempotency-Key khác payload','Lặp mutation không secret','409 IDEMPOTENCY_KEY_REUSED; không effect lần hai'),
('Audit metadata có email/password','Gọi typed owner audit adapter','Reject/rollback; không ghi secret'),
('Browser mutation thiếu CSRF hoặc vượt recipient quota','POST register/accept/resend','403 hoặc429; Retry-After đúng khi429'),
('SUBMITTED quá90ngày, file còn snapshot reference','Chạy expiry/purge worker','Không expire SUBMITTED; không purge file được giữ'),
('Identity không role hoặc org PENDING','Reload workspace nghiệp vụ','Onboarding/notice đúng; API nghiệp vụ vẫn deny'),
('Client đổi header org/role ngoài grants','Đổi workspace và gọi API','404/403; không tin selector để cấp quyền'),
('Migration gặp context CHECK không đúng baseline','Chạy upgrade trên copy có drift','Fail trước unsafe replacement; không sửa history hoặc seed quyền'),
('E2E mới chỉ có mock scanner hoặc seed root SQL','Chốt release acceptance','NOT_ACCEPTED; cần full runtime evidence'),
('Reviewer đổi policyVersion của snapshot SUBMITTED','PATCH review hoặc approve','400/409; không tự thay chính sách đã nộp'),
('Revoke mandate gốc xong dùng old child assignment','POST mutation bằng session cũ','Deny request kế; không tự kế thừa mandate khác'),
('ACTIVE invitee gửi newPassword khi accept','POST acceptMemberInvitation','400/422; hash mật khẩu giữ nguyên'),
('Root có mask[] muốn cấp student_profile:school:read','POST issueRootDelegation','422 MANDATE_SCOPE_INVALID; không PII grant')]
for i,(g,w,t) in enumerate(negative_scenarios,1):
    c=next(c for c in cases if c['id']==f'AT-ORG-{i:02d}-N');c.update(given=g,when=w,then=t)
    c['then']=c['then'].replace('role由server','role do server')
write('acceptance.json',{'status':'DESIGNED_NOT_EXECUTED','cases':cases})
table_map={
1:'users|invitation_claims|one_time_tokens|org_email_proofs|org_onboarding_challenges',2:'users|invitation_claims|one_time_tokens',3:'one_time_tokens|org_onboarding_challenges|activation_mail_outbox',
4:'organization_applications',5:'organization_applications|org_application_submissions|org_submission_evidence',6:'organization_applications|org_application_history',7:'organization_identity_keys|organization_applications',8:'organization_applications|org_application_history|files',9:'org_verification_policies|org_review_checks|org_application_evidence',10:'org_review_checks|org_application_history',11:'organizations|memberships|organization_mandates|operation_records|audit_logs|org_notification_outbox',12:'users|memberships|organization_mandates',13:'organization_mandates|school_delegations',14:'school_delegations|school_delegation_permissions|organization_mandates',15:'terms',16:'academic_catalogs|academic_catalog_entries|academic_catalog_revisions',17:'org_member_invitations|memberships|organization_mandates',18:'org_nomination_consents|organization_mandates|memberships',19:'organization_identity_keys|organizations|org_lifecycle_history',20:'organizations|org_lifecycle_history',21:'organizations|organization_applications|org_lifecycle_history',22:'organization_applications|organization_mandates',23:'files|file_bindings|org_application_evidence|org_submission_evidence',24:'activation_mail_outbox|org_notification_outbox|org_notification_attempts|mail_dispatch_budget',25:'operation_records|one_time_tokens',26:'audit_logs|org_application_history',27:'mail_dispatch_budget|org_onboarding_challenges',28:'organization_applications|files|org_application_submissions',29:'users|memberships|organization_applications',30:'memberships',31:'flyway_schema_history|organizations|school_delegations',32:'organization_applications|terms|memberships',33:'org_verification_policies|org_review_checks',34:'organization_mandates|school_delegations',35:'users|memberships|org_member_invitations',36:'organization_mandates|school_delegations|school_delegation_permissions'}
component_map={1:'T1 OnboardingRegistrationService',2:'T1 IdentityClaimAdapter',3:'T1 OrgTokenAdapter',4:'T1 OrganizationApplicationService',5:'T1 OrganizationApplicationService',6:'T1 OrganizationApplicationService',7:'T1 OrganizationIdentityKeyService',8:'T1 ApplicationReadProjection',9:'T1 OrganizationReviewService',10:'T1 OrganizationReviewService',11:'T1 OrganizationApprovalOrchestrator',12:'T1 OrganizationProvisioningService',13:'T1 OrganizationMandateService',14:'T1 SchoolDelegationService/Access',15:'T5 TermManagementService',16:'T2 AcademicCatalogManagementService',17:'T1 OrganizationMemberService',18:'T1 RepresentativeChangeService',19:'T1 OrganizationIdentityKeyService',20:'T1 OrganizationLifecycleService',21:'T1 OrganizationLifecycleService',22:'T1 RepresentativeRecoveryService',23:'T1 OrganizationApplicationFilePolicy/FileAccess',24:'T1 NotificationDispatcherAdapter',25:'T1 OperationLedger/TokenConsume',26:'T1 AuditService/WorkflowAuditRegistry',27:'T1 OnboardingRateLimiter',28:'T1 ExpiryRetentionWorker',29:'FE OnboardingLanding',30:'FE WorkspaceSelector',31:'Migration and baseline regression',32:'QA Golden E2E suite',33:'T1 OrgPolicyRegistry',34:'T1 OrganizationMandateService/Guard',35:'T1 OrganizationMemberService',36:'T1 SchoolDelegationAccess/ProfileAccessDecision'}
csvwrite('traceability.csv',[dict(requirement=r['id'],title=r['title'],owner=r['owner'],operations='|'.join(o['operationId'] for o in ops if r['id'] in o['requirements']),tables=table_map[int(r['id'][-2:])],targetComponent=component_map[int(r['id'][-2:])],acceptance='|'.join(c['id'] for c in cases if c['requirement']==r['id']),implementationStatus='NOT_IMPLEMENTED',runtimeStatus='NOT_RUN') for r in req])

if __name__=='__main__':
    print('Generated core spec:',len(req),'requirements;',len(ops),'operations;',len(D),'schemas')
