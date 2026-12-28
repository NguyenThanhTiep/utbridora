# 02. Schema và lịch sử Flyway

> Audit source ngày 20/12/2026, HEAD `c4468edfbfa7e43c49b0ef5207b03b2a94d6c8d2`. Chưa triển khai. Trạng thái runtime/DB/provider thật được ghi riêng là UNVERIFIED.


## Phạm vi kiểm tra

Chỉ đọc DDL source; không kết nối MySQL, chạy SELECT, Flyway, DDL, repair, clean, reset hoặc import. “EXISTING” ở đây nghĩa là có khai báo trong source, không xác nhận bảng/index hiện có trên DB đang dùng. DDL_INVENTORY.json chứa cấu trúc đã rút gọn, không chứa dữ liệu INSERT hoặc snapshot DB.

Lập chỉ mục 83 migration production SQL/Java trong các thư mục dưới đây, tối đa V75. Có thêm một fixture collision dưới src/test/resources/migration-collision/t1; fixture không thuộc deployment lineage. Không ghép phẳng mọi V28/V29 lịch sử thành một đường chạy.


| Thư mục | Số file | Version nguồn |
| --- | --- | --- |
| src/main/java/db/migration/base | 3 | 32, 40, 46 |
| src/main/resources/db/legacy/t2 | 1 | 28 |
| src/main/resources/db/legacy/t4-v30 | 1 | 30 |
| src/main/resources/db/legacy/t4-v31 | 1 | 31 |
| src/main/resources/db/legacy/t4 | 2 | 28, 29 |
| src/main/resources/db/legacy/t5 | 3 | 28, 29, 30 |
| src/main/resources/db/migration/base | 66 | 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 33, 34, 35, 36, 37, 41, 42, 43, 44, 45, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75 |
| src/main/resources/db/migration/main | 3 | 28, 29, 31 |
| src/main/resources/db/migration/week4-t3 | 2 | 38, 39 |
| src/main/resources/db/legacy/t1-week4 | 1 | 38 |


V32 forward-converge các lineage tuần 3 và giữ checksum cũ; V40 hội tụ scanner/rubric/visibility; V46 hội tụ các nhánh tuần 5. Căn cứ `src/main/java/db/migration/base/V32__converge_week3_lineages.java:12` — `V32 convergence`; `src/main/java/db/migration/base/V40__converge_week4_file_and_grade_lineages.java:11` — `V40 convergence`; `src/main/java/db/migration/base/V46__organization_onboarding.java:10` — `V46 convergence`. Default Flyway scan db/migration; cấu hình locations thực tế có thể khác. Hibernate ddl-auto=validate không tự nâng schema (`src/main/resources/application.yml:19` — `Spring persistence configuration`).

## Bảng trọng tâm và quan hệ


| Bảng | PK ở CREATE | UNIQUE ở CREATE | FK ở CREATE | Nguồn |
| --- | --- | --- | --- | --- |
| users | id | email | Xem ALTER hoặc không có FK tại CREATE | src/main/resources/db/migration/base/V1__foundation.sql:1 |
| organizations | id | Không khai báo trong CREATE đã trích | Xem ALTER hoặc không có FK tại CREATE | src/main/resources/db/migration/base/V1__foundation.sql:14 |
| memberships | id | Không khai báo trong CREATE đã trích | user_id → users(id); organization_id → organizations(id) | src/main/resources/db/migration/base/V1__foundation.sql:22 |
| organization_mandates | Không tìm thấy CREATE đúng tên; xem inventory | Không khai báo trong CREATE đã trích | Xem ALTER hoặc không có FK tại CREATE |  |
| school_delegations | id | Không khai báo trong CREATE đã trích | user_id → users(id); granted_by → users(id); term_id,school_org_id → terms(id,school_org_id); parent_id → school_delegations(id) | src/main/resources/db/migration/base/V17__scoped_delegations_and_file_bindings.sql:3 |
| terms | id | school_org_id,term_code; id,school_org_id; id,school_org_id,term_code | school_org_id → organizations(id) | src/main/resources/db/migration/base/V9__term_references.sql:3 |
| operation_records | id | actor_scope_key, operation_code, idempotency_key | actor_id → users(id) | src/main/resources/db/migration/base/V8__common_operation_records.sql:2 |
| audit_logs | id | Không khai báo trong CREATE đã trích | actor_id → users(id) | src/main/resources/db/migration/base/V1__foundation.sql:51 |
| demands | id | Không khai báo trong CREATE đã trích | enterprise_org_id → organizations(id); term_id,school_org_id → terms(id,school_org_id); school_org_id → organizations(id) | src/main/resources/db/migration/base/V16__demand_drafts.sql:3 |
| demand_revisions | demand_id, version | Không khai báo trong CREATE đã trích | demand_id → demands(id); actor_id → users(id) | src/main/resources/db/migration/base/V16__demand_drafts.sql:28 |
| cooperations | id | demand_id | demand_id → demands(id); term_id,school_org_id → terms(id,school_org_id); enterprise_org_id → organizations(id) | src/main/resources/db/migration/base/V24__cooperation_proposals_invitations.sql:1 |
| proposal_batches | id | cooperation_id | cooperation_id → cooperations(id) | src/main/resources/db/migration/base/V24__cooperation_proposals_invitations.sql:33 |
| proposal_items | id | batch_id,student_user_id | batch_id → proposal_batches(id); student_user_id → users(id); profile_snapshot_id → student_profile_snapshots(id); match_run_id → match_runs(id) | src/main/resources/db/migration/base/V24__cooperation_proposals_invitations.sql:39 |
| placements | id | Không khai báo trong CREATE đã trích | student_user_id → users(id); term_id,school_org_id → terms(id,school_org_id); enterprise_org_id → organizations(id) | src/main/resources/db/migration/base/V20__placement_read_and_delivery.sql:2 |
| placement_history | id | Không khai báo trong CREATE đã trích | placement_id → placements(id); actor_id → users(id) | src/main/resources/db/legacy/t5/V29__placement_history.sql:3 |
| internship_cohorts | id | enterprise_org_id,school_org_id,term_id,code | term_id,school_org_id → terms(id,school_org_id); enterprise_org_id → organizations(id) | src/main/resources/db/migration/base/V21__internship_runtime.sql:44 |
| internship_groups | id | cohort_id,code; id,cohort_id | cohort_id → internship_cohorts(id) | src/main/resources/db/migration/base/V21__internship_runtime.sql:56 |
| internship_cohort_cases | cohort_id,case_id | case_id | cohort_id → internship_cohorts(id); case_id → internship_cases(id); group_id,cohort_id → internship_groups(id,cohort_id) | src/main/resources/db/migration/base/V21__internship_runtime.sql:65 |
| internship_context_assignments | id | Không khai báo trong CREATE đã trích | user_id → users(id); granted_by → users(id); term_id,school_org_id → terms(id,school_org_id); enterprise_org_id → organizations(id); group_id → internship_groups(id); case_id → internship_cases(id); parent_assignment_id → internship_context_assignments(id); school_delegation_id → school_delegations(id) | src/main/resources/db/migration/base/V21__internship_runtime.sql:92 |
| internship_mentor_handovers | id | case_id,task_group_id,mentor_assignment_id | case_id → internship_cases(id); task_group_id → internship_groups(id); mentor_assignment_id → internship_context_assignments(id); hr_assignment_id → internship_context_assignments(id); granted_by → users(id) | src/main/resources/db/migration/base/V27__explicit_mentor_handovers.sql:1 |
| internship_grouping_plans | id | Không khai báo trong CREATE đã trích | cohort_id → internship_cohorts(id) | src/main/resources/db/migration/base/V21__internship_runtime.sql:84 |
| internship_tasks | id | Không khai báo trong CREATE đã trích | group_id → internship_groups(id) | src/main/resources/db/migration/base/V21__internship_runtime.sql:125 |
| internship_task_assignments | id | task_id,case_id | task_id → internship_tasks(id); case_id → internship_cases(id); student_user_id → users(id) | src/main/resources/db/migration/base/V21__internship_runtime.sql:138 |
| internship_submissions | id | assignment_id,version_no; id,assignment_id; id,version_no | assignment_id → internship_task_assignments(id) | src/main/resources/db/migration/main/V29__t3_submission_review_comment.sql:3 |
| internship_submission_reviews | id | submission_id | submission_id,reviewed_version_no → internship_submissions(id,version_no); reviewer_user_id → users(id) | src/main/resources/db/migration/main/V29__t3_submission_review_comment.sql:25 |
| internship_weekly_reports | id | case_id,week_start | case_id → internship_cases(id) | src/main/resources/db/migration/main/V31__t3_weekly_reports.sql:3 |
| internship_weekly_report_revisions | report_id,revision_no | Không khai báo trong CREATE đã trích | report_id → internship_weekly_reports(id) | src/main/resources/db/migration/main/V31__t3_weekly_reports.sql:18 |
| screening_plans | id | active_slot | cooperation_id → cooperations(id); template_id → screening_templates(id) | src/main/resources/db/migration/base/V55__screening.sql:20 |
| screening_plan_rounds | plan_id,round_no | Không khai báo trong CREATE đã trích | plan_id → screening_plans(id); template_id → screening_templates(id) | src/main/resources/db/migration/base/V71__screening_plan_rounds.sql:3 |
| screening_templates | id | Không khai báo trong CREATE đã trích | enterprise_org_id → organizations(id); school_org_id → organizations(id) | src/main/resources/db/migration/base/V55__screening.sql:11 |
| screening_cases | id | proposal_item_id,round_no | plan_id → screening_plans(id); proposal_item_id → proposal_items(id); student_user_id → users(id) | src/main/resources/db/migration/base/V55__screening.sql:49 |
| screening_attempts | id | screening_case_id | screening_case_id → screening_cases(id); template_id → screening_templates(id) | src/main/resources/db/migration/base/V55__screening.sql:60 |
| screening_results | id | screening_case_id,revision | screening_case_id → screening_cases(id); supersedes_result_id → screening_results(id) | src/main/resources/db/migration/base/V55__screening.sql:77 |
| freelance_projects | id | Không khai báo trong CREATE đã trích | enterprise_org_id → organizations(id); school_org_id → organizations(id); cooperation_id → cooperations(id); term_id → terms(id); created_by → users(id) | src/main/resources/db/migration/base/V56__freelance_recruitment.sql:8 |
| freelance_project_revisions | project_id,revision | Không khai báo trong CREATE đã trích | project_id → freelance_projects(id) | src/main/resources/db/migration/base/V56__freelance_recruitment.sql:18 |
| freelance_applications | id | live_slot | project_id,project_revision → freelance_project_revisions(project_id,revision); student_user_id → users(id) | src/main/resources/db/migration/base/V56__freelance_recruitment.sql:35 |
| freelance_offers | id | application_id,offer_number; live_slot | application_id → freelance_applications(id) | src/main/resources/db/migration/base/V56__freelance_recruitment.sql:49 |
| freelance_agreements | id | application_id; offer_id | application_id → freelance_applications(id); offer_id → freelance_offers(id); project_id,project_revision → freelance_project_revisions(project_id,revision); student_user_id → users(id) | src/main/resources/db/migration/base/V56__freelance_recruitment.sql:56 |
| freelance_deliveries | id | agreement_id,version_no | agreement_id → freelance_agreements(id); submitted_by → users(id) | src/main/resources/db/migration/base/V57__freelance_delivery_and_workspace_notices.sql:4 |
| freelance_delivery_reviews | id | delivery_id | agreement_id → freelance_agreements(id); delivery_id → freelance_deliveries(id); reviewed_by → users(id) | src/main/resources/db/migration/base/V57__freelance_delivery_and_workspace_notices.sql:13 |
| notification_center_items | id | recipient_id,event_key; sequence | recipient_id → users(id) | src/main/resources/db/migration/base/V63__notification_center.sql:10 |


Quan hệ chính: demand → cooperation → proposal/placement → internship_case → cohort/group → task_assignment → submission/review; weekly_report theo case/tuần có revisions; screening_plan theo cooperation có rounds/cases/attempts/results; Freelance project có revisions → application → offer → agreement → delivery/review. Audit và operation_records dùng lại cho bằng chứng/ghi chống trùng. Chi tiết ALTER, FK, UNIQUE và index của từng bảng ở phụ lục bên dưới; không coi CREATE ban đầu là toàn bộ schema cuối.

## Tận dụng schema trước khi thêm bảng

EXISTING: reports UNIQUE(case_id,week_start), revisions/report và submissions/reviews có thời điểm; task assignments UNIQUE(task_id,case_id). operation_records UNIQUE(actor_scope_key,operation_code,idempotency_key). Dùng các ranh giới hiện hành thay vì bảng trạng thái AI song song.

Nguồn thời điểm giao việc đã có: AuditService.taskAssigned ghi TASK_ASSIGNED theo assignment, metadata taskId/caseId/groupId và timestamp audit; JdbcWorkspaceSession gọi trong giao dịch (`src/main/java/vn/utbridora/auth/audit/AuditService.java:93` — `AuditService.taskAssigned`; `src/main/java/vn/utbridora/auth/modules/internship/infrastructure/JdbcWorkspaceSession.java:85` — `JdbcWorkspaceSession.insertTask`). Vì vậy chưa chứng minh cần cột assigned_at mới để sửa báo cáo tuần. Cần xác minh độ đầy đủ/retention/index và dữ liệu lịch sử trước khi quyết định nguồn query; audit không đầy đủ thì báo thiếu, không tạo ngày giả.

PROPOSED: gợi ý AI-01/02/03/06/07 và checklist/lộ trình chưa xác nhận có thể sống trong response/form nháp; chưa cần migration. Lưu phụ thuộc task/lộ trình qua phiên chỉ được xét sau quyết định nghiệp vụ về tính bền và enforcement; chưa đủ chứng cứ để chốt bảng hay SQL. Không chốt số migration tiếp theo khi chưa biết history target thật. Không thêm index chỉ theo cảm tính: cần query chuẩn và EXPLAIN trên bản sao DB được cấp phép.

## Giới hạn của phụ lục

Phụ lục là tổng hợp khai báo CREATE/ALTER/index theo file/dòng; bao gồm cả biến thể lịch sử, generated columns và migration hội tụ. Trình phân tích tĩnh không thay MySQL parser hoặc kết quả migrate. Những CHECK/ALTER phức tạp được dẫn về source; index có thể lặp do đồng thời là UNIQUE. Chưa kiểm engine/collation/index thực tế, query plan, dữ liệu orphan hay số dòng runtime. Không coi số bảng từ DDL là số bảng DB production.

## Phụ lục: cột, khóa và index từ source

### SPRING_SESSION

Nguồn CREATE: `src/main/resources/db/migration/base/V2__spring_sessions.sql:1`. Cột: `PRIMARY_ID CHAR(36) NOT NULL`, `SESSION_ID CHAR(36) NOT NULL`, `CREATION_TIME BIGINT NOT NULL`, `LAST_ACCESS_TIME BIGINT NOT NULL`, `MAX_INACTIVE_INTERVAL INT NOT NULL`, `EXPIRY_TIME BIGINT NOT NULL`, `PRINCIPAL_NAME VARCHAR(254) NULL`.

PK: PRIMARY_ID. UNIQUE: không khai báo. FK: không khai báo. INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


| Nguồn thay đổi | Loại / tóm tắt khai báo |
| --- | --- |
| src/main/resources/db/migration/base/V2__spring_sessions.sql:11 | CREATE UNIQUE INDEX |
| src/main/resources/db/migration/base/V2__spring_sessions.sql:12 | CREATE INDEX |
| src/main/resources/db/migration/base/V2__spring_sessions.sql:13 | CREATE INDEX |

### SPRING_SESSION_ATTRIBUTES

Nguồn CREATE: `src/main/resources/db/migration/base/V2__spring_sessions.sql:14`. Cột: `SESSION_PRIMARY_ID CHAR(36) NOT NULL`, `ATTRIBUTE_NAME VARCHAR(200) NOT NULL`, `ATTRIBUTE_BYTES BLOB NOT NULL`.

PK: SESSION_PRIMARY_ID, ATTRIBUTE_NAME. UNIQUE: không khai báo. FK: SESSION_PRIMARY_ID → SPRING_SESSION(PRIMARY_ID). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### academic_catalog_entries

Nguồn CREATE: `src/main/resources/db/migration/base/V19__academic_catalogs.sql:8`. Cột: `term_id VARCHAR(36) NOT NULL`, `kind VARCHAR(16) NOT NULL`, `code VARCHAR(64) NOT NULL`, `name VARCHAR(128) NOT NULL`, `major_codes JSON NOT NULL`, `status VARCHAR(16) NOT NULL`.

PK: term_id,kind,code. UNIQUE: không khai báo. FK: term_id → academic_catalogs(term_id). INDEX/KEY: không khai báo. CHECK tại CREATE: 3.


| Nguồn thay đổi | Loại / tóm tắt khai báo |
| --- | --- |
| src/main/resources/db/migration/base/V47__organization_operations.sql:2 | ALTER TABLE academic_catalog_entries MODIFY name VARCHAR(200) NOT NULL |
| src/main/resources/db/migration/base/V47__organization_operations.sql:3 | ALTER TABLE academic_catalog_entries DROP CHECK ck_academic_status |
| src/main/resources/db/migration/base/V47__organization_operations.sql:4 | ALTER TABLE academic_catalog_entries ADD CONSTRAINT ck_academic_status_v47 CHECK(status IN ('ACTIVE','INACTIVE','DEPRECATED')) |

### academic_catalogs

Nguồn CREATE: `src/main/resources/db/migration/base/V19__academic_catalogs.sql:2`. Cột: `term_id VARCHAR(36) NOT NULL`, `school_org_id VARCHAR(36) NOT NULL`, `catalog_version VARCHAR(64) NOT NULL`.

