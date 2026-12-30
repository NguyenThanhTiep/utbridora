# G0.3 — Database and Data Mapping

Ngày khảo sát: 22/12/2026. Hiện trạng và giới hạn dựa trên [Evidence Register](01_SOURCE_AND_EVIDENCE_REGISTER.md); mọi đề xuất là **DESIGN_V1 / NEEDS_CONFIRMATION**, chưa là SRS, code hoặc phạm vi được duyệt. Trạng thái runtime không được suy từ sự tồn tại source.

## Phạm vi schema đã đọc

Đây là mapping từ code/DDL lịch sử, không phải introspection database. V32 Java convergence dùng lại DDL main submissions/reports; evaluation thuộc lineage week4 và code convergence sau đó, chưa kiểm toàn bộ schema live. Không chạy SQL/migration. Bảng dưới liệt kê **20 bảng có định nghĩa được đọc**; các bảng users/files/audit chỉ tham chiếu từ code, không được tính là đã audit đầy đủ DDL.

| Nhóm / bảng | Column/type chính đã đọc | PK / FK / business key | State / thời gian / version / soft delete | Source of truth / đồng bộ / transform / PII | Evidence |
|---|---|---|---|---|---|
| Student: student_profiles | id,user_id VARCHAR36; profile_version BIGINT; created_at/updated_at DATETIME6 | PK id; UNIQUE user_id; FK users/files | profile_version; created/updated; chưa cột soft-delete trong DDL này | UTB; chỉ map user ref, không sao phone/CV | EVD-085:5–17 |
| Student theo kỳ: student_profile_terms | profile_id,term_id,school_org_id VARCHAR36; major_code | PK profile+term; FK profile/(term,school) | catalog/availability, created/updated; không external ID trong block | UTB school identity; không ghép student bằng tên | EVD-085:19–31 |
| Internship: placements | id/student/school/enterprise/term/demand/cooperation VARCHAR36; date fields | PK id; FK users/terms/org; phiên bản sau có thể thêm business key | state enum CHECK; version BIGINT; effective/approved/cancelled/completed; chưa deleted_at | T5 placement authority; read-only external ref | EVD-086:2–30 |
| Internship case: internship_cases | id/placement_id/student_user_id/term/school/enterprise | PK/FK theo DDL; placement→case projection | WAITING_START/IN_PROGRESS/COMPLETED/TERMINATED/CANCELLED; version | UTB T3 projection; cần current policy trước confirm | EVD-084:4–20 |
| Workspace cohort: internship_cohorts | id/school/enterprise/term/code/version | PK id; FK term/school và enterprise | version; không suy updatedAt nếu không có | UTB; DataFlow chỉ giữ cohort ref nếu cần | EVD-084:44–55 |
| Workspace group: internship_groups | id/cohort_id/code/version | PK id; FK cohort | version; lifecycle theo service | UTB; không tạo nhóm song song | EVD-084:56–64 |
| Group membership: internship_cohort_cases | cohort/case/group | FK cohort/case/group+cohort | membership/current; lịch sử ở bảng riêng chưa map sâu | UTB; không dùng record upload tự cấp group | EVD-084:65–74 |
| Mentor/HR/coordinator: internship_context_assignments | id/kind/user/parent/term/group/case; active BOOL; valid_from/until DATETIME6; version | PK id; FK users/group/case/parent/delegation | CHECK COORDINATOR/HR/MENTOR; valid interval; accepted invitation | UTB authority chain, không sync write | EVD-084:92–123;087 |
| Lecturer mapping | Không có bảng/role LECTURER được xác minh trong tập đọc | Liên hệ school delegation cần xác nhận | UNKNOWN | Không tự map Mentor hoặc coordinator chỉ từ chức danh | EVD-064,066,105 |
| Task: internship_tasks | id/group VARCHAR36; title VARCHAR200; description TEXT; due_at DATETIME6; priority VARCHAR16; version BIGINT | PK id; FK group; INDEX due_at,id | LOW/NORMAL/HIGH; version; due_at không là completedAt | UTB task SoT; giữ current version, không suy lịch sử title | EVD-084:125–137 |
| Assignment: internship_task_assignments | id/task/case/student/current_submission VARCHAR36; state VARCHAR32; version BIGINT | PK id; UNIQUE task+case; FK task/case/user + composite current submission ở V29 | NEW/IN_PROGRESS/SUBMITTED/REVISION_REQUIRED/COMPLETED | UTB workflow; external sourceStatus không ghi trực tiếp | EVD-084:138–150;102 |
| Evidence submission: internship_submissions | id/assignment VARCHAR36; version_no INT; url/note TEXT; submitted_at DATETIME6 | PK id; UNIQUE assignment+version; immutable submission ref | late_flag; chưa updatedAt/soft-delete trong block | UTB; url/file link không chứng minh nội dung đã kiểm | EVD-102:3–23 |
| Evidence files: internship_submission_files | submission_id/file_id VARCHAR36; ordinal INT | PK submission+file; UNIQUE submission+ordinal; FK file/submission | 1–20; không state riêng | UTB binding; không copy file ID sang report | EVD-102:43–52 |
| Submission review: internship_submission_reviews | id/submission/reviewer VARCHAR36; reviewed_version_no INT; verdict VARCHAR32; comment TEXT | PK id; UNIQUE submission; composite FK version | ACCEPT/REQUEST_REVISION; created_at; assignment_version | UTB current Mentor; personal comment giảm PII | EVD-102:25–40 |
| Weekly root: internship_weekly_reports | id/case VARCHAR36; week_start DATE; due_at DATETIME6; current_revision_no INT; version BIGINT | PK id; UNIQUE case+week; FK case | version CAS; Monday CHECK; không createdAt/updatedAt ở DDL block | UTB report SoT; DataFlow chỉ confirmed candidate trước writer | EVD-101:3–16 |
| Weekly revision: internship_weekly_report_revisions | report/revision; report_version BIGINT; completed_work MEDIUMTEXT; difficulties/next_plan TEXT | PK report+revision; FK root | DRAFT/SUBMITTED/REVIEWED; submitted_at + submicro nanos; reason_code | UTB revision; không overwrite submitted history | EVD-101:18–43 |
| Weekly review: internship_weekly_report_reviews | report/revision/reviewer/comment; reviewed_at DATETIME6 | PK report+revision; composite FK revision | review time + nanos; không version riêng trong block | UTB current Mentor writer | EVD-101:45–57 |
| Weekly evidence: internship_weekly_report_files | report_id/revision_no/ordinal_no/file_id | PK report+revision+ordinal; FK revision/files | ordinal1–20; giữ thứ tự | UTB report binding; lineage ngoài cần model riêng | EVD-101:59–68 |
| Evaluation root: internship_evaluations | id/case/current_version/published_version | PK id; UNIQUE case; FK version pointers | version pointers; chưa deleted_at ở block | UTB đánh giá, không lấy commit count làm điểm | EVD-103:17–25/52–56 |
| Evaluation revision: internship_evaluation_versions | evaluation/version/revision/state/template; snapshot_json LONGTEXT; total100 DECIMAL5,2 | PK evaluation+version; FK rubric template+version/user | DRAFT/SUBMITTED/PUBLISHED; created_at; CHECK total0..100 | UTB, nội dung đánh giá không chuyển sang nguồn ngoài | EVD-103:29–50 |
| Enterprise: organizations (JPA entity) | id VARCHAR36; name; type/status enum; created_at Instant | PK id; DDL constraints ngoài phần entity chưa audit | UNIVERSITY/ENTERPRISE; PENDING/VERIFIED/SUSPENDED | UTB organization; source connection tenant ref cần trusted map | EVD-089 |

