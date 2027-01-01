# Canonical implementation backlog and dependencies

| Thuộc tính | Giá trị |
|---|---|
| Document ID | C-DOC-10 |
| Version / date | G0.4C v1.0 / 23/12/2026 |
| Status | PLANNING_BASELINE; application implementation NOT_STARTED; runtime NOT_RUN |
| Baseline | G0.4B-R2 v1.2, 19 nguồn đã đối chiếu SHA-256; branch feature/utb-dataflow, HEAD e5b2cc25ab62a050882fee15291412c9a5ab6f0f |
| Related | [Điều hướng ](README.md), [Backlog chuẩn ](09_IMPLEMENTATION_BACKLOG_AND_DEPENDENCIES.md), [Audit](13_G04C_PLANNING_AUDIT_RESULT.md) |

## Registry conventions

Task registry là nguồn chuẩn ID/priority/estimate/dependency/acceptance. Một developer chịu trách nhiệm; owner ở cột là component. Tất cả application tasks NOT_STARTED; reserve UNCONSUMED_RESERVE. Day assignment chỉ là target, không thay gatin g. Mỗi point estimate bao gồm coding/config, unit/contract tests, phần integration theo AC và debug thông thường; không phải 2 h code cộng QA vô hạn ngoài ledger.

P0 mandatory vẫn bao gồm tasks Remaining. P1 chỉ bắt đầu khi Gate D tương ứng và core milestone đủ. Reserve không chứng minh feature/test đã hoàn thành. Nhóm ENV/DEMO có artifact paths dự kiến, không tạo ở G0.4C.

## Canonical task registry

| Task ID | Phase | Priority | Owner group | Purpose / deliverable | Hours | Dependencies | Day/backlog | Execution |
|---|---|---|---|---|---|---|---|---|
| DF-G1-T001 | G1 | P0 | ENV | Cách ly tài nguyên và kiểm tra prerequisite | 2 | Entry Gate 0 | Day01 | NOT_STARTED |
| DF-G1-T002 | G1 | P0 | BOOT | Bootstrap DF và typed configuration | 2 | DF-G1-T001 | Day01 | NOT_STARTED |
| DF-G1-T003 | G1 | P0 | GW | Chốt DTO contract và scope fixtures | 2 | DF-G1-T002 | Day01 | NOT_STARTED |
| DF-G1-T004 | G1 | P0 | UI | Page shell và contract states sớm | 2 | DF-G1-T003 | Day01 | NOT_STARTED |
| DF-G1-T005 | G1 | P0 | NI | GateA prerequisite probe | 2 | DF-G1-T004 | Day01 | NOT_STARTED |
| DF-G1-T006 | G1 | P0 | DEMO | Producer fixtures và source boundaries | 2 | DF-G1-T005 | Day02 | NOT_STARTED |
| DF-G2-T001 | G2 | P0 | GW | Service authentication phân biệt gateway/ingest | 2 | DF-G1-T001, DF-G1-T002, DF-G1-T003 | Day02 | NOT_STARTED |
| DF-G2-T002 | G2 | P0 | GW | Current scope/assignment adapter | 2 | DF-G2-T001 | Day02 | NOT_STARTED |
| DF-G2-T003 | G2 | P0 | DB | Migration V1 connections/runs | 2 | DF-G2-T002 | Day02 | NOT_STARTED |
| DF-G2-T004 | G2 | P0 | DB | Migration V2 evidence/snapshots | 2 | DF-G2-T003 | Day02 | NOT_STARTED |
| DF-G2-T005 | G2 | P0 | DB | Migration V3 receipts/audit/sync | 2 | DF-G2-T004 | Day03 | NOT_STARTED |
| DF-G2-T006 | G2 | P0 | GW | Scoped ledger read/fence GateB probe | 2 | DF-G2-T005 | Day03 | NOT_STARTED |
| DF-G2-T007 | G2 | P0 | DB | Raw retention và orphan cleanup | 2 | DF-G2-T006 | Day03 | NOT_STARTED |
| DF-G2-T008 | G2 | P0 | QA | Migration/authorization contract regression | 2 | DF-G2-T007 | REMAINING_BACKLOG | NOT_STARTED |
| DF-G3-T001 | G3 | P0 | ING | Immutable raw storage + API009 | 2 | DF-G2-T003, DF-G2-T004, DF-G2-T005, DF-G2-T002, DF-G1-T005, DF-G1-T006 | Day03 | NOT_STARTED |
| DF-G3-T002 | G3 | P0 | ING | Native CSV/JSON lexical parsing | 2 | DF-G3-T001 | Day04 | NOT_STARTED |
| DF-G3-T003 | G3 | P0 | ING | Manifest validator hai mode API010 | 2 | DF-G3-T002 | Day04 | NOT_STARTED |
| DF-G3-T004 | G3 | P0 | ING | Atomic CHUNK + receipt-first replay F02 | 2 | DF-G3-T003 | Day04 | NOT_STARTED |
| DF-G3-T005 | G3 | P0 | NI | PG01 discovery/fetch/metadata F04 | 2 | DF-G3-T004 | Day04 | NOT_STARTED |
| DF-G3-T006 | G3 | P0 | NI | PG01 record normalization/splitting | 2 | DF-G3-T005 | Day04 | NOT_STARTED |
| DF-G3-T007 | G3 | P0 | NI | PG02 ACK byte guard F01 | 2 | DF-G3-T006 | Day05 | NOT_STARTED |
| DF-G3-T008 | G3 | P0 | NI | PG02 retry/ports + GateA core | 2 | DF-G3-T007 | Day05 | NOT_STARTED |
| DF-G3-T009 | G3 | P0 | NI | Restart/back pressure full matrix | 2 | DF-G3-T008 | REMAINING_BACKLOG | NOT_STARTED |
| DF-G3-T010 | G3 | P0 | ING | Retention/concurrent replay deep regression | 2 | DF-G3-T009 | REMAINING_BACKLOG | NOT_STARTED |
| DF-G4-T001 | G4 | P0 | QU | Required/date/status/week validation | 2 | DF-G3-T004 | Day05 | NOT_STARTED |
| DF-G4-T002 | G4 | P0 | QU | Source identity and ownership | 2 | DF-G4-T001 | Day05 | NOT_STARTED |
| DF-G4-T003 | G4 | P0 | QU | Dedup source/version/occurrence | 2 | DF-G4-T002 | Day06 | NOT_STARTED |
| DF-G4-T004 | G4 | P0 | QU | Exact work linking + conflict detection | 2 | DF-G4-T003 | Day06 | NOT_STARTED |
| DF-G4-T005 | G4 | P0 | QU | Coverage vs transport projection F03 | 2 | DF-G4-T004 | Day06 | NOT_STARTED |
| DF-G4-T006 | G4 | P0 | QA | Full quality/security regression | 2 | DF-G4-T005 | REMAINING_BACKLOG | NOT_STARTED |
| DF-G5-T001 | G5 | P0 | SN | Preview decisions no writes | 2 | DF-G4-T005 | Day06 | NOT_STARTED |
| DF-G5-T002 | G5 | P0 | SN | CONFIRM CAS immutable snapshot | 2 | DF-G5-T001 | Day06 | NOT_STARTED |
| DF-G5-T003 | G5 | P0 | SN | Deterministic selected-only projection | 2 | DF-G5-T002 | Day07 | NOT_STARTED |
| DF-G5-T004 | G5 | P0 | SN | Decision-only/EMPTY and binding rules | 2 | DF-G5-T003 | Day07 | NOT_STARTED |
| DF-G5-T005 | G5 | P0 | QA | Concurrent confirm and stale regression | 2 | DF-G5-T004 | REMAINING_BACKLOG | NOT_STARTED |
| DF-G6-T001 | G6 | P0 | SY | Persist handoff command before writer | 2 | DF-G5-T004, DF-G2-T006 | Day07 | NOT_STARTED |
| DF-G6-T002 | G6 | P0 | SY | CREATE DRAFT through canonical writer | 2 | DF-G6-T001 | Day07 | NOT_STARTED |
| DF-G6-T003 | G6 | P0 | SY | UPDATE DRAFT + manual edit/version | 2 | DF-G6-T002 | Day08 | NOT_STARTED |
| DF-G6-T004 | G6 | P0 | SY | Recovery/expiry/lost ACK command | 2 | DF-G6-T003 | Day08 | NOT_STARTED |
| DF-G6-T005 | G6 | P0 | SY | Feedback and revision observation | 2 | DF-G6-T004 | Day08 | NOT_STARTED |
| DF-G6-T006 | G6 | P0 | QA | GateB full + native workflow smoke | 2 | DF-G6-T005 | Day08 | NOT_STARTED |
| DF-G6-T007 | G6 | P0 | QA | Feedback retention/history deep tests | 2 | DF-G6-T006 | REMAINING_BACKLOG | NOT_STARTED |
| DF-G7-T001 | G7 | P0 | UI | Overview/evidence states + scoped refresh | 2 | DF-G6-T006, DF-G1-T004 | Day09 | NOT_STARTED |
| DF-G7-T002 | G7 | P0 | UI | Decisions/report/handoff handlers | 2 | DF-G7-T001 | Day09 | NOT_STARTED |
| DF-G7-T003 | G7 | P0 | QA | Core E2E Gate C and desktop smoke | 2 | DF-G7-T002 | Day09 | NOT_STARTED |
| DF-G7-T004 | G7 | P0 | UI | Keyboard/focus and all viewport states | 2 | DF-G7-T003 | REMAINING_BACKLOG | NOT_STARTED |
| DF-G7-T005 | G7 | P0 | QA | All UI negative/reopen/session regression | 2 | DF-G7-T004 | REMAINING_BACKLOG | NOT_STARTED |
| DF-G9-T001 | G9 | P0 | QA | Early system regression and fault sweep | 2 | DF-G7-T003 | Day09 | NOT_STARTED |
| DF-G9-T002 | G9 | P0 | QA | Benchmark/offline/resource evidence | 2 | DF-G9-T001 | Day10 | NOT_STARTED |
| DF-G9-T003 | G9 | P0 | QA | Full mandatory 44 requirements evidence closure | 2 | DF-G7-T005, DF-G3-T010, DF-G4-T006, DF-G5-T005, DF-G6-T007, DF-G9-T002, DF-G2-T008 | REMAINING_BACKLOG | NOT_STARTED |
| DF-G9-T004 | G9 | P0 | QA | Concurrency/restart/security regression complete | 2 | DF-G9-T003 | REMAINING_BACKLOG | NOT_STARTED |
| DF-G9-T005 | G9 | P0 | QA | Final browser/export/recovery acceptance | 2 | DF-G9-T004 | REMAINING_BACKLOG | NOT_STARTED |
| DF-G10-T001 | G10 | P0 | DEMO | Core/quality/NiFi demo rehearsal | 2 | DF-G9-T002 | Day10 | NOT_STARTED |
| DF-G10-T002 | G10 | P0 | DEMO | Documents/evidence/index and defense Q&A | 2 | DF-G10-T001 | Day10 | NOT_STARTED |
| DF-G10-T003 | G10 | P0 | DEMO | Offline backup/reset recovery rehearsal | 2 | DF-G10-T002 | Day10 | NOT_STARTED |
| DF-G10-T004 | G10 | P0 | QA | Final Gate E evidence signoff | 1 | DF-G9-T003, DF-G9-T004, DF-G9-T005, DF-G10-T003 | REMAINING_BACKLOG | NOT_STARTED |
| DF-G8-T001 | G8 | P1 | GH | GitHub grants/identity/allowlist contract | 2 | DF-G7-T003, DF-G9-T001 | REMAINING_BACKLOG | CONDITIONAL_P1_NOT_STARTED |
| DF-G8-T002 | G8 | P1 | GH | GitHub NiFi paging collection | 2 | DF-G8-T001 | REMAINING_BACKLOG | CONDITIONAL_P1_NOT_STARTED |
| DF-G8-T003 | G8 | P1 | GH | Durable page cache/checkpoint/fullweek | 2 | DF-G8-T002 | REMAINING_BACKLOG | CONDITIONAL_P1_NOT_STARTED |
| DF-G8-T004 | G8 | P1 | GH | Commits/PR mapping and revisions | 3 | DF-G8-T003 | REMAINING_BACKLOG | CONDITIONAL_P1_NOT_STARTED |
| DF-G8-T005 | G8 | P1 | GH | Rate limit/revoke/lost page recovery | 2 | DF-G8-T004 | REMAINING_BACKLOG | CONDITIONAL_P1_NOT_STARTED |
| DF-G8-T006 | G8 | P1 | GH | Live/synthetic collector E2E gate | 2 | DF-G8-T005 | REMAINING_BACKLOG | CONDITIONAL_P1_NOT_STARTED |
| DF-G8-T007 | G8 | P1 | JC | Jira CSV schema/header/status contract | 2 | DF-G7-T003, DF-G9-T001 | REMAINING_BACKLOG | CONDITIONAL_P1_NOT_STARTED |
| DF-G8-T008 | G8 | P1 | JC | Jira CSV parser/multiline/Unicode | 2 | DF-G8-T007 | REMAINING_BACKLOG | CONDITIONAL_P1_NOT_STARTED |
| DF-G8-T009 | G8 | P1 | JC | Jira identity/export timestamp mapping | 2 | DF-G8-T008 | REMAINING_BACKLOG | CONDITIONAL_P1_NOT_STARTED |
| DF-G8-T010 | G8 | P1 | XL | XLSX binary extension and template | 2 | DF-G7-T003, DF-G9-T001 | REMAINING_BACKLOG | CONDITIONAL_P1_NOT_STARTED |
| DF-G8-T011 | G8 | P1 | XL | POI bounded workbook parser | 2 | DF-G8-T010 | REMAINING_BACKLOG | CONDITIONAL_P1_NOT_STARTED |
| DF-G8-T012 | G8 | P1 | XL | Native dates/formula/leading zero rules | 2 | DF-G8-T011 | REMAINING_BACKLOG | CONDITIONAL_P1_NOT_STARTED |
| DF-G8-T013 | G8 | P1 | XL | Sheet/row/cell locator + manifest | 2 | DF-G8-T012 | REMAINING_BACKLOG | CONDITIONAL_P1_NOT_STARTED |
| DF-G8-T014 | G8 | P1 | XL | XLSX invalid/security fixtures | 2 | DF-G8-T013 | REMAINING_BACKLOG | CONDITIONAL_P1_NOT_STARTED |
| DF-G8-T015 | G8 | P1 | DX | DOCX download contract/current grants | 2 | DF-G7-T003, DF-G9-T001 | REMAINING_BACKLOG | CONDITIONAL_P1_NOT_STARTED |
| DF-G8-T016 | G8 | P1 | DX | XWPF template and selected fields | 2 | DF-G8-T015 | REMAINING_BACKLOG | CONDITIONAL_P1_NOT_STARTED |
| DF-G8-T017 | G8 | P1 | DX | DOCX tables/Unicode pagination | 2 | DF-G8-T016 | REMAINING_BACKLOG | CONDITIONAL_P1_NOT_STARTED |
| DF-G8-T018 | G8 | P1 | DX | Browser download/audit authorization | 2 | DF-G8-T017 | REMAINING_BACKLOG | CONDITIONAL_P1_NOT_STARTED |
| DF-G8-T019 | G8 | P1 | QA | Expansion integration regression | 2 | DF-G8-T006, DF-G8-T009, DF-G8-T014, DF-G8-T018 | REMAINING_BACKLOG | CONDITIONAL_P1_NOT_STARTED |
| DF-G8-T020 | G8 | P1 | QA | DOCX Word/LibreOffice rendering + P1 Gate D | 2 | DF-G8-T019 | REMAINING_BACKLOG | CONDITIONAL_P1_NOT_STARTED |
| DF-G9-T006 | G9 | RESERVE | QA | Contingency allocation 1 | 2 | Entry Gate 0 | Day03 | UNCONSUMED_RESERVE |
| DF-G9-T007 | G9 | RESERVE | QA | Contingency allocation 2 | 2 | Entry Gate 0 | Day05 | UNCONSUMED_RESERVE |
| DF-G9-T008 | G9 | RESERVE | QA | Contingency allocation 3 | 2 | Entry Gate 0 | Day07 | UNCONSUMED_RESERVE |
| DF-G9-T009 | G9 | RESERVE | QA | Contingency allocation 4 | 2 | Entry Gate 0 | Day08 | UNCONSUMED_RESERVE |
| DF-G9-T010 | G9 | RESERVE | QA | Contingency allocation 5 | 2 | Entry Gate 0 | Day09 | UNCONSUMED_RESERVE |
| DF-G9-T011 | G9 | RESERVE | QA | Contingency allocation 6 | 2 | Entry Gate 0 | Day10 | UNCONSUMED_RESERVE |