PK: term_id. UNIQUE: không khai báo. FK: term_id,school_org_id → terms(id,school_org_id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### account_status_history

Nguồn CREATE: `src/main/resources/db/migration/base/V6__membership_status_audit.sql:4`. Cột: `id VARCHAR(36) NOT NULL`, `user_id VARCHAR(36) NOT NULL`, `actor_id VARCHAR(36) NOT NULL`, `from_status VARCHAR(32) NOT NULL`, `to_status VARCHAR(32) NOT NULL`, `reason_code VARCHAR(64) NOT NULL`, `changed_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: không khai báo. FK: user_id → users(id); actor_id → users(id). INDEX/KEY: ix_status_user_date(user_id,changed_at). CHECK tại CREATE: 0.


### activation_mail_outbox

Nguồn CREATE: `src/main/resources/db/migration/base/V42__student_import_claims_jobs_and_mail.sql:154`. Cột: `id VARCHAR(36) NOT NULL`, `message_id VARCHAR(36) NOT NULL`, `claim_id VARCHAR(36) NOT NULL`, `token_id VARCHAR(36) NOT NULL`, `generation BIGINT NOT NULL`, `template_code VARCHAR(64) NOT NULL`, `state VARCHAR(16) NOT NULL`, `issuance_reason VARCHAR(32) NOT NULL`, `operation_id VARCHAR(36) NOT NULL`, `initiated_by VARCHAR(36) NULL`, `attempt_count INT NOT NULL`, `next_attempt_at DATETIME(6) NULL`, `lease_owner VARCHAR(100) NULL`, `lease_until DATETIME(6) NULL`, `version BIGINT NOT NULL`, `encrypted_payload VARBINARY(4096) NULL`, `key_id VARCHAR(64) NULL`, `nonce BINARY(12) NULL`, `tag BINARY(16) NULL`, `last_error_class VARCHAR(64) NULL`, `created_at DATETIME(6) NOT NULL`, `sent_at DATETIME(6) NULL`.

PK: id. UNIQUE: UNNAMED(claim_id,generation,template_code); INLINE(message_id); INLINE(operation_id). FK: claim_id → invitation_claims(id); token_id → one_time_tokens(id); initiated_by → users(id). INDEX/KEY: ix_activation_dispatch(state,next_attempt_at,id); ix_activation_quota(claim_id,issuance_reason,created_at). CHECK tại CREATE: 4.


### assistant_learning_logs

Nguồn CREATE: `src/main/resources/db/migration/base/V66__assistant_learning_log.sql:1`. Cột: `id VARCHAR(36) NOT NULL`, `scope VARCHAR(24) NOT NULL`, `current_screen VARCHAR(100) NULL`, `query_text VARCHAR(400) NOT NULL`, `predicted_intent VARCHAR(64) NOT NULL`, `confidence DOUBLE NOT NULL`, `event_kind VARCHAR(24) NOT NULL`, `created_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: không khai báo. FK: không khai báo. INDEX/KEY: ix_assistant_learning_kind_time(event_kind, created_at DESC). CHECK tại CREATE: 1.


### audit_logs

Nguồn CREATE: `src/main/resources/db/migration/base/V1__foundation.sql:51`. Cột: `id VARCHAR(36) NOT NULL`, `actor_id VARCHAR(36) NULL`, `action VARCHAR(90) NOT NULL`, `resource_type VARCHAR(80) NOT NULL`, `resource_id VARCHAR(36) NULL`, `result VARCHAR(20) NOT NULL`, `created_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: không khai báo. FK: actor_id → users(id). INDEX/KEY: ix_audit_actor_date(actor_id, created_at); ix_audit_action_date(action, created_at). CHECK tại CREATE: 0.


| Nguồn thay đổi | Loại / tóm tắt khai báo |
| --- | --- |
| src/main/resources/db/legacy/t4/V29__matching_audit_statistics.sql:2 | ALTER TABLE audit_logs ADD COLUMN demand_id VARCHAR(36) NULL, ADD COLUMN ip_address VARCHAR(45) NULL, ADD INDEX ix_audit_demand_date (demand_id, created_at) |
| src/main/resources/db/migration/base/V15__audit_metadata.sql:2 | ALTER TABLE audit_logs ADD COLUMN metadata_json JSON NULL |
| src/main/resources/db/migration/base/V4__audit_expansion.sql:2 | ALTER TABLE audit_logs ADD COLUMN organization_id VARCHAR(36) NULL, ADD COLUMN request_id VARCHAR(80) NULL, ADD COLUMN reason_code VARCHAR(64) NULL, ADD COLUMN source VARCHAR(32) NOT NULL DEFAULT 'APPLICATION', ADD COLUMN event_version SMALLINT NOT NULL DEFAULT 1, ADD INDEX ix_audit_created_at (created_at), ADD INDEX ix_audit_org_date (organization_id, created_at), ADD INDEX ix_audit_resource_date (resource_type, resource_id, created_at) |

### case_closed_inbox

Nguồn CREATE: `src/main/resources/db/migration/base/V43__t3_operations_and_case_closure.sql:46`. Cột: `event_id VARCHAR(36) NOT NULL`, `case_id VARCHAR(36) NOT NULL`, `case_version BIGINT NOT NULL`, `placement_id VARCHAR(36) NOT NULL`, `placement_version BIGINT NOT NULL`, `outcome VARCHAR(32) NOT NULL`, `applied_at DATETIME(6) NOT NULL`.

PK: event_id. UNIQUE: UNNAMED(case_id,case_version). FK: placement_id → placements(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### collaboration_conversations

Nguồn CREATE: `src/main/resources/db/migration/base/V50__group_collaboration.sql:2`. Cột: `id VARCHAR(36) NOT NULL`, `owner_type VARCHAR(32) NOT NULL`, `owner_id VARCHAR(36) NOT NULL`, `version BIGINT NOT NULL`, `latest_sequence BIGINT NOT NULL`, `created_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: UNNAMED(owner_type,owner_id). FK: không khai báo. INDEX/KEY: không khai báo. CHECK tại CREATE: 2.


| Nguồn thay đổi | Loại / tóm tắt khai báo |
| --- | --- |
| src/main/resources/db/migration/base/V68__collaboration_message_actions.sql:5 | ALTER TABLE collaboration_conversations ADD COLUMN pinned_message_id VARCHAR(36) NULL, ADD COLUMN last_recall_version BIGINT NOT NULL DEFAULT 0, ADD CONSTRAINT fk_collaboration_pinned_message FOREIGN KEY (pinned_message_id) REFERENCES collaboration_messages(id) |

### collaboration_message_commands

Nguồn CREATE: `src/main/resources/db/migration/base/V50__group_collaboration.sql:38`. Cột: `conversation_id VARCHAR(36) NOT NULL`, `sender_id VARCHAR(36) NOT NULL`, `operation_key VARCHAR(128) NOT NULL`, `payload_hash VARCHAR(64) NOT NULL`, `message_id VARCHAR(36) NOT NULL`.

PK: conversation_id,sender_id,operation_key. UNIQUE: không khai báo. FK: message_id → collaboration_messages(id). INDEX/KEY: VARCHAR(128). CHECK tại CREATE: 0.


### collaboration_message_files

Nguồn CREATE: `src/main/resources/db/migration/base/V51__collaboration_attachments_and_cursors.sql:4`. Cột: `message_id VARCHAR(36) NOT NULL`, `file_id VARCHAR(36) NOT NULL`.

PK: message_id,file_id. UNIQUE: không khai báo. FK: message_id → collaboration_messages(id); file_id → files(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### collaboration_message_mentions

Nguồn CREATE: `src/main/resources/db/migration/base/V50__group_collaboration.sql:31`. Cột: `message_id VARCHAR(36) NOT NULL`, `user_id VARCHAR(36) NOT NULL`.

PK: message_id,user_id. UNIQUE: không khai báo. FK: message_id → collaboration_messages(id); user_id → users(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### collaboration_messages

Nguồn CREATE: `src/main/resources/db/migration/base/V50__group_collaboration.sql:15`. Cột: `id VARCHAR(36) NOT NULL`, `conversation_id VARCHAR(36) NOT NULL`, `sequence BIGINT NOT NULL`, `client_message_id VARCHAR(36) NOT NULL`, `sender_id VARCHAR(36) NOT NULL`, `text VARCHAR(4000) NOT NULL`, `reply_to_message_id VARCHAR(36) NULL`, `payload_hash VARCHAR(64) NOT NULL`, `created_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: UNNAMED(conversation_id,sequence); UNNAMED(conversation_id,sender_id,client_message_id). FK: conversation_id → collaboration_conversations(id); sender_id → users(id); reply_to_message_id → collaboration_messages(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


| Nguồn thay đổi | Loại / tóm tắt khai báo |
| --- | --- |
| src/main/resources/db/migration/base/V51__collaboration_attachments_and_cursors.sql:2 | ALTER TABLE collaboration_messages MODIFY text VARCHAR(4000) NULL |
| src/main/resources/db/migration/base/V51__collaboration_attachments_and_cursors.sql:3 | ALTER TABLE collaboration_messages ADD resource_type VARCHAR(40) NULL, ADD resource_id VARCHAR(36) NULL |
| src/main/resources/db/migration/base/V68__collaboration_message_actions.sql:1 | ALTER TABLE collaboration_messages ADD COLUMN recalled_version BIGINT NULL, ADD INDEX ix_collaboration_recalls (conversation_id, recalled_version) |

### collaboration_notification_preferences

Nguồn CREATE: `src/main/resources/db/migration/base/V50__group_collaboration.sql:73`. Cột: `user_id VARCHAR(36) NOT NULL`, `important_email BOOLEAN NOT NULL`, `chat_digest BOOLEAN NOT NULL`, `version BIGINT NOT NULL`.

PK: user_id. UNIQUE: không khai báo. FK: user_id → users(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### collaboration_notifications

Nguồn CREATE: `src/main/resources/db/migration/base/V50__group_collaboration.sql:59`. Cột: `id VARCHAR(36) NOT NULL`, `event_id VARCHAR(36) NOT NULL`, `recipient_id VARCHAR(36) NOT NULL`, `conversation_id VARCHAR(36) NOT NULL`, `safe_title VARCHAR(160) NOT NULL`, `created_at DATETIME(6) NOT NULL`, `read_at DATETIME(6) NULL`, `version BIGINT NOT NULL`.

PK: id. UNIQUE: UNNAMED(event_id,recipient_id). FK: recipient_id → users(id); conversation_id → collaboration_conversations(id). INDEX/KEY: ix_collaboration_inbox(recipient_id,created_at,id). CHECK tại CREATE: 0.


| Nguồn thay đổi | Loại / tóm tắt khai báo |
| --- | --- |
| src/main/resources/db/migration/base/V54__meeting_notifications.sql:1 | ALTER TABLE collaboration_notifications ADD notification_type VARCHAR(40) NOT NULL DEFAULT 'GROUP_MESSAGE', ADD resource_type VARCHAR(32) NOT NULL DEFAULT 'CONVERSATION', ADD resource_id VARCHAR(36) NULL, ADD schedule_version BIGINT NULL |

### collaboration_page_cursors

Nguồn CREATE: `src/main/resources/db/migration/base/V51__collaboration_attachments_and_cursors.sql:12`. Cột: `id VARCHAR(36) NOT NULL`, `fingerprint CHAR(64) NOT NULL`, `subject_id VARCHAR(36) NOT NULL`, `security_version BIGINT NOT NULL`, `cursor_kind VARCHAR(20) NOT NULL`, `scope_id VARCHAR(40) NOT NULL`, `query_filter VARCHAR(40) NOT NULL`, `anchor_value VARCHAR(192) NOT NULL`, `expires_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: INLINE(fingerprint). FK: subject_id → users(id). INDEX/KEY: ix_collaboration_cursor_expiry(expires_at). CHECK tại CREATE: 0.


### collaboration_pin_events

Nguồn CREATE: `src/main/resources/db/migration/base/V69__collaboration_pin_history.sql:1`. Cột: `conversation_id VARCHAR(36) NOT NULL`, `version BIGINT NOT NULL`, `message_id VARCHAR(36) NOT NULL`, `actor_id VARCHAR(36) NOT NULL`, `is_pin BOOLEAN NOT NULL`, `after_sequence BIGINT NOT NULL`, `created_at DATETIME(6) NOT NULL`.

PK: conversation_id, version. UNIQUE: không khai báo. FK: conversation_id → collaboration_conversations(id); message_id → collaboration_messages(id). INDEX/KEY: ix_collaboration_pin_timeline(conversation_id, after_sequence, version). CHECK tại CREATE: 0.


### collaboration_read_cursors

Nguồn CREATE: `src/main/resources/db/migration/base/V50__group_collaboration.sql:47`. Cột: `conversation_id VARCHAR(36) NOT NULL`, `user_id VARCHAR(36) NOT NULL`, `through_sequence BIGINT NOT NULL`, `version BIGINT NOT NULL`, `updated_at DATETIME(6) NOT NULL`.

PK: conversation_id,user_id. UNIQUE: không khai báo. FK: conversation_id → collaboration_conversations(id); user_id → users(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 2.


### collaboration_recipient_events

Nguồn CREATE: `src/main/resources/db/migration/base/V50__group_collaboration.sql:81`. Cột: `sequence BIGINT NOT NULL`, `id VARCHAR(36) NOT NULL`, `event_id VARCHAR(36) NOT NULL`, `recipient_id VARCHAR(36) NOT NULL`, `recipient_security_version BIGINT NOT NULL`, `conversation_id VARCHAR(36) NOT NULL`, `event_type VARCHAR(40) NOT NULL`, `resource_version BIGINT NOT NULL`, `created_at DATETIME(6) NOT NULL`.

PK: sequence. UNIQUE: UNNAMED(event_id,recipient_id,event_type); INLINE(id). FK: recipient_id → users(id); conversation_id → collaboration_conversations(id). INDEX/KEY: ix_collaboration_recipient_event(recipient_id,sequence). CHECK tại CREATE: 0.


### cooperation_history

Nguồn CREATE: `src/main/resources/db/migration/base/V24__cooperation_proposals_invitations.sql:21`. Cột: `id VARCHAR(36) NOT NULL`, `cooperation_id VARCHAR(36) NOT NULL`, `submission_no INT NOT NULL`, `actor_id VARCHAR(36) NOT NULL`, `operation VARCHAR(32) NOT NULL`, `data_json JSON NOT NULL`, `created_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: không khai báo. FK: cooperation_id → cooperations(id); actor_id → users(id). INDEX/KEY: ix_coop_history(cooperation_id,submission_no,created_at). CHECK tại CREATE: 0.


| Nguồn thay đổi | Loại / tóm tắt khai báo |
| --- | --- |
| src/main/resources/db/migration/base/V37__exact_numeric_document_storage.sql:15 | ALTER TABLE cooperation_history MODIFY data_json LONGTEXT NOT NULL, ADD CONSTRAINT ck_exact_cooperation_history CHECK(JSON_VALID(data_json)) |

### cooperations

Nguồn CREATE: `src/main/resources/db/migration/base/V24__cooperation_proposals_invitations.sql:1`. Cột: `id VARCHAR(36) NOT NULL`, `demand_id VARCHAR(36) NOT NULL`, `school_org_id VARCHAR(36) NOT NULL`, `enterprise_org_id VARCHAR(36) NOT NULL`, `term_id VARCHAR(36) NOT NULL`, `state VARCHAR(32) NOT NULL`, `submission_no INT NOT NULL`, `version BIGINT NOT NULL`, `submitted_at DATETIME(6) NULL`, `decision_ref VARCHAR(120) NULL`, `created_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: INLINE(demand_id). FK: demand_id → demands(id); term_id,school_org_id → terms(id,school_org_id); enterprise_org_id → organizations(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 2.


| Nguồn thay đổi | Loại / tóm tắt khai báo |
| --- | --- |
| src/main/resources/db/legacy/t5/V30__proposal_decisions_and_opportunity_publication.sql:1 | ALTER TABLE cooperations ADD COLUMN published_at DATETIME(6) NULL, ADD COLUMN closed_at DATETIME(6) NULL, ADD CONSTRAINT chk_opportunity_window CHECK ( (published_at IS NULL AND closed_at IS NULL) OR (published_at IS NOT NULL AND closed_at IS NOT NULL AND closed_at > published_at)), ADD INDEX ix_opportunity_publication(term_id,state,published_at,closed_at) |

### core_locks

Nguồn CREATE: `src/main/resources/db/migration/base/V7__administration_lock_and_query_indexes.sql:3`. Cột: `lock_name VARCHAR(64) NOT NULL`.

PK: lock_name. UNIQUE: không khai báo. FK: không khai báo. INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### demand_revisions

Nguồn CREATE: `src/main/resources/db/migration/base/V16__demand_drafts.sql:28`. Cột: `demand_id VARCHAR(36) NOT NULL`, `version BIGINT NOT NULL`, `criteria_version BIGINT NOT NULL`, `criteria_hash CHAR(64) NOT NULL`, `data_json JSON NOT NULL`, `snapshot_json JSON NOT NULL`, `actor_id VARCHAR(36) NOT NULL`, `operation VARCHAR(16) NOT NULL`, `created_at DATETIME(6) NOT NULL`.

PK: demand_id, version. UNIQUE: không khai báo. FK: demand_id → demands(id); actor_id → users(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 1.


| Nguồn thay đổi | Loại / tóm tắt khai báo |
| --- | --- |
| src/main/resources/db/migration/base/V37__exact_numeric_document_storage.sql:12 | ALTER TABLE demand_revisions MODIFY data_json LONGTEXT NOT NULL, MODIFY snapshot_json LONGTEXT NOT NULL, ADD CONSTRAINT ck_exact_revision_data CHECK(JSON_VALID(data_json)), ADD CONSTRAINT ck_exact_revision_snapshot CHECK(JSON_VALID(snapshot_json)) |

### demand_semantic_snapshots

Nguồn CREATE: `src/main/resources/db/migration/base/V44__school_ai_advisory.sql:18`. Cột: `id VARCHAR(36) NOT NULL`, `data_json LONGTEXT NOT NULL`, `source_context_json LONGTEXT NOT NULL`, `expires_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: không khai báo. FK: không khai báo. INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### demands

Nguồn CREATE: `src/main/resources/db/migration/base/V16__demand_drafts.sql:3`. Cột: `id VARCHAR(36) NOT NULL`, `enterprise_org_id VARCHAR(36) NOT NULL`, `school_org_id VARCHAR(36) NOT NULL`, `term_id VARCHAR(36) NOT NULL`, `state VARCHAR(16) NOT NULL`, `validation_state VARCHAR(16) NOT NULL`, `version BIGINT NOT NULL`, `criteria_version BIGINT NOT NULL`, `criteria_hash CHAR(64) NOT NULL`, `data_json JSON NOT NULL`, `created_at DATETIME(6) NOT NULL`, `updated_at DATETIME(6) NOT NULL`, `soft_deleted_at DATETIME(6) NULL`.

PK: id. UNIQUE: không khai báo. FK: enterprise_org_id → organizations(id); term_id,school_org_id → terms(id,school_org_id); school_org_id → organizations(id). INDEX/KEY: ix_demand_org_list(enterprise_org_id, created_at, id); ix_demand_org_term(enterprise_org_id, term_id, state, created_at). CHECK tại CREATE: 3.


| Nguồn thay đổi | Loại / tóm tắt khai báo |
| --- | --- |
| src/main/resources/db/migration/base/V24__cooperation_proposals_invitations.sql:19 | ALTER TABLE demands ADD COLUMN cooperation_id VARCHAR(36) NULL, ADD CONSTRAINT fk_demand_cooperation FOREIGN KEY(cooperation_id) REFERENCES cooperations(id) |
| src/main/resources/db/migration/base/V37__exact_numeric_document_storage.sql:10 | ALTER TABLE demands MODIFY data_json LONGTEXT NOT NULL, ADD CONSTRAINT ck_exact_demand_data CHECK(JSON_VALID(data_json)) |

### enterprise_verification_history

Nguồn CREATE: `src/main/resources/db/migration/base/V18__enterprise_school_verification.sql:36`. Cột: `id VARCHAR(36) NOT NULL`, `verification_id VARCHAR(36) NOT NULL`, `from_state VARCHAR(32) NULL`, `to_state VARCHAR(32) NOT NULL`, `actor_id VARCHAR(36) NOT NULL`, `reason_code VARCHAR(64) NULL`, `missing_fields VARCHAR(2000) NULL`, `decision_ref VARCHAR(120) NULL`, `submission_no INT NOT NULL`, `snapshot_json JSON NOT NULL`, `changed_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: không khai báo. FK: verification_id → enterprise_verifications(id); actor_id → users(id). INDEX/KEY: ix_evh_history(verification_id,changed_at,id). CHECK tại CREATE: 0.


### enterprise_verifications

Nguồn CREATE: `src/main/resources/db/migration/base/V18__enterprise_school_verification.sql:1`. Cột: `id VARCHAR(36) NOT NULL`, `enterprise_org_id VARCHAR(36) NOT NULL`, `school_org_id VARCHAR(36) NOT NULL`, `previous_verification_id VARCHAR(36) NULL`, `state VARCHAR(32) NOT NULL`, `submission_no INT NOT NULL`, `registration_code VARCHAR(64) NOT NULL`, `registered_name VARCHAR(200) NOT NULL`, `address VARCHAR(500) NOT NULL`, `contact_name VARCHAR(150) NOT NULL`, `contact_email VARCHAR(254) NOT NULL`, `contact_phone VARCHAR(20) NOT NULL`, `evidence_file_ids_json JSON NOT NULL`, `missing_fields_json JSON NOT NULL`, `decision_ref VARCHAR(120) NULL`, `submitter_id VARCHAR(36) NULL`, `submitted_at DATETIME(6) NULL`, `reviewer_id VARCHAR(36) NULL`, `reviewed_at DATETIME(6) NULL`, `version BIGINT NOT NULL`, `created_at DATETIME(6) NOT NULL`, `updated_at DATETIME(6) NOT NULL`, `open_marker INT NULL GENERATED`.

PK: id. UNIQUE: UNNAMED(enterprise_org_id,school_org_id,open_marker). FK: enterprise_org_id → organizations(id); school_org_id → organizations(id); previous_verification_id → enterprise_verifications(id); submitter_id → users(id); reviewer_id → users(id). INDEX/KEY: ix_ev_school(school_org_id,state,created_at,id). CHECK tại CREATE: 3.


### file_bindings

Nguồn CREATE: `src/main/resources/db/migration/base/V17__scoped_delegations_and_file_bindings.sql:41`. Cột: `id VARCHAR(36) NOT NULL`, `file_id VARCHAR(36) NOT NULL`, `binding_kind VARCHAR(64) NOT NULL`, `purpose VARCHAR(32) NOT NULL`, `resource_id VARCHAR(36) NOT NULL`, `created_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: uk_file_binding(file_id). FK: file_id → files(id). INDEX/KEY: uk_file_binding(file_id). CHECK tại CREATE: 0.


| Nguồn thay đổi | Loại / tóm tắt khai báo |
| --- | --- |
| src/main/resources/db/migration/main/V28__private_file_service.sql:10 | CREATE INDEX |

### files

Nguồn CREATE: `src/main/resources/db/migration/base/V5__files_metadata.sql:2`. Cột: `id VARCHAR(36) NOT NULL`, `owner_user_id VARCHAR(36) NOT NULL`, `organization_id VARCHAR(36) NULL`, `storage_key VARCHAR(512) NOT NULL`, `original_name VARCHAR(255) NOT NULL`, `content_type VARCHAR(150) NOT NULL`, `size_bytes BIGINT NOT NULL`, `sha256 CHAR(64) NOT NULL`, `classification VARCHAR(32) NOT NULL`, `scan_status VARCHAR(32) NOT NULL`, `created_at DATETIME(6) NOT NULL`, `deleted_at DATETIME(6) NULL`.

PK: id. UNIQUE: INLINE(storage_key). FK: owner_user_id → users(id); organization_id → organizations(id). INDEX/KEY: VARCHAR(512); ix_files_owner(owner_user_id,created_at); ix_files_org(organization_id,created_at). CHECK tại CREATE: 1.


| Nguồn thay đổi | Loại / tóm tắt khai báo |
| --- | --- |
| src/main/resources/db/legacy/t1-week4/V38__durable_private_file_scans.sql:3 | ALTER TABLE files ADD COLUMN scan_attempt INT NOT NULL DEFAULT 0, ADD COLUMN scanner_reason_code VARCHAR(64) NULL, ADD COLUMN scan_next_attempt_at DATETIME(6) NULL, ADD COLUMN scan_lease_id VARCHAR(36) NULL, ADD COLUMN scan_lease_until DATETIME(6) NULL, ADD COLUMN version BIGINT NOT NULL DEFAULT 1, ADD CONSTRAINT ck_file_scan_attempt CHECK (scan_attempt BETWEEN 0 AND 4), ADD CONSTRAINT ck_file_scan_lease CHECK ((scan_lease_id IS NULL) = (scan_lease_until IS NULL)), ADD CONSTRAINT ck_file_version |

### freelance_agreements

Nguồn CREATE: `src/main/resources/db/migration/base/V56__freelance_recruitment.sql:56`. Cột: `id VARCHAR(36) NOT NULL`, `application_id VARCHAR(36) NOT NULL`, `project_id VARCHAR(36) NOT NULL`, `project_revision INT NOT NULL`, `offer_id VARCHAR(36) NOT NULL`, `student_user_id VARCHAR(36) NOT NULL`, `accepted_by VARCHAR(36) NOT NULL`, `terms_json JSON NOT NULL`, `milestone_json JSON NOT NULL`, `state VARCHAR(32) NOT NULL`, `version BIGINT NOT NULL`, `latest_delivery_version INT NOT NULL`, `created_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: INLINE(application_id); INLINE(offer_id). FK: application_id → freelance_applications(id); offer_id → freelance_offers(id); project_id,project_revision → freelance_project_revisions(project_id,revision); student_user_id → users(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 1.


### freelance_application_drafts

Nguồn CREATE: `src/main/resources/db/migration/base/V56__freelance_recruitment.sql:30`. Cột: `id VARCHAR(36) NOT NULL`, `project_id VARCHAR(36) NOT NULL`, `project_revision INT NOT NULL`, `student_user_id VARCHAR(36) NOT NULL`, `expires_at DATETIME(6) NOT NULL`, `consumed BOOLEAN NOT NULL`.

PK: id. UNIQUE: không khai báo. FK: project_id,project_revision → freelance_project_revisions(project_id,revision); student_user_id → users(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### freelance_application_files

Nguồn CREATE: `src/main/resources/db/migration/base/V56__freelance_recruitment.sql:45`. Cột: `application_id VARCHAR(36) NOT NULL`, `file_id VARCHAR(36) NOT NULL`.

PK: application_id,file_id. UNIQUE: INLINE(file_id). FK: application_id → freelance_applications(id); file_id → files(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### freelance_applications

Nguồn CREATE: `src/main/resources/db/migration/base/V56__freelance_recruitment.sql:35`. Cột: `id VARCHAR(36) NOT NULL`, `project_id VARCHAR(36) NOT NULL`, `project_revision INT NOT NULL`, `student_user_id VARCHAR(36) NOT NULL`, `state VARCHAR(32) NOT NULL`, `version BIGINT NOT NULL`, `message VARCHAR(2000) NOT NULL`, `shared_fields_json JSON NOT NULL`, `selected_snapshot_json JSON NOT NULL`, `sharing_active BOOLEAN NOT NULL`, `purpose VARCHAR(32) NOT NULL`, `live_slot VARCHAR(80) NULL`, `first_offered_at DATETIME(6) NULL`, `created_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: INLINE(live_slot). FK: project_id,project_revision → freelance_project_revisions(project_id,revision); student_user_id → users(id). INDEX/KEY: ix_freelance_apps(project_id,id); ix_freelance_own(student_user_id,id). CHECK tại CREATE: 2.


### freelance_cancellations

Nguồn CREATE: `src/main/resources/db/migration/base/V57__freelance_delivery_and_workspace_notices.sql:18`. Cột: `id VARCHAR(36) NOT NULL`, `agreement_id VARCHAR(36) NOT NULL`, `requested_by VARCHAR(36) NOT NULL`, `requester_side VARCHAR(16) NOT NULL`, `prior_state VARCHAR(32) NOT NULL`, `state VARCHAR(16) NOT NULL`, `version BIGINT NOT NULL`, `reason_code VARCHAR(64) NOT NULL`, `detail VARCHAR(2000) NOT NULL`, `escalated BOOLEAN NOT NULL`, `decided_by VARCHAR(36) NULL`, `decision_ref VARCHAR(120) NULL`, `comment VARCHAR(2000) NULL`, `live_slot VARCHAR(36) NULL`, `created_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: INLINE(live_slot). FK: agreement_id → freelance_agreements(id); requested_by → users(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 3.


### freelance_deliveries

Nguồn CREATE: `src/main/resources/db/migration/base/V57__freelance_delivery_and_workspace_notices.sql:4`. Cột: `id VARCHAR(36) NOT NULL`, `agreement_id VARCHAR(36) NOT NULL`, `version_no INT NOT NULL`, `artifact_json JSON NOT NULL`, `submitted_by VARCHAR(36) NOT NULL`, `submitted_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: UNNAMED(agreement_id,version_no). FK: agreement_id → freelance_agreements(id); submitted_by → users(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


| Nguồn thay đổi | Loại / tóm tắt khai báo |
| --- | --- |
| src/main/resources/db/migration/base/V74__freelance_compact_quality.sql:17 | ALTER TABLE freelance_deliveries ADD milestone_no INT NOT NULL DEFAULT 0 |

### freelance_delivery_files

Nguồn CREATE: `src/main/resources/db/migration/base/V57__freelance_delivery_and_workspace_notices.sql:9`. Cột: `delivery_id VARCHAR(36) NOT NULL`, `file_id VARCHAR(36) NOT NULL`.

PK: delivery_id,file_id. UNIQUE: không khai báo. FK: delivery_id → freelance_deliveries(id); file_id → files(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### freelance_delivery_reviews

Nguồn CREATE: `src/main/resources/db/migration/base/V57__freelance_delivery_and_workspace_notices.sql:13`. Cột: `id VARCHAR(36) NOT NULL`, `agreement_id VARCHAR(36) NOT NULL`, `delivery_id VARCHAR(36) NOT NULL`, `decision VARCHAR(24) NOT NULL`, `comment VARCHAR(2000) NOT NULL`, `reviewed_by VARCHAR(36) NOT NULL`, `created_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: INLINE(delivery_id). FK: agreement_id → freelance_agreements(id); delivery_id → freelance_deliveries(id); reviewed_by → users(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 1.


### freelance_events

Nguồn CREATE: `src/main/resources/db/migration/base/V56__freelance_recruitment.sql:64`. Cột: `id VARCHAR(36) NOT NULL`, `project_id VARCHAR(36) NOT NULL`, `resource_type VARCHAR(24) NOT NULL`, `resource_id VARCHAR(36) NOT NULL`, `resource_version BIGINT NOT NULL`, `event_type VARCHAR(40) NOT NULL`, `actor_id VARCHAR(36) NULL`, `reason_code VARCHAR(64) NULL`, `decision_ref VARCHAR(120) NULL`, `created_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: không khai báo. FK: project_id → freelance_projects(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### freelance_notifications

Nguồn CREATE: `src/main/resources/db/migration/base/V56__freelance_recruitment.sql:69`. Cột: `id VARCHAR(36) NOT NULL`, `event_id VARCHAR(36) NOT NULL`, `recipient_id VARCHAR(36) NOT NULL`, `read_at DATETIME(6) NULL`, `created_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: UNNAMED(event_id,recipient_id). FK: event_id → freelance_events(id); recipient_id → users(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### freelance_offers

Nguồn CREATE: `src/main/resources/db/migration/base/V56__freelance_recruitment.sql:49`. Cột: `id VARCHAR(36) NOT NULL`, `application_id VARCHAR(36) NOT NULL`, `offer_number INT NOT NULL`, `version BIGINT NOT NULL`, `state VARCHAR(16) NOT NULL`, `terms_json JSON NOT NULL`, `confirm_by DATETIME(6) NOT NULL`, `reason_code VARCHAR(64) NULL`, `decision_ref VARCHAR(120) NULL`, `created_at DATETIME(6) NOT NULL`, `live_slot VARCHAR(36) NULL`.

PK: id. UNIQUE: UNNAMED(application_id,offer_number); INLINE(live_slot). FK: application_id → freelance_applications(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 1.


### freelance_project_assignments

Nguồn CREATE: `src/main/resources/db/migration/base/V56__freelance_recruitment.sql:24`. Cột: `id VARCHAR(36) NOT NULL`, `project_id VARCHAR(36) NOT NULL`, `user_id VARCHAR(36) NOT NULL`, `root_mandate_id VARCHAR(36) NOT NULL`, `granted_by VARCHAR(36) NOT NULL`, `effective_from DATETIME(6) NOT NULL`, `effective_until DATETIME(6) NOT NULL`, `decision_ref VARCHAR(120) NOT NULL`, `active BOOLEAN NOT NULL`, `version BIGINT NOT NULL`.

PK: id. UNIQUE: không khai báo. FK: project_id → freelance_projects(id); user_id → users(id); root_mandate_id → organization_mandates(id); granted_by → users(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 1.


### freelance_project_revisions

Nguồn CREATE: `src/main/resources/db/migration/base/V56__freelance_recruitment.sql:18`. Cột: `project_id VARCHAR(36) NOT NULL`, `revision INT NOT NULL`, `state VARCHAR(32) NOT NULL`, `terms_json JSON NOT NULL`, `review_comment VARCHAR(2000) NULL`, `reviewed_by VARCHAR(36) NULL`, `decision_ref VARCHAR(120) NULL`, `created_at DATETIME(6) NOT NULL`.

PK: project_id,revision. UNIQUE: không khai báo. FK: project_id → freelance_projects(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 1.


### freelance_projects

Nguồn CREATE: `src/main/resources/db/migration/base/V56__freelance_recruitment.sql:8`. Cột: `id VARCHAR(36) NOT NULL`, `enterprise_org_id VARCHAR(36) NOT NULL`, `school_org_id VARCHAR(36) NOT NULL`, `cooperation_id VARCHAR(36) NOT NULL`, `term_id VARCHAR(36) NOT NULL`, `created_by VARCHAR(36) NOT NULL`, `current_revision INT NOT NULL`, `published_revision INT NULL`, `version BIGINT NOT NULL`, `pending_count INT NOT NULL`, `accepted_count INT NOT NULL`, `capacity INT NOT NULL`, `created_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: không khai báo. FK: enterprise_org_id → organizations(id); school_org_id → organizations(id); cooperation_id → cooperations(id); term_id → terms(id); created_by → users(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 3.


### freelance_quality_feedback

Nguồn CREATE: `src/main/resources/db/migration/base/V74__freelance_compact_quality.sql:18`. Cột: `id VARCHAR(36) NOT NULL`, `agreement_id VARCHAR(36) NOT NULL`, `side VARCHAR(16) NOT NULL`, `scores_json JSON NOT NULL`, `comment VARCHAR(2000) NOT NULL`, `created_by VARCHAR(36) NOT NULL`, `share_evidence BOOLEAN NOT NULL`, `created_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: UNNAMED(agreement_id,side). FK: agreement_id → freelance_agreements(id); created_by → users(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 1.


### freelance_selection_attempts

Nguồn CREATE: `src/main/resources/db/migration/base/V74__freelance_compact_quality.sql:2`. Cột: `application_id VARCHAR(36) NOT NULL`, `version BIGINT NOT NULL`, `started_at DATETIME(6) NOT NULL`, `submit_by DATETIME(6) NOT NULL`, `answer_json JSON NULL`, `submitted_at DATETIME(6) NULL`.

PK: application_id. UNIQUE: không khai báo. FK: application_id → freelance_applications(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### freelance_selection_results

Nguồn CREATE: `src/main/resources/db/migration/base/V74__freelance_compact_quality.sql:8`. Cột: `id VARCHAR(36) NOT NULL`, `application_id VARCHAR(36) NOT NULL`, `result_no INT NOT NULL`, `scores_json JSON NOT NULL`, `total100 DECIMAL(5,2) NOT NULL`, `outcome VARCHAR(8) NOT NULL`, `feedback VARCHAR(2000) NOT NULL`, `meeting_id VARCHAR(36) NULL`, `meeting_schedule_version BIGINT NULL`, `evaluated_by VARCHAR(36) NOT NULL`, `created_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: UNNAMED(application_id,result_no). FK: application_id → freelance_applications(id); evaluated_by → users(id); meeting_id → workspace_meetings(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 2.


### internship_case_closed_outbox

Nguồn CREATE: `src/main/resources/db/migration/base/V43__t3_operations_and_case_closure.sql:39`. Cột: `event_id VARCHAR(36) NOT NULL`, `case_id VARCHAR(36) NOT NULL`, `aggregate_version BIGINT NOT NULL`, `operation_id VARCHAR(36) NOT NULL`, `payload_json JSON NOT NULL`, `state VARCHAR(16) NOT NULL`, `attempts INT NOT NULL`, `next_attempt_at DATETIME(6) NOT NULL`, `last_reason VARCHAR(64) NULL`.

PK: event_id. UNIQUE: UNNAMED(case_id,aggregate_version); INLINE(operation_id). FK: case_id → internship_cases(id). INDEX/KEY: ix_case_closed_dispatch(state,next_attempt_at,event_id). CHECK tại CREATE: 1.


### internship_case_closures

Nguồn CREATE: `src/main/resources/db/migration/base/V43__t3_operations_and_case_closure.sql:34`. Cột: `case_id VARCHAR(36) NOT NULL`, `case_version BIGINT NOT NULL`, `proof_json JSON NOT NULL`, `actor_id VARCHAR(36) NOT NULL`, `delegation_id VARCHAR(36) NOT NULL`, `delegation_version BIGINT NOT NULL`, `closed_at DATETIME(6) NOT NULL`.

PK: case_id. UNIQUE: không khai báo. FK: case_id → internship_cases(id); actor_id → users(id); delegation_id → school_delegations(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### internship_case_projection_history

Nguồn CREATE: `src/main/resources/db/migration/base/V21__internship_runtime.sql:32`. Cột: `id VARCHAR(36) NOT NULL`, `case_id VARCHAR(36) NOT NULL`, `event_id VARCHAR(36) NOT NULL`, `delivery_operation_id VARCHAR(36) NOT NULL`, `from_state VARCHAR(32) NULL`, `to_state VARCHAR(32) NOT NULL`, `case_version BIGINT NOT NULL`, `source_version BIGINT NOT NULL`, `received_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: không khai báo. FK: case_id → internship_cases(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### internship_cases

Nguồn CREATE: `src/main/resources/db/migration/base/V21__internship_runtime.sql:4`. Cột: `id VARCHAR(36) NOT NULL`, `placement_id VARCHAR(36) NOT NULL`, `student_user_id VARCHAR(36) NOT NULL`, `school_org_id VARCHAR(36) NOT NULL`, `enterprise_org_id VARCHAR(36) NOT NULL`, `term_id VARCHAR(36) NOT NULL`, `state VARCHAR(32) NOT NULL`, `version BIGINT NOT NULL`, `last_applied_version BIGINT NOT NULL`.

PK: id. UNIQUE: INLINE(placement_id). FK: student_user_id → users(id); term_id,school_org_id → terms(id,school_org_id); enterprise_org_id → organizations(id). INDEX/KEY: ix_case_scope(enterprise_org_id,school_org_id,term_id). CHECK tại CREATE: 2.


### internship_cohort_cases

Nguồn CREATE: `src/main/resources/db/migration/base/V21__internship_runtime.sql:65`. Cột: `cohort_id VARCHAR(36) NOT NULL`, `case_id VARCHAR(36) NOT NULL`, `group_id VARCHAR(36) NULL`.

PK: cohort_id,case_id. UNIQUE: UNNAMED(case_id). FK: cohort_id → internship_cohorts(id); case_id → internship_cases(id); group_id,cohort_id → internship_groups(id,cohort_id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### internship_cohorts

Nguồn CREATE: `src/main/resources/db/migration/base/V21__internship_runtime.sql:44`. Cột: `id VARCHAR(36) NOT NULL`, `enterprise_org_id VARCHAR(36) NOT NULL`, `school_org_id VARCHAR(36) NOT NULL`, `term_id VARCHAR(36) NOT NULL`, `code VARCHAR(64) NOT NULL`, `name VARCHAR(200) NOT NULL`, `version BIGINT NOT NULL`.

PK: id. UNIQUE: UNNAMED(enterprise_org_id,school_org_id,term_id,code). FK: term_id,school_org_id → terms(id,school_org_id); enterprise_org_id → organizations(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### internship_context_assignments

Nguồn CREATE: `src/main/resources/db/migration/base/V21__internship_runtime.sql:92`. Cột: `id VARCHAR(36) NOT NULL`, `kind VARCHAR(16) NOT NULL`, `user_id VARCHAR(36) NOT NULL`, `enterprise_org_id VARCHAR(36) NOT NULL`, `school_org_id VARCHAR(36) NOT NULL`, `term_id VARCHAR(36) NOT NULL`, `group_id VARCHAR(36) NULL`, `case_id VARCHAR(36) NULL`, `parent_assignment_id VARCHAR(36) NULL`, `school_delegation_id VARCHAR(36) NULL`, `granted_by VARCHAR(36) NOT NULL`, `decision_ref VARCHAR(120) NOT NULL`, `invitation_accepted BOOLEAN NOT NULL`, `active BOOLEAN NOT NULL`, `valid_from DATETIME(6) NOT NULL`, `valid_until DATETIME(6) NOT NULL`, `version BIGINT NOT NULL`.

PK: id. UNIQUE: không khai báo. FK: user_id → users(id); granted_by → users(id); term_id,school_org_id → terms(id,school_org_id); enterprise_org_id → organizations(id); group_id → internship_groups(id); case_id → internship_cases(id); parent_assignment_id → internship_context_assignments(id); school_delegation_id → school_delegations(id). INDEX/KEY: ix_context_subject(user_id,kind,term_id,active). CHECK tại CREATE: 4.


| Nguồn thay đổi | Loại / tóm tắt khai báo |
| --- | --- |
| src/main/resources/db/migration/base/V26__mentor_onboarding_references.sql:19 | ALTER TABLE internship_context_assignments ADD COLUMN mentor_invitation_id VARCHAR(36) NULL, ADD CONSTRAINT fk_context_mentor_invite FOREIGN KEY(mentor_invitation_id) REFERENCES mentor_invitation_refs(id) |

### internship_coordination_issue_history

Nguồn CREATE: `src/main/resources/db/migration/base/V43__t3_operations_and_case_closure.sql:30`. Cột: `issue_id VARCHAR(36) NOT NULL`, `version BIGINT NOT NULL`, `state VARCHAR(16) NOT NULL`, `actor_id VARCHAR(36) NOT NULL`, `created_at DATETIME(6) NOT NULL`.

PK: issue_id,version. UNIQUE: không khai báo. FK: issue_id → internship_coordination_issues(id); actor_id → users(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### internship_coordination_issues

Nguồn CREATE: `src/main/resources/db/migration/base/V43__t3_operations_and_case_closure.sql:22`. Cột: `id VARCHAR(36) NOT NULL`, `case_id VARCHAR(36) NOT NULL`, `category VARCHAR(32) NOT NULL`, `description TEXT NOT NULL`, `owner_user_id VARCHAR(36) NOT NULL`, `state VARCHAR(16) NOT NULL`, `version BIGINT NOT NULL`, `created_at DATETIME(6) NOT NULL`, `updated_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: không khai báo. FK: case_id → internship_cases(id); owner_user_id → users(id). INDEX/KEY: ix_issues_case_state(case_id,state,created_at,id). CHECK tại CREATE: 3.


### internship_enterprise_feedback

Nguồn CREATE: `src/main/resources/db/migration/base/V43__t3_operations_and_case_closure.sql:14`. Cột: `id VARCHAR(36) NOT NULL`, `school_org_id VARCHAR(36) NOT NULL`, `enterprise_org_id VARCHAR(36) NOT NULL`, `term_id VARCHAR(36) NOT NULL`, `template_id VARCHAR(36) NOT NULL`, `template_version BIGINT NOT NULL`, `input_json JSON NOT NULL`, `created_by VARCHAR(36) NOT NULL`, `created_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: không khai báo. FK: term_id,school_org_id → terms(id,school_org_id); enterprise_org_id → organizations(id); template_id,template_version → internship_enterprise_quality_templates(id,version); created_by → users(id). INDEX/KEY: ix_feedback_scope(school_org_id,term_id,enterprise_org_id,created_at). CHECK tại CREATE: 0.


### internship_enterprise_quality_templates

Nguồn CREATE: `src/main/resources/db/migration/base/V43__t3_operations_and_case_closure.sql:9`. Cột: `id VARCHAR(36) NOT NULL`, `version BIGINT NOT NULL`, `school_org_id VARCHAR(36) NOT NULL`, `term_id VARCHAR(36) NOT NULL`, `template_json JSON NOT NULL`.

PK: id,version. UNIQUE: không khai báo. FK: term_id,school_org_id → terms(id,school_org_id). INDEX/KEY: ix_quality_template_scope(school_org_id,term_id,id,version). CHECK tại CREATE: 1.


### internship_evaluation_files

Nguồn CREATE: `src/main/resources/db/migration/week4-t3/V38__t3_rubric_evaluation_history.sql:58`. Cột: `evaluation_id VARCHAR(36) NOT NULL`, `evaluation_version BIGINT NOT NULL`, `file_id VARCHAR(36) NOT NULL`.

PK: evaluation_id,evaluation_version,file_id. UNIQUE: không khai báo. FK: evaluation_id,evaluation_version → internship_evaluation_versions(evaluation_id,version); file_id → files(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### internship_evaluation_revision_decisions

Nguồn CREATE: `src/main/resources/db/migration/week4-t3/V39__t3_grade_visibility.sql:2`. Cột: `evaluation_id VARCHAR(36) NOT NULL`, `evaluation_version BIGINT NOT NULL`, `decision_ref VARCHAR(120) NOT NULL`, `reason_code VARCHAR(64) NOT NULL`.

PK: evaluation_id,evaluation_version. UNIQUE: không khai báo. FK: evaluation_id,evaluation_version → internship_evaluation_versions(evaluation_id,version). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### internship_evaluation_versions

Nguồn CREATE: `src/main/resources/db/migration/week4-t3/V38__t3_rubric_evaluation_history.sql:29`. Cột: `evaluation_id VARCHAR(36) NOT NULL`, `version BIGINT NOT NULL`, `revision_no INT NOT NULL`, `state VARCHAR(16) NOT NULL`, `template_id VARCHAR(36) NOT NULL`, `template_version BIGINT NOT NULL`, `snapshot_json LONGTEXT NOT NULL`, `total100 DECIMAL(5,2) NOT NULL`, `created_by VARCHAR(36) NOT NULL`, `created_at DATETIME(6) NOT NULL`.

PK: evaluation_id,version. UNIQUE: không khai báo. FK: evaluation_id → internship_evaluations(id); template_id,template_version → internship_rubric_templates(id,template_version); created_by → users(id). INDEX/KEY: ix_evaluation_revision(evaluation_id,revision_no,version). CHECK tại CREATE: 5.


### internship_evaluations

Nguồn CREATE: `src/main/resources/db/migration/week4-t3/V38__t3_rubric_evaluation_history.sql:17`. Cột: `id VARCHAR(36) NOT NULL`, `case_id VARCHAR(36) NOT NULL`, `current_version BIGINT NULL`, `published_version BIGINT NULL`.

PK: id. UNIQUE: INLINE(case_id). FK: case_id → internship_cases(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 2.


| Nguồn thay đổi | Loại / tóm tắt khai báo |
| --- | --- |
| src/main/resources/db/migration/week4-t3/V38__t3_rubric_evaluation_history.sql:52 | ALTER TABLE internship_evaluations ADD CONSTRAINT fk_evaluation_current FOREIGN KEY(id,current_version) REFERENCES internship_evaluation_versions(evaluation_id,version), ADD CONSTRAINT fk_evaluation_published FOREIGN KEY(id,published_version) REFERENCES internship_evaluation_versions(evaluation_id,version) |

### internship_grade_visibility

Nguồn CREATE: `src/main/resources/db/migration/week4-t3/V39__t3_grade_visibility.sql:22`. Cột: `enterprise_org_id VARCHAR(36) NOT NULL`, `term_id VARCHAR(36) NOT NULL`, `scope_key VARCHAR(36) NOT NULL`, `case_id VARCHAR(36) NULL`, `enabled BOOLEAN NOT NULL`, `version BIGINT NOT NULL`.

PK: enterprise_org_id,term_id,scope_key. UNIQUE: không khai báo. FK: enterprise_org_id → organizations(id); term_id → terms(id); case_id → internship_cases(id). INDEX/KEY: VARCHAR(36). CHECK tại CREATE: 2.


### internship_group_history

Nguồn CREATE: `src/main/resources/db/migration/base/V21__internship_runtime.sql:75`. Cột: `id VARCHAR(36) NOT NULL`, `cohort_id VARCHAR(36) NOT NULL`, `case_id VARCHAR(36) NOT NULL`, `from_group_id VARCHAR(36) NULL`, `to_group_id VARCHAR(36) NOT NULL`, `reason_code VARCHAR(64) NOT NULL`, `changed_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: không khai báo. FK: không khai báo. INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### internship_grouping_plans

Nguồn CREATE: `src/main/resources/db/migration/base/V21__internship_runtime.sql:84`. Cột: `id VARCHAR(36) NOT NULL`, `cohort_id VARCHAR(36) NOT NULL`, `cohort_version BIGINT NOT NULL`, `groups_json JSON NOT NULL`, `expires_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: không khai báo. FK: cohort_id → internship_cohorts(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### internship_groups

Nguồn CREATE: `src/main/resources/db/migration/base/V21__internship_runtime.sql:56`. Cột: `id VARCHAR(36) NOT NULL`, `cohort_id VARCHAR(36) NOT NULL`, `code VARCHAR(64) NOT NULL`, `version BIGINT NOT NULL`.

PK: id. UNIQUE: UNNAMED(cohort_id,code); UNNAMED(id,cohort_id). FK: cohort_id → internship_cohorts(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


| Nguồn thay đổi | Loại / tóm tắt khai báo |
| --- | --- |
| src/main/resources/db/migration/base/V67__internship_group_names.sql:1 | ALTER TABLE internship_groups ADD COLUMN name VARCHAR(100) NULL |

### internship_hiring_interest_history

Nguồn CREATE: `src/main/resources/db/migration/base/V43__t3_operations_and_case_closure.sql:56`. Cột: `case_id VARCHAR(36) NOT NULL`, `version BIGINT NOT NULL`, `interested BOOLEAN NOT NULL`, `note TEXT NULL`, `actor_id VARCHAR(36) NOT NULL`, `created_at DATETIME(6) NOT NULL`.

PK: case_id,version. UNIQUE: không khai báo. FK: case_id → internship_cases(id); actor_id → users(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### internship_hiring_interests

Nguồn CREATE: `src/main/resources/db/migration/base/V43__t3_operations_and_case_closure.sql:51`. Cột: `case_id VARCHAR(36) NOT NULL`, `interested BOOLEAN NOT NULL`, `note TEXT NULL`, `version BIGINT NOT NULL`, `updated_at DATETIME(6) NOT NULL`, `updated_by VARCHAR(36) NOT NULL`.

PK: case_id. UNIQUE: không khai báo. FK: case_id → internship_cases(id); updated_by → users(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 1.


### internship_invitation_history

Nguồn CREATE: `src/main/resources/db/migration/base/V24__cooperation_proposals_invitations.sql:71`. Cột: `id VARCHAR(36) NOT NULL`, `invitation_id VARCHAR(36) NOT NULL`, `from_state VARCHAR(32) NULL`, `to_state VARCHAR(32) NOT NULL`, `version BIGINT NOT NULL`, `actor_id VARCHAR(36) NOT NULL`, `reason_code VARCHAR(64) NULL`, `created_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: không khai báo. FK: invitation_id → internship_invitations(id); actor_id → users(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### internship_invitations

Nguồn CREATE: `src/main/resources/db/migration/base/V24__cooperation_proposals_invitations.sql:58`. Cột: `id VARCHAR(36) NOT NULL`, `proposal_item_id VARCHAR(36) NOT NULL`, `student_user_id VARCHAR(36) NOT NULL`, `state VARCHAR(32) NOT NULL`, `expires_at DATETIME(6) NOT NULL`, `decided_at DATETIME(6) NULL`, `decision_reason_code VARCHAR(64) NULL`, `version BIGINT NOT NULL`.

PK: id. UNIQUE: INLINE(proposal_item_id). FK: proposal_item_id → proposal_items(id); student_user_id → users(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 1.


### internship_mentor_handovers

Nguồn CREATE: `src/main/resources/db/migration/base/V27__explicit_mentor_handovers.sql:1`. Cột: `id VARCHAR(36) NOT NULL`, `case_id VARCHAR(36) NOT NULL`, `task_group_id VARCHAR(36) NOT NULL`, `mentor_assignment_id VARCHAR(36) NOT NULL`, `hr_assignment_id VARCHAR(36) NOT NULL`, `granted_by VARCHAR(36) NOT NULL`, `reason_code VARCHAR(64) NOT NULL`, `created_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: UNNAMED(case_id,task_group_id,mentor_assignment_id). FK: case_id → internship_cases(id); task_group_id → internship_groups(id); mentor_assignment_id → internship_context_assignments(id); hr_assignment_id → internship_context_assignments(id); granted_by → users(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### internship_mentor_template_scopes

Nguồn CREATE: `src/main/resources/db/migration/base/V73__mentor_evaluation_templates.sql:2`. Cột: `template_id VARCHAR(36) NOT NULL`, `enterprise_org_id VARCHAR(36) NOT NULL`, `school_org_id VARCHAR(36) NOT NULL`, `term_id VARCHAR(36) NOT NULL`, `group_id VARCHAR(36) NOT NULL`, `case_id VARCHAR(36) NULL`, `name VARCHAR(160) NOT NULL`, `latest_version BIGINT NOT NULL`, `created_by VARCHAR(36) NOT NULL`, `created_at DATETIME(6) NOT NULL`.

PK: template_id. UNIQUE: không khai báo. FK: template_id,latest_version → internship_rubric_templates(id,template_version); enterprise_org_id → organizations(id); school_org_id → organizations(id); term_id → terms(id); group_id → internship_groups(id); case_id → internship_cases(id); created_by → users(id). INDEX/KEY: ix_mentor_template_scope(enterprise_org_id,school_org_id,term_id,group_id,case_id). CHECK tại CREATE: 1.


### internship_name_shares

Nguồn CREATE: `src/main/resources/db/migration/base/V75__internship_name_sharing.sql:1`. Cột: `student_user_id VARCHAR(36) NOT NULL`, `school_org_id VARCHAR(36) NOT NULL`, `enterprise_org_id VARCHAR(36) NOT NULL`, `sharing_enabled BOOLEAN NOT NULL`, `version BIGINT NOT NULL`, `updated_at DATETIME(6) NOT NULL`.

PK: student_user_id, school_org_id, enterprise_org_id. UNIQUE: không khai báo. FK: student_user_id → users(id); school_org_id → organizations(id); enterprise_org_id → organizations(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### internship_placement_previews

Nguồn CREATE: `src/main/resources/db/migration/base/V43__t3_operations_and_case_closure.sql:3`. Cột: `id VARCHAR(36) NOT NULL`, `cohort_id VARCHAR(36) NOT NULL`, `actor_id VARCHAR(36) NOT NULL`, `cohort_version BIGINT NOT NULL`, `file_hash CHAR(64) NOT NULL`, `rows_json JSON NOT NULL`, `expires_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: không khai báo. FK: cohort_id → internship_cohorts(id); actor_id → users(id). INDEX/KEY: ix_placement_preview_expiry(expires_at). CHECK tại CREATE: 0.


### internship_projection_locks

Nguồn CREATE: `src/main/resources/db/migration/base/V21__internship_runtime.sql:1`. Cột: `placement_id VARCHAR(36) NOT NULL`.

PK: placement_id. UNIQUE: không khai báo. FK: không khai báo. INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### internship_rubric_templates

Nguồn CREATE: `src/main/resources/db/migration/week4-t3/V38__t3_rubric_evaluation_history.sql:3`. Cột: `id VARCHAR(36) NOT NULL`, `template_version BIGINT NOT NULL`, `school_org_id VARCHAR(36) NOT NULL`, `term_id VARCHAR(36) NOT NULL`, `template_json LONGTEXT NOT NULL`.

PK: id,template_version. UNIQUE: không khai báo. FK: school_org_id → organizations(id); term_id → terms(id). INDEX/KEY: ix_rubric_scope(school_org_id,term_id,id,template_version). CHECK tại CREATE: 2.


### internship_school_result_policies

Nguồn CREATE: `src/main/resources/db/migration/week4-t3/V39__t3_grade_visibility.sql:11`. Cột: `school_org_id VARCHAR(36) NOT NULL`, `term_id VARCHAR(36) NOT NULL`, `enabled BOOLEAN NOT NULL`, `version BIGINT NOT NULL`.

PK: school_org_id,term_id. UNIQUE: không khai báo. FK: school_org_id → organizations(id); term_id → terms(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 1.


### internship_submission_files

Nguồn CREATE: `src/main/resources/db/migration/main/V29__t3_submission_review_comment.sql:43`. Cột: `submission_id VARCHAR(36) NOT NULL`, `file_id VARCHAR(36) NOT NULL`, `ordinal INT NOT NULL`.

PK: submission_id,file_id. UNIQUE: uq_submission_file_order(submission_id,ordinal). FK: submission_id → internship_submissions(id); file_id → files(id). INDEX/KEY: uq_submission_file_order(submission_id,ordinal). CHECK tại CREATE: 1.


### internship_submission_reviews

Nguồn CREATE: `src/main/resources/db/migration/main/V29__t3_submission_review_comment.sql:25`. Cột: `id VARCHAR(36) NOT NULL`, `submission_id VARCHAR(36) NOT NULL`, `reviewed_version_no INT NOT NULL`, `verdict VARCHAR(32) NOT NULL`, `comment TEXT NOT NULL`, `reviewer_user_id VARCHAR(36) NOT NULL`, `created_at DATETIME(6) NOT NULL`, `assignment_version BIGINT NOT NULL`.

PK: id. UNIQUE: uq_submission_review(submission_id). FK: submission_id,reviewed_version_no → internship_submissions(id,version_no); reviewer_user_id → users(id). INDEX/KEY: uq_submission_review(submission_id). CHECK tại CREATE: 3.


### internship_submissions

Nguồn CREATE: `src/main/resources/db/migration/main/V29__t3_submission_review_comment.sql:3`. Cột: `id VARCHAR(36) NOT NULL`, `assignment_id VARCHAR(36) NOT NULL`, `version_no INT NOT NULL`, `url TEXT NULL`, `note TEXT NULL`, `submitted_at DATETIME(6) NOT NULL`, `late_flag BOOLEAN NOT NULL`.

PK: id. UNIQUE: uq_submission_version(assignment_id,version_no); uq_submission_owner(id,assignment_id); uq_submission_review_version(id,version_no). FK: assignment_id → internship_task_assignments(id). INDEX/KEY: uq_submission_version(assignment_id,version_no); uq_submission_owner(id,assignment_id); uq_submission_review_version(id,version_no); ix_submission_history(assignment_id,version_no DESC,id ASC). CHECK tại CREATE: 2.


### internship_task_assignments

Nguồn CREATE: `src/main/resources/db/migration/base/V21__internship_runtime.sql:138`. Cột: `id VARCHAR(36) NOT NULL`, `task_id VARCHAR(36) NOT NULL`, `case_id VARCHAR(36) NOT NULL`, `student_user_id VARCHAR(36) NOT NULL`, `state VARCHAR(32) NOT NULL`, `version BIGINT NOT NULL`, `current_submission_id VARCHAR(36) NULL`.

PK: id. UNIQUE: UNNAMED(task_id,case_id). FK: task_id → internship_tasks(id); case_id → internship_cases(id); student_user_id → users(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 1.


| Nguồn thay đổi | Loại / tóm tắt khai báo |
| --- | --- |
| src/main/resources/db/migration/main/V29__t3_submission_review_comment.sql:21 | ALTER TABLE internship_task_assignments ADD CONSTRAINT fk_assignment_current_submission FOREIGN KEY(current_submission_id,id) REFERENCES internship_submissions(id,assignment_id) |

### internship_task_comments

Nguồn CREATE: `src/main/resources/db/migration/main/V29__t3_submission_review_comment.sql:55`. Cột: `id VARCHAR(36) NOT NULL`, `assignment_id VARCHAR(36) NOT NULL`, `author_user_id VARCHAR(36) NOT NULL`, `text TEXT NOT NULL`, `created_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: không khai báo. FK: assignment_id → internship_task_assignments(id); author_user_id → users(id). INDEX/KEY: ix_task_comment_history(assignment_id,created_at,id). CHECK tại CREATE: 1.


### internship_tasks

Nguồn CREATE: `src/main/resources/db/migration/base/V21__internship_runtime.sql:125`. Cột: `id VARCHAR(36) NOT NULL`, `group_id VARCHAR(36) NOT NULL`, `title VARCHAR(200) NOT NULL`, `description TEXT NOT NULL`, `due_at DATETIME(6) NOT NULL`, `priority VARCHAR(16) NOT NULL`, `late_allowed BOOLEAN NOT NULL`, `version BIGINT NOT NULL`.

PK: id. UNIQUE: không khai báo. FK: group_id → internship_groups(id). INDEX/KEY: ix_task_due(due_at,id). CHECK tại CREATE: 1.


### internship_weekly_report_files

Nguồn CREATE: `src/main/resources/db/migration/main/V31__t3_weekly_reports.sql:59`. Cột: `report_id VARCHAR(36) NOT NULL`, `revision_no INT NOT NULL`, `ordinal_no SMALLINT NOT NULL`, `file_id VARCHAR(36) NOT NULL`.

PK: report_id,revision_no,ordinal_no. UNIQUE: không khai báo. FK: report_id,revision_no → internship_weekly_report_revisions(report_id,revision_no); file_id → files(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 1.


### internship_weekly_report_reviews

Nguồn CREATE: `src/main/resources/db/migration/main/V31__t3_weekly_reports.sql:45`. Cột: `report_id VARCHAR(36) NOT NULL`, `revision_no INT NOT NULL`, `reviewer_user_id VARCHAR(36) NOT NULL`, `comment TEXT NOT NULL`, `reviewed_at DATETIME(6) NOT NULL`, `reviewed_submicro_nanos SMALLINT NOT NULL`.

PK: report_id,revision_no. UNIQUE: không khai báo. FK: report_id,revision_no → internship_weekly_report_revisions(report_id,revision_no); reviewer_user_id → users(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 2.


### internship_weekly_report_revisions

Nguồn CREATE: `src/main/resources/db/migration/main/V31__t3_weekly_reports.sql:18`. Cột: `report_id VARCHAR(36) NOT NULL`, `revision_no INT NOT NULL`, `report_version BIGINT NOT NULL`, `state VARCHAR(16) NOT NULL`, `completed_work MEDIUMTEXT NOT NULL`, `difficulties TEXT NOT NULL`, `next_plan TEXT NOT NULL`, `reason_code VARCHAR(64) NULL`, `submitted_at DATETIME(6) NULL`, `submitted_submicro_nanos SMALLINT NULL`, `late_flag BOOLEAN NOT NULL`.

PK: report_id,revision_no. UNIQUE: không khai báo. FK: report_id → internship_weekly_reports(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 8.


### internship_weekly_reports

Nguồn CREATE: `src/main/resources/db/migration/main/V31__t3_weekly_reports.sql:3`. Cột: `id VARCHAR(36) NOT NULL`, `case_id VARCHAR(36) NOT NULL`, `week_start DATE NOT NULL`, `due_at DATETIME(6) NOT NULL`, `current_revision_no INT NOT NULL`, `version BIGINT NOT NULL`.

PK: id. UNIQUE: UNNAMED(case_id,week_start). FK: case_id → internship_cases(id). INDEX/KEY: ix_weekly_case_week(case_id,week_start,id). CHECK tại CREATE: 3.


### invitation_claims

Nguồn CREATE: `src/main/resources/db/migration/base/V42__student_import_claims_jobs_and_mail.sql:2`. Cột: `id VARCHAR(36) NOT NULL`, `email_canonical VARCHAR(254) NOT NULL`, `context_kind VARCHAR(16) NOT NULL`, `school_org_id VARCHAR(36) NULL`, `roster_id VARCHAR(36) NULL`, `invitation_ref_id VARCHAR(36) NULL`, `expected_user_id VARCHAR(36) NULL`, `user_id VARCHAR(36) NULL`, `claim_state VARCHAR(20) NOT NULL`, `version BIGINT NOT NULL`, `generation BIGINT NOT NULL`, `current_token_id VARCHAR(36) NULL`, `last_issued_at DATETIME(6) NULL`, `created_at DATETIME(6) NOT NULL`, `updated_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: UNNAMED(email_canonical). FK: school_org_id → organizations(id); roster_id → student_rosters(id); invitation_ref_id → mentor_invitation_refs(id); expected_user_id → users(id); user_id → users(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 5.


| Nguồn thay đổi | Loại / tóm tắt khai báo |
| --- | --- |
| src/main/resources/db/migration/base/V42__student_import_claims_jobs_and_mail.sql:62 | ALTER TABLE invitation_claims ADD CONSTRAINT fk_claim_current_token FOREIGN KEY(current_token_id) REFERENCES one_time_tokens(id) |

### mail_dispatch_budget

Nguồn CREATE: `src/main/resources/db/migration/base/V42__student_import_claims_jobs_and_mail.sql:189`. Cột: `budget_key VARCHAR(64) NOT NULL`, `window_start DATETIME(6) NOT NULL`, `attempts INT NOT NULL`, `version BIGINT NOT NULL`, `lease_owner VARCHAR(100) NULL`, `lease_until DATETIME(6) NULL`.

PK: budget_key. UNIQUE: không khai báo. FK: không khai báo. INDEX/KEY: VARCHAR(64). CHECK tại CREATE: 0.


### match_results

Nguồn CREATE: `src/main/resources/db/migration/base/V23__student_matching_snapshots.sql:29`. Cột: `run_id VARCHAR(36) NOT NULL`, `student_user_id VARCHAR(36) NOT NULL`, `overall_status VARCHAR(32) NOT NULL`, `fit_score DECIMAL(5,2) NULL`, `data_json JSON NOT NULL`.

PK: run_id,student_user_id. UNIQUE: không khai báo. FK: run_id → match_runs(id); student_user_id → users(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 2.


### match_runs

Nguồn CREATE: `src/main/resources/db/migration/base/V23__student_matching_snapshots.sql:17`. Cột: `id VARCHAR(36) NOT NULL`, `demand_id VARCHAR(36) NOT NULL`, `school_org_id VARCHAR(36) NOT NULL`, `enterprise_org_id VARCHAR(36) NOT NULL`, `term_id VARCHAR(36) NOT NULL`, `dataset_id VARCHAR(36) NOT NULL`, `data_json JSON NOT NULL`.

PK: id. UNIQUE: không khai báo. FK: demand_id → demands(id); dataset_id → student_snapshot_sets(id); term_id,school_org_id → terms(id,school_org_id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### matching_active_demo_batches

Nguồn CREATE: `src/main/resources/db/legacy/t4/V28__matching_protected_releases.sql:21`. Cột: `school_org_id VARCHAR(36) NOT NULL`, `term_id VARCHAR(36) NOT NULL`, `demo_batch_id VARCHAR(36) NOT NULL`.

PK: school_org_id, term_id. UNIQUE: không khai báo. FK: demo_batch_id, school_org_id, term_id → matching_demo_batches(demo_batch_id, school_org_id, term_id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### matching_advisory_control

Nguồn CREATE: `src/main/resources/db/migration/base/V44__school_ai_advisory.sql:36`. Cột: `id INT NOT NULL`, `hold_enabled BOOLEAN NOT NULL`, `hold_approval_ref VARCHAR(200) NULL`, `hold_reason VARCHAR(500) NULL`, `hold_until DATETIME(6) NULL`.

PK: id. UNIQUE: không khai báo. FK: không khai báo. INDEX/KEY: không khai báo. CHECK tại CREATE: 2.


### matching_advisory_jobs

Nguồn CREATE: `src/main/resources/db/migration/base/V44__school_ai_advisory.sql:21`. Cột: `id VARCHAR(36) NOT NULL`, `run_id VARCHAR(36) NOT NULL`, `school_org_id VARCHAR(36) NOT NULL`, `data_json LONGTEXT NOT NULL`, `state VARCHAR(16) NOT NULL`, `created_at DATETIME(6) NOT NULL`, `expires_at DATETIME(6) NOT NULL`, `completed_at DATETIME(6) NULL`, `counts_json LONGTEXT NULL`, `failure_code VARCHAR(64) NULL`, `attempt INT NOT NULL`, `lease_token BIGINT NOT NULL`, `lease_until DATETIME(6) NULL`, `next_attempt_at DATETIME(6) NOT NULL`, `sources_purged BOOLEAN NOT NULL`.

PK: id. UNIQUE: không khai báo. FK: run_id → match_runs(id); school_org_id → organizations(id). INDEX/KEY: advisory_admission(school_org_id,run_id,state,created_at); advisory_poll(state,next_attempt_at,lease_until); advisory_expiry(expires_at). CHECK tại CREATE: 3.


### matching_advisory_rows

Nguồn CREATE: `src/main/resources/db/migration/base/V44__school_ai_advisory.sql:32`. Cột: `job_id VARCHAR(36) NOT NULL`, `student_user_id VARCHAR(36) NOT NULL`, `position INT NOT NULL`, `data_json LONGTEXT NOT NULL`, `input_hash CHAR(64) NOT NULL`.

PK: job_id,student_user_id. UNIQUE: UNNAMED(job_id,position). FK: job_id → matching_advisory_jobs(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 1.


### matching_demo_batches

Nguồn CREATE: `src/main/resources/db/legacy/t4/V28__matching_protected_releases.sql:10`. Cột: `demo_batch_id VARCHAR(36) NOT NULL`, `school_org_id VARCHAR(36) NOT NULL`, `term_id VARCHAR(36) NOT NULL`, `dataset_snapshot_id VARCHAR(36) NOT NULL`, `created_at DATETIME(6) NOT NULL`.

PK: demo_batch_id. UNIQUE: uq_matching_demo_batch_scope(demo_batch_id, school_org_id, term_id). FK: dataset_snapshot_id → student_snapshot_sets(id); term_id, school_org_id → terms(id, school_org_id). INDEX/KEY: uq_matching_demo_batch_scope(demo_batch_id, school_org_id, term_id). CHECK tại CREATE: 0.


### matching_privacy_release_settings

Nguồn CREATE: `src/main/resources/db/legacy/t4/V28__matching_protected_releases.sql:3`. Cột: `id TINYINT NOT NULL`, `enabled BIT NOT NULL`.

PK: id. UNIQUE: không khai báo. FK: không khai báo. INDEX/KEY: không khai báo. CHECK tại CREATE: 1.


### matching_privacy_releases

Nguồn CREATE: `src/main/resources/db/legacy/t4/V28__matching_protected_releases.sql:30`. Cột: `enterprise_org_id VARCHAR(36) NOT NULL`, `school_org_id VARCHAR(36) NOT NULL`, `term_id VARCHAR(36) NOT NULL`, `demo_batch_id VARCHAR(36) NOT NULL`, `fingerprint CHAR(64) NOT NULL`, `release_id VARCHAR(36) NOT NULL`, `match_run_id VARCHAR(36) NOT NULL`, `dto_json JSON NOT NULL`, `created_at DATETIME(6) NOT NULL`.

PK: enterprise_org_id, school_org_id, term_id, demo_batch_id. UNIQUE: uq_matching_release_id(release_id). FK: demo_batch_id, school_org_id, term_id → matching_demo_batches(demo_batch_id, school_org_id, term_id); enterprise_org_id → organizations(id); match_run_id → match_runs(id). INDEX/KEY: uq_matching_release_id(release_id). CHECK tại CREATE: 0.


### matching_run_origins

Nguồn CREATE: `src/main/resources/db/migration/base/V44__school_ai_advisory.sql:7`. Cột: `run_id VARCHAR(36) NOT NULL`, `audience VARCHAR(16) NOT NULL`.

PK: run_id. UNIQUE: không khai báo. FK: run_id → match_runs(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 1.


### memberships

Nguồn CREATE: `src/main/resources/db/migration/base/V1__foundation.sql:22`. Cột: `id VARCHAR(36) NOT NULL`, `user_id VARCHAR(36) NOT NULL`, `organization_id VARCHAR(36) NULL`, `role VARCHAR(32) NOT NULL`, `active BIT(1) NOT NULL`, `created_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: không khai báo. FK: user_id → users(id); organization_id → organizations(id). INDEX/KEY: ix_memberships_user(user_id); ix_memberships_org_role(organization_id,role). CHECK tại CREATE: 0.


| Nguồn thay đổi | Loại / tóm tắt khai báo |
| --- | --- |
| src/main/resources/db/migration/base/V3__permissions_and_membership_integrity.sql:19 | ALTER TABLE memberships ADD COLUMN scope_key VARCHAR(36) GENERATED ALWAYS AS (COALESCE(organization_id, 'GLOBAL')) STORED, ADD CONSTRAINT uk_memberships_user_role_scope UNIQUE (user_id, role, scope_key) |
| src/main/resources/db/migration/base/V6__membership_status_audit.sql:1 | ALTER TABLE memberships ADD COLUMN updated_at DATETIME(6) NULL |
| src/main/resources/db/migration/base/V6__membership_status_audit.sql:2 | CREATE INDEX |
| src/main/resources/db/migration/base/V7__administration_lock_and_query_indexes.sql:10 | CREATE INDEX |

### mentor_invitation_refs

Nguồn CREATE: `src/main/resources/db/migration/base/V26__mentor_onboarding_references.sql:2`. Cột: `id VARCHAR(36) NOT NULL`, `email VARCHAR(254) NOT NULL`, `user_id VARCHAR(36) NULL`, `token_id VARCHAR(36) NULL`, `hr_user_id VARCHAR(36) NOT NULL`, `state VARCHAR(32) NOT NULL`, `version BIGINT NOT NULL`, `scope_json JSON NOT NULL`, `assignment_ids JSON NOT NULL`, `expires_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: INLINE(token_id). FK: user_id → users(id); token_id → one_time_tokens(id); hr_user_id → users(id). INDEX/KEY: ix_mentor_invitee(user_id,state). CHECK tại CREATE: 1.


### mentor_manual_reissues

Nguồn CREATE: `src/main/resources/db/migration/base/V35__mentor_onboarding_claims.sql:7`. Cột: `id VARCHAR(36) NOT NULL`, `email VARCHAR(254) NOT NULL`, `issued_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: không khai báo. FK: email → mentor_onboarding_claims(email). INDEX/KEY: ix_mentor_reissue_email_time(email,issued_at). CHECK tại CREATE: 0.


### mentor_onboarding_claims

Nguồn CREATE: `src/main/resources/db/migration/base/V35__mentor_onboarding_claims.sql:1`. Cột: `email VARCHAR(254) NOT NULL`, `invitation_id VARCHAR(36) NULL`, `last_issued_at DATETIME(6) NULL`.

PK: email. UNIQUE: không khai báo. FK: invitation_id → mentor_invitation_refs(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### network_connection_history

Nguồn CREATE: `src/main/resources/db/migration/base/V49__partner_connections_and_review_cases.sql:45`. Cột: `id VARCHAR(36) NOT NULL`, `request_id VARCHAR(36) NOT NULL`, `sequence BIGINT NOT NULL`, `submission_no INT NOT NULL`, `event_type VARCHAR(32) NOT NULL`, `resulting_state VARCHAR(24) NOT NULL`, `actor_id VARCHAR(36) NULL`, `actor_org_id VARCHAR(36) NULL`, `reason VARCHAR(1000) NULL`, `occurred_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: UNNAMED(request_id,sequence). FK: request_id,submission_no → network_connection_submissions(request_id,sequence); actor_id → users(id); actor_org_id → organizations(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### network_connection_pairs

Nguồn CREATE: `src/main/resources/db/migration/base/V49__partner_connections_and_review_cases.sql:7`. Cột: `school_id VARCHAR(36) NOT NULL`, `enterprise_id VARCHAR(36) NOT NULL`, `declined_at DATETIME(6) NULL`, `declined_until DATETIME(6) NULL`, `latest_request_id VARCHAR(36) NULL`, `version BIGINT NOT NULL`.

PK: school_id,enterprise_id. UNIQUE: không khai báo. FK: school_id → organizations(id); enterprise_id → organizations(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 1.


| Nguồn thay đổi | Loại / tóm tắt khai báo |
| --- | --- |
| src/main/resources/db/migration/base/V49__partner_connections_and_review_cases.sql:96 | ALTER TABLE network_connection_pairs ADD CONSTRAINT fk_net_pair_latest FOREIGN KEY(latest_request_id) REFERENCES network_connections(id) |

### network_connection_reminders

Nguồn CREATE: `src/main/resources/db/migration/base/V49__partner_connections_and_review_cases.sql:115`. Cột: `request_id VARCHAR(36) NOT NULL`, `day_offset INT NOT NULL`, `checked_at DATETIME(6) NOT NULL`.

PK: request_id,day_offset. UNIQUE: không khai báo. FK: request_id → network_connections(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 1.


### network_connection_send_events

Nguồn CREATE: `src/main/resources/db/migration/base/V49__partner_connections_and_review_cases.sql:53`. Cột: `request_id VARCHAR(36) NOT NULL`, `sender_id VARCHAR(36) NOT NULL`, `committed_at DATETIME(6) NOT NULL`.

PK: request_id. UNIQUE: không khai báo. FK: request_id → network_connections(id); sender_id → organizations(id). INDEX/KEY: ix_net_quota_sender(sender_id,committed_at,request_id). CHECK tại CREATE: 0.


### network_connection_submissions

Nguồn CREATE: `src/main/resources/db/migration/base/V49__partner_connections_and_review_cases.sql:38`. Cột: `request_id VARCHAR(36) NOT NULL`, `sequence INT NOT NULL`, `data_json JSON NOT NULL`, `snapshot_sha256 CHAR(64) NOT NULL`, `actor_id VARCHAR(36) NOT NULL`, `created_at DATETIME(6) NOT NULL`.

PK: request_id,sequence. UNIQUE: không khai báo. FK: request_id → network_connections(id); actor_id → users(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 1.


### network_connections

Nguồn CREATE: `src/main/resources/db/migration/base/V49__partner_connections_and_review_cases.sql:15`. Cột: `id VARCHAR(36) NOT NULL`, `school_id VARCHAR(36) NOT NULL`, `enterprise_id VARCHAR(36) NOT NULL`, `sender_id VARCHAR(36) NOT NULL`, `receiver_id VARCHAR(36) NOT NULL`, `state VARCHAR(24) NOT NULL`, `version BIGINT NOT NULL`, `data_json JSON NOT NULL`, `last_reason VARCHAR(1000) NULL`, `submission_no INT NOT NULL`, `policy_version VARCHAR(64) NOT NULL`, `created_by VARCHAR(36) NOT NULL`, `created_at DATETIME(6) NOT NULL`, `expires_at DATETIME(6) NOT NULL`, `updated_at DATETIME(6) NOT NULL`, `previous_request_id VARCHAR(36) NULL`, `open_school VARCHAR(36) NULL GENERATED`, `open_enterprise VARCHAR(36) NULL GENERATED`.

PK: id. UNIQUE: UNNAMED(open_school,open_enterprise). FK: school_id,enterprise_id → network_connection_pairs(school_id,enterprise_id); sender_id → organizations(id); receiver_id → organizations(id); created_by → users(id); previous_request_id → network_connections(id); policy_version → network_policies(policy_version). INDEX/KEY: ix_net_conn_in(receiver_id,state,created_at,id); ix_net_conn_out(sender_id,state,created_at,id); ix_net_conn_expiry(state,expires_at,id). CHECK tại CREATE: 5.


### network_decision_events

Nguồn CREATE: `src/main/resources/db/migration/base/V47__organization_operations.sql:45`. Cột: `id VARCHAR(36) NOT NULL`, `decision_id VARCHAR(36) NULL`, `restriction_id VARCHAR(36) NULL`, `event_type VARCHAR(64) NOT NULL`, `actor_id VARCHAR(36) NULL`, `metadata_json JSON NOT NULL`, `occurred_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: không khai báo. FK: decision_id → network_sensitive_decisions(id); restriction_id → network_emergency_restrictions(id); actor_id → users(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 1.


### network_emergency_restrictions

Nguồn CREATE: `src/main/resources/db/migration/base/V47__organization_operations.sql:5`. Cột: `id VARCHAR(36) NOT NULL`, `account_id VARCHAR(36) NULL`, `mandate_id VARCHAR(36) NULL`, `organization_id VARCHAR(36) NULL`, `version BIGINT NOT NULL`, `restriction_state VARCHAR(16) NOT NULL`, `review_state VARCHAR(16) NOT NULL`, `reason VARCHAR(1000) NOT NULL`, `evidence_json JSON NOT NULL`, `target_version BIGINT NOT NULL`, `applied_by VARCHAR(36) NOT NULL`, `reviewed_by VARCHAR(36) NULL`, `applied_at DATETIME(6) NOT NULL`, `review_due_at DATETIME(6) NOT NULL`, `reviewed_at DATETIME(6) NULL`, `lifted_at DATETIME(6) NULL`, `lift_decision_id VARCHAR(36) NULL`, `review_case_id VARCHAR(36) NULL`.

PK: id. UNIQUE: không khai báo. FK: account_id → users(id); mandate_id → organization_mandates(id); organization_id → organizations(id); applied_by → users(id); reviewed_by → users(id). INDEX/KEY: ix_net_emergency_due(review_state,review_due_at,id); ix_net_emergency_org(organization_id,restriction_state); ix_net_emergency_mandate(mandate_id,restriction_state); ix_net_emergency_account(account_id,restriction_state). CHECK tại CREATE: 5.


| Nguồn thay đổi | Loại / tóm tắt khai báo |
| --- | --- |
| src/main/resources/db/migration/base/V47__organization_operations.sql:51 | ALTER TABLE network_emergency_restrictions ADD CONSTRAINT fk_net_lift_decision FOREIGN KEY(lift_decision_id) REFERENCES network_sensitive_decisions(id) |
| src/main/resources/db/migration/base/V47__organization_operations.sql:52 | ALTER TABLE network_emergency_restrictions ADD COLUMN conclusion VARCHAR(32) NULL, ADD COLUMN overdue_at DATETIME(6) NULL |

### network_notification_recipients

Nguồn CREATE: `src/main/resources/db/migration/base/V49__partner_connections_and_review_cases.sql:107`. Cột: `notification_id VARCHAR(36) NOT NULL`, `outbox_id VARCHAR(36) NOT NULL`.

PK: notification_id. UNIQUE: UNNAMED(outbox_id). FK: notification_id → network_notifications(id); outbox_id → org_notification_outbox(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### network_notifications

Nguồn CREATE: `src/main/resources/db/migration/base/V49__partner_connections_and_review_cases.sql:98`. Cột: `id VARCHAR(36) NOT NULL`, `event_id VARCHAR(36) NOT NULL`, `dedupe_key VARCHAR(200) NOT NULL`, `recipient_user_id VARCHAR(36) NOT NULL`, `scope_org_id VARCHAR(36) NULL`, `target_type VARCHAR(32) NOT NULL`, `target_id VARCHAR(36) NOT NULL`, `event_type VARCHAR(80) NOT NULL`, `message VARCHAR(500) NOT NULL`, `created_at DATETIME(6) NOT NULL`, `read_at DATETIME(6) NULL`.

PK: id. UNIQUE: UNNAMED(dedupe_key,recipient_user_id). FK: recipient_user_id → users(id); scope_org_id → organizations(id). INDEX/KEY: VARCHAR(200); ix_network_notice_user(recipient_user_id,created_at,id). CHECK tại CREATE: 1.


### network_policies

Nguồn CREATE: `src/main/resources/db/migration/base/V49__partner_connections_and_review_cases.sql:2`. Cột: `policy_version VARCHAR(64) NOT NULL`, `rules_json JSON NOT NULL`, `sha256 CHAR(64) NOT NULL`, `created_at DATETIME(6) NOT NULL`.

PK: policy_version. UNIQUE: không khai báo. FK: không khai báo. INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### network_review_case_entries

Nguồn CREATE: `src/main/resources/db/migration/base/V49__partner_connections_and_review_cases.sql:74`. Cột: `case_id VARCHAR(36) NOT NULL`, `sequence INT NOT NULL`, `author_id VARCHAR(36) NOT NULL`, `visibility VARCHAR(24) NOT NULL`, `message VARCHAR(3000) NOT NULL`, `created_at DATETIME(6) NOT NULL`.

PK: case_id,sequence. UNIQUE: không khai báo. FK: case_id → network_review_cases(id); author_id → users(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 2.


### network_review_case_files

Nguồn CREATE: `src/main/resources/db/migration/base/V49__partner_connections_and_review_cases.sql:82`. Cột: `case_id VARCHAR(36) NOT NULL`, `sequence INT NOT NULL`, `file_id VARCHAR(36) NOT NULL`.

PK: case_id,sequence,file_id. UNIQUE: không khai báo. FK: case_id,sequence → network_review_case_entries(case_id,sequence); file_id → files(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### network_review_case_grants

Nguồn CREATE: `src/main/resources/db/migration/base/V49__partner_connections_and_review_cases.sql:88`. Cột: `case_id VARCHAR(36) NOT NULL`, `user_id VARCHAR(36) NOT NULL`, `party_kind VARCHAR(16) NOT NULL`, `granted_by VARCHAR(36) NOT NULL`, `valid_until DATETIME(6) NOT NULL`, `revoked_at DATETIME(6) NULL`.

PK: case_id,user_id. UNIQUE: không khai báo. FK: case_id → network_review_cases(id); user_id → users(id); granted_by → users(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 1.


| Nguồn thay đổi | Loại / tóm tắt khai báo |
| --- | --- |
| src/main/resources/db/migration/base/V49__partner_connections_and_review_cases.sql:97 | ALTER TABLE network_review_case_grants ADD mandate_id VARCHAR(36) NULL, ADD FOREIGN KEY(mandate_id) REFERENCES organization_mandates(id) |

### network_review_cases

Nguồn CREATE: `src/main/resources/db/migration/base/V49__partner_connections_and_review_cases.sql:59`. Cột: `id VARCHAR(36) NOT NULL`, `requester_id VARCHAR(36) NOT NULL`, `assigned_reviewer_id VARCHAR(36) NULL`, `application_id VARCHAR(36) NULL`, `connection_id VARCHAR(36) NULL`, `organization_id VARCHAR(36) NULL`, `state VARCHAR(24) NOT NULL`, `version BIGINT NOT NULL`, `requested_party VARCHAR(16) NULL`, `draft_json JSON NOT NULL`, `current_sequence INT NOT NULL`, `public_reason VARCHAR(1000) NULL`, `internal_note VARCHAR(2000) NOT NULL`, `created_at DATETIME(6) NOT NULL`, `updated_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: không khai báo. FK: requester_id → users(id); assigned_reviewer_id → users(id); application_id → organization_applications(id); connection_id → network_connections(id); organization_id → organizations(id). INDEX/KEY: ix_net_case_queue(state,created_at,id). CHECK tại CREATE: 3.


### network_sensitive_decisions

Nguồn CREATE: `src/main/resources/db/migration/base/V47__organization_operations.sql:24`. Cột: `id VARCHAR(36) NOT NULL`, `action VARCHAR(40) NOT NULL`, `application_id VARCHAR(36) NULL`, `organization_id VARCHAR(36) NULL`, `mandate_id VARCHAR(36) NULL`, `restriction_id VARCHAR(36) NULL`, `state VARCHAR(16) NOT NULL`, `version BIGINT NOT NULL`, `plan_json JSON NOT NULL`, `snapshot_json JSON NOT NULL`, `snapshot_sha256 CHAR(64) NOT NULL`, `maker_user_id VARCHAR(36) NOT NULL`, `checker_user_id VARCHAR(36) NULL`, `reason VARCHAR(1000) NOT NULL`, `evidence_json JSON NOT NULL`, `effect_ref VARCHAR(36) NULL`, `created_at DATETIME(6) NOT NULL`, `expires_at DATETIME(6) NOT NULL`, `applied_at DATETIME(6) NULL`.

PK: id. UNIQUE: không khai báo. FK: application_id → organization_applications(id); organization_id → organizations(id); mandate_id → organization_mandates(id); restriction_id → network_emergency_restrictions(id); maker_user_id → users(id); checker_user_id → users(id). INDEX/KEY: ix_net_sensitive_queue(state,created_at,id). CHECK tại CREATE: 6.


| Nguồn thay đổi | Loại / tóm tắt khai báo |
| --- | --- |
| src/main/resources/db/migration/base/V62__append_mandate_permissions.sql:1 | ALTER TABLE network_sensitive_decisions DROP CHECK network_sensitive_decisions_chk_2, ADD CONSTRAINT ck_network_sensitive_decision_target CHECK ( (action = 'APPLICATION_DECISION' AND application_id IS NOT NULL) OR (action = 'SUSPEND_ORGANIZATION' AND organization_id IS NOT NULL) OR (action IN ('REVOKE_PRIMARY_MANDATE', 'ADD_MANDATE_PERMISSIONS') AND mandate_id IS NOT NULL) OR (action = 'LIFT_EMERGENCY_RESTRICTION' AND restriction_id IS NOT NULL) ) |
| src/main/resources/db/migration/base/V64__amend_mandate_permissions.sql:2 | ALTER TABLE network_sensitive_decisions DROP CHECK ck_network_sensitive_decision_target, ADD CONSTRAINT ck_network_sensitive_decision_target CHECK ( (action = 'APPLICATION_DECISION' AND application_id IS NOT NULL) OR (action = 'SUSPEND_ORGANIZATION' AND organization_id IS NOT NULL) OR (action IN ('REVOKE_PRIMARY_MANDATE', 'ADD_MANDATE_PERMISSIONS', 'AMEND_MANDATE_PERMISSIONS') AND mandate_id IS NOT NULL) OR (action = 'LIFT_EMERGENCY_RESTRICTION' AND restriction_id IS NOT NULL) ) |

### notification_center_items

Nguồn CREATE: `src/main/resources/db/migration/base/V63__notification_center.sql:10`. Cột: `sequence BIGINT NOT NULL`, `id VARCHAR(36) NOT NULL`, `recipient_id VARCHAR(36) NOT NULL`, `event_key VARCHAR(240) NOT NULL`, `source_type VARCHAR(32) NOT NULL`, `source_id VARCHAR(36) NOT NULL`, `category VARCHAR(32) NOT NULL`, `resource_type VARCHAR(48) NOT NULL`, `resource_id VARCHAR(36) NOT NULL`, `owner_type VARCHAR(32) NULL`, `owner_id VARCHAR(36) NULL`, `school_org_id VARCHAR(36) NULL`, `enterprise_org_id VARCHAR(36) NULL`, `term_id VARCHAR(36) NULL`, `title VARCHAR(240) NOT NULL`, `message VARCHAR(600) NOT NULL`, `created_at DATETIME(6) NOT NULL`, `read_at DATETIME(6) NULL`, `version BIGINT NOT NULL`.

PK: id. UNIQUE: UNNAMED(recipient_id,event_key); INLINE(sequence). FK: recipient_id → users(id). INDEX/KEY: VARCHAR(240); ix_notification_center_self(recipient_id,sequence); ix_notification_center_unread(recipient_id,read_at,sequence). CHECK tại CREATE: 0.


### notification_center_mail

Nguồn CREATE: `src/main/resources/db/migration/base/V63__notification_center.sql:41`. Cột: `id VARCHAR(36) NOT NULL`, `notification_id VARCHAR(36) NOT NULL`, `recipient_id VARCHAR(36) NOT NULL`, `bucket_key VARCHAR(240) NOT NULL`, `state VARCHAR(16) NOT NULL`, `attempts INT NOT NULL`, `next_at DATETIME(6) NOT NULL`, `lease_token VARCHAR(36) NULL`, `lease_until DATETIME(6) NULL`, `fence BIGINT NOT NULL`, `last_error VARCHAR(48) NULL`, `sent_at DATETIME(6) NULL`, `created_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: INLINE(bucket_key). FK: notification_id → notification_center_items(id); recipient_id → users(id). INDEX/KEY: VARCHAR(240); ix_notification_center_mail_dispatch(state,next_at). CHECK tại CREATE: 1.


### notification_center_settings

Nguồn CREATE: `src/main/resources/db/migration/base/V63__notification_center.sql:2`. Cột: `id TINYINT NOT NULL`, `started_at DATETIME(6) NOT NULL`, `reminder_cursor VARCHAR(36) NULL`, `report_cursor VARCHAR(36) NULL`.

PK: id. UNIQUE: không khai báo. FK: không khai báo. INDEX/KEY: không khai báo. CHECK tại CREATE: 1.


### notification_center_sources

Nguồn CREATE: `src/main/resources/db/migration/base/V63__notification_center.sql:35`. Cột: `source_type VARCHAR(32) NOT NULL`, `source_id VARCHAR(36) NOT NULL`, `processed_at DATETIME(6) NOT NULL`.

PK: source_type,source_id. UNIQUE: không khai báo. FK: không khai báo. INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### notification_reminder_policies

Nguồn CREATE: `src/main/resources/db/migration/base/V63__notification_center.sql:60`. Cột: `scope_key VARCHAR(100) NOT NULL`, `before_minutes_json JSON NOT NULL`, `overdue_minutes INT NOT NULL`, `version BIGINT NOT NULL`, `updated_by VARCHAR(36) NULL`, `updated_at DATETIME(6) NULL`.

PK: scope_key. UNIQUE: không khai báo. FK: không khai báo. INDEX/KEY: VARCHAR(100). CHECK tại CREATE: 1.


### one_time_tokens

Nguồn CREATE: `src/main/resources/db/migration/base/V1__foundation.sql:35`. Cột: `id VARCHAR(36) NOT NULL`, `token_hash CHAR(64) NOT NULL`, `purpose VARCHAR(32) NOT NULL`, `user_id VARCHAR(36) NULL`, `email VARCHAR(254) NOT NULL`, `invite_role VARCHAR(32) NULL`, `organization_id VARCHAR(36) NULL`, `expires_at DATETIME(6) NOT NULL`, `consumed_at DATETIME(6) NULL`, `created_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: INLINE(token_hash). FK: user_id → users(id); organization_id → organizations(id). INDEX/KEY: ix_token_user_purpose(user_id, purpose). CHECK tại CREATE: 0.


| Nguồn thay đổi | Loại / tóm tắt khai báo |
| --- | --- |
| src/main/resources/db/migration/base/V42__student_import_claims_jobs_and_mail.sql:31 | ALTER TABLE one_time_tokens ADD COLUMN claim_id VARCHAR(36) NULL, ADD COLUMN generation BIGINT NULL, ADD COLUMN issued_at DATETIME(6) NULL, ADD COLUMN revoked_at DATETIME(6) NULL, ADD COLUMN revocation_reason VARCHAR(64) NULL, ADD CONSTRAINT fk_token_invitation_claim FOREIGN KEY(claim_id) REFERENCES invitation_claims(id) |
| src/main/resources/db/migration/base/V42__student_import_claims_jobs_and_mail.sql:39 | ALTER TABLE one_time_tokens MODIFY issued_at DATETIME(6) NOT NULL |
| src/main/resources/db/migration/base/V42__student_import_claims_jobs_and_mail.sql:57 | ALTER TABLE one_time_tokens ADD COLUMN current_invitation_claim_id VARCHAR(36) GENERATED ALWAYS AS (CASE WHEN purpose='INVITATION' AND consumed_at IS NULL AND revoked_at IS NULL THEN claim_id ELSE NULL END) STORED, ADD CONSTRAINT uk_current_invitation_claim UNIQUE(current_invitation_claim_id), ADD CONSTRAINT ck_token_claim_generation CHECK((claim_id IS NULL AND generation IS NULL) OR (claim_id IS NOT NULL AND generation>=1)) |
| src/main/resources/db/migration/base/V7__administration_lock_and_query_indexes.sql:9 | CREATE INDEX |

### operation_records

Nguồn CREATE: `src/main/resources/db/migration/base/V8__common_operation_records.sql:2`. Cột: `id VARCHAR(36) NOT NULL`, `actor_id VARCHAR(36) NULL`, `actor_scope_key VARCHAR(200) NOT NULL`, `operation_code VARCHAR(100) NOT NULL`, `idempotency_key VARCHAR(36) NOT NULL`, `payload_hash CHAR(64) NOT NULL`, `state VARCHAR(16) NOT NULL`, `effect_ref VARCHAR(36) NULL`, `response_status INT NULL`, `response_json JSON NULL`, `response_expires_at DATETIME(6) NULL`, `created_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: UNNAMED(actor_scope_key, operation_code, idempotency_key). FK: actor_id → users(id). INDEX/KEY: VARCHAR(200); VARCHAR(36); ix_operation_response_expiry(response_expires_at). CHECK tại CREATE: 2.


| Nguồn thay đổi | Loại / tóm tắt khai báo |
| --- | --- |
| src/main/resources/db/migration/base/V37__exact_numeric_document_storage.sql:6 | ALTER TABLE operation_records MODIFY response_json LONGTEXT NULL, ADD CONSTRAINT ck_exact_operation_response CHECK(response_json IS NULL OR JSON_VALID(response_json)) |

### organization_emergency_grants

Nguồn CREATE: `src/main/resources/db/migration/base/V47__organization_operations.sql:53`. Cột: `user_id VARCHAR(36) NOT NULL`, `permission_code VARCHAR(100) NOT NULL`, `valid_until DATETIME(6) NOT NULL`, `decision_ref VARCHAR(120) NOT NULL`.

PK: user_id,permission_code. UNIQUE: không khai báo. FK: user_id → users(id); permission_code → permissions(code). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### organization_mandates

Không có CREATE trong tập đã lập chỉ mục; có ALTER/index hoặc tham chiếu lịch sử.


| Nguồn thay đổi | Loại / tóm tắt khai báo |
| --- | --- |
| src/main/resources/db/migration/base/V65__explicit_primary_execution.sql:2 | ALTER TABLE organization_mandates ADD direct_permissions_json JSON NOT NULL DEFAULT (JSON_ARRAY()), ADD direct_profile_fields_json JSON NOT NULL DEFAULT (JSON_ARRAY()), ADD direct_scope VARCHAR(24) NOT NULL DEFAULT 'NONE', ADD direct_configured BOOLEAN NOT NULL DEFAULT FALSE, ADD CONSTRAINT ck_mandate_direct_scope CHECK(direct_scope IN ('NONE','ACTIVE_TERMS','ORGANIZATION')) |

### organizations

Nguồn CREATE: `src/main/resources/db/migration/base/V1__foundation.sql:14`. Cột: `id VARCHAR(36) NOT NULL`, `name VARCHAR(200) NOT NULL`, `type VARCHAR(32) NOT NULL`, `status VARCHAR(32) NOT NULL`, `created_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: không khai báo. FK: không khai báo. INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### partner_activity_artifacts

Nguồn CREATE: `src/main/resources/db/migration/base/V48__partner_directory.sql:114`. Cột: `id VARCHAR(36) NOT NULL`, `organization_id VARCHAR(36) NOT NULL`, `metric_key VARCHAR(80) NOT NULL`, `definition_version VARCHAR(64) NOT NULL`, `source_owner VARCHAR(32) NOT NULL`, `source_watermark VARCHAR(200) NOT NULL`, `source_sha256 CHAR(64) NOT NULL`, `coverage VARCHAR(64) NOT NULL`, `as_of DATETIME(6) NOT NULL`, `created_at DATETIME(6) NOT NULL`, `artifact_json JSON NOT NULL`, `artifact_sha256 CHAR(64) NOT NULL`.

PK: id. UNIQUE: UNNAMED(organization_id,metric_key,definition_version,artifact_sha256). FK: organization_id → organizations(id). INDEX/KEY: VARCHAR(80); ix_partner_artifact_source(organization_id,metric_key,as_of). CHECK tại CREATE: 0.


### partner_audience_release_entries

Nguồn CREATE: `src/main/resources/db/migration/base/V48__partner_directory.sql:97`. Cột: `profile_id VARCHAR(36) NOT NULL`, `release_version BIGINT NOT NULL`, `audience VARCHAR(40) NOT NULL`, `groups_json JSON NOT NULL`, `grant_source_release_version BIGINT NOT NULL`, `metric_keys_json JSON NOT NULL`, `artifact_refs_json JSON NOT NULL`, `projection_sha256 CHAR(64) NOT NULL`.

PK: profile_id,release_version,audience. UNIQUE: không khai báo. FK: profile_id,release_version → partner_audience_release_sets(profile_id,release_version); profile_id,grant_source_release_version → partner_audience_release_sets(profile_id,release_version). INDEX/KEY: không khai báo. CHECK tại CREATE: 5.


### partner_audience_release_sets

Nguồn CREATE: `src/main/resources/db/migration/base/V48__partner_directory.sql:81`. Cột: `profile_id VARCHAR(36) NOT NULL`, `release_version BIGINT NOT NULL`, `publication_version BIGINT NULL`, `actor_id VARCHAR(36) NULL`, `authority_sha256 CHAR(64) NULL`, `preview_sha256 CHAR(64) NULL`, `policy_version VARCHAR(64) NOT NULL`, `projection_version VARCHAR(64) NOT NULL`, `provenance VARCHAR(32) NOT NULL`, `occurred_at DATETIME(6) NOT NULL`, `original_granted_at DATETIME(6) NULL`.

PK: profile_id,release_version. UNIQUE: UNNAMED(profile_id,release_version,publication_version). FK: profile_id,publication_version → partner_publications(profile_id,version); profile_id → partner_profiles(id); actor_id → users(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 4.


### partner_campaign_operator_grants

Nguồn CREATE: `src/main/resources/db/migration/base/V48__partner_directory.sql:157`. Cột: `user_id VARCHAR(36) NOT NULL`, `permission_code VARCHAR(100) NOT NULL`, `purpose VARCHAR(64) NOT NULL`, `state VARCHAR(16) NOT NULL`, `version BIGINT NOT NULL`, `granted_by VARCHAR(36) NOT NULL`, `decision_ref VARCHAR(120) NOT NULL`, `valid_from DATETIME(6) NOT NULL`, `valid_until DATETIME(6) NOT NULL`.

PK: user_id,permission_code. UNIQUE: không khai báo. FK: user_id → users(id); granted_by → users(id); permission_code → permissions(code). INDEX/KEY: không khai báo. CHECK tại CREATE: 5.


### partner_campaign_optouts

Nguồn CREATE: `src/main/resources/db/migration/base/V48__partner_directory.sql:148`. Cột: `campaign_id VARCHAR(36) NOT NULL`, `organization_id VARCHAR(36) NOT NULL`, `audience VARCHAR(40) NOT NULL`, `actor_id VARCHAR(36) NOT NULL`, `opted_out_at DATETIME(6) NOT NULL`.

PK: campaign_id,organization_id,audience. UNIQUE: không khai báo. FK: campaign_id → partner_publication_campaigns(id); organization_id → organizations(id); actor_id → users(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 1.


### partner_community_reviews

Nguồn CREATE: `src/main/resources/db/migration/base/V59__partner_community_reviews.sql:1`. Cột: `id VARCHAR(36) NOT NULL`, `user_id VARCHAR(36) NOT NULL`, `audience VARCHAR(20) NOT NULL`, `rating TINYINT NOT NULL`, `message VARCHAR(240) NOT NULL`, `review_status VARCHAR(16) NOT NULL`, `version BIGINT NOT NULL`, `submitted_at DATETIME(6) NOT NULL`, `published_at DATETIME(6) NULL`.

PK: id. UNIQUE: INLINE(user_id). FK: user_id → users(id). INDEX/KEY: ix_community_review_public(review_status, published_at, id); ix_community_review_queue(review_status, submitted_at, id). CHECK tại CREATE: 2.


| Nguồn thay đổi | Loại / tóm tắt khai báo |
| --- | --- |
| src/main/resources/db/migration/base/V61__community_review_public_names.sql:1 | ALTER TABLE partner_community_reviews ADD COLUMN organization_id VARCHAR(36) NULL, ADD COLUMN public_name VARCHAR(200) NULL, ADD CONSTRAINT fk_community_review_organization FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE SET NULL |

### partner_invitation_recipients

Nguồn CREATE: `src/main/resources/db/migration/base/V48__partner_directory.sql:170`. Cột: `invitation_id VARCHAR(36) NOT NULL`, `user_id VARCHAR(36) NOT NULL`, `channel VARCHAR(16) NOT NULL`, `notification_id VARCHAR(36) NOT NULL`.

PK: invitation_id,user_id,channel. UNIQUE: UNNAMED(notification_id). FK: invitation_id → partner_publication_invitations(id); user_id → users(id); notification_id → org_notification_outbox(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 1.


### partner_profile_previews

Nguồn CREATE: `src/main/resources/db/migration/base/V48__partner_directory.sql:63`. Cột: `id VARCHAR(36) NOT NULL`, `profile_id VARCHAR(36) NOT NULL`, `actor_id VARCHAR(36) NOT NULL`, `source_kind VARCHAR(24) NOT NULL`, `draft_version BIGINT NOT NULL`, `publication_version BIGINT NULL`, `release_version BIGINT NOT NULL`, `organization_version BIGINT NOT NULL`, `authority_sha256 CHAR(64) NOT NULL`, `preview_sha256 CHAR(64) NOT NULL`, `policy_version VARCHAR(64) NOT NULL`, `projection_version VARCHAR(64) NOT NULL`, `canonical_json JSON NOT NULL`, `created_at DATETIME(6) NOT NULL`, `valid_until DATETIME(6) NOT NULL`.

PK: id. UNIQUE: không khai báo. FK: profile_id → partner_profiles(id); actor_id → users(id). INDEX/KEY: ix_partner_preview_expiry(valid_until,id). CHECK tại CREATE: 7.


### partner_profiles

Nguồn CREATE: `src/main/resources/db/migration/base/V48__partner_directory.sql:25`. Cột: `id VARCHAR(36) NOT NULL`, `organization_id VARCHAR(36) NOT NULL`, `draft_version BIGINT NOT NULL`, `draft_json JSON NULL`, `published_version BIGINT NULL`, `publication_sequence BIGINT NOT NULL`, `created_at DATETIME(6) NOT NULL`, `updated_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: UNNAMED(organization_id). FK: organization_id → organizations(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 2.


| Nguồn thay đổi | Loại / tóm tắt khai báo |
| --- | --- |
| src/main/resources/db/migration/base/V48__partner_directory.sql:43 | ALTER TABLE partner_profiles ADD CONSTRAINT fk_partner_current_publication FOREIGN KEY(id,published_version) REFERENCES partner_publications(profile_id,version) |
| src/main/resources/db/migration/base/V48__partner_directory.sql:56 | ALTER TABLE partner_profiles ADD COLUMN release_version BIGINT NOT NULL DEFAULT 1 |
| src/main/resources/db/migration/base/V48__partner_directory.sql:57 | ALTER TABLE partner_profiles ADD COLUMN current_release_version BIGINT NULL |
| src/main/resources/db/migration/base/V48__partner_directory.sql:58 | ALTER TABLE partner_profiles ADD CONSTRAINT ck_partner_release_version CHECK(release_version BETWEEN 1 AND 9007199254740991) |
| src/main/resources/db/migration/base/V48__partner_directory.sql:60 | ALTER TABLE partner_profiles ADD CONSTRAINT ck_partner_release_pointer CHECK(current_release_version IS NULL OR current_release_version=release_version) |
| src/main/resources/db/migration/base/V48__partner_directory.sql:111 | ALTER TABLE partner_profiles ADD CONSTRAINT fk_partner_current_release FOREIGN KEY(id,current_release_version) REFERENCES partner_audience_release_sets(profile_id,release_version) |

### partner_publication_campaigns

Nguồn CREATE: `src/main/resources/db/migration/base/V48__partner_directory.sql:126`. Cột: `id VARCHAR(36) NOT NULL`, `version BIGINT NOT NULL`, `state VARCHAR(16) NOT NULL`, `purpose VARCHAR(64) NOT NULL`, `label VARCHAR(100) NOT NULL`, `created_by VARCHAR(36) NOT NULL`, `created_at DATETIME(6) NOT NULL`, `expires_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: không khai báo. FK: created_by → users(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 4.


### partner_publication_event_outbox

Nguồn CREATE: `src/main/resources/db/migration/base/V48__partner_directory.sql:183`. Cột: `event_id VARCHAR(36) NOT NULL`, `profile_id VARCHAR(36) NOT NULL`, `release_version BIGINT NOT NULL`, `event_type VARCHAR(80) NOT NULL`, `safe_arguments_json JSON NOT NULL`, `created_at DATETIME(6) NOT NULL`.

PK: event_id. UNIQUE: UNNAMED(profile_id,release_version,event_type). FK: profile_id,release_version → partner_audience_release_sets(profile_id,release_version). INDEX/KEY: không khai báo. CHECK tại CREATE: 1.


### partner_publication_files

Nguồn CREATE: `src/main/resources/db/migration/base/V48__partner_directory.sql:46`. Cột: `profile_id VARCHAR(36) NOT NULL`, `publication_version BIGINT NOT NULL`, `slot VARCHAR(8) NOT NULL`, `file_id VARCHAR(36) NOT NULL`.

PK: profile_id,publication_version,slot. UNIQUE: UNNAMED(profile_id,publication_version,file_id). FK: profile_id,publication_version → partner_publications(profile_id,version); file_id → files(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 1.


### partner_publication_invitations

Nguồn CREATE: `src/main/resources/db/migration/base/V48__partner_directory.sql:135`. Cột: `id VARCHAR(36) NOT NULL`, `campaign_id VARCHAR(36) NOT NULL`, `organization_id VARCHAR(36) NOT NULL`, `audience VARCHAR(40) NOT NULL`, `state VARCHAR(16) NOT NULL`, `version BIGINT NOT NULL`, `created_by VARCHAR(36) NOT NULL`, `created_at DATETIME(6) NOT NULL`, `expires_at DATETIME(6) NOT NULL`, `last_action_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: UNNAMED(campaign_id,organization_id,audience). FK: campaign_id → partner_publication_campaigns(id); organization_id → organizations(id); created_by → users(id). INDEX/KEY: ix_partner_invite_expiry(state,expires_at,id). CHECK tại CREATE: 4.


| Nguồn thay đổi | Loại / tóm tắt khai báo |
| --- | --- |
| src/main/resources/db/migration/base/V48__partner_directory.sql:178 | ALTER TABLE partner_publication_invitations ADD COLUMN dispatch_checked_at DATETIME(6) NULL |
| src/main/resources/db/migration/base/V48__partner_directory.sql:179 | CREATE INDEX |

### partner_publications

Nguồn CREATE: `src/main/resources/db/migration/base/V48__partner_directory.sql:35`. Cột: `profile_id VARCHAR(36) NOT NULL`, `version BIGINT NOT NULL`, `organization_version BIGINT NOT NULL`, `data_json JSON NOT NULL`, `snapshot_sha256 CHAR(64) NOT NULL`, `published_by VARCHAR(36) NOT NULL`, `published_at DATETIME(6) NOT NULL`.

PK: profile_id,version. UNIQUE: không khai báo. FK: profile_id → partner_profiles(id); published_by → users(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 1.


### partner_reference_catalog

Nguồn CREATE: `src/main/resources/db/migration/base/V48__partner_directory.sql:12`. Cột: `id VARCHAR(36) NOT NULL`, `kind VARCHAR(24) NOT NULL`, `namespace VARCHAR(64) NOT NULL`, `code VARCHAR(64) NOT NULL`, `label VARCHAR(200) NOT NULL`, `source_label VARCHAR(200) NOT NULL`, `source_version VARCHAR(64) NOT NULL`, `organization_id VARCHAR(36) NULL`, `scope_key VARCHAR(36) NULL GENERATED`, `early_allowed BOOLEAN NOT NULL`, `active BOOLEAN NOT NULL`.

PK: id. UNIQUE: UNNAMED(namespace,code,scope_key). FK: organization_id → organizations(id). INDEX/KEY: VARCHAR(36); ix_partner_reference_scope(active,organization_id,kind,namespace,code). CHECK tại CREATE: 2.


### permissions

Nguồn CREATE: `src/main/resources/db/migration/base/V3__permissions_and_membership_integrity.sql:2`. Cột: `code VARCHAR(100) NOT NULL`, `resource VARCHAR(60) NOT NULL`, `action VARCHAR(40) NOT NULL`, `description VARCHAR(255) NOT NULL`, `created_at DATETIME(6) NOT NULL`.

PK: code. UNIQUE: uk_permission_resource_action(resource, action). FK: không khai báo. INDEX/KEY: uk_permission_resource_action(resource, action). CHECK tại CREATE: 0.


### placement_history

Nguồn CREATE: `src/main/resources/db/legacy/t5/V29__placement_history.sql:3`. Cột: `id VARCHAR(36) NOT NULL`, `placement_id VARCHAR(36) NOT NULL`, `from_state VARCHAR(32) NULL`, `to_state VARCHAR(32) NOT NULL`, `actor_id VARCHAR(36) NOT NULL`, `reason_code VARCHAR(64) NULL`, `decision_ref VARCHAR(120) NULL`, `operation_id VARCHAR(36) NOT NULL`, `changed_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: không khai báo. FK: placement_id → placements(id); actor_id → users(id). INDEX/KEY: ix_ph_placement_date(placement_id, changed_at). CHECK tại CREATE: 0.


| Nguồn thay đổi | Loại / tóm tắt khai báo |
| --- | --- |
| src/main/resources/db/migration/base/V33__placement_system_activation_history.sql:2 | ALTER TABLE placement_history MODIFY COLUMN actor_id VARCHAR(36) NULL, ADD COLUMN actor_kind VARCHAR(8) NOT NULL DEFAULT 'USER', ADD CONSTRAINT ck_placement_history_actor CHECK ( (actor_kind='USER' AND actor_id IS NOT NULL) OR (actor_kind='SYSTEM' AND actor_id IS NULL)) |

### placement_inbox

Nguồn CREATE: `src/main/resources/db/migration/base/V21__internship_runtime.sql:21`. Cột: `event_id VARCHAR(36) NOT NULL`, `placement_id VARCHAR(36) NOT NULL`, `aggregate_version BIGINT NOT NULL`, `event_type VARCHAR(32) NOT NULL`, `applied_version BIGINT NOT NULL`, `outcome VARCHAR(32) NOT NULL`, `received_at DATETIME(6) NOT NULL`.

PK: event_id. UNIQUE: UNNAMED(placement_id,aggregate_version,event_type). FK: không khai báo. INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### placement_outbox

Nguồn CREATE: `src/main/resources/db/migration/base/V20__placement_read_and_delivery.sql:31`. Cột: `event_id VARCHAR(36) NOT NULL`, `delivery_operation_id VARCHAR(36) NOT NULL`, `placement_id VARCHAR(36) NOT NULL`, `aggregate_version BIGINT NOT NULL`, `event_type VARCHAR(32) NOT NULL`, `payload_json JSON NOT NULL`, `state VARCHAR(16) NOT NULL`, `attempt_count INT NOT NULL`, `next_attempt_at DATETIME(6) NOT NULL`, `last_reason VARCHAR(32) NULL`, `created_at DATETIME(6) NOT NULL`.

PK: event_id. UNIQUE: UNNAMED(placement_id,aggregate_version,event_type); INLINE(delivery_operation_id). FK: placement_id → placements(id). INDEX/KEY: ix_placement_delivery(state,next_attempt_at,event_id). CHECK tại CREATE: 2.


### placements

Nguồn CREATE: `src/main/resources/db/migration/base/V20__placement_read_and_delivery.sql:2`. Cột: `id VARCHAR(36) NOT NULL`, `student_user_id VARCHAR(36) NOT NULL`, `school_org_id VARCHAR(36) NOT NULL`, `enterprise_org_id VARCHAR(36) NOT NULL`, `term_id VARCHAR(36) NOT NULL`, `demand_id VARCHAR(36) NOT NULL`, `cooperation_id VARCHAR(36) NOT NULL`, `proposal_item_id VARCHAR(36) NOT NULL`, `state VARCHAR(32) NOT NULL`, `version BIGINT NOT NULL`, `effective_at DATETIME(6) NOT NULL`, `start_date DATE NOT NULL`, `end_date DATE NOT NULL`, `approved_at DATETIME(6) NULL`, `cancelled_at DATETIME(6) NULL`, `completed_at DATETIME(6) NULL`, `decision_ref VARCHAR(120) NULL`.

PK: id. UNIQUE: không khai báo. FK: student_user_id → users(id); term_id,school_org_id → terms(id,school_org_id); enterprise_org_id → organizations(id). INDEX/KEY: ix_placement_scope(enterprise_org_id,school_org_id,term_id,state). CHECK tại CREATE: 6.


| Nguồn thay đổi | Loại / tóm tắt khai báo |
| --- | --- |
| src/main/resources/db/legacy/t5/V28__placement_school_permission_and_active_key.sql:15 | ALTER TABLE placements ADD COLUMN active_student_term_key VARCHAR(74) GENERATED ALWAYS AS ( CASE WHEN state IN ('APPROVED','ACTIVE') THEN CONCAT(student_user_id, ':', term_id) ELSE NULL END ) STORED, ADD UNIQUE INDEX uk_placement_active_student_term (active_student_term_key) |

### profile_shares

Nguồn CREATE: `src/main/resources/db/migration/base/V25__consent_and_profile_sharing.sql:34`. Cột: `id VARCHAR(36) NOT NULL`, `proposal_item_id VARCHAR(36) NOT NULL`, `consent_id VARCHAR(36) NOT NULL`, `data_json JSON NOT NULL`.

PK: id. UNIQUE: không khai báo. FK: proposal_item_id → proposal_items(id); consent_id → student_consents(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### proposal_batches

Nguồn CREATE: `src/main/resources/db/migration/base/V24__cooperation_proposals_invitations.sql:33`. Cột: `id VARCHAR(36) NOT NULL`, `cooperation_id VARCHAR(36) NOT NULL`, `version BIGINT NOT NULL`.

PK: id. UNIQUE: INLINE(cooperation_id). FK: cooperation_id → cooperations(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### proposal_items

Nguồn CREATE: `src/main/resources/db/migration/base/V24__cooperation_proposals_invitations.sql:39`. Cột: `id VARCHAR(36) NOT NULL`, `batch_id VARCHAR(36) NOT NULL`, `student_user_id VARCHAR(36) NOT NULL`, `state VARCHAR(32) NOT NULL`, `version BIGINT NOT NULL`, `reservation_until DATETIME(6) NOT NULL`, `profile_snapshot_id VARCHAR(36) NOT NULL`, `match_run_id VARCHAR(36) NOT NULL`, `invitation_id VARCHAR(36) NULL`, `share_id VARCHAR(36) NULL`, `placement_id VARCHAR(36) NULL`.

PK: id. UNIQUE: UNNAMED(batch_id,student_user_id). FK: batch_id → proposal_batches(id); student_user_id → users(id); profile_snapshot_id → student_profile_snapshots(id); match_run_id → match_runs(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 1.


### proposal_reservation_history

Nguồn CREATE: `src/main/resources/db/migration/base/V36__proposal_reservation_lifecycle.sql:1`. Cột: `id VARCHAR(36) NOT NULL`, `proposal_id VARCHAR(36) NOT NULL`, `proposal_version BIGINT NOT NULL`, `from_state VARCHAR(32) NOT NULL`, `to_state VARCHAR(32) NOT NULL`, `previous_until DATETIME(6) NOT NULL`, `next_until DATETIME(6) NOT NULL`, `occurred_at DATETIME(6) NOT NULL`, `actor_kind VARCHAR(16) NOT NULL`.

PK: id. UNIQUE: uk_proposal_reservation_history(proposal_id,proposal_version). FK: proposal_id → proposal_items(id). INDEX/KEY: uk_proposal_reservation_history(proposal_id,proposal_version). CHECK tại CREATE: 1.


### public_article_covers

Nguồn CREATE: `src/main/resources/db/migration/base/V60__public_articles.sql:1`. Cột: `id VARCHAR(36) NOT NULL`, `content_type VARCHAR(32) NOT NULL`, `data MEDIUMBLOB NOT NULL`, `created_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: không khai báo. FK: không khai báo. INDEX/KEY: không khai báo. CHECK tại CREATE: 1.


### public_articles

Nguồn CREATE: `src/main/resources/db/migration/base/V60__public_articles.sql:8`. Cột: `id VARCHAR(36) NOT NULL`, `category VARCHAR(24) NOT NULL`, `title VARCHAR(180) NOT NULL`, `summary VARCHAR(360) NOT NULL`, `content TEXT NOT NULL`, `cover_url VARCHAR(500) NOT NULL`, `photo_credit VARCHAR(240) NOT NULL`, `featured TINYINT(1) NOT NULL`, `status VARCHAR(16) NOT NULL`, `display_order INT NOT NULL`, `created_by VARCHAR(36) NULL`, `created_at DATETIME(6) NOT NULL`, `updated_at DATETIME(6) NOT NULL`, `published_at DATETIME(6) NULL`.

PK: id. UNIQUE: không khai báo. FK: created_by → users(id). INDEX/KEY: ix_public_articles_pub(status, featured, display_order, published_at, id); ix_public_articles_admin(updated_at, id). CHECK tại CREATE: 2.


### role_permissions

Nguồn CREATE: `src/main/resources/db/migration/base/V3__permissions_and_membership_integrity.sql:11`. Cột: `role VARCHAR(32) NOT NULL`, `permission_code VARCHAR(100) NOT NULL`.

PK: role, permission_code. UNIQUE: không khai báo. FK: permission_code → permissions(code). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### school_delegation_permissions

Nguồn CREATE: `src/main/resources/db/migration/base/V17__scoped_delegations_and_file_bindings.sql:25`. Cột: `assignment_id VARCHAR(36) NOT NULL`, `permission_code VARCHAR(100) NOT NULL`.

PK: assignment_id,permission_code. UNIQUE: không khai báo. FK: assignment_id → school_delegations(id); permission_code → permissions(code). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### school_delegations

Nguồn CREATE: `src/main/resources/db/migration/base/V17__scoped_delegations_and_file_bindings.sql:3`. Cột: `id VARCHAR(36) NOT NULL`, `user_id VARCHAR(36) NOT NULL`, `school_org_id VARCHAR(36) NOT NULL`, `term_id VARCHAR(36) NOT NULL`, `parent_id VARCHAR(36) NULL`, `granted_by VARCHAR(36) NOT NULL`, `decision_ref VARCHAR(120) NOT NULL`, `profile_read_fields_json JSON NOT NULL`, `valid_from DATETIME(6) NOT NULL`, `valid_until DATETIME(6) NOT NULL`, `active BOOLEAN NOT NULL`, `version BIGINT NOT NULL`.

PK: id. UNIQUE: không khai báo. FK: user_id → users(id); granted_by → users(id); term_id,school_org_id → terms(id,school_org_id); parent_id → school_delegations(id). INDEX/KEY: ix_sd_current(user_id,school_org_id,term_id,active,valid_until). CHECK tại CREATE: 3.


| Nguồn thay đổi | Loại / tóm tắt khai báo |
| --- | --- |
| src/main/resources/db/migration/base/V65__explicit_primary_execution.sql:11 | ALTER TABLE school_delegations ADD execution_mandate_id VARCHAR(36) NULL, ADD CONSTRAINT fk_sd_execution_mandate FOREIGN KEY(execution_mandate_id) REFERENCES organization_mandates(id), ADD CONSTRAINT ck_sd_execution_root CHECK(execution_mandate_id IS NULL OR (parent_id IS NULL AND root_kind='MANDATE' AND execution_mandate_id=root_mandate_id)), ADD UNIQUE KEY uk_sd_execution_term(execution_mandate_id,term_id) |

### school_sharing_policies

Nguồn CREATE: `src/main/resources/db/migration/base/V25__consent_and_profile_sharing.sql:1`. Cột: `school_org_id VARCHAR(36) NOT NULL`, `term_id VARCHAR(36) NOT NULL`, `version BIGINT NOT NULL`, `allowed_fields JSON NOT NULL`, `updated_at DATETIME(6) NOT NULL`, `updated_by VARCHAR(36) NOT NULL`.

PK: school_org_id,term_id. UNIQUE: không khai báo. FK: term_id,school_org_id → terms(id,school_org_id); updated_by → users(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### screening_assignments

Nguồn CREATE: `src/main/resources/db/migration/base/V55__screening.sql:33`. Cột: `id VARCHAR(36) NOT NULL`, `plan_id VARCHAR(36) NOT NULL`, `user_id VARCHAR(36) NOT NULL`, `root_mandate_id VARCHAR(36) NOT NULL`, `granted_by VARCHAR(36) NOT NULL`, `capabilities_json JSON NOT NULL`, `effective_from DATETIME(6) NOT NULL`, `effective_until DATETIME(6) NOT NULL`, `active BOOLEAN NOT NULL`, `version BIGINT NOT NULL`, `decision_ref VARCHAR(120) NOT NULL`, `revoked_reason VARCHAR(64) NULL`, `revoked_ref VARCHAR(120) NULL`.

PK: id. UNIQUE: không khai báo. FK: plan_id → screening_plans(id); user_id → users(id); root_mandate_id → organization_mandates(id). INDEX/KEY: ix_screen_assignment(plan_id,user_id,active). CHECK tại CREATE: 1.


### screening_attempts

Nguồn CREATE: `src/main/resources/db/migration/base/V55__screening.sql:60`. Cột: `id VARCHAR(36) NOT NULL`, `screening_case_id VARCHAR(36) NOT NULL`, `template_id VARCHAR(36) NOT NULL`, `template_version BIGINT NOT NULL`, `state VARCHAR(32) NOT NULL`, `version BIGINT NOT NULL`, `started_at DATETIME(6) NOT NULL`, `submit_by DATETIME(6) NOT NULL`, `draft_json JSON NULL`, `submitted_at DATETIME(6) NULL`, `latest_submission_version BIGINT NOT NULL`, `supplement_due_at DATETIME(6) NULL`, `supplement_comment VARCHAR(2000) NULL`.

PK: id. UNIQUE: INLINE(screening_case_id). FK: screening_case_id → screening_cases(id); template_id → screening_templates(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### screening_attendance

Nguồn CREATE: `src/main/resources/db/migration/base/V55__screening.sql:86`. Cột: `id VARCHAR(36) NOT NULL`, `screening_case_id VARCHAR(36) NOT NULL`, `meeting_id VARCHAR(36) NOT NULL`, `schedule_version BIGINT NOT NULL`, `outcome VARCHAR(16) NOT NULL`, `note VARCHAR(2000) NOT NULL`, `actor_id VARCHAR(36) NOT NULL`, `created_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: UNNAMED(screening_case_id,meeting_id,schedule_version). FK: screening_case_id → screening_cases(id); meeting_id → workspace_meetings(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 1.


### screening_cases

Nguồn CREATE: `src/main/resources/db/migration/base/V55__screening.sql:49`. Cột: `id VARCHAR(36) NOT NULL`, `plan_id VARCHAR(36) NOT NULL`, `proposal_item_id VARCHAR(36) NOT NULL`, `round_no INT NOT NULL`, `student_user_id VARCHAR(36) NOT NULL`, `method VARCHAR(16) NOT NULL`, `state VARCHAR(32) NOT NULL`, `version BIGINT NOT NULL`, `latest_allowed_at DATETIME(6) NOT NULL`, `source_stamp CHAR(64) NOT NULL`, `created_at DATETIME(6) NOT NULL`, `published_result_id VARCHAR(36) NULL`, `draft_result_id VARCHAR(36) NULL`.

PK: id. UNIQUE: UNNAMED(proposal_item_id,round_no). FK: plan_id → screening_plans(id); proposal_item_id → proposal_items(id); student_user_id → users(id). INDEX/KEY: ix_screen_case_student(student_user_id,id); ix_screen_case_plan(plan_id,id). CHECK tại CREATE: 0.


| Nguồn thay đổi | Loại / tóm tắt khai báo |
| --- | --- |
| src/main/resources/db/migration/base/V55__screening.sql:85 | ALTER TABLE screening_cases ADD FOREIGN KEY(published_result_id) REFERENCES screening_results(id), ADD FOREIGN KEY(draft_result_id) REFERENCES screening_results(id) |
| src/main/resources/db/migration/base/V71__screening_plan_rounds.sql:19 | ALTER TABLE screening_cases ADD COLUMN plan_round_no INT NOT NULL DEFAULT 1, ADD INDEX ix_screen_case_round(plan_id,proposal_item_id,plan_round_no,round_no), ADD CONSTRAINT chk_screen_case_plan_round CHECK(plan_round_no BETWEEN 1 AND 5) |

### screening_events

Nguồn CREATE: `src/main/resources/db/migration/base/V55__screening.sql:93`. Cột: `id VARCHAR(36) NOT NULL`, `resource_type VARCHAR(32) NOT NULL`, `resource_id VARCHAR(36) NOT NULL`, `event_type VARCHAR(48) NOT NULL`, `version BIGINT NOT NULL`, `actor_id VARCHAR(36) NULL`, `reason_code VARCHAR(64) NULL`, `decision_ref VARCHAR(120) NULL`, `created_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: không khai báo. FK: không khai báo. INDEX/KEY: ix_screen_event(resource_type,resource_id,version). CHECK tại CREATE: 0.


### screening_plan_acceptances

Nguồn CREATE: `src/main/resources/db/migration/base/V72__screening_plan_enrollment.sql:23`. Cột: `id VARCHAR(36) NOT NULL`, `plan_id VARCHAR(36) NOT NULL`, `proposal_item_id VARCHAR(36) NOT NULL`, `screening_case_id VARCHAR(36) NOT NULL`, `student_user_id VARCHAR(36) NOT NULL`, `plan_version BIGINT NOT NULL`, `snapshot_hash CHAR(64) NOT NULL`, `snapshot_json JSON NOT NULL`, `accepted_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: không khai báo. FK: plan_id → screening_plans(id); proposal_item_id → proposal_items(id); screening_case_id → screening_cases(id); student_user_id → users(id). INDEX/KEY: ix_screening_agreement(plan_id,proposal_item_id,accepted_at). CHECK tại CREATE: 0.


### screening_plan_enrollments

Nguồn CREATE: `src/main/resources/db/migration/base/V72__screening_plan_enrollment.sql:6`. Cột: `plan_id VARCHAR(36) NOT NULL`, `proposal_item_id VARCHAR(36) NOT NULL`, `invitation_case_id VARCHAR(36) NOT NULL`, `state VARCHAR(16) NOT NULL`, `accepted_snapshot CHAR(64) NULL`, `accepted_plan_version BIGINT NULL`, `accepted_at DATETIME(6) NULL`, `version BIGINT NOT NULL`.

PK: plan_id,proposal_item_id. UNIQUE: không khai báo. FK: plan_id → screening_plans(id); proposal_item_id → proposal_items(id); invitation_case_id → screening_cases(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 1.


### screening_plan_rounds

Nguồn CREATE: `src/main/resources/db/migration/base/V71__screening_plan_rounds.sql:3`. Cột: `plan_id VARCHAR(36) NOT NULL`, `round_no INT NOT NULL`, `title VARCHAR(160) NOT NULL`, `method VARCHAR(16) NOT NULL`, `template_id VARCHAR(36) NULL`, `template_version BIGINT NULL`, `rubric_json JSON NOT NULL`, `created_at DATETIME(6) NOT NULL`.

PK: plan_id,round_no. UNIQUE: không khai báo. FK: plan_id → screening_plans(id); template_id → screening_templates(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 2.


### screening_plans

Nguồn CREATE: `src/main/resources/db/migration/base/V55__screening.sql:20`. Cột: `id VARCHAR(36) NOT NULL`, `cooperation_id VARCHAR(36) NOT NULL`, `enterprise_org_id VARCHAR(36) NOT NULL`, `school_org_id VARCHAR(36) NOT NULL`, `term_id VARCHAR(36) NOT NULL`, `creator_id VARCHAR(36) NOT NULL`, `method VARCHAR(16) NOT NULL`, `state VARCHAR(16) NOT NULL`, `version BIGINT NOT NULL`, `opens_at DATETIME(6) NOT NULL`, `activity_closes_at DATETIME(6) NOT NULL`, `decision_due_at DATETIME(6) NOT NULL`, `closes_at DATETIME(6) NOT NULL`, `template_id VARCHAR(36) NULL`, `template_version BIGINT NULL`, `rubric_json JSON NOT NULL`, `active_slot VARCHAR(36) NULL`, `created_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: INLINE(active_slot). FK: cooperation_id → cooperations(id); template_id → screening_templates(id). INDEX/KEY: ix_screen_plan_scope(enterprise_org_id,school_org_id,cooperation_id,state). CHECK tại CREATE: 3.


| Nguồn thay đổi | Loại / tóm tắt khai báo |
| --- | --- |
| src/main/resources/db/migration/base/V72__screening_plan_enrollment.sql:2 | ALTER TABLE screening_plans ADD COLUMN progression_mode VARCHAR(24) NOT NULL DEFAULT 'EACH_ROUND', ADD CONSTRAINT chk_screening_progression CHECK(progression_mode IN ('EACH_ROUND','AUTO','MANAGER')) |

### screening_requirements

Nguồn CREATE: `src/main/resources/db/migration/base/V55__screening.sql:43`. Cột: `proposal_item_id VARCHAR(36) NOT NULL`, `origin_plan_id VARCHAR(36) NOT NULL`, `origin_plan_version BIGINT NOT NULL`, `required_plan_id VARCHAR(36) NOT NULL`, `current_case_id VARCHAR(36) NULL`, `version BIGINT NOT NULL`.

PK: proposal_item_id. UNIQUE: không khai báo. FK: proposal_item_id → proposal_items(id); origin_plan_id → screening_plans(id); required_plan_id → screening_plans(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


| Nguồn thay đổi | Loại / tóm tắt khai báo |
| --- | --- |
| src/main/resources/db/migration/base/V55__screening.sql:59 | ALTER TABLE screening_requirements ADD FOREIGN KEY(current_case_id) REFERENCES screening_cases(id) |

### screening_results

Nguồn CREATE: `src/main/resources/db/migration/base/V55__screening.sql:77`. Cột: `id VARCHAR(36) NOT NULL`, `screening_case_id VARCHAR(36) NOT NULL`, `revision INT NOT NULL`, `version BIGINT NOT NULL`, `outcome VARCHAR(8) NOT NULL`, `feedback VARCHAR(2000) NOT NULL`, `internal_note VARCHAR(2000) NULL`, `published_at DATETIME(6) NULL`, `supersedes_result_id VARCHAR(36) NULL`, `correction_reason VARCHAR(2000) NULL`, `reason_code VARCHAR(64) NULL`, `decision_ref VARCHAR(120) NULL`.

PK: id. UNIQUE: UNNAMED(screening_case_id,revision). FK: screening_case_id → screening_cases(id); supersedes_result_id → screening_results(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 1.


### screening_submission_files

Nguồn CREATE: `src/main/resources/db/migration/base/V55__screening.sql:73`. Cột: `submission_id VARCHAR(36) NOT NULL`, `file_id VARCHAR(36) NOT NULL`.

PK: submission_id,file_id. UNIQUE: không khai báo. FK: submission_id → screening_submissions(id); file_id → files(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### screening_submissions

Nguồn CREATE: `src/main/resources/db/migration/base/V55__screening.sql:68`. Cột: `id VARCHAR(36) NOT NULL`, `attempt_id VARCHAR(36) NOT NULL`, `version_no BIGINT NOT NULL`, `answer_json JSON NOT NULL`, `submitted_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: UNNAMED(attempt_id,version_no). FK: attempt_id → screening_attempts(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### screening_templates

Nguồn CREATE: `src/main/resources/db/migration/base/V55__screening.sql:11`. Cột: `id VARCHAR(36) NOT NULL`, `enterprise_org_id VARCHAR(36) NOT NULL`, `school_org_id VARCHAR(36) NOT NULL`, `creator_id VARCHAR(36) NOT NULL`, `state VARCHAR(16) NOT NULL`, `version BIGINT NOT NULL`, `title VARCHAR(160) NOT NULL`, `instructions TEXT NOT NULL`, `duration_minutes INT NULL`, `answer_mode VARCHAR(16) NOT NULL`, `criteria_json JSON NOT NULL`, `created_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: không khai báo. FK: enterprise_org_id → organizations(id); school_org_id → organizations(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 3.


### skill_aliases

Nguồn CREATE: `src/main/resources/db/migration/base/V12__skill_taxonomy_catalog.sql:58`. Cột: `id VARCHAR(36) NOT NULL`, `skill_id VARCHAR(36) NOT NULL`, `alias VARCHAR(128) NOT NULL`, `normalized_alias VARCHAR(128) NOT NULL`, `version BIGINT NOT NULL`, `created_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: UNNAMED(normalized_alias). FK: skill_id → skills(id). INDEX/KEY: ix_skill_alias_skill(skill_id). CHECK tại CREATE: 1.


### skill_categories

Nguồn CREATE: `src/main/resources/db/migration/base/V12__skill_taxonomy_catalog.sql:13`. Cột: `id VARCHAR(36) NOT NULL`, `category_code VARCHAR(64) NOT NULL`, `name VARCHAR(128) NOT NULL`, `normalized_name VARCHAR(128) NOT NULL`, `parent_category_id VARCHAR(36) NULL`, `status VARCHAR(16) NOT NULL`, `version BIGINT NOT NULL`, `created_at DATETIME(6) NOT NULL`, `updated_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: UNNAMED(category_code); UNNAMED(normalized_name). FK: parent_category_id → skill_categories(id). INDEX/KEY: UNIQUE(normalized_name); ix_skill_category_parent(parent_category_id). CHECK tại CREATE: 2.


### skill_implies

Nguồn CREATE: `src/main/resources/db/migration/base/V14__taxonomy_alias_and_disabled_implies.sql:5`. Cột: `id VARCHAR(36) NOT NULL`, `skill_id VARCHAR(36) NOT NULL`, `implies_skill_id VARCHAR(36) NOT NULL`, `status VARCHAR(16) NOT NULL`, `rationale VARCHAR(1000) NULL`, `domain_owner_approved_by VARCHAR(36) NULL`, `domain_owner_approved_at DATETIME(6) NULL`, `pm_approved_by VARCHAR(36) NULL`, `pm_approved_at DATETIME(6) NULL`, `created_at DATETIME(6) NOT NULL`, `updated_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: UNNAMED(skill_id, implies_skill_id). FK: skill_id → skills(id); implies_skill_id → skills(id). INDEX/KEY: ix_skill_implies_source_status(skill_id, status); ix_skill_implies_target(implies_skill_id). CHECK tại CREATE: 3.


### skills

Nguồn CREATE: `src/main/resources/db/migration/base/V12__skill_taxonomy_catalog.sql:33`. Cột: `id VARCHAR(36) NOT NULL`, `skill_code VARCHAR(64) NOT NULL`, `name VARCHAR(128) NOT NULL`, `normalized_name VARCHAR(128) NOT NULL`, `category_id VARCHAR(36) NOT NULL`, `parent_skill_id VARCHAR(36) NULL`, `status VARCHAR(16) NOT NULL`, `version BIGINT NOT NULL`, `created_at DATETIME(6) NOT NULL`, `updated_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: UNNAMED(skill_code); UNNAMED(normalized_name). FK: category_id → skill_categories(id); parent_skill_id → skills(id). INDEX/KEY: UNIQUE(normalized_name); ix_skill_category(category_id); ix_skill_parent(parent_skill_id); ix_skill_status(status). CHECK tại CREATE: 2.


### student_activation_inbox

Nguồn CREATE: `src/main/resources/db/migration/base/V42__student_import_claims_jobs_and_mail.sql:211`. Cột: `event_id VARCHAR(36) NOT NULL`, `aggregate_id VARCHAR(36) NOT NULL`, `aggregate_version BIGINT NOT NULL`, `applied_at DATETIME(6) NOT NULL`.

PK: event_id. UNIQUE: không khai báo. FK: aggregate_id → users(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### student_activation_outbox

Nguồn CREATE: `src/main/resources/db/migration/base/V42__student_import_claims_jobs_and_mail.sql:198`. Cột: `event_id VARCHAR(36) NOT NULL`, `aggregate_id VARCHAR(36) NOT NULL`, `aggregate_version BIGINT NOT NULL`, `roster_id VARCHAR(36) NOT NULL`, `payload JSON NOT NULL`, `state VARCHAR(16) NOT NULL`, `attempts INT NOT NULL`, `next_attempt_at DATETIME(6) NULL`.

PK: event_id. UNIQUE: UNNAMED(aggregate_id,aggregate_version). FK: aggregate_id → users(id); roster_id → student_rosters(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### student_certificates

Nguồn CREATE: `src/main/resources/db/migration/base/V11__t2_student_profiles.sql:114`. Cột: `id VARCHAR(36) NOT NULL`, `profile_id VARCHAR(36) NOT NULL`, `ordinal INT NOT NULL`, `title VARCHAR(200) NOT NULL`, `issuer VARCHAR(200) NOT NULL`, `issued_on DATE NOT NULL`, `expires_on DATE NULL`, `file_id VARCHAR(36) NULL`.

PK: id. UNIQUE: không khai báo. FK: profile_id → student_profiles(id); file_id → files(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### student_consent_lineages

Nguồn CREATE: `src/main/resources/db/migration/base/V25__consent_and_profile_sharing.sql:12`. Cột: `id VARCHAR(36) NOT NULL`, `student_user_id VARCHAR(36) NOT NULL`, `school_org_id VARCHAR(36) NOT NULL`, `term_id VARCHAR(36) NOT NULL`, `recipient_org_id VARCHAR(36) NOT NULL`, `purpose VARCHAR(32) NOT NULL`, `version BIGINT NOT NULL`, `current_consent_id VARCHAR(36) NULL`.

PK: id. UNIQUE: UNNAMED(student_user_id,school_org_id,term_id,recipient_org_id,purpose). FK: student_user_id → users(id); term_id,school_org_id → terms(id,school_org_id); recipient_org_id → organizations(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### student_consents

Nguồn CREATE: `src/main/resources/db/migration/base/V25__consent_and_profile_sharing.sql:26`. Cột: `id VARCHAR(36) NOT NULL`, `lineage_id VARCHAR(36) NOT NULL`, `student_user_id VARCHAR(36) NOT NULL`, `data_json JSON NOT NULL`.

PK: id. UNIQUE: không khai báo. FK: lineage_id → student_consent_lineages(id); student_user_id → users(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### student_custom_skills

Nguồn CREATE: `src/main/resources/db/migration/base/V11__t2_student_profiles.sql:71`. Cột: `id VARCHAR(36) NOT NULL`, `profile_id VARCHAR(36) NOT NULL`, `ordinal INT NOT NULL`, `name VARCHAR(128) NOT NULL`, `category_code VARCHAR(64) NOT NULL`, `level INT NOT NULL`, `years_practice DECIMAL(5,2) NOT NULL`, `note VARCHAR(1000) NULL`.

PK: id. UNIQUE: không khai báo. FK: profile_id → student_profiles(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 2.


| Nguồn thay đổi | Loại / tóm tắt khai báo |
| --- | --- |
| src/main/resources/db/migration/base/V34__profile_years_exact_decimal.sql:5 | ALTER TABLE student_custom_skills DROP CHECK ck_student_custom_skills_years |
| src/main/resources/db/migration/base/V34__profile_years_exact_decimal.sql:7 | ALTER TABLE student_custom_skills MODIFY years_practice LONGTEXT NOT NULL |
| src/main/resources/db/migration/base/V34__profile_years_exact_decimal.sql:10 | ALTER TABLE student_custom_skills ADD CONSTRAINT ck_student_custom_skills_years CHECK (REGEXP_LIKE(years_practice, '^(0\|[1-9][0-9]*)([.][0-9]+)?([eE][+-]?[0-9]+)?$')) |

### student_import_effects

Nguồn CREATE: `src/main/resources/db/migration/base/V42__student_import_claims_jobs_and_mail.sql:102`. Cột: `id VARCHAR(36) NOT NULL`, `effect_key CHAR(64) NOT NULL`, `payload_hash CHAR(64) NOT NULL`, `school_org_id VARCHAR(36) NOT NULL`, `term_id VARCHAR(36) NOT NULL`, `roster_id VARCHAR(36) NOT NULL`, `claim_id VARCHAR(36) NULL`, `user_id VARCHAR(36) NULL`, `created_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: INLINE(effect_key). FK: term_id,school_org_id → terms(id,school_org_id); roster_id → student_rosters(id); claim_id → invitation_claims(id); user_id → users(id). INDEX/KEY: CHAR(64). CHECK tại CREATE: 0.


### student_import_jobs

Nguồn CREATE: `src/main/resources/db/migration/base/V42__student_import_claims_jobs_and_mail.sql:64`. Cột: `id VARCHAR(36) NOT NULL`, `school_org_id VARCHAR(36) NOT NULL`, `term_id VARCHAR(36) NOT NULL`, `actor_id VARCHAR(36) NOT NULL`, `initiated_by VARCHAR(36) NULL`, `initiated_security_version BIGINT NULL`, `authority_assignment_id VARCHAR(36) NULL`, `authority_version BIGINT NULL`, `state VARCHAR(24) NOT NULL`, `version BIGINT NOT NULL`, `file_hash CHAR(64) NOT NULL`, `staging_file_id VARCHAR(36) NULL`, `catalog_version VARCHAR(64) NOT NULL`, `term_version BIGINT NOT NULL`, `preview_expires_at DATETIME(6) NOT NULL`, `total_rows INT NOT NULL`, `selected_rows INT NOT NULL`, `last_error_code VARCHAR(64) NULL`, `lease_owner VARCHAR(100) NULL`, `lease_epoch BIGINT NOT NULL`, `lease_until DATETIME(6) NULL`, `created_at DATETIME(6) NOT NULL`, `started_at DATETIME(6) NULL`, `finished_at DATETIME(6) NULL`.

PK: id. UNIQUE: không khai báo. FK: term_id,school_org_id → terms(id,school_org_id); actor_id → users(id); initiated_by → users(id); authority_assignment_id → school_delegations(id); staging_file_id → files(id). INDEX/KEY: ix_import_scope(school_org_id,state,created_at,id); ix_import_lease(state,lease_until). CHECK tại CREATE: 4.


### student_import_rows

Nguồn CREATE: `src/main/resources/db/migration/base/V42__student_import_claims_jobs_and_mail.sql:118`. Cột: `id VARCHAR(36) NOT NULL`, `job_id VARCHAR(36) NOT NULL`, `row_no INT NOT NULL`, `row_hash CHAR(64) NOT NULL`, `normalized_snapshot JSON NOT NULL`, `validation_state VARCHAR(20) NOT NULL`, `selected BOOLEAN NOT NULL`, `row_state VARCHAR(24) NOT NULL`, `error_codes JSON NOT NULL`, `operation_id VARCHAR(36) NOT NULL`, `provisioning_effect_id VARCHAR(36) NULL`, `roster_id VARCHAR(36) NULL`, `claim_id VARCHAR(36) NULL`, `user_id VARCHAR(36) NULL`, `provisioning_outcome VARCHAR(24) NULL`, `version BIGINT NOT NULL`, `attempt_count INT NOT NULL`, `next_attempt_at DATETIME(6) NULL`.

PK: id. UNIQUE: UNNAMED(job_id,row_no); UNNAMED(job_id,operation_id). FK: job_id → student_import_jobs(id); provisioning_effect_id → student_import_effects(id); roster_id → student_rosters(id); claim_id → invitation_claims(id); user_id → users(id). INDEX/KEY: ix_import_rows(job_id,selected,row_state,row_no); ix_import_retry(row_state,next_attempt_at). CHECK tại CREATE: 6.


### student_preference_history

Nguồn CREATE: `src/main/resources/db/legacy/t2/V28__student_preferences.sql:35`. Cột: `id VARCHAR(36) NOT NULL`, `preference_id VARCHAR(36) NOT NULL`, `intent_version INT NOT NULL`, `version BIGINT NOT NULL`, `operation VARCHAR(16) NOT NULL`, `actor_id VARCHAR(36) NOT NULL`, `reason_code VARCHAR(64) NULL`, `snapshot_json JSON NOT NULL`, `created_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: UNNAMED(preference_id, version). FK: preference_id → student_preferences(preference_id); actor_id → users(id). INDEX/KEY: ix_student_preference_history_created(preference_id, created_at, id). CHECK tại CREATE: 1.


### student_preferences

Nguồn CREATE: `src/main/resources/db/legacy/t2/V28__student_preferences.sql:3`. Cột: `preference_id VARCHAR(36) NOT NULL`, `student_user_id VARCHAR(36) NOT NULL`, `school_org_id VARCHAR(36) NOT NULL`, `term_id VARCHAR(36) NOT NULL`, `opportunity_id VARCHAR(36) NOT NULL`, `intent_version INT NOT NULL`, `version BIGINT NOT NULL`, `status VARCHAR(16) NOT NULL`, `message VARCHAR(1000) NULL`, `intent_created_at DATETIME(6) NOT NULL`, `withdrawn_at DATETIME(6) NULL`, `reviewed_at DATETIME(6) NULL`, `reviewed_by_user_id VARCHAR(36) NULL`, `created_at DATETIME(6) NOT NULL`, `updated_at DATETIME(6) NOT NULL`.

PK: preference_id. UNIQUE: UNNAMED(student_user_id, opportunity_id, term_id). FK: student_user_id → users(id); school_org_id → organizations(id); term_id, school_org_id → terms(id, school_org_id); opportunity_id → cooperations(id); reviewed_by_user_id → users(id). INDEX/KEY: ix_student_preferences_student(student_user_id, term_id, updated_at, preference_id); ix_student_preferences_school(school_org_id, term_id, status, updated_at, preference_id). CHECK tại CREATE: 3.


### student_profile_skills

Nguồn CREATE: `src/main/resources/db/migration/base/V11__t2_student_profiles.sql:56`. Cột: `profile_id VARCHAR(36) NOT NULL`, `skill_code VARCHAR(64) NOT NULL`, `ordinal INT NOT NULL`, `level INT NOT NULL`, `years_practice DECIMAL(5,2) NOT NULL`, `source VARCHAR(20) NOT NULL`, `note VARCHAR(1000) NULL`.

PK: profile_id, skill_code. UNIQUE: không khai báo. FK: profile_id → student_profiles(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 3.


| Nguồn thay đổi | Loại / tóm tắt khai báo |
| --- | --- |
| src/main/resources/db/migration/base/V34__profile_years_exact_decimal.sql:4 | ALTER TABLE student_profile_skills DROP CHECK ck_student_profile_skills_years |
| src/main/resources/db/migration/base/V34__profile_years_exact_decimal.sql:6 | ALTER TABLE student_profile_skills MODIFY years_practice LONGTEXT NOT NULL |
| src/main/resources/db/migration/base/V34__profile_years_exact_decimal.sql:8 | ALTER TABLE student_profile_skills ADD CONSTRAINT ck_student_profile_skills_years CHECK (REGEXP_LIKE(years_practice, '^(0\|[1-9][0-9]*)([.][0-9]+)?([eE][+-]?[0-9]+)?$')) |

### student_profile_snapshots

Nguồn CREATE: `src/main/resources/db/migration/base/V23__student_matching_snapshots.sql:8`. Cột: `id VARCHAR(36) NOT NULL`, `dataset_id VARCHAR(36) NOT NULL`, `user_id VARCHAR(36) NOT NULL`, `data_json JSON NOT NULL`.

PK: id. UNIQUE: UNNAMED(dataset_id,user_id). FK: dataset_id → student_snapshot_sets(id); user_id → users(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


| Nguồn thay đổi | Loại / tóm tắt khai báo |
| --- | --- |
| src/main/resources/db/migration/base/V37__exact_numeric_document_storage.sql:8 | ALTER TABLE student_profile_snapshots MODIFY data_json LONGTEXT NOT NULL, ADD CONSTRAINT ck_exact_profile_snapshot CHECK(JSON_VALID(data_json)) |

### student_profile_term_codes

Nguồn CREATE: `src/main/resources/db/migration/base/V11__t2_student_profiles.sql:44`. Cột: `profile_id VARCHAR(36) NOT NULL`, `term_id VARCHAR(36) NOT NULL`, `kind VARCHAR(16) NOT NULL`, `ordinal INT NOT NULL`, `code VARCHAR(64) NOT NULL`.

PK: profile_id, term_id, kind, ordinal. UNIQUE: không khai báo. FK: profile_id, term_id → student_profile_terms(profile_id, term_id). INDEX/KEY: không khai báo. CHECK tại CREATE: 1.


### student_profile_term_periods

Nguồn CREATE: `src/main/resources/db/migration/base/V11__t2_student_profiles.sql:33`. Cột: `profile_id VARCHAR(36) NOT NULL`, `term_id VARCHAR(36) NOT NULL`, `ordinal INT NOT NULL`, `start_date DATE NOT NULL`, `end_date DATE NOT NULL`.

PK: profile_id, term_id, ordinal. UNIQUE: không khai báo. FK: profile_id, term_id → student_profile_terms(profile_id, term_id). INDEX/KEY: không khai báo. CHECK tại CREATE: 1.


### student_profile_terms

Nguồn CREATE: `src/main/resources/db/migration/base/V11__t2_student_profiles.sql:19`. Cột: `profile_id VARCHAR(36) NOT NULL`, `term_id VARCHAR(36) NOT NULL`, `school_org_id VARCHAR(36) NOT NULL`, `major_code VARCHAR(64) NULL`, `availability_declared BIT(1) NOT NULL`, `created_at DATETIME(6) NOT NULL`, `updated_at DATETIME(6) NOT NULL`.

PK: profile_id, term_id. UNIQUE: không khai báo. FK: profile_id → student_profiles(id); school_org_id → organizations(id); term_id,school_org_id → terms(id,school_org_id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### student_profiles

Nguồn CREATE: `src/main/resources/db/migration/base/V11__t2_student_profiles.sql:5`. Cột: `id VARCHAR(36) NOT NULL`, `user_id VARCHAR(36) NOT NULL`, `phone VARCHAR(20) NULL`, `cv_file_id VARCHAR(36) NULL`, `skills_declared BIT(1) NOT NULL`, `profile_version BIGINT NOT NULL`, `created_at DATETIME(6) NOT NULL`, `updated_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: UNNAMED(user_id). FK: user_id → users(id); cv_file_id → files(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


| Nguồn thay đổi | Loại / tóm tắt khai báo |
| --- | --- |
| src/main/resources/db/legacy/t4-v30/V30__student_profile_gpa.sql:2 | ALTER TABLE student_profiles ADD COLUMN gpa DECIMAL(3,2) NULL AFTER profile_version |

### student_project_files

Nguồn CREATE: `src/main/resources/db/migration/base/V11__t2_student_profiles.sql:104`. Cột: `project_id VARCHAR(36) NOT NULL`, `ordinal INT NOT NULL`, `file_id VARCHAR(36) NOT NULL`.

PK: project_id, ordinal. UNIQUE: UNNAMED(project_id, file_id). FK: project_id → student_projects(id); file_id → files(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### student_project_skills

Nguồn CREATE: `src/main/resources/db/migration/base/V11__t2_student_profiles.sql:96`. Cột: `project_id VARCHAR(36) NOT NULL`, `ordinal INT NOT NULL`, `skill_code VARCHAR(64) NOT NULL`.

PK: project_id, ordinal. UNIQUE: không khai báo. FK: project_id → student_projects(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### student_projects

Nguồn CREATE: `src/main/resources/db/migration/base/V11__t2_student_profiles.sql:85`. Cột: `id VARCHAR(36) NOT NULL`, `profile_id VARCHAR(36) NOT NULL`, `ordinal INT NOT NULL`, `title VARCHAR(200) NOT NULL`, `description TEXT NOT NULL`, `role VARCHAR(200) NOT NULL`, `url VARCHAR(2048) NULL`.

PK: id. UNIQUE: không khai báo. FK: profile_id → student_profiles(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### student_roster_terms

Nguồn CREATE: `src/main/resources/db/migration/base/V41__student_roster_provisioning.sql:8`. Cột: `roster_id VARCHAR(36) NOT NULL`, `term_id VARCHAR(36) NOT NULL`, `major_code VARCHAR(64) NOT NULL`, `catalog_version VARCHAR(64) NOT NULL`, `cohort_code VARCHAR(64) NULL`, `class_code VARCHAR(64) NULL`, `version BIGINT NOT NULL`.

PK: roster_id,term_id. UNIQUE: không khai báo. FK: roster_id → student_rosters(id); term_id → terms(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 1.


### student_rosters

Nguồn CREATE: `src/main/resources/db/migration/base/V10__student_roster_eligibility.sql:2`. Cột: `id VARCHAR(36) NOT NULL`, `school_org_id VARCHAR(36) NOT NULL`, `student_code VARCHAR(32) NOT NULL`, `user_id VARCHAR(36) NULL`, `full_name VARCHAR(150) NOT NULL`, `email VARCHAR(254) NOT NULL`, `major_code VARCHAR(255) NOT NULL`, `term_code VARCHAR(255) NOT NULL`, `created_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: UNNAMED(school_org_id, student_code); UNNAMED(id,user_id,school_org_id). FK: school_org_id → organizations(id); user_id → users(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


| Nguồn thay đổi | Loại / tóm tắt khai báo |
| --- | --- |
| src/main/resources/db/migration/base/V41__student_roster_provisioning.sql:2 | ALTER TABLE student_rosters MODIFY student_code VARCHAR(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_as_cs NOT NULL, ADD COLUMN version BIGINT NOT NULL DEFAULT 1, ADD CONSTRAINT ck_roster_version CHECK(version BETWEEN 1 AND 9007199254740991), ADD CONSTRAINT uk_student_roster_school_user UNIQUE(school_org_id,user_id) |

### student_semantic_sets

Nguồn CREATE: `src/main/resources/db/migration/base/V44__school_ai_advisory.sql:11`. Cột: `id VARCHAR(36) NOT NULL`, `data_json LONGTEXT NOT NULL`, `expires_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: không khai báo. FK: không khai báo. INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### student_semantic_snapshots

Nguồn CREATE: `src/main/resources/db/migration/base/V44__school_ai_advisory.sql:14`. Cột: `id VARCHAR(36) NOT NULL`, `set_id VARCHAR(36) NOT NULL`, `student_user_id VARCHAR(36) NOT NULL`, `data_json LONGTEXT NOT NULL`.

PK: id. UNIQUE: UNNAMED(set_id,student_user_id). FK: set_id → student_semantic_sets(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### student_snapshot_sets

Nguồn CREATE: `src/main/resources/db/migration/base/V23__student_matching_snapshots.sql:1`. Cột: `id VARCHAR(36) NOT NULL`, `school_org_id VARCHAR(36) NOT NULL`, `term_id VARCHAR(36) NOT NULL`, `data_json JSON NOT NULL`.

PK: id. UNIQUE: không khai báo. FK: term_id,school_org_id → terms(id,school_org_id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### student_term_eligibilities

Nguồn CREATE: `src/main/resources/db/migration/base/V10__student_roster_eligibility.sql:27`. Cột: `id VARCHAR(36) NOT NULL`, `student_roster_id VARCHAR(36) NOT NULL`, `term_code VARCHAR(100) NOT NULL`, `user_id VARCHAR(36) NULL`, `school_org_id VARCHAR(36) NULL`, `term_id VARCHAR(36) NULL`, `version BIGINT NOT NULL`, `approved_by VARCHAR(36) NULL`, `approved_at DATETIME(6) NULL`, `reason_code VARCHAR(64) NULL`, `school_approved BIT(1) NOT NULL`, `created_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: UNNAMED(student_roster_id, term_code); UNNAMED(user_id,term_id). FK: student_roster_id,user_id,school_org_id → student_rosters(id,user_id,school_org_id); term_id,school_org_id,term_code → terms(id,school_org_id,term_code); approved_by → users(id); student_roster_id → student_rosters(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 3.


| Nguồn thay đổi | Loại / tóm tắt khai báo |
| --- | --- |
| src/main/resources/db/migration/base/V58__school_academic_progress.sql:2 | ALTER TABLE student_term_eligibilities ADD COLUMN study_year INT NULL, ADD COLUMN accumulated_credits DECIMAL(7,2) NULL, ADD CONSTRAINT ck_eligibility_study_year CHECK (study_year IS NULL OR study_year BETWEEN 1 AND 12), ADD CONSTRAINT ck_eligibility_credits CHECK (accumulated_credits IS NULL OR accumulated_credits BETWEEN 0 AND 1000) |

### taxonomy_catalog_state

Nguồn CREATE: `src/main/resources/db/migration/base/V12__skill_taxonomy_catalog.sql:1`. Cột: `id INT NOT NULL`, `taxonomy_version BIGINT NOT NULL`, `changed_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: không khai báo. FK: không khai báo. INDEX/KEY: không khai báo. CHECK tại CREATE: 2.


### taxonomy_editor_assignments

Nguồn CREATE: `src/main/resources/db/migration/base/V13__taxonomy_access.sql:10`. Cột: `id VARCHAR(36) NOT NULL`, `user_id VARCHAR(36) NOT NULL`, `decision_ref VARCHAR(128) NOT NULL`, `approved_by_t1 VARCHAR(36) NOT NULL`, `approved_by_t4 VARCHAR(36) NOT NULL`, `valid_from DATETIME(6) NOT NULL`, `valid_until DATETIME(6) NOT NULL`, `revoked_at DATETIME(6) NULL`.

PK: id. UNIQUE: không khai báo. FK: user_id → users(id); approved_by_t1 → users(id); approved_by_t4 → users(id). INDEX/KEY: ix_tax_editor_current(user_id,revoked_at,valid_until). CHECK tại CREATE: 2.


### terms

Nguồn CREATE: `src/main/resources/db/migration/base/V9__term_references.sql:3`. Cột: `id VARCHAR(36) NOT NULL`, `school_org_id VARCHAR(36) NOT NULL`, `term_code VARCHAR(64) NOT NULL`, `start_date DATE NOT NULL`, `end_date DATE NOT NULL`, `status VARCHAR(32) NOT NULL`, `version BIGINT NOT NULL`, `created_at DATETIME(6) NOT NULL`, `updated_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: UNNAMED(school_org_id,term_code); UNNAMED(id,school_org_id); UNNAMED(id,school_org_id,term_code). FK: school_org_id → organizations(id). INDEX/KEY: ix_terms_school_status(school_org_id,status,start_date). CHECK tại CREATE: 3.


### users

Nguồn CREATE: `src/main/resources/db/migration/base/V1__foundation.sql:1`. Cột: `id VARCHAR(36) NOT NULL`, `email VARCHAR(254) NOT NULL`, `password_hash VARCHAR(255) NOT NULL`, `display_name VARCHAR(150) NOT NULL`, `status VARCHAR(32) NOT NULL`, `security_version BIGINT NOT NULL`, `failed_attempts INT NOT NULL`, `locked_until DATETIME(6) NULL`, `created_at DATETIME(6) NOT NULL`, `updated_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: INLINE(email). FK: không khai báo. INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


| Nguồn thay đổi | Loại / tóm tắt khai báo |
| --- | --- |
| src/main/resources/db/migration/base/V7__administration_lock_and_query_indexes.sql:8 | CREATE INDEX |

### verification_tax_checks

Nguồn CREATE: `src/main/resources/db/migration/base/V45__verification_tax_checks.sql:2`. Cột: `id VARCHAR(36) NOT NULL`, `verification_id VARCHAR(36) NOT NULL`, `submission_no INT NOT NULL`, `input_json JSON NOT NULL`, `state VARCHAR(16) NOT NULL`, `attempt_count INT NOT NULL`, `next_attempt_at DATETIME(6) NOT NULL`, `lease_token VARCHAR(36) NULL`, `lease_until DATETIME(6) NULL`, `result_json JSON NULL`, `created_at DATETIME(6) NOT NULL`, `completed_at DATETIME(6) NULL`.

PK: id. UNIQUE: uq_verification_tax_submission(verification_id,submission_no). FK: verification_id → enterprise_verifications(id). INDEX/KEY: uq_verification_tax_submission(verification_id,submission_no); ix_verification_tax_pending(state,next_attempt_at). CHECK tại CREATE: 2.


### workspace_mail_deliveries

Nguồn CREATE: `src/main/resources/db/migration/base/V56__freelance_recruitment.sql:73`. Cột: `id VARCHAR(36) NOT NULL`, `event_id VARCHAR(36) NOT NULL`, `recipient_id VARCHAR(36) NOT NULL`, `recipient_security_version BIGINT NOT NULL`, `state VARCHAR(16) NOT NULL`, `attempt_count INT NOT NULL`, `fence BIGINT NOT NULL`, `lease_token VARCHAR(36) NULL`, `lease_until DATETIME(6) NULL`, `next_at DATETIME(6) NOT NULL`, `error_code VARCHAR(64) NULL`, `version BIGINT NOT NULL`, `created_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: UNNAMED(event_id,recipient_id). FK: event_id → freelance_events(id); recipient_id → users(id). INDEX/KEY: ix_workspace_mail_claim(state,next_at). CHECK tại CREATE: 2.


| Nguồn thay đổi | Loại / tóm tắt khai báo |
| --- | --- |
| src/main/resources/db/migration/base/V57__freelance_delivery_and_workspace_notices.sql:37 | ALTER TABLE workspace_mail_deliveries MODIFY event_id VARCHAR(36) NULL,ADD notice_id VARCHAR(36) NULL, ADD FOREIGN KEY(notice_id) REFERENCES workspace_notice_events(id),ADD UNIQUE(notice_id,recipient_id), ADD CHECK((event_id IS NULL)<>(notice_id IS NULL)) |

### workspace_meeting_admissions

Nguồn CREATE: `src/main/resources/db/migration/base/V53__meeting_media.sql:8`. Cột: `id VARCHAR(36) NOT NULL`, `meeting_id VARCHAR(36) NOT NULL`, `schedule_version BIGINT NOT NULL`, `user_id VARCHAR(36) NOT NULL`, `state VARCHAR(16) NOT NULL`, `version BIGINT NOT NULL`, `requested_at DATETIME(6) NOT NULL`, `approved_at DATETIME(6) NULL`, `expires_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: không khai báo. FK: meeting_id → workspace_meetings(id); user_id → users(id). INDEX/KEY: ix_admission_meeting(meeting_id,schedule_version,user_id,state). CHECK tại CREATE: 1.


### workspace_meeting_events

Nguồn CREATE: `src/main/resources/db/migration/base/V52__meeting_schedules.sql:32`. Cột: `id VARCHAR(36) NOT NULL`, `meeting_id VARCHAR(36) NOT NULL`, `event_type VARCHAR(40) NOT NULL`, `meeting_version BIGINT NOT NULL`, `schedule_version BIGINT NOT NULL`, `actor_id VARCHAR(36) NULL`, `reason_code VARCHAR(64) NULL`, `decision_ref VARCHAR(120) NULL`, `created_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: UNNAMED(meeting_id,meeting_version). FK: meeting_id → workspace_meetings(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### workspace_meeting_identities

Nguồn CREATE: `src/main/resources/db/migration/base/V53__meeting_media.sql:16`. Cột: `identity_ref VARCHAR(64) NOT NULL`, `meeting_id VARCHAR(36) NOT NULL`, `schedule_version BIGINT NOT NULL`, `user_id VARCHAR(36) NOT NULL`, `session_ref VARCHAR(36) NOT NULL`, `security_version BIGINT NOT NULL`, `issued_at DATETIME(6) NOT NULL`, `credential_until DATETIME(6) NOT NULL`, `disabled_at DATETIME(6) NULL`, `revoked_at DATETIME(6) NULL`, `presence VARCHAR(16) NOT NULL`, `presence_at DATETIME(6) NULL`.

PK: identity_ref. UNIQUE: không khai báo. FK: meeting_id → workspace_meetings(id); user_id → users(id). INDEX/KEY: ix_media_identity(meeting_id,user_id,disabled_at); ix_media_session(session_ref). CHECK tại CREATE: 0.


### workspace_meeting_join_receipts

Nguồn CREATE: `src/main/resources/db/migration/base/V53__meeting_media.sql:24`. Cột: `user_id VARCHAR(36) NOT NULL`, `idempotency_key VARCHAR(128) NOT NULL`, `payload_hash CHAR(64) NOT NULL`, `meeting_id VARCHAR(36) NOT NULL`, `identity_ref VARCHAR(64) NOT NULL`, `session_ref VARCHAR(36) NOT NULL`, `schedule_version BIGINT NOT NULL`, `media_fence BIGINT NOT NULL`, `ciphertext TEXT NULL`, `expires_at DATETIME(6) NOT NULL`.

PK: user_id,idempotency_key. UNIQUE: không khai báo. FK: meeting_id → workspace_meetings(id); identity_ref → workspace_meeting_identities(identity_ref). INDEX/KEY: VARCHAR(128). CHECK tại CREATE: 0.


### workspace_meeting_media_jobs

Nguồn CREATE: `src/main/resources/db/migration/base/V53__meeting_media.sql:32`. Cột: `id VARCHAR(36) NOT NULL`, `meeting_id VARCHAR(36) NOT NULL`, `kind VARCHAR(16) NOT NULL`, `target_user VARCHAR(36) NULL`, `media_fence BIGINT NOT NULL`, `schedule_version BIGINT NOT NULL`, `state VARCHAR(16) NOT NULL`, `attempts INT NOT NULL`, `lease_ref VARCHAR(36) NULL`, `lease_until DATETIME(6) NULL`, `next_at DATETIME(6) NOT NULL`, `error_code VARCHAR(64) NULL`, `reason_code VARCHAR(64) NULL`, `decision_ref VARCHAR(120) NULL`, `created_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: không khai báo. FK: meeting_id → workspace_meetings(id). INDEX/KEY: ix_media_job(state,next_at). CHECK tại CREATE: 2.


### workspace_meeting_participants

Nguồn CREATE: `src/main/resources/db/migration/base/V52__meeting_schedules.sql:22`. Cột: `meeting_id VARCHAR(36) NOT NULL`, `schedule_version BIGINT NOT NULL`, `user_id VARCHAR(36) NOT NULL`, `role VARCHAR(16) NOT NULL`, `response VARCHAR(16) NULL`, `suggested_starts_at DATETIME(6) NULL`, `note VARCHAR(500) NULL`, `responded_at DATETIME(6) NULL`.

PK: meeting_id,schedule_version,user_id. UNIQUE: không khai báo. FK: meeting_id,schedule_version → workspace_meeting_schedules(meeting_id,schedule_version); user_id → users(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 2.


| Nguồn thay đổi | Loại / tóm tắt khai báo |
| --- | --- |
| src/main/resources/db/migration/base/V53__meeting_media.sql:7 | ALTER TABLE workspace_meeting_participants ADD removed_at DATETIME(6) NULL |

### workspace_meeting_reminders

Nguồn CREATE: `src/main/resources/db/migration/base/V54__meeting_notifications.sql:6`. Cột: `meeting_id VARCHAR(36) NOT NULL`, `schedule_version BIGINT NOT NULL`, `event_id VARCHAR(36) NOT NULL`, `state VARCHAR(16) NOT NULL`, `due_at DATETIME(6) NOT NULL`.

PK: meeting_id,schedule_version. UNIQUE: INLINE(event_id). FK: meeting_id → workspace_meetings(id). INDEX/KEY: ix_meeting_reminder(state,due_at). CHECK tại CREATE: 1.


### workspace_meeting_responses

Nguồn CREATE: `src/main/resources/db/migration/base/V52__meeting_schedules.sql:39`. Cột: `meeting_id VARCHAR(36) NOT NULL`, `meeting_version BIGINT NOT NULL`, `schedule_version BIGINT NOT NULL`, `user_id VARCHAR(36) NOT NULL`, `response VARCHAR(16) NOT NULL`, `suggested_starts_at DATETIME(6) NULL`, `note VARCHAR(500) NULL`, `responded_at DATETIME(6) NOT NULL`.

PK: meeting_id,meeting_version. UNIQUE: không khai báo. FK: meeting_id,schedule_version → workspace_meeting_schedules(meeting_id,schedule_version); user_id → users(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### workspace_meeting_schedules

Nguồn CREATE: `src/main/resources/db/migration/base/V52__meeting_schedules.sql:15`. Cột: `meeting_id VARCHAR(36) NOT NULL`, `schedule_version BIGINT NOT NULL`, `title VARCHAR(160) NOT NULL`, `starts_at DATETIME(6) NOT NULL`, `ends_at DATETIME(6) NOT NULL`, `host_user_id VARCHAR(36) NOT NULL`, `reason VARCHAR(500) NULL`, `actor_id VARCHAR(36) NOT NULL`, `created_at DATETIME(6) NOT NULL`.

PK: meeting_id,schedule_version. UNIQUE: không khai báo. FK: meeting_id → workspace_meetings(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### workspace_meeting_webhooks

Nguồn CREATE: `src/main/resources/db/migration/base/V53__meeting_media.sql:41`. Cột: `event_id VARCHAR(128) NOT NULL`, `meeting_id VARCHAR(36) NOT NULL`, `event_type VARCHAR(48) NOT NULL`, `occurred_at DATETIME(6) NOT NULL`, `received_at DATETIME(6) NOT NULL`.

PK: event_id. UNIQUE: không khai báo. FK: meeting_id → workspace_meetings(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.


### workspace_meetings

Nguồn CREATE: `src/main/resources/db/migration/base/V52__meeting_schedules.sql:2`. Cột: `id VARCHAR(36) NOT NULL`, `owner_type VARCHAR(32) NOT NULL`, `owner_id VARCHAR(36) NOT NULL`, `organizer_id VARCHAR(36) NOT NULL`, `host_user_id VARCHAR(36) NOT NULL`, `title VARCHAR(160) NOT NULL`, `starts_at DATETIME(6) NOT NULL`, `ends_at DATETIME(6) NOT NULL`, `state VARCHAR(16) NOT NULL`, `schedule_version BIGINT NOT NULL`, `version BIGINT NOT NULL`, `created_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: không khai báo. FK: organizer_id → users(id); host_user_id → users(id). INDEX/KEY: ix_meeting_owner(owner_type,owner_id,starts_at,id). CHECK tại CREATE: 4.


| Nguồn thay đổi | Loại / tóm tắt khai báo |
| --- | --- |
| src/main/resources/db/migration/base/V53__meeting_media.sql:2 | ALTER TABLE workspace_meetings ADD room_ref VARCHAR(64) NULL UNIQUE, ADD media_fence BIGINT NOT NULL DEFAULT 0, ADD media_desired VARCHAR(16) NOT NULL DEFAULT 'ABSENT', ADD media_enforcement VARCHAR(16) NOT NULL DEFAULT 'CONFIRMED' |
| src/main/resources/db/migration/base/V70__meeting_presentation_pin.sql:1 | ALTER TABLE workspace_meetings ADD COLUMN presentation_pin_identity VARCHAR(64) NULL |

### workspace_notice_events

Nguồn CREATE: `src/main/resources/db/migration/base/V57__freelance_delivery_and_workspace_notices.sql:26`. Cột: `id VARCHAR(36) NOT NULL`, `conversation_id VARCHAR(36) NOT NULL`, `kind VARCHAR(16) NOT NULL`, `resource_type VARCHAR(32) NOT NULL`, `resource_id VARCHAR(36) NOT NULL`, `source_version BIGINT NOT NULL`, `schedule_version BIGINT NULL`, `recipient_id VARCHAR(36) NOT NULL`, `bucket_key VARCHAR(100) NOT NULL`, `window_start DATETIME(6) NOT NULL`, `window_end DATETIME(6) NOT NULL`, `created_at DATETIME(6) NOT NULL`.

PK: id. UNIQUE: UNNAMED(recipient_id,bucket_key). FK: conversation_id → collaboration_conversations(id); recipient_id → users(id). INDEX/KEY: VARCHAR(100). CHECK tại CREATE: 1.


### workspace_notice_sources

Nguồn CREATE: `src/main/resources/db/migration/base/V57__freelance_delivery_and_workspace_notices.sql:33`. Cột: `notification_id VARCHAR(36) NOT NULL`, `notice_id VARCHAR(36) NOT NULL`.

PK: notification_id. UNIQUE: không khai báo. FK: notification_id → collaboration_notifications(id); notice_id → workspace_notice_events(id). INDEX/KEY: không khai báo. CHECK tại CREATE: 0.