Đếm 20 bảng: không tính dòng Lecturer UNKNOWN; 19 DDL tables trong nhóm chính và organizations entity. Không suy mọi bảng có external ID/createdAt/updatedAt/soft-delete. Nhóm evidence còn phụ thuộc files/file_bindings/audit_logs được EVD-002/014/028 xác nhận cách dùng nhưng chưa audit đủ DDL. External ID chưa có trong DTO report; phải để ở staging/integration model, không nhồi vào UUID UTB.


## Mô hình trung gian v1.1 — 10 bảng logic, DESIGN_V1

Thay mô hình 9 bảng v1.0 vì staging_record gộp nguồn và lần xử lý chưa biểu đạt reprocess đúng. Không tạo SQL/Flyway. Source of truth: UTB cho task/report/review; DataFlow chỉ nguồn nhập, kết quả xử lý và snapshot chuẩn bị. Không đồng bộ quyền hoặc ghi DB UTB.

| Bảng | Trường / type logic / key | Mutability / source of truth |
|---|---|---|
| source_connection | UUID id; tenant_ref; source_type/label; config_version; enabled; coverage plan JSON version | Operator provision synthetic; row khóa serialize ingest theo connection ở demo |
| source_identity | UUID id; tenant/connection/source_account_id UNIQUE; student/case refs; mapping_version; granted/confirmed actor/time | Mapping được cấp trước, SV accept trong grant; thay version không sửa lịch sử |
| ingestion_batch | UUID id/run_id; parent_run_id; tenant/connection; schema/rule versions; declared_chunks/EOF; state; counters; timestamps | Một run/batch có declared input; retry cùng run, reprocess run mới có parent |
| source_record | UUID id; connection; external_id/revision; raw_hash của payload nguồn (khác file_hash toàn upload); raw_ref; original_locator; captured_at; first_batch; source values | Nội dung bất biến; key UNIQUE tenant+connection+external_id+revision+raw_hash; revision conflict giữ variant |
| processing_result | UUID id; source_record_id FK nullable cho invalid chưa có ID; error key batch+locator+signature; processing_signature; normalized JSON; output_hash; errors JSON gồm row/field/code/raw_value_ref; created_at | UNIQUE source_record_id+processing_signature khi sourceID có; lỗi chưa ID dùng UNIQUE batch+locator+signature; immutable; validation/schema/transform version nằm signature |
| work_item | UUID id; tenant/case; shared_reference; selected values; link_version; quality/coverage JSON | Candidate mutable dưới CAS; không là Task chính thức; rule set cố định v1 |
| work_evidence | work_item_id FK; processing_result_id FK; relation/link_version; actor/time | Liên kết có version/audit, không sửa source/result; nhiều evidence một work |
| confirmed_weekly_snapshot | UUID id; tenant/case/week/version; selected result/sourceIDs+values+raw hash/locator; version vector; confirmed actor/time/hash | Immutable; tham chiếu processing_result cụ thể, không đọc work_item mới để tái tạo lịch sử |
| ingest_receipt | tenant/connection/batch/chunk UNIQUE; request_hash; commit status/time; source/result IDs và occurrence locators gồm duplicates; counters; bounded error refs | ACK chỉ từ receipt đã commit; receipt không là processor status |
| audit_log | UUID id; scoped actor/action/target/time; old/new versions; availability/tombstone events; export event | Append-only metadata; gộp export_history, không chứa credential hoặc raw đầy đủ |