## Task contracts: requirement, API, DB, NiFi, UI, test và acceptance

Mỗi dòng dưới là reference tới canonical task, không định nghĩa ID mới. P0 mappings derive từ SRS; P1 dùng namespace riêng. Cột Evidence áp dụng trước khi đóng task, không phải artifact đã có.

| Task reference | Requirements | API | DB | PIPE/UI | Tests / evidence | Acceptance criteria |
|---|---|---|---|---|---|---|
| DF-G1-T001 | DF-NFR-009, DF-NFR-014 | N/A | N/A | N/A; N/A | DF-TC-068, DF-TC-069, DF-TC-071; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | Lập resource inventory, chủ sở hữu, xác minh không dùng DB/volume AI |
| DF-G1-T002 | DF-NFR-007 | N/A | N/A | N/A; N/A | DF-TC-068, DF-TC-069, DF-TC-071, DF-TC-081 (bằng chứng một phần); unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | Ứng dụng độc lập khởi động fail-closed khithiếu config, không sửa Maven UTB |
| DF-G1-T003 | DF-FR-001; DF-NFR-004, DF-NFR-007 | DF-API-001, DF-API-005 | DF-DB-001 | DF-PIPE-001; DF-UI-001 | DF-TC-038, DF-TC-039, DF-TC-040; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | Contract fixtures wrong actor/case/service bị từ chối |
| DF-G1-T004 | DF-FR-029; DF-NFR-010, DF-NFR-011 | DF-API-001, DF-API-002, DF-API-003, DF-API-004 | DF-DB-008, DF-DB-011 | N/A; DF-UI-008 | DF-TC-015, DF-TC-059, DF-TC-071, DF-TC-072; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | Route stub lazy load chỉ synthetic; loading/error/empty có handler |
| DF-G1-T005 | DF-FR-028; DF-NFR-009, DF-NFR-014 | DF-API-009, DF-API-010 | DF-DB-003, DF-DB-009 | DF-PIPE-001, DF-PIPE-002; DF-UI-001, DF-UI-003 | DF-TC-069, DF-TC-070; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | Pin NiFi/JRE/NAR, stub synthetic ACK server; chưa gọi GateA full PASS |
| DF-G1-T006 | DF-FR-002, DF-FR-003, DF-FR-030; DF-NFR-003 | DF-API-009, DF-API-010 | DF-DB-003, DF-DB-004, DF-DB-005, DF-DB-009, DF-DB-001 | DF-PIPE-001, DF-PIPE-002; DF-UI-001, DF-UI-003 | DF-TC-041, DF-TC-042, DF-TC-043, DF-TC-044, DF-TC-045, DF-TC-073; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | Ready files immutable generation, không.part được nhận |
| DF-G2-T001 | DF-FR-001, DF-FR-007; DF-NFR-004, DF-NFR-005 | DF-API-001, DF-API-005, DF-API-002, DF-API-007, DF-API-009, DF-API-010 | DF-DB-001, DF-DB-002, DF-DB-004, DF-DB-005 | DF-PIPE-001, DF-PIPE-002; DF-UI-001, DF-UI-003 | DF-TC-038, DF-TC-039, DF-TC-040, DF-TC-050, DF-TC-051; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | Principal tốithiểu, không cookie/token browser sang NiFi |
| DF-G2-T002 | DF-FR-001, DF-FR-007; DF-NFR-004 | DF-API-001, DF-API-005, DF-API-002, DF-API-007, DF-API-009, DF-API-010 | DF-DB-001, DF-DB-002, DF-DB-004, DF-DB-005 | DF-PIPE-001, DF-PIPE-002; DF-UI-001, DF-UI-003 | DF-TC-038, DF-TC-039, DF-TC-040, DF-TC-050, DF-TC-051; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | Revoke grant/current assignment kiểm trước mọi dữ liệu/receipt |
| DF-G2-T003 | DF-FR-002, DF-FR-003, DF-FR-007, DF-FR-030; DF-NFR-003 | DF-API-009, DF-API-010, DF-API-001, DF-API-002, DF-API-005, DF-API-007 | DF-DB-003, DF-DB-004, DF-DB-005, DF-DB-009, DF-DB-001, DF-DB-002 | DF-PIPE-001, DF-PIPE-002; DF-UI-001, DF-UI-003 | DF-TC-041, DF-TC-042, DF-TC-043, DF-TC-044, DF-TC-045, DF-TC-039, DF-TC-050, DF-TC-051, DF-TC-073; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | DF DB riêng; source identity không auto-map theo tên |
| DF-G2-T004 | DF-FR-008, DF-FR-009, DF-FR-014; DF-NFR-003 | DF-API-009, DF-API-010, DF-API-001, DF-API-002, DF-API-005, DF-API-007 | DF-DB-003, DF-DB-004, DF-DB-005, DF-DB-009, DF-DB-006, DF-DB-007, DF-DB-008, DF-DB-010, DF-DB-001, DF-DB-002 | DF-PIPE-001, DF-PIPE-002; DF-UI-001, DF-UI-003, DF-UI-002, DF-UI-004, DF-UI-006 | DF-TC-018, DF-TC-026, DF-TC-049, DF-TC-052, DF-TC-053, DF-TC-059, DF-TC-060; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | FK nội bộ /unique business scope/version có regression |
| DF-G2-T005 | DF-FR-016, DF-FR-019, DF-FR-025, DF-FR-027; DF-NFR-003, DF-NFR-006 | DF-API-001, DF-API-003, DF-API-005, DF-API-006, DF-API-008, DF-API-004, DF-API-009, DF-API-010 | DF-DB-008, DF-DB-011, DF-DB-010, DF-DB-003, DF-DB-009, DF-DB-004, DF-DB-005, DF-DB-006, DF-DB-007 | DF-PIPE-002, DF-PIPE-001; DF-UI-006, DF-UI-001, DF-UI-003 | DF-TC-019, DF-TC-034, DF-TC-061, DF-TC-036, DF-TC-037, DF-TC-065, DF-TC-018, DF-TC-020, DF-TC-021, DF-TC-022, DF-TC-023, DF-TC-024, DF-TC-025, DF-TC-026, DF-TC-031, DF-TC-032, DF-TC-033, DF-TC-046, DF-TC-052, DF-TC-056, DF-TC-068; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | Receipt unique và audit atomic; không tạo UTB table khi chưa cần |
| DF-G2-T006 | DF-FR-017, DF-FR-019; DF-NFR-003, DF-NFR-004, DF-NFR-008 | DF-API-003, DF-API-006, DF-API-008, DF-API-001, DF-API-004, DF-API-005 | DF-DB-008, DF-DB-011, DF-DB-010 | N/A; DF-UI-006 | DF-TC-034, DF-TC-062, DF-TC-063, DF-TC-036, DF-TC-037, DF-TC-061, DF-TC-065; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | Chứng minh ledger-readthiếu thì UNVERIFIED; không coi NOT_FOUND là NOT_COMMITTED |
| DF-G2-T007 | DF-FR-004, DF-FR-026, DF-FR-027; DF-NFR-005, DF-NFR-008 | DF-API-009, DF-API-010, DF-API-001, DF-API-005 | DF-DB-003, DF-DB-004, DF-DB-005, DF-DB-009, DF-DB-010, DF-DB-006, DF-DB-007, DF-DB-008, DF-DB-011 | DF-PIPE-001, DF-PIPE-002; DF-UI-001, DF-UI-003 | DF-TC-043, DF-TC-045, DF-TC-046, DF-TC-025, DF-TC-029, DF-TC-031, DF-TC-067, DF-TC-052, DF-TC-056, DF-TC-068, DF-TC-079; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | Không xóa referenced raw/receipt đang cần replay; expired có state có bằng chứng |
| DF-G2-T008 | DF-FR-001, DF-FR-007, DF-FR-027; DF-NFR-003, DF-NFR-004, DF-NFR-007 | DF-API-001, DF-API-005, DF-API-002, DF-API-007, DF-API-009, DF-API-010 | DF-DB-001, DF-DB-002, DF-DB-004, DF-DB-005, DF-DB-006, DF-DB-007, DF-DB-008, DF-DB-010, DF-DB-011 | DF-PIPE-001, DF-PIPE-002; DF-UI-001, DF-UI-003 | DF-TC-038, DF-TC-039, DF-TC-040, DF-TC-050, DF-TC-051, DF-TC-046, DF-TC-052, DF-TC-056, DF-TC-068, DF-TC-078; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | Empty DF migration và deny-cross-scope cases có evidence |
| DF-G3-T001 | DF-FR-002, DF-FR-003, DF-FR-004, DF-FR-030; DF-NFR-003, DF-NFR-005 | DF-API-009, DF-API-010 | DF-DB-003, DF-DB-004, DF-DB-005, DF-DB-009, DF-DB-001 | DF-PIPE-001, DF-PIPE-002; DF-UI-001, DF-UI-003 | DF-TC-041, DF-TC-042, DF-TC-043, DF-TC-044, DF-TC-045, DF-TC-046, DF-TC-073; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | Bytes durable trước parse, same generation khác hash409 |
| DF-G3-T002 | DF-FR-002, DF-FR-003, DF-FR-004, DF-FR-005, DF-FR-006; DF-NFR-003 | DF-API-009, DF-API-010 | DF-DB-003, DF-DB-004, DF-DB-005, DF-DB-009 | DF-PIPE-001, DF-PIPE-002; DF-UI-001, DF-UI-003 | DF-TC-041, DF-TC-042, DF-TC-043, DF-TC-044, DF-TC-045, DF-TC-046, DF-TC-047, DF-TC-048, DF-TC-049; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | Mọi row giữ native/locator, 200/201 và malformed có kết quả rõ |
| DF-G3-T003 | DF-FR-005, DF-FR-030; DF-NFR-003 | DF-API-009, DF-API-010 | DF-DB-003, DF-DB-004, DF-DB-005, DF-DB-009, DF-DB-001 | DF-PIPE-001, DF-PIPE-002; DF-UI-001, DF-UI-003 | DF-TC-041, DF-TC-044, DF-TC-047, DF-TC-042, DF-TC-073; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | MANIFEST_CHECK read-only, 0..200; CHUNK1..20; whole-body guard |
| DF-G3-T004 | DF-FR-008, DF-FR-025; DF-NFR-002, DF-NFR-003, DF-NFR-006 | DF-API-009, DF-API-010 | DF-DB-003, DF-DB-004, DF-DB-005, DF-DB-009, DF-DB-010 | DF-PIPE-001, DF-PIPE-002; DF-UI-001, DF-UI-003 | DF-TC-018, DF-TC-026, DF-TC-049, DF-TC-019, DF-TC-020, DF-TC-021, DF-TC-022, DF-TC-023, DF-TC-024, DF-TC-025, DF-TC-031, DF-TC-032, DF-TC-033, DF-TC-077; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | 21 records,2chunks, lostACK cuối trả receipt cũ 200, không counter/audit lần 2 |
| DF-G3-T005 | DF-FR-002, DF-FR-003, DF-FR-004, DF-FR-030; DF-NFR-002, DF-NFR-009 | DF-API-009, DF-API-010 | DF-DB-003, DF-DB-004, DF-DB-005, DF-DB-009, DF-DB-001 | DF-PIPE-001, DF-PIPE-002; DF-UI-001, DF-UI-003 | DF-TC-041, DF-TC-042, DF-TC-043, DF-TC-044, DF-TC-045, DF-TC-046, DF-TC-073; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | Listing strategy qua GateA; equal/oldmtime có expected rõ; không promise vô hạn |
| DF-G3-T006 | DF-FR-005, DF-FR-028, DF-FR-030; DF-NFR-003 | DF-API-009, DF-API-010 | DF-DB-003, DF-DB-004, DF-DB-005, DF-DB-009, DF-DB-001 | DF-PIPE-001, DF-PIPE-002; DF-UI-001, DF-UI-003 | DF-TC-041, DF-TC-044, DF-TC-047, DF-TC-069, DF-TC-070, DF-TC-042, DF-TC-073; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | 0/20/21/200 đúng routing, giữ ordinal/key/native body |
| DF-G3-T007 | DF-FR-025, DF-FR-028; DF-NFR-002, DF-NFR-003 | DF-API-009, DF-API-010 | DF-DB-003, DF-DB-009, DF-DB-010 | DF-PIPE-002, DF-PIPE-001; DF-UI-001, DF-UI-003 | DF-TC-018, DF-TC-019, DF-TC-020, DF-TC-021, DF-TC-022, DF-TC-023, DF-TC-024, DF-TC-025, DF-TC-026, DF-TC-031, DF-TC-032, DF-TC-033, DF-TC-069, DF-TC-070; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | 4096 accepted,4097 blocked kể cả valid-prefix; Original giữ nguyên |
| DF-G3-T008 | DF-FR-025, DF-FR-026, DF-FR-028; DF-NFR-002, DF-NFR-008 | DF-API-009, DF-API-010, DF-API-001, DF-API-005 | DF-DB-003, DF-DB-009, DF-DB-010, DF-DB-004, DF-DB-005 | DF-PIPE-002, DF-PIPE-001; DF-UI-001, DF-UI-003 | DF-TC-018, DF-TC-019, DF-TC-020, DF-TC-021, DF-TC-022, DF-TC-023, DF-TC-024, DF-TC-025, DF-TC-026, DF-TC-031, DF-TC-032, DF-TC-033, DF-TC-029, DF-TC-067, DF-TC-069, DF-TC-070, DF-TC-076; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | 18instances/10types/2PG;≤3attempts, no409/429retry; metadata gate trước HTTP |
| DF-G3-T009 | DF-FR-025, DF-FR-026, DF-FR-028; DF-NFR-002, DF-NFR-009, DF-NFR-013 | DF-API-009, DF-API-010, DF-API-001, DF-API-005 | DF-DB-003, DF-DB-009, DF-DB-010, DF-DB-004, DF-DB-005 | DF-PIPE-002, DF-PIPE-001; DF-UI-001, DF-UI-003 | DF-TC-018, DF-TC-019, DF-TC-020, DF-TC-021, DF-TC-022, DF-TC-023, DF-TC-024, DF-TC-025, DF-TC-026, DF-TC-031, DF-TC-032, DF-TC-033, DF-TC-029, DF-TC-067, DF-TC-069, DF-TC-070, DF-TC-087; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | 5×200:1000terminal,5PREPARE+50CHUNKreceipts,5validationACK;60initialHTTP |
| DF-G3-T010 | DF-FR-004, DF-FR-008, DF-FR-025, DF-FR-026; DF-NFR-003, DF-NFR-008 | DF-API-009, DF-API-010, DF-API-001, DF-API-005 | DF-DB-003, DF-DB-004, DF-DB-005, DF-DB-009, DF-DB-010 | DF-PIPE-001, DF-PIPE-002; DF-UI-001, DF-UI-003 | DF-TC-043, DF-TC-045, DF-TC-046, DF-TC-018, DF-TC-026, DF-TC-049, DF-TC-019, DF-TC-020, DF-TC-021, DF-TC-022, DF-TC-023, DF-TC-024, DF-TC-025, DF-TC-031, DF-TC-032, DF-TC-033, DF-TC-029, DF-TC-067; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | Expired receipt/active generation race không new effect hoặc leak |
| DF-G4-T001 | DF-FR-006; DF-NFR-003 | DF-API-010 | DF-DB-004, DF-DB-005, DF-DB-009 | DF-PIPE-002; DF-UI-001, DF-UI-003 | DF-TC-048, DF-TC-049; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | Golden12valid/4dup/4invalid; giữ mọi terminal occurrence |
| DF-G4-T002 | DF-FR-007; DF-NFR-004, DF-NFR-005 | DF-API-001, DF-API-002, DF-API-005, DF-API-007, DF-API-009, DF-API-010 | DF-DB-001, DF-DB-002, DF-DB-004, DF-DB-005 | DF-PIPE-001, DF-PIPE-002; DF-UI-001, DF-UI-003 | DF-TC-039, DF-TC-050, DF-TC-051; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | Hai người trùng tên không ghép; mapping có current scope |
| DF-G4-T003 | DF-FR-008; DF-NFR-003 | DF-API-009, DF-API-010 | DF-DB-003, DF-DB-004, DF-DB-005, DF-DB-009 | DF-PIPE-001, DF-PIPE-002; DF-UI-001, DF-UI-003 | DF-TC-018, DF-TC-026, DF-TC-049; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | Retry HTTP không nhân occurrence; source duplicate vẫn có locator riêng |
| DF-G4-T004 | DF-FR-009, DF-FR-010; DF-NFR-003 | DF-API-001, DF-API-002, DF-API-005, DF-API-007 | DF-DB-004, DF-DB-005, DF-DB-006, DF-DB-007, DF-DB-008, DF-DB-010 | DF-PIPE-002; DF-UI-002, DF-UI-003, DF-UI-004 | DF-TC-052, DF-TC-053, DF-TC-054, DF-TC-055; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | Không fuzzy title; một work nhiều evidence; DONE/IP conflict rõ |
| DF-G4-T005 | DF-FR-012, DF-FR-026, DF-FR-027; DF-NFR-006, DF-NFR-013 | DF-API-001, DF-API-005, DF-API-009, DF-API-010 | DF-DB-001, DF-DB-003, DF-DB-004, DF-DB-005, DF-DB-006, DF-DB-007, DF-DB-009, DF-DB-010, DF-DB-008, DF-DB-011 | DF-PIPE-002, DF-PIPE-001; DF-UI-001, DF-UI-003 | DF-TC-049, DF-TC-058, DF-TC-025, DF-TC-029, DF-TC-031, DF-TC-067, DF-TC-046, DF-TC-052, DF-TC-056, DF-TC-068; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | Last received/processed/feedback tách biệt, UNKNOWN không giả FAILED |
| DF-G4-T006 | DF-FR-006, DF-FR-007, DF-FR-008, DF-FR-009, DF-FR-010, DF-FR-012; DF-NFR-003, DF-NFR-004 | DF-API-010, DF-API-001, DF-API-002, DF-API-005, DF-API-007, DF-API-009 | DF-DB-004, DF-DB-005, DF-DB-009, DF-DB-001, DF-DB-002, DF-DB-003, DF-DB-006, DF-DB-007, DF-DB-008, DF-DB-010 | DF-PIPE-002, DF-PIPE-001; DF-UI-001, DF-UI-003, DF-UI-002, DF-UI-004 | DF-TC-048, DF-TC-049, DF-TC-039, DF-TC-050, DF-TC-051, DF-TC-018, DF-TC-026, DF-TC-052, DF-TC-053, DF-TC-054, DF-TC-055, DF-TC-058; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | Golden và cross-student, missing sources/late versions không leak |
| DF-G5-T001 | DF-FR-009, DF-FR-010, DF-FR-011, DF-FR-013; DF-NFR-003, DF-NFR-010 | DF-API-001, DF-API-002, DF-API-005, DF-API-007 | DF-DB-004, DF-DB-005, DF-DB-006, DF-DB-007, DF-DB-008, DF-DB-010 | DF-PIPE-002; DF-UI-002, DF-UI-003, DF-UI-004, DF-UI-005 | DF-TC-052, DF-TC-053, DF-TC-054, DF-TC-055, DF-TC-056, DF-TC-057, DF-TC-059; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | Link/exclude/resolve preview không persist decisions |
| DF-G5-T002 | DF-FR-014, DF-FR-015; DF-NFR-003 | DF-API-002, DF-API-007 | DF-DB-001, DF-DB-002, DF-DB-006, DF-DB-007, DF-DB-008, DF-DB-010 | DF-PIPE-002; DF-UI-006 | DF-TC-059, DF-TC-060, DF-TC-015; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | Atomic current guards + candidate/mapping/source versions,409 giữ proposal |
| DF-G5-T003 | DF-FR-011, DF-FR-014, DF-FR-024; DF-NFR-003 | DF-API-002, DF-API-007, DF-API-001, DF-API-004, DF-API-005, DF-API-008 | DF-DB-006, DF-DB-007, DF-DB-008, DF-DB-010, DF-DB-001, DF-DB-002, DF-DB-011 | DF-PIPE-002; DF-UI-002, DF-UI-003, DF-UI-004, DF-UI-006, DF-UI-007 | DF-TC-056, DF-TC-057, DF-TC-059, DF-TC-060, DF-TC-008, DF-TC-009, DF-TC-010, DF-TC-011, DF-TC-012, DF-TC-013, DF-TC-017; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | Golden5works/10evidence;0attachments,0excluded UTH47 leak |
| DF-G5-T004 | DF-FR-012, DF-FR-014, DF-FR-016; DF-NFR-003, DF-NFR-004 | DF-API-001, DF-API-005, DF-API-002, DF-API-007, DF-API-003, DF-API-006, DF-API-008 | DF-DB-001, DF-DB-003, DF-DB-004, DF-DB-005, DF-DB-006, DF-DB-007, DF-DB-002, DF-DB-008, DF-DB-010, DF-DB-011 | DF-PIPE-002; DF-UI-001, DF-UI-006 | DF-TC-049, DF-TC-058, DF-TC-059, DF-TC-060, DF-TC-019, DF-TC-034, DF-TC-061; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | COMPLETE0 dựa durable009+explicitack; decision-only không handoff |
| DF-G5-T005 | DF-FR-014, DF-FR-015; DF-NFR-003, DF-NFR-004 | DF-API-002, DF-API-007 | DF-DB-001, DF-DB-002, DF-DB-006, DF-DB-007, DF-DB-008, DF-DB-010 | DF-PIPE-002; DF-UI-006 | DF-TC-059, DF-TC-060, DF-TC-015, DF-TC-077; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | Hai tab/CAS/revoke/link-version drift,1winner,0overwrite |
| DF-G6-T001 | DF-FR-016, DF-FR-019; DF-NFR-003, DF-NFR-008 | DF-API-001, DF-API-003, DF-API-005, DF-API-006, DF-API-008, DF-API-004 | DF-DB-008, DF-DB-011, DF-DB-010 | N/A; DF-UI-006 | DF-TC-019, DF-TC-034, DF-TC-061, DF-TC-036, DF-TC-037, DF-TC-065; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | Đóng tab vẫn tìm lại command key từ DF, không dựa browserstorage |
| DF-G6-T002 | DF-FR-017, DF-FR-018; DF-NFR-003, DF-NFR-004, DF-NFR-006 | DF-API-003, DF-API-006, DF-API-008, DF-API-004 | DF-DB-008, DF-DB-011, DF-DB-010 | N/A; DF-UI-006 | DF-TC-034, DF-TC-062, DF-TC-063, DF-TC-004, DF-TC-005, DF-TC-014, DF-TC-064, DF-TC-080; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | Fresh guard+outerledger+canonical writer cùng UTBTX; HTTP ngoài TX |
| DF-G6-T003 | DF-FR-018; DF-NFR-003, DF-NFR-004 | DF-API-003, DF-API-004, DF-API-006, DF-API-008 | DF-DB-008, DF-DB-011 | N/A; DF-UI-006 | DF-TC-004, DF-TC-005, DF-TC-014, DF-TC-064; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | ChỉboundDRAFT, currentprojection+CAS;manualedit/SUBMITTED deny |
| DF-G6-T004 | DF-FR-019; DF-NFR-002, DF-NFR-003, DF-NFR-008 | DF-API-001, DF-API-003, DF-API-004, DF-API-005, DF-API-008 | DF-DB-008, DF-DB-011, DF-DB-010 | N/A; DF-UI-006 | DF-TC-034, DF-TC-036, DF-TC-037, DF-TC-061, DF-TC-065, DF-TC-076, DF-TC-082; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | Samekeyreconcile, expiredread-onlyUNVERIFIED,0duplicateDRAFT |
| DF-G6-T005 | DF-FR-020, DF-FR-021, DF-FR-022, DF-FR-023, DF-FR-024; DF-NFR-003, DF-NFR-004 | DF-API-004, DF-API-008, DF-API-001, DF-API-005 | DF-DB-011, DF-DB-010, DF-DB-008 | N/A; DF-UI-007 | DF-TC-001, DF-TC-002, DF-TC-004, DF-TC-003, DF-TC-007, DF-TC-005, DF-TC-006, DF-TC-012, DF-TC-011, DF-TC-013, DF-TC-016, DF-TC-066, DF-TC-008, DF-TC-009, DF-TC-010, DF-TC-017; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | Native submit/review/revision reuse; mirror đúng revision, no watermarkregression |
| DF-G6-T006 | DF-FR-017, DF-FR-018, DF-FR-019, DF-FR-020, DF-FR-021, DF-FR-022, DF-FR-023, DF-FR-024; DF-NFR-003, DF-NFR-004, DF-NFR-008 | DF-API-003, DF-API-006, DF-API-008, DF-API-004, DF-API-001, DF-API-005 | DF-DB-008, DF-DB-011, DF-DB-010 | N/A; DF-UI-006, DF-UI-007 | DF-TC-034, DF-TC-062, DF-TC-063, DF-TC-004, DF-TC-005, DF-TC-014, DF-TC-064, DF-TC-036, DF-TC-037, DF-TC-061, DF-TC-065, DF-TC-001, DF-TC-002, DF-TC-003, DF-TC-007, DF-TC-006, DF-TC-012, DF-TC-011, DF-TC-013, DF-TC-016, DF-TC-066, DF-TC-008, DF-TC-009, DF-TC-010, DF-TC-017; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | Concurrent/lostACK/tabclose/manuallyedited/grantrevoked không duplicate |
| DF-G6-T007 | DF-FR-023, DF-FR-024; DF-NFR-003, DF-NFR-005 | DF-API-004, DF-API-008, DF-API-001, DF-API-005 | DF-DB-011, DF-DB-010, DF-DB-008 | N/A; DF-UI-007 | DF-TC-007, DF-TC-011, DF-TC-013, DF-TC-016, DF-TC-066, DF-TC-008, DF-TC-009, DF-TC-010, DF-TC-012, DF-TC-017; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | Out-of-order observations/currentrevision privacy không leak |
| DF-G7-T001 | DF-FR-012, DF-FR-027, DF-FR-029; DF-NFR-010, DF-NFR-011, DF-NFR-013 | DF-API-001, DF-API-005, DF-API-002, DF-API-003, DF-API-004 | DF-DB-001, DF-DB-003, DF-DB-004, DF-DB-005, DF-DB-006, DF-DB-007, DF-DB-008, DF-DB-010, DF-DB-011 | DF-PIPE-002, DF-PIPE-001; DF-UI-001, DF-UI-003, DF-UI-008 | DF-TC-049, DF-TC-058, DF-TC-046, DF-TC-052, DF-TC-056, DF-TC-068, DF-TC-015, DF-TC-059, DF-TC-071, DF-TC-072; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | Three timestamps/coverage chuẩn,table/drawer không lộraw ngoài quyền |
| DF-G7-T002 | DF-FR-009, DF-FR-010, DF-FR-011, DF-FR-013, DF-FR-014, DF-FR-015, DF-FR-016, DF-FR-017, DF-FR-018, DF-FR-019, DF-FR-029; DF-NFR-010 | DF-API-001, DF-API-002, DF-API-005, DF-API-007, DF-API-003, DF-API-006, DF-API-008, DF-API-004 | DF-DB-004, DF-DB-005, DF-DB-006, DF-DB-007, DF-DB-008, DF-DB-010, DF-DB-001, DF-DB-002, DF-DB-011 | DF-PIPE-002; DF-UI-002, DF-UI-003, DF-UI-004, DF-UI-005, DF-UI-006, DF-UI-008 | DF-TC-052, DF-TC-053, DF-TC-054, DF-TC-055, DF-TC-056, DF-TC-057, DF-TC-059, DF-TC-060, DF-TC-015, DF-TC-019, DF-TC-034, DF-TC-061, DF-TC-062, DF-TC-063, DF-TC-004, DF-TC-005, DF-TC-014, DF-TC-064, DF-TC-036, DF-TC-037, DF-TC-065, DF-TC-071, DF-TC-072, DF-TC-084; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | 12actions handlers,state400/409/503 giữ input, serverkeyrecovery. Kiểm tra luồng bàn phím và focus cơ bản. Bài đầy đủ DF-TC-086 thuộc DF-G7-T004 |
| DF-G7-T003 | DF-FR-020, DF-FR-021, DF-FR-022, DF-FR-023, DF-FR-024, DF-FR-029; DF-NFR-010, DF-NFR-011, DF-NFR-014 | DF-API-004, DF-API-008, DF-API-001, DF-API-005, DF-API-002, DF-API-003 | DF-DB-011, DF-DB-010, DF-DB-008 | N/A; DF-UI-007, DF-UI-008 | DF-TC-001, DF-TC-002, DF-TC-004, DF-TC-003, DF-TC-007, DF-TC-005, DF-TC-006, DF-TC-012, DF-TC-011, DF-TC-013, DF-TC-016, DF-TC-066, DF-TC-008, DF-TC-009, DF-TC-010, DF-TC-017, DF-TC-015, DF-TC-059, DF-TC-071, DF-TC-072, DF-TC-085; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | 2 nguồn →confirm→DRAFT→submit→review→feedback, NiFi thật. Bằng chứng demo sớm. Gate C cần đủ bằng chứng Gate A/B và các ca bắt buộc thuộc Gate C |
| DF-G7-T004 | DF-FR-029; DF-NFR-011, DF-NFR-012 | DF-API-001, DF-API-002, DF-API-003, DF-API-004 | DF-DB-008, DF-DB-011 | N/A; DF-UI-008 | DF-TC-015, DF-TC-059, DF-TC-071, DF-TC-072, DF-TC-085, DF-TC-086; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | 1366×768/1920×1080; focusreturn, labels, keyboard, contrast đo |
| DF-G7-T005 | DF-FR-015, DF-FR-019, DF-FR-029; DF-NFR-004, DF-NFR-008, DF-NFR-010 | DF-API-002, DF-API-007, DF-API-001, DF-API-003, DF-API-004, DF-API-005, DF-API-008 | DF-DB-001, DF-DB-002, DF-DB-006, DF-DB-007, DF-DB-008, DF-DB-011, DF-DB-010 | DF-PIPE-002; DF-UI-006, DF-UI-008 | DF-TC-015, DF-TC-060, DF-TC-034, DF-TC-036, DF-TC-037, DF-TC-061, DF-TC-065, DF-TC-059, DF-TC-071, DF-TC-072, DF-TC-084; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | Logout clears sensitive state;refresh/tabclose/sessionexpiry không lostauthority |
| DF-G9-T001 | DF-FR-025, DF-FR-026, DF-FR-027, DF-FR-028; DF-NFR-001, DF-NFR-002, DF-NFR-003, DF-NFR-004, DF-NFR-006 | DF-API-009, DF-API-010, DF-API-001, DF-API-005 | DF-DB-003, DF-DB-009, DF-DB-010, DF-DB-004, DF-DB-005, DF-DB-006, DF-DB-007, DF-DB-008, DF-DB-011 | DF-PIPE-002, DF-PIPE-001; DF-UI-001, DF-UI-003 | DF-TC-018, DF-TC-019, DF-TC-020, DF-TC-021, DF-TC-022, DF-TC-023, DF-TC-024, DF-TC-025, DF-TC-026, DF-TC-031, DF-TC-032, DF-TC-033, DF-TC-029, DF-TC-067, DF-TC-046, DF-TC-052, DF-TC-056, DF-TC-068, DF-TC-069, DF-TC-070; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | Chạy critical P0 regression, quyền/retry/rollback/duplicates có diff evidence |
| DF-G9-T002 | DF-FR-028, DF-FR-030; DF-NFR-001, DF-NFR-009, DF-NFR-013, DF-NFR-014 | DF-API-009, DF-API-010 | DF-DB-003, DF-DB-009, DF-DB-001, DF-DB-004 | DF-PIPE-001, DF-PIPE-002; DF-UI-001, DF-UI-003 | DF-TC-069, DF-TC-070, DF-TC-042, DF-TC-073, DF-TC-075, DF-TC-083, DF-TC-087; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | 5×200 đúng60HTTPinitial/55durablereceipts, resource measurements, offlinecore |
| DF-G9-T003 | DF-NFR-001, DF-NFR-002, DF-NFR-003, DF-NFR-004, DF-NFR-005, DF-NFR-006, DF-NFR-007, DF-NFR-008, DF-NFR-009, DF-NFR-010, DF-NFR-011, DF-NFR-012, DF-NFR-013, DF-NFR-014 | N/A | N/A | N/A; N/A | DF-TC-068, DF-TC-069, DF-TC-071, DF-TC-080, DF-TC-081; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | 44/44mapped→actualreports;FAIL/NOTRUN giữ nguyên không fakePASS |
| DF-G9-T004 | DF-FR-001, DF-FR-007, DF-FR-008, DF-FR-015, DF-FR-018, DF-FR-019, DF-FR-025, DF-FR-026; DF-NFR-002, DF-NFR-003, DF-NFR-004, DF-NFR-005, DF-NFR-008 | DF-API-001, DF-API-005, DF-API-002, DF-API-007, DF-API-009, DF-API-010, DF-API-003, DF-API-004, DF-API-006, DF-API-008 | DF-DB-001, DF-DB-002, DF-DB-004, DF-DB-005, DF-DB-003, DF-DB-009, DF-DB-006, DF-DB-007, DF-DB-008, DF-DB-011, DF-DB-010 | DF-PIPE-001, DF-PIPE-002; DF-UI-001, DF-UI-003, DF-UI-006 | DF-TC-038, DF-TC-039, DF-TC-040, DF-TC-050, DF-TC-051, DF-TC-018, DF-TC-026, DF-TC-049, DF-TC-015, DF-TC-060, DF-TC-004, DF-TC-005, DF-TC-014, DF-TC-064, DF-TC-034, DF-TC-036, DF-TC-037, DF-TC-061, DF-TC-065, DF-TC-019, DF-TC-020, DF-TC-021, DF-TC-022, DF-TC-023, DF-TC-024, DF-TC-025, DF-TC-031, DF-TC-032, DF-TC-033, DF-TC-029, DF-TC-067, DF-TC-078, DF-TC-079; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | Race/revoke/expiry/restart đủ matrix,0lost/duplicateeffects |
| DF-G9-T005 | DF-FR-029; DF-NFR-010, DF-NFR-011, DF-NFR-012 | DF-API-001, DF-API-002, DF-API-003, DF-API-004 | DF-DB-008, DF-DB-011 | N/A; DF-UI-008 | DF-TC-015, DF-TC-059, DF-TC-071, DF-TC-072; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | Full12actions,2viewports,closedtab/currentpermissions; P1 chỉ nếu implemented |
| DF-G10-T001 | DF-FR-028, DF-FR-029; DF-NFR-013, DF-NFR-014 | DF-API-009, DF-API-010, DF-API-001, DF-API-002, DF-API-003, DF-API-004 | DF-DB-003, DF-DB-009, DF-DB-008, DF-DB-011 | DF-PIPE-001, DF-PIPE-002; DF-UI-001, DF-UI-003, DF-UI-008 | DF-TC-069, DF-TC-070, DF-TC-015, DF-TC-059, DF-TC-071, DF-TC-072; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | Demo5/10/15phút, nêu đúng completed vsplanned, offlinefallback |
| DF-G10-T002 | DF-FR-027; DF-NFR-006, DF-NFR-007 | DF-API-001, DF-API-005 | DF-DB-004, DF-DB-005, DF-DB-006, DF-DB-007, DF-DB-008, DF-DB-010, DF-DB-011 | DF-PIPE-001, DF-PIPE-002; DF-UI-003 | DF-TC-046, DF-TC-052, DF-TC-056, DF-TC-068; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | Ảnh/log/DBdiffsanitized,20Q&A; không chữ ký /approval giả |
| DF-G10-T003 | DF-FR-025, DF-FR-026, DF-FR-028; DF-NFR-008, DF-NFR-014 | DF-API-009, DF-API-010, DF-API-001, DF-API-005 | DF-DB-003, DF-DB-009, DF-DB-010, DF-DB-004, DF-DB-005 | DF-PIPE-002, DF-PIPE-001; DF-UI-001, DF-UI-003 | DF-TC-018, DF-TC-019, DF-TC-020, DF-TC-021, DF-TC-022, DF-TC-023, DF-TC-024, DF-TC-025, DF-TC-026, DF-TC-031, DF-TC-032, DF-TC-033, DF-TC-029, DF-TC-067, DF-TC-069, DF-TC-070, DF-TC-088; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | Chỉprojectownednamespace; restore không đụngAI; timeboxedhandoff |
| DF-G10-T004 | DF-NFR-003, DF-NFR-004, DF-NFR-007 | N/A | N/A | N/A; N/A | DF-TC-068, DF-TC-069, DF-TC-071; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | Không PASS nếu còn mandatoryNOTRUN; userreview và signoff riêng |
| DF-G8-T001 | DF-FR-032; DF-NFR-003, DF-NFR-004, DF-NFR-005, DF-NFR-007; C-P1-REQ-001 | C-P1-API namespace; xem07 | C-P1-DB proposals; xem07 | N/A; N/A | C-P1-TC-001; contract + integration + scoped DB/audit diff | C-P1-REQ-001: GitHub grants/identity/allowlist contract; fixture/offline fallback; không phá P0; TEST_DESIGNED, runtime NOT_RUN |
| DF-G8-T002 | DF-FR-032; DF-NFR-003, DF-NFR-004, DF-NFR-005, DF-NFR-007; C-P1-REQ-001 | C-P1-API namespace; xem07 | C-P1-DB proposals; xem07 | N/A; N/A | C-P1-TC-002; contract + integration + scoped DB/audit diff | C-P1-REQ-001: GitHub NiFi paging collection; fixture/offline fallback; không phá P0; TEST_DESIGNED, runtime NOT_RUN |
| DF-G8-T003 | DF-FR-032; DF-NFR-003, DF-NFR-004, DF-NFR-005, DF-NFR-007; C-P1-REQ-001 | C-P1-API namespace; xem07 | C-P1-DB proposals; xem07 | N/A; N/A | C-P1-TC-003; contract + integration + scoped DB/audit diff | C-P1-REQ-001: Durable page cache/checkpoint/fullweek; fixture/offline fallback; không phá P0; TEST_DESIGNED, runtime NOT_RUN |
| DF-G8-T004 | DF-FR-032; DF-NFR-003, DF-NFR-004, DF-NFR-005, DF-NFR-007; C-P1-REQ-001 | C-P1-API namespace; xem07 | C-P1-DB proposals; xem07 | N/A; N/A | C-P1-TC-004; contract + integration + scoped DB/audit diff | C-P1-REQ-001: Commits/PR mapping and revisions; fixture/offline fallback; không phá P0; TEST_DESIGNED, runtime NOT_RUN |
| DF-G8-T005 | DF-FR-032; DF-NFR-003, DF-NFR-004, DF-NFR-005, DF-NFR-007; C-P1-REQ-001 | C-P1-API namespace; xem07 | C-P1-DB proposals; xem07 | N/A; N/A | C-P1-TC-005; contract + integration + scoped DB/audit diff | C-P1-REQ-001: Rate limit/revoke/lost page recovery; fixture/offline fallback; không phá P0; TEST_DESIGNED, runtime NOT_RUN |
| DF-G8-T006 | DF-FR-032; DF-NFR-003, DF-NFR-004, DF-NFR-005, DF-NFR-007; C-P1-REQ-001 | C-P1-API namespace; xem07 | C-P1-DB proposals; xem07 | N/A; N/A | C-P1-TC-006; contract + integration + scoped DB/audit diff | C-P1-REQ-001: Live/synthetic collector E2E gate; fixture/offline fallback; không phá P0; TEST_DESIGNED, runtime NOT_RUN |
| DF-G8-T007 | DF-FR-032; DF-NFR-003, DF-NFR-004, DF-NFR-005, DF-NFR-007; C-P1-REQ-002 | C-P1-API namespace; xem07 | C-P1-DB proposals; xem07 | N/A; N/A | C-P1-TC-007; contract + integration + scoped DB/audit diff | C-P1-REQ-002: Jira CSV schema/header/status contract; fixture/offline fallback; không phá P0; TEST_DESIGNED, runtime NOT_RUN |
| DF-G8-T008 | DF-FR-032; DF-NFR-003, DF-NFR-004, DF-NFR-005, DF-NFR-007; C-P1-REQ-002 | C-P1-API namespace; xem07 | C-P1-DB proposals; xem07 | N/A; N/A | C-P1-TC-008; contract + integration + scoped DB/audit diff | C-P1-REQ-002: Jira CSV parser/multiline/Unicode; fixture/offline fallback; không phá P0; TEST_DESIGNED, runtime NOT_RUN |
| DF-G8-T009 | DF-FR-032; DF-NFR-003, DF-NFR-004, DF-NFR-005, DF-NFR-007; C-P1-REQ-002 | C-P1-API namespace; xem07 | C-P1-DB proposals; xem07 | N/A; N/A | C-P1-TC-009; contract + integration + scoped DB/audit diff | C-P1-REQ-002: Jira identity/export timestamp mapping; fixture/offline fallback; không phá P0; TEST_DESIGNED, runtime NOT_RUN |
| DF-G8-T010 | DF-FR-032; DF-NFR-003, DF-NFR-004, DF-NFR-005, DF-NFR-007; C-P1-REQ-003 | C-P1-API namespace; xem07 | C-P1-DB proposals; xem07 | N/A; N/A | C-P1-TC-010; contract + integration + scoped DB/audit diff | C-P1-REQ-003: XLSX binary extension and template; fixture/offline fallback; không phá P0; TEST_DESIGNED, runtime NOT_RUN |
| DF-G8-T011 | DF-FR-032; DF-NFR-003, DF-NFR-004, DF-NFR-005, DF-NFR-007; C-P1-REQ-003 | C-P1-API namespace; xem07 | C-P1-DB proposals; xem07 | N/A; N/A | C-P1-TC-011; contract + integration + scoped DB/audit diff | C-P1-REQ-003: POI bounded workbook parser; fixture/offline fallback; không phá P0; TEST_DESIGNED, runtime NOT_RUN |
| DF-G8-T012 | DF-FR-032; DF-NFR-003, DF-NFR-004, DF-NFR-005, DF-NFR-007; C-P1-REQ-003 | C-P1-API namespace; xem07 | C-P1-DB proposals; xem07 | N/A; N/A | C-P1-TC-012; contract + integration + scoped DB/audit diff | C-P1-REQ-003: Native dates/formula/leading zero rules; fixture/offline fallback; không phá P0; TEST_DESIGNED, runtime NOT_RUN |
| DF-G8-T013 | DF-FR-032; DF-NFR-003, DF-NFR-004, DF-NFR-005, DF-NFR-007; C-P1-REQ-003 | C-P1-API namespace; xem07 | C-P1-DB proposals; xem07 | N/A; N/A | C-P1-TC-013; contract + integration + scoped DB/audit diff | C-P1-REQ-003: Sheet/row/cell locator + manifest; fixture/offline fallback; không phá P0; TEST_DESIGNED, runtime NOT_RUN |
| DF-G8-T014 | DF-FR-032; DF-NFR-003, DF-NFR-004, DF-NFR-005, DF-NFR-007; C-P1-REQ-003 | C-P1-API namespace; xem07 | C-P1-DB proposals; xem07 | N/A; N/A | C-P1-TC-014; contract + integration + scoped DB/audit diff | C-P1-REQ-003: XLSX invalid/security fixtures; fixture/offline fallback; không phá P0; TEST_DESIGNED, runtime NOT_RUN |
| DF-G8-T015 | DF-FR-032; DF-NFR-003, DF-NFR-004, DF-NFR-005, DF-NFR-007; C-P1-REQ-004 | C-P1-API namespace; xem07 | C-P1-DB proposals; xem07 | N/A; N/A | C-P1-TC-015; contract + integration + scoped DB/audit diff | C-P1-REQ-004: DOCX download contract/current grants; fixture/offline fallback; không phá P0; TEST_DESIGNED, runtime NOT_RUN |
| DF-G8-T016 | DF-FR-032; DF-NFR-003, DF-NFR-004, DF-NFR-005, DF-NFR-007; C-P1-REQ-004 | C-P1-API namespace; xem07 | C-P1-DB proposals; xem07 | N/A; N/A | C-P1-TC-016; contract + integration + scoped DB/audit diff | C-P1-REQ-004: XWPF template and selected fields; fixture/offline fallback; không phá P0; TEST_DESIGNED, runtime NOT_RUN |
| DF-G8-T017 | DF-FR-032; DF-NFR-003, DF-NFR-004, DF-NFR-005, DF-NFR-007; C-P1-REQ-004 | C-P1-API namespace; xem07 | C-P1-DB proposals; xem07 | N/A; N/A | C-P1-TC-017; contract + integration + scoped DB/audit diff | C-P1-REQ-004: DOCX tables/Unicode pagination; fixture/offline fallback; không phá P0; TEST_DESIGNED, runtime NOT_RUN |
| DF-G8-T018 | DF-FR-032; DF-NFR-003, DF-NFR-004, DF-NFR-005, DF-NFR-007; C-P1-REQ-004 | C-P1-API namespace; xem07 | C-P1-DB proposals; xem07 | N/A; N/A | C-P1-TC-018; contract + integration + scoped DB/audit diff | C-P1-REQ-004: Kiểm quyền tải xuống, audit và kết xuất Word/LibreOffice ngay ở nhánh DOCX. Lưu kết quả để T020 dùng lại; fixture/offline fallback; không phá P0; TEST_DESIGNED, runtime NOT_RUN |
| DF-G8-T019 | DF-FR-032; DF-NFR-003, DF-NFR-004, DF-NFR-005, DF-NFR-007; C-P1-REQ-001; C-P1-REQ-002; C-P1-REQ-003; C-P1-REQ-004 | C-P1-API namespace; xem07 | C-P1-DB proposals; xem07 | N/A; N/A | C-P1-TC-019; contract + integration + scoped DB/audit diff | Hồi quy chung của cả bốn C-P1-REQ sau nghiệm thu riêng; fixture/offline fallback; không phá P0; TEST_DESIGNED, runtime NOT_RUN |
| DF-G8-T020 | DF-FR-032; DF-NFR-003, DF-NFR-004, DF-NFR-005, DF-NFR-007; C-P1-REQ-004 | C-P1-API namespace; xem07 | C-P1-DB proposals; xem07 | N/A; N/A | C-P1-TC-020; contract + integration + scoped DB/audit diff | C-P1-REQ-004: Chốt hồi quy P1. Đối chiếu bằng chứng kết xuất DOCX từ T018 và chạy lại nếu có thay đổi ảnh hưởng; fixture/offline fallback; không phá P0; TEST_DESIGNED, runtime NOT_RUN |
| DF-G9-T006 | N/A — reserve | N/A | N/A | N/A; N/A | Incident time log/actual remaining | Chỉ tiêu thụ khi incident/debug cần; ghi actual/remaining; nếu chưa dùng không tự đổi thành cam kết P1 |
| DF-G9-T007 | N/A — reserve | N/A | N/A | N/A; N/A | Incident time log/actual remaining | Chỉ tiêu thụ khi incident/debug cần; ghi actual/remaining; nếu chưa dùng không tự đổi thành cam kết P1 |
| DF-G9-T008 | N/A — reserve | N/A | N/A | N/A; N/A | Incident time log/actual remaining | Chỉ tiêu thụ khi incident/debug cần; ghi actual/remaining; nếu chưa dùng không tự đổi thành cam kết P1 |
| DF-G9-T009 | N/A — reserve | N/A | N/A | N/A; N/A | Incident time log/actual remaining | Chỉ tiêu thụ khi incident/debug cần; ghi actual/remaining; nếu chưa dùng không tự đổi thành cam kết P1 |
| DF-G9-T010 | N/A — reserve | N/A | N/A | N/A; N/A | Incident time log/actual remaining | Chỉ tiêu thụ khi incident/debug cần; ghi actual/remaining; nếu chưa dùng không tự đổi thành cam kết P1 |
| DF-G9-T011 | N/A — reserve | N/A | N/A | N/A; N/A | Incident time log/actual remaining | Chỉ tiêu thụ khi incident/debug cần; ghi actual/remaining; nếu chưa dùng không tự đổi thành cam kết P1 |

