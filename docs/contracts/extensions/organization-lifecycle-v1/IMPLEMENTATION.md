# Triển khai phần mở rộng vòng đời tổ chức

Tài liệu giao việc cho implementation theo CONTRACT.md và phụ lục SRS. Các path lớp mới bên dưới là đích phát triển, không phải chức năng đã có. Toàn bộ scope được bàn giao cùng nhau; thứ tự công việc chỉ để xử lý dependency.

## 1 Nguồn chuẩn trước khi viết code

Đọc SRS extension, CONTRACT.md, OpenAPI, states/policy, DDL contract, registry và acceptance. Generate hoặc viết DTO khớp schemas.json; không tự đổi nullable, error code, actor hoặc tên permission. C.0 và các extension cũ tiếp tục được dùng cho phần không bị bổ sung. Khi phát hiện mâu thuẫn contract trong lúc code, sửa extension cùng trace/test, không lén chọn một nghĩa trong implementation.

## 2 Phân chia owner

| Owner | Công việc |
| --- | --- |
| T1 | Registration/challenges/email proof; application/review/approval; organization key/status; representative và school mandate; membership invites; guards; file resource; audit/outbox/securityVersion |
| T2 | Academic catalog CRUD có version/revision; kiểm liên kết ngành; giữ roster/eligibility/profile/consent semantics |
| T5 | Term management và dependency close; giữ school verification/cooperation/Placement; giao diện đăng ký/review/setup phối hợp FE chung |
| T3 | Guard root mandate ảnh hưởng confirmation/assignments; dependency counts và regression revoke/terminal Case; không viết lại onboarding |
| T4 | Giữ matching và privacy release guard; revalidate org/term/catalog và school delegation; không coi org activation là consent hoặc privacy approval |
| QA | Endpoint schema/auth/IDOR, state/race/failure, browser E2E và upgrade/restore; kết quả QA tách khỏi checker tài liệu |

## 3 Trình tự thực hiện

1. Tạo migration additive từ schema.contract.sql, kiểm inventory cả default và base+legacy/t5. Thêm permission/audit/policy registry và root discriminator LEGACY/MANDATE. Khóa source baseline bằng hash check.
2. Bổ sung exact routes SecurityConfig; DTO/parser strict; registration/proof adapters. Thêm ORG_REG/ORG_MEMBER claim contexts và ORG_EMAIL_VERIFY/ORG_MEMBER_INVITE token purposes; chặn unknown-context fallback. Đăng ký mới chưa tạo role trước approval.
3. Tạo OrganizationApplicationService/Controller/Repository với application/submission/history/nomination; validation theo purpose; owner guard không đòi VERIFIED. Dùng onetime tokens/claims/mail dispatcher hiện hữu qua owner service, không sao chép logic hoặc repo T2/T3.
4. Thêm OrganizationApplicationFilePolicy và branch capability trong FileAccess trước role-only gate, giới hạn exact resource/action. Bổ sung FileContracts/parser/binding/scan policy và reviewer download. Không nới tất cả roleless file access.
5. Tạo OrganizationReviewService và OrganizationApprovalOrchestrator. Approval phải atomic và có replay-safe effect. Thêm organization identity keys, current version, representative mandate và trường hợp resolve target PENDING hiện hữu.
6. Tạo OrganizationMandateService, school root issue route và guard mở rộng SchoolDelegationAccess. Thêm current mandate/version từ T1 port tới T3 assignment readers/consumers; cache không thay authoritative guard. Revoke tính descendants và invalidation bằng owner service.
7. T5 TermManagementService và T2 AcademicCatalogManagementService, owner ports/dependency close. Tạo trường mới và catalog từ UI, không dựa snapshot seed. Catalog update khiến preview/version cũ bị chặn như baseline.
8. Thêm member invitations, nhận lời bằng existing identity hoặc new token, nomination discovery/consent/resend, representative replacement và recovery. Admin revoke/suspend/restore dùng căn cứ và guard hiện tại.
9. Thêm notification outbox adapter/attempt history, shared dispatch budget, expiry/retention worker. Không giả SENT/CLEAN/VERIFIED. Retry notification không thay business command.
10. FE bổ sung onboarding landing/registration/proof/applicant/admin review/mandate/setup/members/readiness/suspend/restore. Đổi defaultDestination cho roleless onboarding; explicit workspace selector cho nhiều role/org, xóa private cache khi chuyển scope. Không chỉ thêm button mà bỏ direct route/refresh/error state.
11. Chạy acceptance, browser E2E và regression. Chỉ mở rollout khi create-school/create-enterprise golden flows từ rỗng qua UI/API đạt, cùng negative/race/file/mail/upgrade evidence.

