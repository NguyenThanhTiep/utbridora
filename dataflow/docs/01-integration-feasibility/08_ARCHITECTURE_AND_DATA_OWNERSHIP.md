# G0.4A — Architecture và data ownership

Ngày khảo sát 23/12/2026. Phiên bản 1.0. Thiết kế mới mang trạng thái PROPOSED / NEEDS_CONFIRMATION. RUNTIME_VERIFICATION = NOT_RUN. Bằng chứng nguồn tại [Source Audit](02_UTBRIDORA_SOURCE_INTEGRATION_AUDIT.md).

## So sánh có trọng số

Thang1–5, cao tốt. Trọng số effort10ngày30%, auth/currentauthority25%, isolation20%, merge risk15%, extension10%. Điểm là đánh giá thiết kế, không benchmark.

| Architecture | Effort | Auth | Isolation | Merge | Extension | Weighted /5 | Cơ sở |
|---|---:|---:|---:|---:|---:|---:|---|
| ARCH-A DB riêng, REST2chiều |2|2|5|4|4|3.10|Hai login/delegation chưa có, release DF độc lập |
| ARCH-B UTB gateway+DF độc lập |3|4|4|3|4|3.55|Tái dùng session, domain giữ UTB, facades mới cần review |
| ARCH-C module UTB+NiFi |4|5|2|1|3|3.30|Ít session work, đụng runtime/source AI nhiều hơn |
| ARCH-D events/webhook+REST |1|3|4|3|5|2.80|Outbox/eventcontract/verification thêm dependency |

ARCH-B khuyến nghị. ARCH-A với tài khoản riêng là fallback nếu gateway không được phép, phải estimate lại và chấp nhận2login. File export chỉ dự phòng trình bày dữ liệu, kết quả đó không đạt integration gate R16. Chưa kiến trúc nào USER_CONFIRMED.

## System context đề xuất

```mermaid
flowchart LR
 S[Sinh viên] --> U[UTBridora - identity và report chính thức]
 M[Mentor] --> U
 U <--> D[UTB DataFlow - quality và evidence]
 X[Journal và hệ thống công việc được cấp quyền] --> N[Apache NiFi]
 N --> D
 O[Operator] --> N
```

## Container architecture đề xuất

```mermaid
flowchart TB
 B[Browser desktop] --> G[UTB gateway - session CSRF scope]
 G --> W[UTB canonical report writer]
 W --> UDB[(UTB DB)]
 G <--> DF[DF Spring service]
 DF --> DDB[(DF DB riêng)]
 DF -->|Service read hoặc intent delivery API| G
 NI[NiFi JVM riêng] -->|G4A-API-027| DF
 RAW[Raw controlled store] --> NI
 DF --> RAW
```

## Data model R15 —12bảng logic DF +2UTB đề xuất

| DF table | Key / nội dung / lifecycle |
|---|---|
| source_connection |tenant+connection, source type, expected coverage, config/version, cursor; không secret plaintext |
| source_identity |connection+immutable source account→UTBsubject/case/term, mappingVersion |
| ingestion_batch |run, parentRun, declared chunks/EOF, status, source/rule versions |
| source_record |tenant+connection+externalId+revision+payloadHash unique, rawFileHash/rawRef/originalLocator, immutable |
| processing_result |sourceRecord+processingSignature unique, normalized values/full field errors, immutable; invalid thiếu ID key batch+locator |
| work_item |case+workref, selected values/linkVersion/candidateVersion, không official UTBTask |
| work_evidence |work+processingResult relation, many-to-many có version |
| confirmed_weekly_snapshot |case/week/version, selected immutableIDs/values, rule/mapping/link/coverage versions, actor/time/hash |
| ingest_receipt |connection+batch+chunk+requestHash, source/result IDs, counters, terminal error refs |
| audit_log |append-onlyactor/reason/scope/run/parent/versions/action; replay request và export events |
| subject_context_ref |UTBsubject/case/term/context version, sync observedAt, grant ref; cache không authority |
| report_sync |snapshot/action/report/revision/expectedVersion/idempotencyKey, delivery state/receipt, retry schedule; gộp outbox+feedback mirror |