## File/method/change impact binding

Mỗi task dùng đúng group package/classes/files/transaction tại [source impact](02_SOURCE_REUSE_AND_CHANGE_IMPACT.md), không tạo class cho từng task. Method responsibility cụ thể là deliverable/AC của task; controller parse/auth, service execute/prepare/validate/confirm/observe/render, repository scopedquery/unique/CAS. Bảng group binding tránh sao chép cùngdanh sách file82 lần.

| Task reference | Group source definition | Change action | Method focus |
|---|---|---|---|
| DF-G1-T001 | ENV | NEW_REQUIRED | Cách ly tài nguyên và kiểm tra prerequisite |
| DF-G1-T002 | BOOT | NEW_REQUIRED | Bootstrap DF và typed configuration |
| DF-G1-T003 | GW | INTEGRATE_EXISTING | Chốt DTO contract và scope fixtures |
| DF-G1-T004 | UI | EXTEND_EXISTING | Page shell và contract states sớm |
| DF-G1-T005 | NI | NEW_REQUIRED | GateA prerequisite probe |
| DF-G1-T006 | DEMO | NEW_REQUIRED | Producer fixtures và source boundaries |
| DF-G2-T001 | GW | INTEGRATE_EXISTING | Service authentication phân biệt gateway/ingest |
| DF-G2-T002 | GW | INTEGRATE_EXISTING | Current scope/assignment adapter |
| DF-G2-T003 | DB | NEW_REQUIRED | Migration V1 connections/runs |
| DF-G2-T004 | DB | NEW_REQUIRED | Migration V2 evidence/snapshots |
| DF-G2-T005 | DB | NEW_REQUIRED | Migration V3 receipts/audit/sync |
| DF-G2-T006 | GW | INTEGRATE_EXISTING | Scoped ledger read/fence GateB probe |
| DF-G2-T007 | DB | NEW_REQUIRED | Raw retention và orphan cleanup |
| DF-G2-T008 | QA | EXTEND_EXISTING | Migration/authorization contract regression |
| DF-G3-T001 | ING | NEW_REQUIRED | Immutable raw storage + API009 |
| DF-G3-T002 | ING | NEW_REQUIRED | Native CSV/JSON lexical parsing |
| DF-G3-T003 | ING | NEW_REQUIRED | Manifest validator hai mode API010 |
| DF-G3-T004 | ING | NEW_REQUIRED | Atomic CHUNK + receipt-first replay F02 |
| DF-G3-T005 | NI | NEW_REQUIRED | PG01 discovery/fetch/metadata F04 |
| DF-G3-T006 | NI | NEW_REQUIRED | PG01 record normalization/splitting |
| DF-G3-T007 | NI | NEW_REQUIRED | PG02 ACK byte guard F01 |
| DF-G3-T008 | NI | NEW_REQUIRED | PG02 retry/ports + GateA core |
| DF-G3-T009 | NI | NEW_REQUIRED | Restart/back pressure full matrix |
| DF-G3-T010 | ING | NEW_REQUIRED | Retention/concurrent replay deep regression |
| DF-G4-T001 | QU | NEW_REQUIRED | Required/date/status/week validation |
| DF-G4-T002 | QU | NEW_REQUIRED | Source identity and ownership |
| DF-G4-T003 | QU | NEW_REQUIRED | Dedup source/version/occurrence |
| DF-G4-T004 | QU | NEW_REQUIRED | Exact work linking + conflict detection |
| DF-G4-T005 | QU | NEW_REQUIRED | Coverage vs transport projection F03 |
| DF-G4-T006 | QA | EXTEND_EXISTING | Full quality/security regression |
| DF-G5-T001 | SN | NEW_REQUIRED | Preview decisions no writes |
| DF-G5-T002 | SN | NEW_REQUIRED | CONFIRM CAS immutable snapshot |
| DF-G5-T003 | SN | NEW_REQUIRED | Deterministic selected-only projection |
| DF-G5-T004 | SN | NEW_REQUIRED | Decision-only/EMPTY and binding rules |
| DF-G5-T005 | QA | EXTEND_EXISTING | Concurrent confirm and stale regression |
| DF-G6-T001 | SY | INTEGRATE_EXISTING | Persist handoff command before writer |
| DF-G6-T002 | SY | INTEGRATE_EXISTING | CREATE DRAFT through canonical writer |
| DF-G6-T003 | SY | INTEGRATE_EXISTING | UPDATE DRAFT + manual edit/version |
| DF-G6-T004 | SY | INTEGRATE_EXISTING | Recovery/expiry/lost ACK command |
| DF-G6-T005 | SY | INTEGRATE_EXISTING | Feedback and revision observation |
| DF-G6-T006 | QA | EXTEND_EXISTING | GateB full + native workflow smoke |
| DF-G6-T007 | QA | EXTEND_EXISTING | Feedback retention/history deep tests |
| DF-G7-T001 | UI | EXTEND_EXISTING | Overview/evidence states + scoped refresh |
| DF-G7-T002 | UI | EXTEND_EXISTING | Decisions/report/handoff handlers |
| DF-G7-T003 | QA | EXTEND_EXISTING | Core E2E Gate C and desktop smoke |
| DF-G7-T004 | UI | EXTEND_EXISTING | Keyboard/focus and all viewport states |
| DF-G7-T005 | QA | EXTEND_EXISTING | All UI negative/reopen/session regression |
| DF-G9-T001 | QA | EXTEND_EXISTING | Early system regression and fault sweep |
| DF-G9-T002 | QA | EXTEND_EXISTING | Benchmark/offline/resource evidence |
| DF-G9-T003 | QA | EXTEND_EXISTING | Full mandatory 44 requirements evidence closure |
| DF-G9-T004 | QA | EXTEND_EXISTING | Concurrency/restart/security regression complete |
| DF-G9-T005 | QA | EXTEND_EXISTING | Final browser/export/recovery acceptance |
| DF-G10-T001 | DEMO | NEW_REQUIRED | Core/quality/NiFi demo rehearsal |
| DF-G10-T002 | DEMO | NEW_REQUIRED | Documents/evidence/index and defense Q&A |
| DF-G10-T003 | DEMO | NEW_REQUIRED | Offline backup/reset recovery rehearsal |
| DF-G10-T004 | QA | EXTEND_EXISTING | Final Gate E evidence signoff |
| DF-G8-T001 | GH | NEW_REQUIRED | GitHub grants/identity/allowlist contract |
| DF-G8-T002 | GH | NEW_REQUIRED | GitHub NiFi paging collection |
| DF-G8-T003 | GH | NEW_REQUIRED | Durable page cache/checkpoint/fullweek |
| DF-G8-T004 | GH | NEW_REQUIRED | Commits/PR mapping and revisions |
| DF-G8-T005 | GH | NEW_REQUIRED | Rate limit/revoke/lost page recovery |
| DF-G8-T006 | GH | NEW_REQUIRED | Live/synthetic collector E2E gate |
| DF-G8-T007 | JC | NEW_REQUIRED | Jira CSV schema/header/status contract |
| DF-G8-T008 | JC | NEW_REQUIRED | Jira CSV parser/multiline/Unicode |
| DF-G8-T009 | JC | NEW_REQUIRED | Jira identity/export timestamp mapping |
| DF-G8-T010 | XL | NEW_REQUIRED | XLSX binary extension and template |
| DF-G8-T011 | XL | NEW_REQUIRED | POI bounded workbook parser |
| DF-G8-T012 | XL | NEW_REQUIRED | Native dates/formula/leading zero rules |
| DF-G8-T013 | XL | NEW_REQUIRED | Sheet/row/cell locator + manifest |
| DF-G8-T014 | XL | NEW_REQUIRED | XLSX invalid/security fixtures |
| DF-G8-T015 | DX | NEW_REQUIRED | DOCX download contract/current grants |
| DF-G8-T016 | DX | NEW_REQUIRED | XWPF template and selected fields |
| DF-G8-T017 | DX | NEW_REQUIRED | DOCX tables/Unicode pagination |
| DF-G8-T018 | DX | NEW_REQUIRED | Browser download/audit authorization |
| DF-G8-T019 | QA | EXTEND_EXISTING | Expansion integration regression |
| DF-G8-T020 | QA | EXTEND_EXISTING | DOCX Word/LibreOffice rendering + P1 Gate D |

