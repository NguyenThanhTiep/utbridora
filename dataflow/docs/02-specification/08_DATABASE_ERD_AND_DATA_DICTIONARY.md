> **G0.4C — Approved corrections and planning baseline / 23-12-2026.** Current corrections and decisions are recorded in the G0.4C section at the end and in [implementation planning](../03-implementation-plan/README.md). Non-conflicting v1.2 content remains inherited; conflicting v1.2 statements are historical. Application/runtime verification: NOT_RUN.

# Database ERD and data dictionary

| Thuộc tính | Giá trị |
|---|---|
| Document ID | DF-DOC-09 |
| Version / date | 1.2 / 23/12/2026 |
| Status | CURRENT_SPECIFICATION — G0.4B-R2 v1.2; RUNTIME_VERIFICATION = NOT_RUN |
| Purpose / scope | Nguồn chuẩn 11 logical tables; typed records, constraints và ownership; không SQL/migration thực thi. |
| Approved baseline | G4AR1-DEC-001–008; USER_CONFIRMED, trừ DEC-004 là USER_CONFIRMED_AS_DESIGN_BASELINE |
| Related documents | [Điều hướng](README.md), [Approved baseline](01_APPROVED_DECISION_BASELINE.md), [RTM](15_REQUIREMENTS_TRACEABILITY_MATRIX.md) |
| Assumptions | NEEDS_RUNTIME_VERIFICATION: Gate A/B; mọi ngưỡng hiệu năng là DESIGN_TARGET_NOT_BENCHMARKED |

## Common columns và ownership

Đề xuất MySQL InnoDB/utf8mb4 tương thích baseline; chưa tạo database hoặc migration. Mọi bảng có id CHAR(36) UUID PK NN server-generated; scope_key VARCHAR(180) ASCII NN chứa ROOT UUID hoặc SYSTEM cho preauth audit; version BIGINT NN default 1; created_at/updated_at DATETIME(6) UTC NN server clock. Immutable rows giữ version=1/updated_at=created_at; mutable rows CAS expectedVersion. Native JSON dùng schema cụ thể nêu dưới, không generic payload blob. Defaults [] là array rỗng, không chuỗi. Nếu column không ghi nullable thì NN theo kind contract; không có default tự suy ngoài các giá trị đã nêu. ROOT.week_start required và child/run/work/snapshot week phải khớp.

DF sở hữu tất cả 11 bảng. subject/case/term/org/report/reviewer refs từ UTB là **external references, không cross-database FK**. Mọi FK DF phải cùng scope, connection và đúng discriminator kind; application checks trong TX bổ sung điều không biểu diễn được bằng CHECK/FK, Gate A phải thử bypass/sai scope. Không password/secret plaintext/business credential; credential_ref chỉ alias cấu hình bảo vệ.

ROOT CASE_SCOPE trong source_connection là aggregate lock cho một case/tuần; hai child JOURNAL/TASK lưu source-specific grants/schema. Đây là ba rows cố định, không bảng thứ 12 hoặc multi-tenant admin. Ingest/confirm lock ROOT trước rồi run/work theo thứ tự UUID ổn định để serialize candidate/mapping/link/coverage vector, tránh confirm race.

## Logical ERD — TO_BE