UUID/type JSON là lựa chọn sơ bộ, không tuyên bố mapping JPA/SQL đã triển khai. Các FK đề xuất đều tenant-scoped ở backend/constraint sau này; createdAt UTC kèm timezone gốc, version explicit. Raw bytes ở controlled store có quota; row/field error giữ raw value cần thiết hoặc rawRef+locator, không dựa attribute ngắn. Availability/tombstone là metadata riêng trong audit/projection, **không update nội dung source/result/snapshot bất biến**. Retention tham chiếu phải xử lý nhất quán, không hard-delete row mà snapshot còn dùng.

## Ba định danh và retry / reprocess

| Khái niệm | Định danh | Quy tắc |
|---|---|---|
| Source version | tenant+connection+externalId+externalRevision+rawHash | rawHash không thay business identity; cùng externalId/revision khác hash tạo variant có conflict, chặn chọn cho confirm đến khi resolve |
| Processing version | sourceRecordId+processing Signature(schemaVersion, transformVersion, validationVersion) | Retry cùng signature dùng lại result; cùng signature nhưng outputHash khác là PROCESSING_CONFLICT, không overwrite; đổi version tạo result mới |
| Confirmed snapshot | case+week+snapshotVersion; selected immutable result IDs + selected values | Confirm kiểm version vector; reprocess/source change tạo candidate STALE mới, snapshot cũ giữ nguyên |