## Reverse requirement → task

Đối chiếu hai chiều theo priority: task P0 dùng DF-FR/DF-NFR, task P1 dùng C-P1-REQ. DF-FR-032 và DF-NFR-003/004/005/007 trên các dòng P1 là tham chiếu bổ trợ, nằm ngoài phép đếm hai chiều của bảng này.

| Requirement reference | Task references | Status |
|---|---|---|
| DF-FR-001 | DF-G1-T003, DF-G2-T001, DF-G2-T002, DF-G2-T008, DF-G9-T004 | P0 mandatory |
| DF-FR-002 | DF-G1-T006, DF-G2-T003, DF-G3-T001, DF-G3-T002, DF-G3-T005 | P0 mandatory |
| DF-FR-003 | DF-G1-T006, DF-G2-T003, DF-G3-T001, DF-G3-T002, DF-G3-T005 | P0 mandatory |
| DF-FR-004 | DF-G2-T007, DF-G3-T001, DF-G3-T002, DF-G3-T005, DF-G3-T010 | P0 mandatory |
| DF-FR-005 | DF-G3-T002, DF-G3-T003, DF-G3-T006 | P0 mandatory |
| DF-FR-006 | DF-G3-T002, DF-G4-T001, DF-G4-T006 | P0 mandatory |
| DF-FR-007 | DF-G2-T001, DF-G2-T002, DF-G2-T003, DF-G2-T008, DF-G4-T002, DF-G4-T006, DF-G9-T004 | P0 mandatory |
| DF-FR-008 | DF-G2-T004, DF-G3-T004, DF-G3-T010, DF-G4-T003, DF-G4-T006, DF-G9-T004 | P0 mandatory |
| DF-FR-009 | DF-G2-T004, DF-G4-T004, DF-G4-T006, DF-G5-T001, DF-G7-T002 | P0 mandatory |
| DF-FR-010 | DF-G4-T004, DF-G4-T006, DF-G5-T001, DF-G7-T002 | P0 mandatory |
| DF-FR-011 | DF-G5-T001, DF-G5-T003, DF-G7-T002 | P0 mandatory |
| DF-FR-012 | DF-G4-T005, DF-G4-T006, DF-G5-T004, DF-G7-T001 | P0 mandatory |
| DF-FR-013 | DF-G5-T001, DF-G7-T002 | P0 mandatory |
| DF-FR-014 | DF-G2-T004, DF-G5-T002, DF-G5-T003, DF-G5-T004, DF-G5-T005, DF-G7-T002 | P0 mandatory |
| DF-FR-015 | DF-G5-T002, DF-G5-T005, DF-G7-T002, DF-G7-T005, DF-G9-T004 | P0 mandatory |
| DF-FR-016 | DF-G2-T005, DF-G5-T004, DF-G6-T001, DF-G7-T002 | P0 mandatory |
| DF-FR-017 | DF-G2-T006, DF-G6-T002, DF-G6-T006, DF-G7-T002 | P0 mandatory |
| DF-FR-018 | DF-G6-T002, DF-G6-T003, DF-G6-T006, DF-G7-T002, DF-G9-T004 | P0 mandatory |
| DF-FR-019 | DF-G2-T005, DF-G2-T006, DF-G6-T001, DF-G6-T004, DF-G6-T006, DF-G7-T002, DF-G7-T005, DF-G9-T004 | P0 mandatory |
| DF-FR-020 | DF-G6-T005, DF-G6-T006, DF-G7-T003 | P0 mandatory |
| DF-FR-021 | DF-G6-T005, DF-G6-T006, DF-G7-T003 | P0 mandatory |
| DF-FR-022 | DF-G6-T005, DF-G6-T006, DF-G7-T003 | P0 mandatory |
| DF-FR-023 | DF-G6-T005, DF-G6-T006, DF-G6-T007, DF-G7-T003 | P0 mandatory |
| DF-FR-024 | DF-G5-T003, DF-G6-T005, DF-G6-T006, DF-G6-T007, DF-G7-T003 | P0 mandatory |
| DF-FR-025 | DF-G2-T005, DF-G3-T004, DF-G3-T007, DF-G3-T008, DF-G3-T009, DF-G3-T010, DF-G9-T001, DF-G9-T004, DF-G10-T003 | P0 mandatory |
| DF-FR-026 | DF-G2-T007, DF-G3-T008, DF-G3-T009, DF-G3-T010, DF-G4-T005, DF-G9-T001, DF-G9-T004, DF-G10-T003 | P0 mandatory |
| DF-FR-027 | DF-G2-T005, DF-G2-T007, DF-G2-T008, DF-G4-T005, DF-G7-T001, DF-G9-T001, DF-G10-T002 | P0 mandatory |
| DF-FR-028 | DF-G1-T005, DF-G3-T006, DF-G3-T007, DF-G3-T008, DF-G3-T009, DF-G9-T001, DF-G9-T002, DF-G10-T001, DF-G10-T003 | P0 mandatory |
| DF-FR-029 | DF-G1-T004, DF-G7-T001, DF-G7-T002, DF-G7-T003, DF-G7-T004, DF-G7-T005, DF-G9-T005, DF-G10-T001 | P0 mandatory |
| DF-FR-030 | DF-G1-T006, DF-G2-T003, DF-G3-T001, DF-G3-T003, DF-G3-T005, DF-G3-T006, DF-G9-T002 | P0 mandatory |
| DF-NFR-001 | DF-G9-T001, DF-G9-T002, DF-G9-T003 | P0 mandatory |
| DF-NFR-002 | DF-G3-T004, DF-G3-T005, DF-G3-T007, DF-G3-T008, DF-G3-T009, DF-G6-T004, DF-G9-T001, DF-G9-T003, DF-G9-T004 | P0 mandatory |
| DF-NFR-003 | DF-G1-T006, DF-G2-T003, DF-G2-T004, DF-G2-T005, DF-G2-T006, DF-G2-T008, DF-G3-T001, DF-G3-T002, DF-G3-T003, DF-G3-T004, DF-G3-T006, DF-G3-T007, DF-G3-T010, DF-G4-T001, DF-G4-T003, DF-G4-T004, DF-G4-T006, DF-G5-T001, DF-G5-T002, DF-G5-T003, DF-G5-T004, DF-G5-T005, DF-G6-T001, DF-G6-T002, DF-G6-T003, DF-G6-T004, DF-G6-T005, DF-G6-T006, DF-G6-T007, DF-G9-T001, DF-G9-T003, DF-G9-T004, DF-G10-T004 | P0 mandatory |
| DF-NFR-004 | DF-G1-T003, DF-G2-T001, DF-G2-T002, DF-G2-T006, DF-G2-T008, DF-G4-T002, DF-G4-T006, DF-G5-T004, DF-G5-T005, DF-G6-T002, DF-G6-T003, DF-G6-T005, DF-G6-T006, DF-G7-T005, DF-G9-T001, DF-G9-T003, DF-G9-T004, DF-G10-T004 | P0 mandatory |
| DF-NFR-005 | DF-G2-T001, DF-G2-T007, DF-G3-T001, DF-G4-T002, DF-G6-T007, DF-G9-T003, DF-G9-T004 | P0 mandatory |
| DF-NFR-006 | DF-G2-T005, DF-G3-T004, DF-G4-T005, DF-G6-T002, DF-G9-T001, DF-G9-T003, DF-G10-T002 | P0 mandatory |
| DF-NFR-007 | DF-G1-T002, DF-G1-T003, DF-G2-T008, DF-G9-T003, DF-G10-T002, DF-G10-T004 | P0 mandatory |
| DF-NFR-008 | DF-G2-T006, DF-G2-T007, DF-G3-T008, DF-G3-T010, DF-G6-T001, DF-G6-T004, DF-G6-T006, DF-G7-T005, DF-G9-T003, DF-G9-T004, DF-G10-T003 | P0 mandatory |
| DF-NFR-009 | DF-G1-T001, DF-G1-T005, DF-G3-T005, DF-G3-T009, DF-G9-T002, DF-G9-T003 | P0 mandatory |
| DF-NFR-010 | DF-G1-T004, DF-G5-T001, DF-G7-T001, DF-G7-T002, DF-G7-T003, DF-G7-T005, DF-G9-T003, DF-G9-T005 | P0 mandatory |
| DF-NFR-011 | DF-G1-T004, DF-G7-T001, DF-G7-T003, DF-G7-T004, DF-G9-T003, DF-G9-T005 | P0 mandatory |
| DF-NFR-012 | DF-G7-T004, DF-G9-T003, DF-G9-T005 | P0 mandatory |
| DF-NFR-013 | DF-G3-T009, DF-G4-T005, DF-G7-T001, DF-G9-T002, DF-G9-T003, DF-G10-T001 | P0 mandatory |
| DF-NFR-014 | DF-G1-T001, DF-G1-T005, DF-G7-T003, DF-G9-T002, DF-G9-T003, DF-G10-T001, DF-G10-T003 | P0 mandatory |
| C-P1-REQ-001 | DF-G8-T001, DF-G8-T002, DF-G8-T003, DF-G8-T004, DF-G8-T005, DF-G8-T006, DF-G8-T019 | APPROVED_PRODUCT_DIRECTION_P1 |
| C-P1-REQ-002 | DF-G8-T007, DF-G8-T008, DF-G8-T009, DF-G8-T019 | APPROVED_PRODUCT_DIRECTION_P1 |
| C-P1-REQ-003 | DF-G8-T010, DF-G8-T011, DF-G8-T012, DF-G8-T013, DF-G8-T014, DF-G8-T019 | APPROVED_PRODUCT_DIRECTION_P1 |
| C-P1-REQ-004 | DF-G8-T015, DF-G8-T016, DF-G8-T017, DF-G8-T018, DF-G8-T019, DF-G8-T020 | APPROVED_PRODUCT_DIRECTION_P1 |