10bảng Discovery giữ tên, thêm subject_context_ref và report_sync thành12. Không thêm user/password/session table DF cho gateway. UTB integration_client giữ provisioned client/grants/version/expiry/revokedAt. UTB integration_intent giữ consent-bound one-use action và receipt link. **2bảng UTB mới**, cần migration nếu chọn phương án này. Existing report/operation ledger schema giữ nguyên. Không coi14bảng là 14migration, không viết SQL trong khảo sát.

```mermaid
erDiagram
 SUBJECT_CONTEXT_REF ||--o{ SOURCE_IDENTITY : binds
 SOURCE_CONNECTION ||--o{ SOURCE_RECORD : owns
 INGESTION_BATCH ||--o{ INGEST_RECEIPT : commits
 SOURCE_RECORD |o--o{ PROCESSING_RESULT : processes
 WORK_ITEM ||--o{ WORK_EVIDENCE : links
 PROCESSING_RESULT ||--o{ WORK_EVIDENCE : supports
 PROCESSING_RESULT }o--o{ CONFIRMED_WEEKLY_SNAPSHOT : selects
 CONFIRMED_WEEKLY_SNAPSHOT ||--o{ REPORT_SYNC : delivers
 REPORT_SYNC ||--o{ AUDIT_LOG : records
```

## Transaction và 15failure cases

Spring DF atomic ingest sở hữu source/result/errors+receipt+counters cùng transaction/chunk. API-109 Discovery vẫn PLANNED, nay tương ứng G4A-API-027. Serialize connection row cho demo, phân loại duplicate/new/invalid trước insert, UNIQUE là hàng rào cuối. input=newAccepted+duplicateAccepted+rejected theo processing key. sourceRowsCreated/processingCreated/workCount riêng. Conflict là nhãn chồng. NiFi DetectDuplicate không authority.

| Sự cố | Hành vi đề xuất / acceptance tương lai |
|---|---|
| Samepayload hai lần, lostACK, network timeout |Same idempotency key+request hash trả receipt cũ, không tăng effect |
| DF dừng/DBfail trước commit |Rollback toàn chunk, queue hữu hạn, retry3 bounded, jitter, không advance cursor |
| UTB dừng |report_sync PENDING/RETRY, không báo report đã gửi, SV vẫn xem preparation nếu cached scope policy cho phép chỉ metadata an toàn |
| Rate limit/webhook lặp |Respect Retry-After, stableeventID/checkpoint, không doublecount |
| Report đã tồn tại |GET scoped case/week trước, 409reread không blind create, UNIQUEcase/week bảo vệ |
| Doubleconfirm/concurrentrequests |ExpectedVersion+snapshot/action key, 1winner, 409còn lại |
| Mentorreview trong lúc update |CASstate/version, không overwriteREVIEWED, DRAFTrevision cần SV intent mới |
| Revoke giữa sync |UTB currentguard kiểm trước mutation và ledger replay, deny, kết quả revoke DF cache có độ trễ poll |
| Retry sau submit |Lookupreceipt cùng command, không PATCH SUBMITTED hoặc tự tạo revision |
| Nguồn mới sau confirm |Candidate mới, history cũ nguyên, snapshot chưa tự gửi lại |
| Same revision payload khác |Giữ variants, CONFLICT, chặn chọn tới manualresolve |
| Reprocessrule mới |Newprocessingresult+parent run, giữ oldsnapshotrefs |

Không distributed transaction NiFi/DF/UTB. UTB delivery transaction giữ current guards, reporteffect+audit+ledger+intentconsume cùng DB transaction. Saucommit mất ACK, DF retry cố định key, bên UTB reauthorize rồi trả receipt. Intent hết hạn chỉ cho lookup hiệu ứng đã commit nếu currentgrant còn hợp lệ, không tạo effect mới. report_syncDF chỉ mark DELIVERED sau receipt tin cậy. Chưa claim exactly-once.

Retention synthetic tái dùng đề xuất cũ(raw7d, content48h, event7d, metadata14d) đểthảo luận, không đã cấu hình. Event còn không đảm bảo replaybyte. Thiếu content→MISSING_CONTENT, rawfallbackrun có parent. Snapshot selectedvalues bất biến, availability mutable riêng. Export tải ngoài không thu hồi tức thì. Policy doanh nghiệp thật cần chốt riêng.