pipelineVersion/runId ghi lineage, không tự tạo hoạt động mới. Replay cùng version là gửi lại nguồn/kết quả cùng khóa; **ba lần replay không tăng distinct source/result/work**. Reprocess là run mới có parentRunId, chọn rule version mới; có thể tăng processingResultCount nhưng không tự tăng workItemCount hoặc đổi confirmed snapshot. Sửa file tạo source version mới, không chỉnh trực tiếp raw row cũ.

## Transaction duy nhất — Spring internal ingest service

Chọn API-109 Spring ingest service cho records + processing results + receipt + batch counters + audit **trong cùng một transaction DB DataFlow mỗi chunk**. NiFi InvokeHTTP là caller; không PutDatabaseRecord vào các bảng này trong P0. Service identity được backend kiểm tenant/connection, request size, expiry/revoke trước transaction; khoản 12 h atomic ingest đã tính ở scope.

Trình tự đề xuất: kiểm grant → khóa source_connection row (serialize demo, giới hạn throughput được công khai) → tra receipt key → nếu trùng requestHash trả receipt cũ, khác hash trả 409 → kiểm nguồn/result và phân loại từng occurrence cũ/mới/lỗi → insert có kiểm soát rows mới + immutable results/errors → receipt+counters+audit → commit → trả ACK. UNIQUE DB là hàng rào cuối chống race, không dùng exception UNIQUE để rollback cả chunk trộn cũ/mới. Validation lỗi business được lưu như kết quả terminal, không ném exception phá record hợp lệ; lỗi hạ tầng trước commit rollback toàn bộ chunk và retry đúng request. Trường hợp race ngoài dự kiến rollback+retry transaction có giới hạn sau phân loại lại, không bỏ record mới.

Same external ID/revision khác rawHash: connection lock bảo đảm phát hiện variant song song, giữ cả raw variants, gắn REVISION_PAYLOAD_CONFLICT cho identity đó; mọi bản liên quan bị chặn chọn cho snapshot mới tới quyết định rõ. Result đang được snapshot cũ tham chiếu không đổi. Counter conflict là nhãn chồng, không một bucket cộng thêm.

**Counters per receipt:** inputOccurrences = newAccepted + duplicateAccepted + rejected (ba nhóm rời nhau). processingCreated đếm riêng, conflictFlagged đếm nhãn trên source được lưu; không cộng chúng vào tổng input. Ví dụ 5 input =2 new+2 duplicate+1 rejected, trong2 new có 1 conflict → vẫn 5 input, không6. distinct work count tính sau linking, không lấy source count.

Chunk COMMITTED không đồng nghĩa batch COMPLETE. Batch chỉ terminal khi có declared total Chunks + EOF, đủ mọi receipt chunk và mọi occurrence terminal (valid/invalid/conflict có thống kê). Thiếu chunk, mất ACK hoặc queue chưa drain → PROCESSING/PARTIAL, không báo nguồn đủ; checkpoint chỉ sau toàn batch đủ receipt và coverage được đối chiếu.