## Critical path và remaining backlog

Core dependency chain: isolated bootstrap/scope→DFschema/auth→raw/manifest/CHUNKreceipt→quality→snapshot→nativehandoff/recovery/feedback→desktopE2E→hardening→Gate E. GateA/B hoàn tất sau minimalcode, không ép proof trước prerequisite. Bốn nhánh P1 cùng chờ DF-G7-T003, DF-G9-T001 và Gate C đạt đầy đủ. Mỗi nhánh có điều kiện hợp đồng, quyền và kiểm thử riêng. Một người chọn nhánh đã đủ đầu vào để làm lần lượt. T019 gom bốn nhánh cho hồi quy chung, T020 chốt sau T019.

Scheduled88hP0+12hreserve=100 h. RemainingP0=23 h: DF-G2-T008, DF-G3-T009, DF-G3-T010, DF-G4-T006, DF-G5-T005, DF-G6-T007, DF-G7-T004, DF-G7-T005, DF-G9-T003, DF-G9-T004, DF-G9-T005, DF-G10-T004. P1=41 h chưa xếp lịch baseline, không OUT_OF_SCOPE. FullP0point123 h gồm reserve; toànscope164 h. Day08/09 có thể dùng actualslack choP1 chỉ khi mandatoryprereqs đã đạt và cập nhật allocation để không doublecount. Không tự chuyển reserve chưa dùng thành “P1 đã cam kết ”.