~~~mermaid
erDiagram
 source_connection ||--o{ source_connection : scope_children
 source_connection ||--o{ source_identity : maps
 source_connection ||--o{ ingestion_batch : receives
 ingestion_batch ||--o{ source_record : observes
 source_record ||--o{ source_record : file_version_occurrence
 source_record ||--o{ processing_result : yields
 processing_result ||--o{ work_evidence : supports
 work_item ||--o{ work_evidence : links
 source_connection ||--o{ work_item : scopes
 source_connection ||--o{ confirmed_weekly_snapshot : confirms
 ingestion_batch ||--o{ ingest_receipt : commits
 confirmed_weekly_snapshot ||--o{ report_sync : hands_off
 report_sync ||--o{ report_sync : command_observations
 source_connection ||--o{ audit_log : scope_events
 source_connection {
  string id PK
  string parent_connection_id FK
  string kind
  long candidate_version
 }
 source_identity {
  string id PK
  string connection_id FK
  string external_account_id
 }
 ingestion_batch {
  string id PK
  string connection_id FK
  string file_generation
  int chunk_count
 }
 source_record {
  string id PK
  string run_id FK
  string raw_file_id FK
  string source_version_id FK
  string record_kind
 }
 processing_result {
  string id PK
  string source_version_id FK
  string occurrence_id FK
 }
 work_item {
  string id PK
  string scope_connection_id FK
  string work_ref
 }
 work_evidence {
  string id PK
  string work_id FK
  string result_id FK
 }
 confirmed_weekly_snapshot {
  string id PK
  string scope_connection_id FK
  string confirmation_key
 }
 ingest_receipt {
  string id PK
  string run_id FK
  int chunk_seq
 }
 audit_log {
  string id PK
  string event_key
  string correlation_id
 }
 report_sync {
  string id PK
  string parent_sync_id FK
  string snapshot_id FK
  string sync_key
 }
~~~

audit_log liên hệ scope bằng scope_key/app validation, preauth SYSTEM scope không có connection FK bắt buộc; đường ERD thể hiện ownership logical. Snapshot selected IDs tham chiếu bằng typed manifest và kiểm trước freeze, không FK giả vào từng phần tử JSON.

## Data dictionary

NN = not null; nullable = được null đúng kind; mọi type/constraint dưới đây là thiết kế, không DDL đã chạy. Lists fields cùng dấu / có cùng type/nullability được nêu. Mỗi related FR được suy từ registry SRS ở cuối mỗi bảng.

### DF-DB-001 — source_connection

| Thuộc tính | Đặc tả |
|---|---|
| Purpose / owner | Root CASE_SCOPE và hai child JOURNAL/TASK; scope lock/version owner; DataFlow |
| PK / common fields | id + scope_key/version/created_at/updated_at theo common dictionary |
| Columns / types / null / defaults | kind enum NN; parent_connection_id UUID nullable self-FK; subject_ref/case_ref/term_ref/school_ref/enterprise_ref UUID NN; source_system/project_ref VARCHAR(128) nullable theo kind; week_start date required tại ROOT, child inherit; state ACTIVE/REVOKED/CLOSED NN default ACTIVE; schema_version VARCHAR(32); candidate_version/mapping_version/link_version/coverage_version bigint chỉ ROOT; rule_version VARCHAR(64); credential_ref VARCHAR(128) nullable chỉ là config alias |
| FK / relationship / unique / index | Unique generated root_case_week_key chỉ ROOT theo case_ref+week_start, bảo đảm một ROOT/case/week; child(scope_key,kind,parent); index case_ref/state. CHECK ROOT parent null; child parent-kind/scope kiểm composite FK + application TX, không CHECK subquery; root versions required, child versions null |
| Concurrency / lifecycle / retention | Config rows mutable CAS; lock ROOT trước ingest/confirm; revoke chặn request mới. Metadata demo ≥ 14 ngày; không secret |
| Data classification | Internal scope refs và confidential synthetic work text; không credential |
| Example synthetic row | ROOT scope An/case tuần; child A journal và child B task |
| Related API | Config/internal validation; API 001/002/005/007/009/010 |
| Related requirements | DF-FR-001, DF-FR-007, DF-FR-012, DF-FR-014, DF-FR-015, DF-FR-030 |

### DF-DB-002 — source_identity

| Thuộc tính | Đặc tả |
|---|---|
| Purpose / owner | Alias nguồn → canonical subject trong fixed scope; DataFlow |
| PK / common fields | id + scope_key/version/created_at/updated_at theo common dictionary |
| Columns / types / null / defaults | connection_id UUID NN FK child; external_account_id VARCHAR(128) NN; subject_ref UUID NN; mapping_version bigint NN; state ACTIVE/RETIRED NN; verified_by VARCHAR(128) NN; verified_at datetime(6) NN; retired_at nullable |
| FK / relationship / unique / index | Unique(connection_id,external_account_id,mapping_version); một active alias qua active_alias_key generated nullable unique; index subject_ref/state |
| Concurrency / lifecycle / retention | Append mapping history; sửa phải bump ROOT mapping/candidate versions; không UI dynamic mapping P0; retention ≥ 14 ngày |
| Data classification | Internal scope refs và confidential synthetic work text; không credential |
| Example synthetic row | AN01 trên A, TASK-AN trên B đều map An |
| Related API | API 005/007/009/010 |
| Related requirements | DF-FR-007, DF-FR-014, DF-FR-015 |

### DF-DB-003 — ingestion_batch

| Thuộc tính | Đặc tả |
|---|---|
| Purpose / owner | Một processing run cho một file generation và manifest; DataFlow |
| PK / common fields | id + scope_key/version/created_at/updated_at theo common dictionary |
| Columns / types / null / defaults | connection_id UUID NN FK child; file_generation UUID NN; generation_no bigint NN server-increasing per connection; business_week date NN; parent_run_id UUID nullable self-FK deferred; schema_version/normalization_version/rule_version VARCHAR(64) NN; record_count/chunk_count int nullable nếu malformed; eof boolean NN default false; manifest JSON typed chunkSeq→chunkKey/ordinalRange NN; state PREPARING/PREPARED/PARTIAL/COMPLETE/QUARANTINED/FAILED NN; terminal_count/accepted_count/duplicate_count/invalid_count int NN default 0; replay_request_id UUID nullable deferred |
| FK / relationship / unique / index | Unique(scope_key,connection_id,file_generation); optional replay_request_id unique nếu có; CHECK counts≥0/terminal=accepted+duplicate+invalid; COMPLETE local eof/counts CHECK, đủ receipt kiểm aggregate trong Spring TX; index state/created_at |
| Concurrency / lifecycle / retention | Mutable state/counters bằng TX; manifest immutable sau PREPARED; one-file max 200; ≥ 14 ngày metadata |
| Data classification | Internal scope refs và confidential synthetic work text; không credential |
| Example synthetic row | Run A g01 có 11 occurrences/1 chunk; run B g01 có 9/1 chunk |
| Related API | API 005/009/010 |
| Related requirements | DF-FR-002, DF-FR-003, DF-FR-004, DF-FR-005, DF-FR-008, DF-FR-012, DF-FR-025, DF-FR-026, DF-FR-028, DF-FR-030, DF-FR-031 |

### DF-DB-004 — source_record

| Thuộc tính | Đặc tả |
|---|---|
| Purpose / owner | RAW_FILE / SOURCE_VERSION / OCCURRENCE có schema riêng; DataFlow |
| PK / common fields | id + scope_key/version/created_at/updated_at theo common dictionary |
| Columns / types / null / defaults | record_kind enum NN; connection_id UUID NN FK; run_id UUID nullable FK; raw_file_id UUID nullable self-FK; source_version_id UUID nullable self-FK; external_id VARCHAR(128) nullable; source_revision VARCHAR(64) nullable; payload_hash CHAR(64) nullable; raw_hash CHAR(64) nullable; raw_ref VARCHAR(256) nullable; generation UUID nullable; file_name VARCHAR(180) nullable; source_format CSV/JSON nullable; byte_size int nullable; original_headers JSON string[] nullable; ordinal int nullable; physical_start_line int nullable; json_pointer VARCHAR(512) nullable; original_cells JSON closed field map nullable; occurrence_state PENDING/VALID/INVALID/DUPLICATE nullable; availability AVAILABLE/MISSING_CONTENT nullable |
| FK / relationship / unique / index | RAW_FILE: run/raw/hash/ref/generation/name/size required. SOURCE_VERSION: external/revision/payload required, UQ(connection,external,revision,payload). OCCURRENCE: raw_file/ordinal/original_cells required, UQ(raw_file_id,ordinal); sourceVersion null chỉ khi pending/invalid. Self-FK phải đúng kind/scope |
| Concurrency / lifecycle / retention | Raw/source payload và locator immutable; occurrence_state/source_version_id finalize once trong ingest TX; availability là metadata raw riêng. Raw bytes 7 ngày, metadata≥14 |
| Data classification | Internal scope refs và confidential synthetic work text; không credential |
| Example synthetic row | RAW_FILE journal g01; OCCURRENCE O17 ordinal 9 không sourceVersion; SOURCE_VERSION J42/r1 dùng lại cho O13 |
| Related API | API 005/009/010 |
| Related requirements | DF-FR-002, DF-FR-003, DF-FR-004, DF-FR-005, DF-FR-006, DF-FR-007, DF-FR-008, DF-FR-009, DF-FR-012, DF-FR-026, DF-FR-027, DF-FR-030 |

### DF-DB-005 — processing_result

| Thuộc tính | Đặc tả |
|---|---|
| Purpose / owner | Immutable valid-source result hoặc invalid-occurrence error result; DataFlow |
| PK / common fields | id + scope_key/version/created_at/updated_at theo common dictionary |
| Columns / types / null / defaults | target_kind SOURCE_VERSION/INVALID_OCCURRENCE NN; source_version_id UUID nullable FK; occurrence_id UUID nullable FK; processing_signature VARCHAR(128) NN; work_ref VARCHAR(64) nullable; title VARCHAR(200) nullable; normalized_status OPEN/IN_PROGRESS/DONE nullable; work_date date nullable; activity_at datetime(6) nullable; normalized_details VARCHAR(2000) nullable; primary_status VALID/INVALID/UNMATCHED NN; field_errors JSON typed array NN default[]; warning_codes JSON string[] NN default[] |
| FK / relationship / unique / index | Exactly one target FK; UQ(source_version_id,processing_signature) và UQ(occurrence_id,processing_signature); error entry fieldPath/code/severity/rawValueRef; index work_ref/primary_status |
| Concurrency / lifecycle / retention | Append only, không sửa result cũ khi rule mới; cross-source conflicts là reconciliation flags ngoài intrinsic result; ≥14 ngày |
| Data classification | Internal scope refs và confidential synthetic work text; không credential |
| Example synthetic row | Result O17 INVALID, field workDate/code DF_DATE_INVALID; valid J42 result reused |
| Related API | API 005/010 |
| Related requirements | DF-FR-002, DF-FR-003, DF-FR-004, DF-FR-005, DF-FR-006, DF-FR-007, DF-FR-008, DF-FR-009, DF-FR-010, DF-FR-012, DF-FR-013, DF-FR-026, DF-FR-027 |

### DF-DB-006 — work_item

| Thuộc tính | Đặc tả |
|---|---|
| Purpose / owner | Canonical candidate work P0, không UTB Task owner; DataFlow |
| PK / common fields | id + scope_key/version/created_at/updated_at theo common dictionary |
| Columns / types / null / defaults | scope_connection_id UUID NN FK ROOT; work_ref VARCHAR(64) NN; week_start date NN; title VARCHAR(200) NN; selected_status OPEN/IN_PROGRESS/DONE NN; decision_version bigint NN; resolution_state UNRESOLVED/RESOLVED/NONE NN; selected boolean NN default true; exclusion_reason VARCHAR(500) nullable; last_actor_ref UUID nullable; last_reason VARCHAR(500) nullable |
| FK / relationship / unique / index | Unique(scope_key,week_start,work_ref); index selected/resolution_state. Case/week lấy từ ROOT; manual title similarity không unique proof |
| Concurrency / lifecycle / retention | Mutable CAS trong ROOT lock; status resolution dùng work version. selected/decision_version/exclusion_reason là cache, selection authority là snapshot events ở R05; audit/link history giữ riêng. Bump candidate version; ≥14 ngày |
| Data classification | Internal scope refs và confidential synthetic work text; không credential |
| Example synthetic row | W42 selected_status IN_PROGRESS sau confirm, raw journal DONE không đổi |
| Related API | API 005/007/010 |
| Related requirements | DF-FR-009, DF-FR-010, DF-FR-011, DF-FR-012, DF-FR-013, DF-FR-014, DF-FR-015, DF-FR-027 |

### DF-DB-007 — work_evidence

| Thuộc tính | Đặc tả |
|---|---|
| Purpose / owner | Versioned primary work link/selection và conflict metadata; DataFlow |
| PK / common fields | id + scope_key/version/created_at/updated_at theo common dictionary |
| Columns / types / null / defaults | work_id UUID NN FK; result_id UUID NN FK; link_version bigint NN; link_state ACTIVE/RETIRED NN; link_kind EXACT/MANUAL NN; selected boolean NN; decision_version bigint NN; decision EXCLUDE/RESTORE/INCLUDE/LINK NN; reason VARCHAR(500) nullable; actor_ref UUID nullable; decided_at datetime(6) NN; conflict_group_key VARCHAR(128) nullable; conflict_codes JSON string[] NN default[]; resolution_state NONE/UNRESOLVED/RESOLVED NN |
| FK / relationship / unique / index | UQ(work_id,result_id,link_version); generated active_result_key=result_id chỉ ACTIVE, UQ(scope_key,active_result_key) cho một primary work/evidence P0; index conflict_group_key/link_state |
| Concurrency / lifecycle / retention | Append decision/link history, retire current row trong TX; một work nhiều evidence, chỉ một active primary work/evidence P0. Không raw overwrite; ≥14 ngày |
| Data classification | Internal scope refs và confidential synthetic work text; không credential |
| Example synthetic row | W42 có hai links và C1/C2 trong cùng group; W47 excluded giữ links/history |
| Related API | API 005/007/010 |
| Related requirements | DF-FR-009, DF-FR-010, DF-FR-011, DF-FR-012, DF-FR-013, DF-FR-014, DF-FR-015, DF-FR-027 |

### DF-DB-008 — confirmed_weekly_snapshot

| Thuộc tính | Đặc tả |
|---|---|
| Purpose / owner | Frozen confirmation plan, selected values và lineage; DataFlow |
| PK / common fields | id + scope_key/version/created_at/updated_at theo common dictionary |
| Columns / types / null / defaults | scope_connection_id UUID NN FK ROOT; week_start date NN; snapshot_version bigint NN; confirmation_key UUID NN; request_hash CHAR(64) NN; confirmed_by UUID NN; confirmed_at datetime(6) NN; snapshot_kind REPORT_READY/DECISION_ONLY NN; input_vector JSON VersionVector NN; applied_vector JSON VersionVector NN; selected_works JSON WorkSnapshot[] NN; selected_results JSON UUID[] NN; evidence_manifest JSON EvidenceSnapshot[] NN; decisions JSON ConfirmedDecisions NN; coverage JSON per-source manifest states NN; warnings JSON string[] NN; completed_work text nullable; difficulties text nullable; next_plan text nullable; evidence_file_ids JSON UUID[] nullable theo snapshot_kind |
| FK / relationship / unique / index | UQ(scope_key,confirmation_key); UQ(scope_key,week_start,snapshot_version); selected results unique/no invalid; length constraints theo canonical projection; request hash ngoài key |
| Concurrency / lifecycle / retention | Payload append only. input_vector là trước plan, applied_vector là sau atomic decisions; mutation state sau đó không sửa snapshot. ≥14 ngày và không purge khi command pending |
| Data classification | Internal scope refs và confidential synthetic work text; không credential |
| Example synthetic row | S1:5 works/10 evidence, W42 resolution và W47 reason frozen |
| Related API | API 005/006/007 |
| Related requirements | DF-FR-009, DF-FR-010, DF-FR-011, DF-FR-014, DF-FR-015, DF-FR-016, DF-FR-017, DF-FR-018, DF-FR-019, DF-FR-024, DF-FR-027, DF-FR-029 |

### DF-DB-009 — ingest_receipt

| Thuộc tính | Đặc tả |
|---|---|
| Purpose / owner | PREPARE/chunk receipts durable cùng effect; DataFlow |
| PK / common fields | id + scope_key/version/created_at/updated_at theo common dictionary |
| Columns / types / null / defaults | connection_id UUID NN FK; run_id UUID NN FK; receipt_kind PREPARE/CHUNK NN; chunk_seq int NN; chunk_key UUID NN; request_hash CHAR(64) NN; state PREPARED/COMMITTED/FILE_ERROR NN; http_status int NN; response_ref UUID nullable FK RAW_FILE; response_json JSON ChunkReceipt nullable; accepted/duplicate/invalid/terminal_count int NN default 0; committed_at datetime(6) NN |
| FK / relationship / unique / index | UQ(scope_key,connection_id,run_id,chunk_seq); PREPARE seq=-1, CHUNK seq≥0; CHUNK key khớp manifest. PREPARE response_ref required, CHUNK response_json ≤4KiB required; hash không thuộc UQ |
| Concurrency / lifecycle / retention | Append only except operational availability; same key replay không counter/effect mới. PREPARE rebuild array từ immutable occurrence cells + manifest, không lưu array lớn vào chunk receipt. ≥14 ngày |
| Data classification | Internal scope refs và confidential synthetic work text; không credential |
| Example synthetic row | PREPARE A seq -1 riêng; CHUNK A seq 0 có 11 terminal:6 valid/2 duplicate/3 invalid |
| Related API | API 009/010 |
| Related requirements | DF-FR-002, DF-FR-003, DF-FR-005, DF-FR-006, DF-FR-008, DF-FR-025, DF-FR-026, DF-FR-028, DF-FR-030, DF-FR-031 |

**Availability bổ sung ngày26/12/2026 — G3A-FIX03-DEC-001 USER_CONFIRMED:** [cửa sổ replay14ngày cố định](../03-implementation-plan/00_APPROVED_IMPLEMENTATION_BASELINE.md#g3a-fix03-receipt-policy) dùng `committed_at` của từng PREPARE/CHUNK; đây là DATETIME(6) UTC persist cùng transaction, không phải physical COMMIT ACK timestamp. `expiresAt=committed_at+14×24h`; Clock phía server so sánh microsecond, tại/sau biên trả409 `DF_MISSING_CONTENT`/`RECEIPT_EXPIRED`, retryable=false sau current authority/immutable proof. Logic đọc không sửa row/body/key/hash/version/timestamps, không thêm expiry marker/enum/V4/backfill; CHUNK response_json vẫn NOT NULL theo V3 CHECK, PREPARE dùng response_ref như cũ. Timestamp thiếu/hỏng/out-of-range fail-closed, không reset tuổi khi tạo bean/khởi động phiên bản mới. Không có TTL config/request hoặc cơ chế chống host clock rollback mặc định.

“≥14ngày metadata” trong dictionary/retention proposal là retention vật lý tối thiểu, không cấp quyền purge khi logical expiry và không gia hạn cửa sổ phục vụ replay. Cleanup payload/tombstone/races vẫn T010 NOT_RUN. Expiry receipt không expire run/raw/connection/slot khác; MANIFEST_CHECK không có TTL receipt. Nội dung chưa xác định tại FIX02 được quyết định mới này thay thế; schema và lịch sử giữ nguyên.

### DF-DB-010 — audit_log

| Thuộc tính | Đặc tả |
|---|---|
| Purpose / owner | Append effect/attempt/denied events có scope và reason; DataFlow |
| PK / common fields | id + scope_key/version/created_at/updated_at theo common dictionary |
| Columns / types / null / defaults | event_key UUID NN; event_type VARCHAR(64) NN; actor_type USER/SERVICE/OPERATOR/ANONYMOUS NN; actor_ref VARCHAR(128) nullable chỉ anonymous; resource_kind VARCHAR(32) NN; resource_ref VARCHAR(128) nullable; correlation_id UUID NN; reason VARCHAR(500) nullable; old_version/new_version bigint nullable; old_state/new_state VARCHAR(64) nullable; old_value_ref/new_value_ref VARCHAR(256) nullable; event_at datetime(6) NN; outcome SUCCESS/DENIED/FAILED/PENDING NN |
| FK / relationship / unique / index | UQ(event_key); index(scope_key,event_at), correlation_id, resource_kind/ref. Preauth denied dùng SYSTEM scope, không lộ target existence |
| Concurrency / lifecycle / retention | Append only; business effect audit cùng TX, attempts/denied tách. Không token/password/cookie/full raw. ≥14 ngày, raw read audit theo quyền |
| Data classification | Internal scope refs và confidential synthetic work text; không credential |
| Example synthetic row | CONFLICT_RESOLVED W42 từ UNRESOLVED sang RESOLVED với actor An/reason |
| Related API | API 001/002/003/004/005/007/008/009/010 |
| Related requirements | DF-FR-009, DF-FR-010, DF-FR-011, DF-FR-014, DF-FR-016, DF-FR-017, DF-FR-019, DF-FR-023, DF-FR-025, DF-FR-026, DF-FR-027, DF-FR-031 |

### DF-DB-011 — report_sync

| Thuộc tính | Đặc tả |
|---|---|
| Purpose / owner | COMMAND mutable state và immutable DELIVERY/CURRENT/SUBMITTED/REVIEW observations; DataFlow |
| PK / common fields | id + scope_key/version/created_at/updated_at theo common dictionary |
| Columns / types / null / defaults | record_kind COMMAND/DELIVERY/CURRENT/SUBMITTED/REVIEW/SYNC_FAILURE NN; parent_sync_id UUID nullable self-FK COMMAND; snapshot_id UUID nullable FK; snapshot_version bigint nullable; sync_key VARCHAR(180) ASCII NN; payload_hash CHAR(64) NN; command_id UUID nullable; command_binding VARCHAR(180) ASCII nullable; command_state REQUESTED/DELIVERED/SYNC_PENDING/SYNC_FAILED/UNVERIFIED nullable; action CREATE/UPDATE_DRAFT nullable; expected_report_id UUID nullable; expected_report_version bigint nullable; attempt_count int nullable; report_ref UUID nullable external; revision_no int nullable; entity_version bigint nullable; source_state DRAFT/SUBMITTED/REVIEWED nullable; comparison_status VARCHAR(40) nullable; completed_work/difficulties/next_plan text nullable; evidence_file_ids JSON UUID[] nullable; reviewer_ref UUID nullable; review_comment VARCHAR(2000) nullable; submitted_at/reviewed_at/receipt_recorded_at/captured_at/last_successful_sync_at datetime(6) nullable |
| FK / relationship / unique / index | UQ(scope_key,sync_key); command_id UQ chỉ COMMAND qua generated key; UQ(scope_key,command_binding) chỉ COMMAND. Kind constraints bắt buộc đúng fields; observations parent COMMAND nếu liên quan delivery, standalone current có report scope proof; index report_ref/revision/entityVersion/capturedAt |
| Concurrency / lifecycle / retention | COMMAND binding immutable trước UTB write; chỉ state/attempt/lastSync mutable CAS. Observation projection append only, cùng key khác payload conflict, current watermark không lùi. ≥14 ngày; command pending không purge |
| Data classification | Internal scope refs và confidential synthetic work text; không credential |
| Example synthetic row | COMMAND C1 REQUESTED → DELIVERY proof; REVIEW report R/revision 1/version 3 giữ riêng CURRENT revision 2 |
| Related API | API 005/006/008 |
| Related requirements | DF-FR-016, DF-FR-017, DF-FR-018, DF-FR-019, DF-FR-023, DF-FR-024, DF-FR-027, DF-FR-029 |


## Typed JSON schemas và sự đầy đủ của 11 bảng

- Raw original_headers là ordered string[], original_cells là map đúng header/schema nguồn; JSON source còn giữ original native types và pointer trong RAW_FILE/OCCURRENCE.
- Manifest chứa file generation, rawFileId, declared record count, EOF, processing signature và chunks[{seq,key,firstOrdinal,lastOrdinal}]. Manifest sau PREPARED immutable; ≤10 chunks/file.
- Field errors là [{fieldPath,code,severity,rawValueRef}], không stack trace hoặc arbitrary object.
- WorkSnapshot chứa workId/ref/title/selectedStatus/version, selected result IDs/link versions, resolution/exclusion reasons được chọn. EvidenceSnapshot chứa resultId, sourceVersionId, selectedOccurrenceId, connectionId, rawFileId/rawRef, fileGeneration/displayName, originalLocator, sourceRevision/sourceUpdatedAt/collectedAt, processing signature và link/mapping versions. Chọn occurrence đầu tiên đại diện mỗi source version trong active generation; duplicate occurrences không tăng evidence. Copy manifest khi freeze, không query latest locator để dựng lại S1. selected_results là ordered UUID list unique, bằng result IDs trong evidence_manifest; API preview không dùng thứ tự DB ngẫu nhiên.
- input_vector giữ version trước apply plan; applied_vector giữ version sau apply. CONFIRM atomic bump decision/link/candidate versions rồi seal snapshot, tránh nhầm expected version với version đã áp dụng.
- Projection giữ 3 text columns và evidence_file_ids ordered UUID JSON, không hash toàn response.
- report_sync COMMAND có immutable snapshot/action/target/expectedVersion binding; observations có đúng fields theo kind. Mutable command state không được ghi đè immutable delivered/current/reviewed content. canonical request của handoff tái dựng từ typed command fields + frozen snapshot; không cần generic request JSON.

11 bảng đủ theo thiết kế này nhờ discriminator và lifecycle rõ, không chỉ vì lưu mọi thứ vào một JSON blob. Rủi ro integrity của kind checks/generated active keys/scope locking cần Gate A chứng minh bằng tests. Không tự claim đã enforce trên DB.

## Raw preparation và occurrence accounting

Prepare lưu immutable raw blob trước parse và persist RAW_FILE + PENDING OCCURRENCE cells/locator + manifest + PREPARE receipt atomically về metadata. Nếu blob tồn tại nhưng DB rollback: orphan chưa có business effect; cleanup chỉ sau kiểm reference và retention được giao riêng. Nếu filesystem lỗi, không PREPARED. Malformed file giữ raw + file-level error, record count unknown, không giả 0 valid parsed records.

Ingest finalize PENDING occurrences một lần; valid/duplicate trỏ SOURCE_VERSION và processing_result; invalid thiếu external ID dùng INVALID_OCCURRENCE result. 20 occurrences vẫn 20 OCCURRENCE rows; chỉ 12 accepted source versions và 12 distinct valid result/evidence links của fixture. Duplicate occurrences không tạo result/link mới. Cùng source ID/revision nhưng business payload khác được giữ variant và conflict, không overwrite.

Source canonical business payload bỏ locator/file name/fetch time, chuẩn hóa Unicode/line endings và field semantics theo version trước standardized digest. Raw hash theo bytes giữ riêng; cùng input chuẩn hóa nhưng raw khác vẫn có occurrence/raw proof. request hash của chunk/confirmation/observation không là unique key.

## Report ownership và 0 UTB integration tables

UTB existing report/operation_records giữ effect/ledger; DF report_sync giữ command trước gửi và delivery/history. Scoped ledger-read adapter mới dùng schema existing, không direct DF access UTB DB. Đây là điều kiện Gate B, không proof runtime. Nếu schema/retention không cho lookup an toàn, ghi gap/replan; không tự thêm bảng hoặc coi localStorage là durable authority.

Retain metadata/idempotency tombstones tối thiểu recovery window. Khi hết raw, availability=MISSING_CONTENT; không tự tạo bytes. Không purge pending command hoặc unique key để cho phép retry thành effect mới. Không có cleanup SQL/migration thực thi trong G0.4B.


## Active generation và bounded preview

P0 mỗi nguồn là FULL_WEEK_SNAPSHOT, không incremental delta. Mỗi connection có generation_no server-issued; latest COMPLETE generation là active, completion cũ đến muộn không làm lùi active watermark. Khi generation mới lỗi/chưa xong, coverage báo stale/partial và confirmation bị chặn. Current preview tối đa 2 × 200 = 400 occurrences; history cũ paginate bằng query trên 001/005, không endpoint mới.

Gửi generation mới chứa version cũ có thể có accepted-new=0/duplicate>0 ở run nhưng active valid source versions vẫn được dùng để link/selection. Counter run classification và gauge distinct active versions phải tách. Back pressure dùng 5 runs/1.000 records kỹ thuật: tổng receipts/terminal counts qua 5 runs, không khẳng định có 1.000 selected works ở màn tuần. Nguồn tương lai dạng delta phải thiết kế lại coverage/merge semantics, chưa P0.

## G0.4B-R1 — Full-week generation và coverage (R02)

DESIGN_V1_1; DF-BR-004/005/017, DF-TC-073. Một connection/source/tuần chỉ có **một snapshot đầy đủ** cho mỗi generation; không hỗ trợ file parts/delta hay tự gộp nhiều file. Giới hạn raw ≤2.097.152 byte và 0–200 business records, kiểm trước khi chia chunk 20. 201 records →422 DF_INPUT_LIMIT; vượt byte →413; không truncate, sampling hay bỏ record để nhận file. 0 records chỉ hợp lệ khi header/root đúng schema.

| Thuật ngữ | Định nghĩa / hành vi |
|---|---|
| Latest received | generation_no lớn nhất do server cấp dưới ROOT lock khi tiếp nhận metadata; kể cả lỗi. Cùng generation retry giữ nguyên số |
| Latest COMPLETE | Số generation_no lớn nhất có đủ EOF/manifest/terminal receipts; completion đảo thứ tự không làm watermark lùi |
| Active generation | Latest COMPLETE của source, dùng làm candidate lịch sử gần nhất; không mặc nhiên là latest received/fresh |
| PREPARING | Raw/manifest đang chuẩn bị; count UNKNOWN khi chưa parse xong |
| PARTIAL | Có manifest nhưng thiếu ít nhất một chunk receipt; không COMPLETE |
| FAILED | Lỗi vận chuyển/ingest hết budget; phần đã commit giữ lịch sử |
| QUARANTINED | File/schema/limit không hợp lệ; giữ metadata/error và raw nếu đã tiếp nhận trong retention |
| EMPTY | Coverage label của COMPLETE có manifest 0; không là chưa có dữ liệu. Cần acknowledge EMPTY rõ trước confirm |
| STALE | Latest received mới hơn active nhưng chưa COMPLETE; có thể hiển thị active cũ kèm generation/time rõ; chặn confirm |

Ordering P0 chỉ bảo đảm **thứ tự server tiếp nhận**, không chứng minh thứ tự nghiệp vụ. UUID/filename/mtime không xác định newer business snapshot. Producer phải đưa từng full snapshot theo thứ tự nghiệp vụ, không gửi lại file cũ bằng generation mới; muốn retry dùng generation cũ. capturedAt/sourceRevision giữ để cảnh báo, không tự suy một total ordering tin cậy giữa các nguồn. File cũ tới muộn bằng UUID mới có thể thành active sau COMPLETE: limitation hiển thị ở UI; operator phải sửa producer hoặc cung cấp bản đầy đủ mới. Generation mới lỗi không xóa history cũ và không được trình bày dữ liệu cũ như mới nhận.

## G0.4B-R1 — Selection authority cho UNMATCHED (R05)

DESIGN_V1_1. Source record là immutable nguồn/occurrence; processing_result là immutable kết quả theo processingSignature; **evidence identity = processing_result.id**, không phải occurrence, externalId hoặc work_evidence.id. Work item là công việc chuẩn; active work link là cạnh riêng trong work_evidence. Decision là lựa chọn có version; snapshot là checkpoint bất biến gồm cả quyết định về đối tượng không selected.

| Contract | Quy tắc |
|---|---|
| EVIDENCE targetId | UUID của valid/UNMATCHED processing_result trong đúng ROOT/case/week. INVALID không thể selected/RESTORE thành valid |
| Lưu quyết định | DF-DB-008.decisions có schema ConfirmedDecisions = {inputPlan:ConfirmationPlan, selectionEvents:SelectionEvent[]}. SelectionEvent required: targetKind WORK/EVIDENCE, targetId UUID, decision EXCLUDE/RESTORE, fromVersion ≥0, toVersion=fromVersion+1, reason 1–500 code points, actorId UUID, decidedAt UTC, sourceVersionId UUID nullable (WORK=null), processingSignature string nullable (WORK=null). EVIDENCE bắt buộc sourceVersion/signature đúng result. Mỗi target tối đa một event/plan; tối đa 400 events/plan |
| Current lookup | Trong scope/week, tìm snapshot_version lớn nhất có selectionEvent cho targetKind/targetId; lấy event đó, không chỉ đọc snapshot mới nhất vì snapshot mới có thể không đụng target. Index(scope_key,week_start,snapshot_version) giới hạn scan; JSON_TABLE hoặc application typed scan trên history cùng scope, không JSON blob không schema. Query cost cần Gate A/QA đo |
| Initial version | Chưa có event →decisionVersion=0, selection=INCLUDED; UNMATCHED INCLUDED vẫn BLOCKED cho tới link hoặc EXCLUDE. Không cần tạo work giả |
| PREVIEW | Đọc current decisions + vectors, áp proposal tạm; không ghi event/result/link/snapshot |
| CONFIRM CAS | Lock ROOT → validate current sources/vector → đọc latest event mỗi target → so expectedDecisionVersion → apply link/resolution và selectionEvents → audit+snapshot cùng TX. expected=0 cạnh tranh: chỉ một confirm có thể ghi v1, request sau 409, 0 effects |
| Linked selection | work_evidence.selected/decision_version chỉ projection cache cho link; authority selection là snapshot events. WORK exclusion và EVIDENCE exclusion kết hợp AND; không dùng work link làm nơi bắt buộc lưu unmatched decision |
| Reload / RESTORE | 001/005 trả currentSelection với targetId/decisionVersion/reason đã authorize. RESTORE từ EXCLUDED phải version hiện hành/reason mới; event v2; sau manual link cùng scope và CONFIRM, link mới vẫn tham chiếu đúng result, không duplicate evidence |
| Re-import | Cùng source version + signature dùng lại resultId → quyết định cũ vẫn có hiệu lực, không tự RESTORE. New source revision hoặc signature → resultId mới, version0, cần rà lại/link/decision; UI hiển thị superseded history, không tự kế thừa EXCLUDE/RESTORE sang evidence khác |
| Retention | Không purge snapshot chứa latest decision của bất kỳ result/work còn retained hoặc command chưa đóng; history events bất biến. P0 không tự purge metadata/decisions. Cleanup tương lai chỉ sau đóng scope và kiểm references/tombstones; không xóa latest event rồi cho retained result re-import rơi về version0. Raw hết retention chỉ đổi availability |

DF-DB-007.work_id vẫn NOT NULL; processing_result không có mutable selection flag. 11 tables không đổi. DF-TC-053/056/057/060 bao phủ EXCLUDE→PREVIEW→CONFIRM→đóng/mở→RESTORE→manual link→CONFIRM, stale race và source revision; S1/history không đổi.

## G0.4B-R1 — Constraint enforcement review (R05/R08/R09)

| Invariant | Enforcement thiết kế / giới hạn |
|---|---|
| ROOT parent null, child parent cùng scope đúng ROOT | CHECK chỉ local discriminator/nullability; composite FK(scope_key,parent_id) + ROOT lookup/application validation dưới ROOT TX. **Không CHECK subquery cross-row/table** |
| RAW_FILE/SOURCE_VERSION/OCCURRENCE | Local CHECK kind/null fields; scoped composite FK tới parent; application kiểm referenced discriminator và manifest |
| Active primary link/result | Generated active_result_key + UQ(scope_key,key); FK result/work cùngscope. Expected versions/selection authority kiểm ROOT TX |
| Đủ receipts/counters/EOF | Unique run/chunk + same TX effect/receipt; aggregate manifest count/query trong Spring dưới lock, không CHECK đọc bảng khác |
| Current decision | Typed snapshot events +latest target query/ROOT lock/CAS; immutable result không chứa mutable selection. Index và query plan Gate A/QA |
| Immutable snapshot/history | DB account chỉ INSERT/SELECT hoặc repository policy có test; application freeze, no-update constraints không tự bảo đảm bởi tên bảng. Retention preserve referenced authority |
| COMMAND binding | UQ(scope_key,sync_key), generated command_binding UQ cho COMMAND; same binding khác command409; immutable hash tách key |
| SYNC_FAILURE kinds | Bổ sung failure_anchor C/R nullable chỉ SYNC_FAILURE, refresh_id UUID nullable, stage enum, logical_attempt1–3, effect_outcome COMMITTED/NOT_COMMITTED/UNVERIFIED. C yêu cầu command_id; R yêu cầu refresh_id; report_ref nullable. Local CHECK cho kind-required fields; keys theo API mục9 |
| Late observation | Immutable row append; root/current aggregate update chỉ watermark tăng và success proof priority, failure không UPDATE immutable DELIVERY |
| UTB recovery read | Existing unique actor_scope/operation/key +locking read/fenced absence theo synchronization. Engine/isolation/schema chưa runtime verified;0newUTBtable conditional |

Lock order ROOT→run→work/link UUID sorted→snapshot/receipt/audit; observe command dùng ROOT→COMMAND CAS. Không HTTP trong DF/UTB write TX. Rollback phải để effect/receipt/counter không lệch; concurrent unique insert exception map409/replay theo same hash, không silent overwrite. Đây là thiết kế, MySQL exact version/generated key/CHECK/FK/query plan runtime NOT_RUN.

Current decision/version/vector lookup trong CONFIRM phải là **current locking reads sau khi lấy ROOT lock**, không tái sử dụng snapshot consistent-read cũ của transaction REPEATABLE READ hoặc ORM cache. Đọc snapshot event rows theo snapshot_version DESC bằng current read; ROOT serialize cả trường hợp target chưa từng có event. Gate A/TC060 phải kiểm hai transaction đã mở trước nhưng lần lượt lấy ROOT, request thứ hai thấy v1 và reject expected0.

## G0.4B-R1 — Decision-only checkpoint boundary (R05 bổ sung)

Đã phát hiện mâu thuẫn khi mọi evidence đều UNMATCHED/EXCLUDED: nếu mọi snapshot bắt buộc report projection thì không thể lưu quyết định loại. Giải pháp DESIGN_V1_1 trong **cùng DF-DB-008**, không thêm bảng/API:

| snapshot_kind | Constraints / effect |
|---|---|
| REPORT_READY | ≥1 selected work, selected valid evidence và đủ business guards; projection4fields non-null, canonical limits; có thể handoff khi current authority/freshness/binding hợp lệ |
| DECISION_ONLY | Có ít nhất1decision mutation hợp lệ cần lưu, selected work/evidence=0; completed_work/difficulties/next_plan/evidence_file_ids đều SQL NULL (không JSON null/string), API projection=null, selected_works/results/evidence_manifest=[]; giữ vectors, typed decisions, confirmed actor/time; không report projection và không handoff |

Current selection lookup đọc selectionEvents của **cả hai kinds** dưới ROOT current-locking read. Không tạo work giả hoặc text fallback giả để vượt min length. EXCLUDE toàn bộ→PREVIEW DECISION_READY→CONFIRM DECISIONS_CONFIRMED, tạo decision-only checkpoint; reload vẫn đọc EXCLUDED/version. RESTORE+manual link hợp lệ→report-ready snapshot mới. Không decision mutation và0selectedwork→422,0snapshot. Existing report-ready snapshot/history không bị đổi. Local kind/null CHECK và application/TX validation phân biệt rõ; MySQL runtime chưa kiểm chứng.

## R2 — MODE boundary và COMPLETE0

DF-API-010 MANIFEST_CHECK chỉ đọc immutable manifest/raw occurrence và current service grant. Không dùng ingest_receipt, không có row/enum “MANIFEST_VALIDATED”, không tăng counters hay đổi state. DF-DB-009 và unique(scope,connection,run,chunk_seq) chỉ phục vụ PREPARE(seq−1) và CHUNK(seq≥0).

COMPLETE0 là business state được009commit khi file hợp schema có0records/0chunks,EOFtrue,terminal0 và PREPARE receipt. Không có CHUNK receipt cho empty run. Nếu NiFi guard fail/lost ACK, DB business proof vẫn nguyên; không thể dùng validation-only call để suy backend đã lưu success. Confirmation chỉ dùng business proof/current scope/EMPTY acknowledgement, không claim NiFi transport đã thành công. Chọn không thêm schema/enum/operation; yêu cầu durable guard-success trong tươnglai phải CHANGE_PROPOSAL.

Với nonempty run, CHUNK transaction giữ ROOT/run locks, kiểm manifest/native values, finalize effects/counters/receipt/audit cùng commit; thiếu chunk giữ PREPARED/PARTIAL. Lỗi metadata tạiNiFi chưa gửiHTTP không tự đổi DF state sangFAILED. RAW/CHUNK errors do backend nhận được mới có durable error theo contract.

## G0.4C — Approved corrections and planning baseline

F02receiptlookup theoUQ(scope, connection, run, chunk_seq), hash không ởUQ; current auth và immutablebinding trước return. Locks ROOT→run; receipt là immutable scoped read, không receipt row lock sớm. New effect lấy sorted work/link locks rồi mới ghi snapshot/receipt/audit; cleanup cùng parent locks và giữ key/hash binding; replayread-only trước new-effectstateguard. COMPLETEreceiptmissing/expiredproof không tự new-effect hoặc restorebytes. Samepayloadverifiedreceipt đủ có thể replay200sauCOMPLETE và activegenerationchanged, không activateoldrun. Counter/effectauditkhôngtăng lần 2.

F03availability MISSING_CONTENT không runenum mới; NiFierrors không tự ghiFAILED. Không thêmtransportstate/guardflagtable. ThreeUItimestamps deriveexistingdurabletimestamps, không persist trùng.11logicaltables giữ baseline;0newUTBtables chỉ conditionalGateBledger/fenceproof. [DB implementation order](../03-implementation-plan/04_BACKEND_DATABASE_AND_API_PLAN.md) và P1C-P1-DBproposals cần technicalreview, không migration thật.