| Failure case | Expected result / TC dự kiến |
|---|---|
| 2 duplicate+2 new+1 invalid trong chunk | 2 nguồn mới và full errors được commit cùng receipt; không rollback vì duplicate; TC-013 |
| Lỗi DB trước commit | Không source/result/receipt/counter mới tồn tại; retry cùng key an toàn; TC-013 |
| Commit thành công, mất ACK | Lookup/retry trả receipt cũ; counter/work không tăng; TC-007/013 |
| Hai request cùng batch/chunk đồng thời | Khóa connection + receipt UNIQUE: chỉ một commit hiệu lực, cùng hash nhận cùng receipt; khác hash 409; TC-013 |
| Replay 3 lần cùng version | Source/result/work counts không đổi; thêm audit/run attempt hợp lệ; TC-007 |
| Reprocess cùng raw với validation v2 | Run có parent, result mới immutable; confirmed v1 vẫn tham chiếu v1; TC-014 |
| Cùng revision/payload khác | Giữ variant+conflict, không overwrite/auto-merge; TC-014 |
| Chunk 1/3 xong | Receipt chunk 1 COMMITTED nhưng batch chưa COMPLETE; TC-013 |

## ERD đề xuất

```mermaid
erDiagram
 SOURCE_CONNECTION ||--o{ SOURCE_IDENTITY : grants
 SOURCE_CONNECTION ||--o{ INGESTION_BATCH : runs
 SOURCE_CONNECTION ||--o{ SOURCE_RECORD : owns
 INGESTION_BATCH ||--o{ INGEST_RECEIPT : commits
 SOURCE_RECORD |o--o{ PROCESSING_RESULT : versions
 WORK_ITEM ||--o{ WORK_EVIDENCE : links
 PROCESSING_RESULT ||--o{ WORK_EVIDENCE : supports
 PROCESSING_RESULT }o--o{ CONFIRMED_WEEKLY_SNAPSHOT : selected_in
 CONFIRMED_WEEKLY_SNAPSHOT ||--o{ AUDIT_LOG : exported_or_accessed
```

Mermaid biểu diễn quan hệ logic, không là schema đã migrate. FK receipt→source/result có thể lưu list ID schema-versioned ở MVP, chưa thiết kế SQL join table. Retention và MISSING_CONTENT ở [NiFi](09_NIFI_FEASIBILITY_AND_PIPELINES.md); rule quyết định và version confirm ở [SRS Input](16_SRS_INPUT_AND_TRACEABILITY.md). DEC-008/010/014/015/020 đều chờ duyệt.


## Làm rõ counters và version khi export

newAccepted/duplicateAccepted là **phân loại occurrence được chấp nhận vào xử lý**, theo key sourceRecordId+processingSignature; không phải số physical source rows insert hoặc số công việc. Invalid result thuộc rejected dù raw/source có ID vẫn được giữ để truy nguyên. newAccepted là accepted result mới; duplicateAccepted là accepted result cùng key đã có; rejected là record không đạt validation. Ba bucket rời nhau; sourceRowsCreated và processingCreated là số insert riêng, có thể gồm raw/result invalid. Ví dụ 2newAccepted+2duplicateAccepted+1missing-ID rejected =5input; raw source mới2, error result vẫn lưu. Nếu rejected có stable ID nhưng sai ngày, có thể raw source mới3, **không đổi total5**. Same-revision variant có thể được ingest và gắn conflict chồng, vẫn chặn chọn để confirm; “accepted ingest” không là xác minh nội dung hoặc cho phép nộp report.

work_item giữ candidate/dataSelectionVersion, tăng khi tập dữ liệu ứng viên/selected source-head thay đổi trong case. Confirm kiểm version này cùng selected source/result IDs, authEpoch, mapping/link/coverage/rule versions. Quality conflict là projection trên variants/links, không update ngược immutable source/result đang được snapshot tham chiếu.

Export snapshot lịch sử: luôn kiểm quyền DF hiện hành, authEpoch và mapping/link binding còn phù hợp; thay ownership/grant/mapping/link → block để rà lại, không tự chuyển chủ. Chỉ nguồn/result/rule mới đến tạo candidate mới thì được export snapshot cũ **nếu quyền/binding vẫn hợp lệ**, dùng đúng frozen IDs+selected values+rule versions, kèm stale/availability notice. Không so snapshot cũ với current work_item rồi trộn dữ liệu mới vào lịch sử. Snapshot/export không tự nhận UTB revoke khi không có adapter.