Completion evidence chung: file diff đúng whitelist phase, build/test logs của exact source khi được phép, current authorization negative tests, DB/receipt/audit before-after và handoff note. Gate/status không tự PASS vì đã viết code.

## Reserve là ngân sách xuyên phase

DF-G9-T006–011 là sáu dòng reserve được quản lý trong bucket QA của G9, không phải runtime tasks có prerequisite Gate C/G7. Chúng chỉ được tiêu thụ cho incident/debug của phase đang được phép, sau Gate 0 và theo quyền của phase đó. Allocation ở Day 03/05/07/08/09/10 không kích hoạt G9 sớm, không thay task bị chậm thành DONE và không tự cấp quyền chạy tests/runtime. Nếu chưa dùng thì ghi UNCONSUMED_RESERVE; không tính thành feature output hoặc tự chuyển thành P1 cam kết.

## G2C-PRE01 — Khảo sát toàn bộ API UTBridora và tỷ lệ DataFlow sử dụng

### Trạng thái và thời điểm thực hiện

- Chủ dự án duyệt nội dung ngày 25/12/2026; chỉ thị mới nhất chuyển sang **PLANNED — CHỜ ĐẾN BƯỚC CHUẨN BỊ TÍCH HỢP API G6**.
- Thực hiện ở lần bàn giao vào G6, trước khi bắt đầu DF-G6-T001, để số liệu phản ánh source gần thời điểm tích hợp. Mục này là checklist khảo sát bổ sung, không thêm task hoặc cạnh dependency vào registry.
- Prompt ban đầu đặt sau DF-G2-T005 và trước DF-G2-T006. Mốc đó đã qua: evidence G2C ngày 25/12/2026 xác nhận T006–008 PASS trong phạm vi prerequisite. Không quay lại thực thi các task này hoặc thay trạng thái registry theo mốc cũ.
- Lịch sử phiên 25/12/2026: đã bắt đầu đọc tĩnh sơ bộ; chủ dự án yêu cầu đưa việc này vào kế hoạch để thực hiện sau. Chưa hoàn thành kiểm kê, chưa công bố tỷ lệ, chưa nghiệm thu PRE01 và chưa tạo hai hồ sơ đầu ra. Khi đến G6 phải xác minh lại snapshot, hash và quyền đọc; không dùng số liệu sơ bộ làm kết luận.