## 4 Điểm tích hợp phải kiểm riêng

| Source hiện hữu | Thay đổi có kiểm soát |
| --- | --- |
| security/SecurityConfig.java | Public exact register/resend/token routes và authenticated application routes; giữ anyRequest denyAll và CSRF |
| tokens/InvitationClaims.java, AccountTokenService.java, OneTimeToken.java | Context/purpose dispatch, khóa email và token proof; không ảnh hưởng ROSTER/MENTOR/LEGACY/PASSWORD_RESET |
| files/FileAccess.java, FileContracts.java | Resource-specific onboarding owner/admin authority trước permission từ membership; giữ resource khác unchanged |
| authorization/SchoolDelegationService.java và SchoolDelegationAccess.java | New mandate-root path; LEGACY guard giữ nghĩa cũ; self grant và subset/mask/date vẫn bị kiểm |
| modules/cooperation/api/ReferenceTermController.java | Giữ read API baseline; term write/setup API mới thuộc T5 và có mandate guard |
| modules/student/application/AcademicCatalogService.java | Không đổi student list/snapshot contract; thêm management port/revisions theo mandate |
| audit/WorkflowAuditRegistry.java và AuditService.java | Exact action/metadata allowlist mới; SUCCESS transaction và rollback semantics |
| web-demo/src/App.tsx và routing | Applicant landing, setup school, multi-role workspace selector và permission refresh |
| compose/proxy config | Scanner và mail sink thật cho tests; JSON catalog route2MiB; API/file defaults giữ bounded |

## 5 Migration và rollback

Before migration ghi schema/Flyway lineage và hash source; rehearse trên DB clone. Existing organizations thêm version1, data_mode LEGACY; school delegation thêm root_kind LEGACY và root_mandate_id null. Không populate email proof/keys/mandate từ tên hoặc membership cũ. Các authority lịch sử giữ semantics cũ đến khi có workflow thay thế hợp lệ.

Tên CHECK context trong V42 có thể do MySQL sinh; migration introspect table_constraints/check_constraints, xác nhận đúng expression và một match trước replacement. Generated token unique expression thay trên cơ sở current definition đã pin, giữ uniqueness qua transaction migration strategy và không nới current-token invariant. Nếu drift không biết, fail migration và báo inventory, không sửa Flyway history hoặc thử DROP tên đoán.

DDL schema là target contract; số migration và một số tên constraint phải lấy theo lineage thực tế khi implementation. Đây là công việc chuyển DDL sang migration, không mở lại quy tắc nghiệp vụ. Migration test phải kiểm actual CHECK/unique/FK trên MySQL8.4; parser SQL không chứng minh migration chạy được.

Backup SQL/config/private files và restore rehearsal trước rollout. Không down -v, không reset-demo để thêm module. Rollback dùng backward-compatible additive schema hoặc restore đã kiểm vào stack riêng; không DROP bảng application đang có hồ sơ. Không gửi env, SMTP credential, private keys hoặc nội dung hồ sơ vào CI artifacts.

## 6 Chứng cứ bàn giao

Mỗi AT-ORG có commit/runId, actors/scopes, request-response đã loại secret, counts trước/sau và ảnh browser khi thích hợp. Golden school dùng ít nhất ADMIN, owner trường A, cán bộ B và sinh viên; A không tự cấp business delegation cho A. Golden enterprise tạo organization mới và T5 verification riêng, không dùng giả định VERIFIED toàn hệ thống để bỏ school review.

Các test callback/ports dùng mock chỉ kiểm service logic; E2E nghiệm thu dùng backend/MySQL/scanner/mail sink thật. Giữ phân biệt SPECIFIED, IMPLEMENTED, DEV_VERIFIED, QA_ACCEPTED; bundle này khởi đầu là SPECIFIED. Không đánh dấu tổng hệ thống PASS khi onboarding đạt mà bài nộp tệp T3 hoặc yêu cầu khác còn thiếu.