### Checklist khi đến bước thực hiện

1. Preflight chỉ đọc: root/branch/HEAD/status, AGENTS áp dụng, canonical paths/reparse/submodule, thay đổi kế thừa và SHA-256 nguồn an toàn. Giới hạn kết luận ở source hiện hành của worktree DataFlow; không suy sang AI worktree, origin/main hoặc production.
2. Đọc các phần liên quan P00/P01/P02/P03/P04/P08/P09/P10/P11, S01/S03–S07/S13–S14 và evidence G1A/G1B/G2A/G2B/G2C mới nhất. Các mốc 24 operation gốc +9 bổ sung ở G0.4A-R1 chỉ để đối chiếu lịch sử, không làm mẫu số toàn hệ thống.
3. Kiểm kê mọi module phục vụ HTTP trong snapshot, kể cả DataFlow không sử dụng. Rà controller/handler, class-method prefix, constants, alias, annotation tổng hợp, interface/lớp cha, functional routes/servlet/security routes và điều kiện kích hoạt. Tách native nghiệp vụ, API DataFlow mới, hạ tầng, UI/redirect, test/mock và outbound.
4. Mỗi operation tính theo HTTP_METHOD + PATH_TEMPLATE duy nhất, giữ version/case/regex/trailing slash có ý nghĩa, chuẩn hóa tên biến tương đương và ghi path gốc. Ghi module sở hữu duy nhất, handler/symbol/dòng, input-output DTO, quyền/CSRF nếu xác minh được; UNKNOWN khi chưa đủ bằng chứng. Không suy HEAD/OPTIONS tự sinh.
5. Phân loại riêng D: caller HTTP trực tiếp hiện tại; P: HTTP trực tiếp dự kiến P0; W hiện tại và W dự kiến: workflow native; J: Java nội bộ; R: bằng chứng runtime đã có. Không cộng chồng, không quy Java method hoặc session chung thành lời gọi HTTP. Đối chiếu caller/wrapper/URL động và toàn bộ DF-API-001–010 đúng chiều theo S07; 10 API mới không thuộc mẫu số native.
6. Đối chiếu hai lượt trong bộ nhớ: server trước, client/SDK/OpenAPI/test sau; client/test/tài liệu không tự chứng minh server có endpoint. Rà riêng WeeklyReportController/Commands, OperationLedger, DataflowScopeAdapter, CurrentServiceGrants, session và CSRF; không tự quyết định credential_ref binding.
7. Tính N=|U|, D/N, P/N, (D∪W hiện tại)/N khi cùng mốc, P\\D và tỷ lệ theo module; hiện tử số/mẫu số và hai chữ số thập phân. N=0 thì N/A. Thiếu coverage có thể đổi N hoặc D thì PARTIAL, không đổi UNKNOWN thành 0% hoặc dùng tỷ lệ tĩnh làm lưu lượng runtime.
8. Kiểm lại hash, registry/dependency/giờ và nội dung ngoài mục này; đọc lại ba Markdown, kiểm bảng/liên kết/tập hợp/phép tính. Báo PASS_STATIC/PARTIAL/BLOCKED theo bằng chứng và ghi riêng runtime NOT_RUN/UNKNOWN. Cập nhật chính mục này rồi dừng, không tự triển khai phase khác.

### Đầu ra dự kiến khi thực hiện

- `../04-implementation-evidence/G2C-PRE01/G2C_PRE01_UTBRIDORA_API_INVENTORY_REPORT.md`: kết luận D/N, P/N, tổng theo module, ma trận từng operation, W/J/R, 10 DF-API, loại trừ, khoảng trống và đề xuất tích hợp.
- `../04-implementation-evidence/G2C-PRE01/VERIFICATION.md`: phương pháp lặp lại, nguồn/dòng/hash, lệnh đọc và exit code thực tế, đối chiếu số liệu, P09 và phạm vi thay đổi.
- Hai đường dẫn trên là kế hoạch, chưa phải tệp/bằng chứng đã tồn tại; chuyển thành liên kết mở được sau khi tạo và kiểm tra ở bước thực hiện. Không xuất thêm HTML/CSV/JSON/Excel/script/log/sơ đồ dạng file.

### Giới hạn an toàn và bảo toàn baseline

Chỉ ghi mục PRE01 trong P09 và hai Markdown dự kiến khi thực hiện. Không đọc AI worktree/Git/env/mount/log riêng; không Docker/Compose/WSL, DB/SQL/JDBC/health check, HTTP/network/browser, chạy ứng dụng/NiFi/relay, build/test/cài gói, đọc credential hoặc cấu hình chứa bí mật. Chỉ Git đọc với --no-optional-locks; không Git mutation hoặc deploy. Runtime AI và DB không được truy cập hay kiểm tra trạng thái trong PRE01.

Giữ nguyên 82 đầu mục,100 cạnh,76 task thực thi,6 reserve;111 giờ P0 +41 giờ P1 +12 giờ dự phòng, target100 giờ. Không thêm task thứ83, không đổi ID/dependency/priority/estimate/lịch/gate/trạng thái T006–008, không tính khảo sát vào số task PASS hoặc tự cộng effort. Nếu baseline sau này thay đổi có căn cứ thì báo chênh lệch, không ghi đè để ép khớp mốc cũ.

### Cập nhật PRE01 tại bàn giao G6 — 31/12/2026

Theo prompt G6/C02 mới của chủ dự án, đã thực hiện kiểm kê tĩnh trước G6-T001 trên HEAD `ae58d532959a95e89ec35d314553cec0256944ed`. [Báo cáo inventory](../04-implementation-evidence/G2C-PRE01/G2C_PRE01_UTBRIDORA_API_INVENTORY_REPORT.md) và [Verification](../04-implementation-evidence/G2C-PRE01/VERIFICATION.md) đã tồn tại; trạng thái mapping **PASS_STATIC_WITH_LIMITED_PERMISSION_COVERAGE**, runtime NOT_RUN, quyền hiệu lực động vẫn có giới hạn ghi rõ từng dòng. N=556 operation native; D=0, P=0, W hiện tại=0, W dự kiến G6=6. Các tỷ lệ 0/556=0,00% không tính Java nội bộ/private API vào HTTP native và không mô tả tải runtime.

Giữ nguyên registry, 82 task/100 cạnh/effort/dependency/gate và prefix lịch sử bên trên. Prompt G6 mới cấp quyền tiếp tục G6 sau PRE01, thay điểm dừng của checklist PRE01 lịch sử; không cấp quyền quay lại G3 hoặc triển khai G7–G10.
