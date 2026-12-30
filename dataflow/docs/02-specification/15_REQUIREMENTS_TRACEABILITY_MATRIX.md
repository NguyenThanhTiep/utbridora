> **G0.4C — Approved corrections and planning baseline / 23-12-2026.** Current corrections and decisions are recorded in the G0.4C section at the end and in [implementation planning](../03-implementation-plan/README.md). Non-conflicting v1.2 content remains inherited; conflicting v1.2 statements are historical. Application/runtime verification: NOT_RUN.

# Requirements Traceability Matrix

| Thuộc tính | Giá trị |
|---|---|
| Document ID | DF-DOC-16 |
| Version / date | 1.2 / 23/12/2026 |
| Status | CURRENT_SPECIFICATION — G0.4B-R2 v1.2; RUNTIME_VERIFICATION = NOT_RUN |
| Purpose / scope | Nguồn chuẩn coverage thiết kế; mapping không phải runtime/code coverage. |
| Approved baseline | G4AR1-DEC-001–008; USER_CONFIRMED, trừ DEC-004 là USER_CONFIRMED_AS_DESIGN_BASELINE |
| Related documents | [Điều hướng](README.md), [Approved baseline](01_APPROVED_DECISION_BASELINE.md), [RTM](15_REQUIREMENTS_TRACEABILITY_MATRIX.md) |
| Assumptions | NEEDS_RUNTIME_VERIFICATION: Gate A/B; mọi ngưỡng hiệu năng là DESIGN_TARGET_NOT_BENCHMARKED |

## Cách đọc và N/A

Mỗi ID được định nghĩa duy nhất ở tài liệu chuyên môn; các bảng này là references. BO/UR ở business document, FR/NFR ở SRS, rules ở quality, UC ở actor document, API/DB/PIPE/UI/TC ở các registry tương ứng. G4AR1 IDs là historical evidence, không ID mới.

Native FR020–022 không có DF API/DB vì reuse UTBridora, không được tạo endpoint DF để làm đẹp coverage. Service ingestion UI chỉ quan sát qua overview/errors; thao tác chính unattended. Deferred FR031/032 không có P0 API/UI hoặc full replay flow. NFR maintainability/source review không bắt buộc một API hoặc data table riêng. Pipeline N/A ở logic người dùng/report vì NiFi không được ghi report.

## Objective → user requirement → FR → design → test → evidence

| Objective / user requirement | FR reference / owner / priority | Rule references | Use case references | API references | DB references | Pipeline references | UI references | Test references | Source input / expected acceptance evidence |
|---|---|---|---|---|---|---|---|---|---|
| DF-BO-004 / DF-UR-001 | DF-FR-001; NEW_GATEWAY; P0 | DF-BR-001, DF-BR-002, DF-BR-003 | DF-UC-001 | DF-API-001, DF-API-005 | DF-DB-001 | N/A — DATA_DEPENDENCY, không direct pipeline step | DF-UI-001 | DF-TC-038, DF-TC-039, DF-TC-040 | R1 EVD-001/004/067; Sanitized HTTP/DF rows/receipt/audit; NiFi provenance/queue correlation; UI state nếu có |
| DF-BO-001 / DF-UR-002 | DF-FR-002; NIFI_DF; P0 | DF-BR-004, DF-BR-005 | DF-UC-002 | DF-API-009, DF-API-010 | DF-DB-003, DF-DB-004, DF-DB-005, DF-DB-009 | DF-PIPE-001, DF-PIPE-002 | DF-UI-001, DF-UI-003 | DF-TC-041, DF-TC-042, DF-TC-043 | USER_CONTEXT source/quality scope; R1 §§13–14 thiết kế; Sanitized HTTP/DF rows/receipt/audit; NiFi provenance/queue correlation; UI state nếu có |
| DF-BO-001 / DF-UR-002 | DF-FR-003; NIFI_DF; P0 | DF-BR-004, DF-BR-005 | DF-UC-003 | DF-API-009, DF-API-010 | DF-DB-003, DF-DB-004, DF-DB-005, DF-DB-009 | DF-PIPE-001, DF-PIPE-002 | DF-UI-001, DF-UI-003 | DF-TC-044, DF-TC-045 | USER_CONTEXT source/quality scope; R1 §§13–14 thiết kế; Sanitized HTTP/DF rows/receipt/audit; NiFi provenance/queue correlation; UI state nếu có |
| DF-BO-001 / DF-UR-002 | DF-FR-004; DF; P0 | DF-BR-006 | DF-UC-004, DF-UC-020 | DF-API-009, DF-API-010 | DF-DB-003, DF-DB-004, DF-DB-005 | DF-PIPE-001 | DF-UI-001, DF-UI-003 | DF-TC-043, DF-TC-045, DF-TC-046 | USER_CONTEXT source/quality scope; R1 §§13–14 thiết kế; Sanitized HTTP/DF rows/receipt/audit; NiFi provenance/queue correlation; UI state nếu có |
| DF-BO-001 / DF-UR-002 | DF-FR-005; NIFI_DF; P0 | DF-BR-004, DF-BR-005, DF-BR-006 | DF-UC-004, DF-UC-005 | DF-API-009, DF-API-010 | DF-DB-003, DF-DB-004, DF-DB-005, DF-DB-009 | DF-PIPE-001, DF-PIPE-002 | DF-UI-001, DF-UI-003 | DF-TC-041, DF-TC-044, DF-TC-047 | USER_CONTEXT source/quality scope; R1 §§13–14 thiết kế; Sanitized HTTP/DF rows/receipt/audit; NiFi provenance/queue correlation; UI state nếu có |
| DF-BO-002 / DF-UR-003 | DF-FR-006; DF; P0 | DF-BR-007, DF-BR-008, DF-BR-009 | DF-UC-004, DF-UC-005 | DF-API-010 | DF-DB-004, DF-DB-005, DF-DB-009 | DF-PIPE-002 | DF-UI-001, DF-UI-003 | DF-TC-048, DF-TC-049 | USER_CONTEXT source/quality scope; R1 §§13–14 thiết kế; Sanitized HTTP/DF rows/receipt/audit; NiFi provenance/queue correlation; UI state nếu có |
| DF-BO-002 / DF-UR-003 | DF-FR-007; DF_GATEWAY; P0 | DF-BR-001, DF-BR-010 | DF-UC-001, DF-UC-004 | DF-API-001, DF-API-002, DF-API-005, DF-API-007, DF-API-009, DF-API-010 | DF-DB-001, DF-DB-002, DF-DB-004, DF-DB-005 | DF-PIPE-001 | DF-UI-001, DF-UI-003 | DF-TC-039, DF-TC-050, DF-TC-051 | USER_CONTEXT source/quality scope; R1 §§13–14 thiết kế; Sanitized HTTP/DF rows/receipt/audit; NiFi provenance/queue correlation; UI state nếu có |
| DF-BO-002 / DF-UR-003 | DF-FR-008; DF; P0 | DF-BR-011 | DF-UC-006 | DF-API-009, DF-API-010 | DF-DB-003, DF-DB-004, DF-DB-005, DF-DB-009 | DF-PIPE-001, DF-PIPE-002 | DF-UI-001, DF-UI-003 | DF-TC-018, DF-TC-026, DF-TC-049 | USER_CONTEXT source/quality scope; R1 §§13–14 thiết kế; Sanitized HTTP/DF rows/receipt/audit; NiFi provenance/queue correlation; UI state nếu có |
| DF-BO-002 / DF-UR-003 | DF-FR-009; DF; P0 | DF-BR-012, DF-BR-013 | DF-UC-007 | DF-API-001, DF-API-002, DF-API-005, DF-API-007 | DF-DB-004, DF-DB-005, DF-DB-006, DF-DB-007, DF-DB-008, DF-DB-010 | N/A — Spring confirmation/read workflow, không pipeline step | DF-UI-002, DF-UI-003, DF-UI-004 | DF-TC-052, DF-TC-053 | USER_CONTEXT source/quality scope; R1 §§13–14 thiết kế; Sanitized HTTP/DF rows/receipt/audit; NiFi provenance/queue correlation; UI state nếu có |
| DF-BO-002 / DF-UR-003 | DF-FR-010; DF; P0 | DF-BR-014, DF-BR-015 | DF-UC-008 | DF-API-002, DF-API-007 | DF-DB-005, DF-DB-006, DF-DB-007, DF-DB-008, DF-DB-010 | N/A — Spring confirmation/read workflow, không pipeline step | DF-UI-002, DF-UI-003, DF-UI-004 | DF-TC-054, DF-TC-055 | USER_CONTEXT source/quality scope; R1 §§13–14 thiết kế; Sanitized HTTP/DF rows/receipt/audit; NiFi provenance/queue correlation; UI state nếu có |
| DF-BO-002 / DF-UR-003 | DF-FR-011; DF; P0 | DF-BR-016 | DF-UC-009 | DF-API-002, DF-API-007 | DF-DB-006, DF-DB-007, DF-DB-008, DF-DB-010 | N/A — Spring confirmation/read workflow, không pipeline step | DF-UI-002, DF-UI-003, DF-UI-004 | DF-TC-056, DF-TC-057 | USER_CONTEXT source/quality scope; R1 §§13–14 thiết kế; Sanitized HTTP/DF rows/receipt/audit; NiFi provenance/queue correlation; UI state nếu có |
| DF-BO-002 / DF-UR-003 | DF-FR-012; DF; P0 | DF-BR-009, DF-BR-017 | DF-UC-010 | DF-API-001, DF-API-005 | DF-DB-001, DF-DB-003, DF-DB-004, DF-DB-005, DF-DB-006, DF-DB-007 | N/A — Spring confirmation/read workflow, không pipeline step | DF-UI-001 | DF-TC-049, DF-TC-058 | USER_CONTEXT source/quality scope; R1 §§13–14 thiết kế; Sanitized HTTP/DF rows/receipt/audit; NiFi provenance/queue correlation; UI state nếu có |
| DF-BO-003 / DF-UR-004 | DF-FR-013; DF; P0 | DF-BR-013, DF-BR-015, DF-BR-018 | DF-UC-011 | DF-API-002, DF-API-007 | DF-DB-005, DF-DB-006, DF-DB-007 | N/A — Spring confirmation/read workflow, không pipeline step | DF-UI-005 | DF-TC-054, DF-TC-059 | USER_CONTEXT source/quality scope; R1 §§13–14 thiết kế; Sanitized HTTP/DF rows/receipt/audit; NiFi provenance/queue correlation; UI state nếu có |
| DF-BO-003 / DF-UR-004 | DF-FR-014; DF; P0 | DF-BR-018, DF-BR-019 | DF-UC-011 | DF-API-002, DF-API-007 | DF-DB-001, DF-DB-002, DF-DB-006, DF-DB-007, DF-DB-008, DF-DB-010 | N/A — Spring confirmation/read workflow, không pipeline step | DF-UI-006 | DF-TC-059, DF-TC-060 | USER_CONTEXT source/quality scope; R1 §§13–14 thiết kế; Sanitized HTTP/DF rows/receipt/audit; NiFi provenance/queue correlation; UI state nếu có |
| DF-BO-003 / DF-UR-004 | DF-FR-015; DF; P0 | DF-BR-018, DF-BR-020 | DF-UC-011 | DF-API-002, DF-API-007 | DF-DB-001, DF-DB-002, DF-DB-006, DF-DB-007, DF-DB-008 | N/A — Spring confirmation/read workflow, không pipeline step | DF-UI-006 | DF-TC-015, DF-TC-060 | USER_CONTEXT source/quality scope; R1 §§13–14 thiết kế; Sanitized HTTP/DF rows/receipt/audit; NiFi provenance/queue correlation; UI state nếu có |
| DF-BO-004 / DF-UR-005 | DF-FR-016; DF_GATEWAY; P0 | DF-BR-021 | DF-UC-012, DF-UC-019 | DF-API-001, DF-API-003, DF-API-005, DF-API-006, DF-API-008 | DF-DB-008, DF-DB-011, DF-DB-010 | N/A — gateway/DF/native, không NiFi writer | DF-UI-006 | DF-TC-019, DF-TC-034, DF-TC-061 | R1 EVD-050/057 và G0.4B recovery clarification; Sanitized HTTP/DF rows/receipt/audit; UI state nếu có |
| DF-BO-004 / DF-UR-005 | DF-FR-017; UTB_DF; P0 | DF-BR-001, DF-BR-019, DF-BR-021, DF-BR-022 | DF-UC-012 | DF-API-003, DF-API-006, DF-API-008 | DF-DB-008, DF-DB-011, DF-DB-010 | N/A — gateway/DF/native, không NiFi writer | DF-UI-006 | DF-TC-034, DF-TC-062, DF-TC-063 | R1 EVD-050/057 và G0.4B recovery clarification; Sanitized HTTP/DF rows/receipt/audit; UI state nếu có |
| DF-BO-004 / DF-UR-005 | DF-FR-018; UTB_DF; P0 | DF-BR-022, DF-BR-023 | DF-UC-012, DF-UC-016 | DF-API-003, DF-API-004, DF-API-006, DF-API-008 | DF-DB-008, DF-DB-011 | N/A — gateway/DF/native, không NiFi writer | DF-UI-006 | DF-TC-004, DF-TC-005, DF-TC-014, DF-TC-064 | R1 EVD-050/057 và G0.4B recovery clarification; Sanitized HTTP/DF rows/receipt/audit; UI state nếu có |
| DF-BO-004 / DF-UR-005 | DF-FR-019; UTB_DF; P0 | DF-BR-021, DF-BR-024 | DF-UC-019 | DF-API-001, DF-API-003, DF-API-004, DF-API-005, DF-API-008 | DF-DB-008, DF-DB-011, DF-DB-010 | N/A — gateway/DF/native, không NiFi writer | DF-UI-006 | DF-TC-034, DF-TC-036, DF-TC-037, DF-TC-061, DF-TC-065 | R1 EVD-050/057 và G0.4B recovery clarification; Sanitized HTTP/DF rows/receipt/audit; UI state nếu có |
| DF-BO-004 / DF-UR-005 | DF-FR-020; EXISTING_UTB; P0 | DF-BR-022 | DF-UC-013 | N/A DF mới — native G4A-API-007/008/009 theo UC | N/A — UTB owns report data | N/A — gateway/DF/native, không NiFi writer | DF-UI-007 | DF-TC-001, DF-TC-002, DF-TC-004 | R1 EVD-044/046/047/049; Native HTTP + state/version/audit và browser evidence |
| DF-BO-004 / DF-UR-005 | DF-FR-021; EXISTING_UTB; P0 | DF-BR-022 | DF-UC-014 | N/A DF mới — native G4A-API-007/008/009 theo UC | N/A — UTB owns report data | N/A — gateway/DF/native, không NiFi writer | DF-UI-007 | DF-TC-001, DF-TC-003, DF-TC-007 | R1 EVD-044/046/047/049; Native HTTP + state/version/audit và browser evidence |
| DF-BO-004 / DF-UR-005 | DF-FR-022; EXISTING_UTB; P0 | DF-BR-022, DF-BR-023 | DF-UC-017 | N/A DF mới — native G4A-API-007/008/009 theo UC | N/A — UTB owns report data | N/A — gateway/DF/native, không NiFi writer | DF-UI-007 | DF-TC-005, DF-TC-006, DF-TC-012 | R1 EVD-044/046/047/049; Native HTTP + state/version/audit và browser evidence |
| DF-BO-004 / DF-UR-006 | DF-FR-023; UTB_DF; P0 | DF-BR-001, DF-BR-023 | DF-UC-015 | DF-API-004, DF-API-008 | DF-DB-011, DF-DB-010 | N/A — gateway/DF/native, không NiFi writer | DF-UI-007 | DF-TC-007, DF-TC-011, DF-TC-013, DF-TC-016, DF-TC-066 | R1 EVD-044/046/047/049; Sanitized HTTP/DF rows/receipt/audit; UI state nếu có |
| DF-BO-004 / DF-UR-006 | DF-FR-024; DF_GATEWAY; P0 | DF-BR-019, DF-BR-023, DF-BR-025 | DF-UC-015, DF-UC-016 | DF-API-001, DF-API-004, DF-API-005, DF-API-008 | DF-DB-008, DF-DB-011 | N/A — gateway/DF/native, không NiFi writer | DF-UI-007 | DF-TC-008, DF-TC-009, DF-TC-010, DF-TC-011, DF-TC-012, DF-TC-013, DF-TC-017 | R1 EVD-044/046/047/049; Sanitized HTTP/DF rows/receipt/audit; UI state nếu có |
| DF-BO-005 / DF-UR-007 | DF-FR-025; NIFI_DF; P0 | DF-BR-024 | DF-UC-018, DF-UC-019 | DF-API-009, DF-API-010 | DF-DB-003, DF-DB-009, DF-DB-010 | DF-PIPE-002 | DF-UI-001, DF-UI-003 | DF-TC-018, DF-TC-019, DF-TC-020, DF-TC-021, DF-TC-022, DF-TC-023, DF-TC-024, DF-TC-025, DF-TC-026, DF-TC-031, DF-TC-032, DF-TC-033 | R1 §§12–15, official NiFi docs; Sanitized HTTP/DF rows/receipt/audit; NiFi provenance/queue correlation; UI state nếu có |
| DF-BO-005 / DF-UR-007 | DF-FR-026; NIFI_DF; P0 | DF-BR-006, DF-BR-024 | DF-UC-005, DF-UC-018 | DF-API-001, DF-API-005, DF-API-009, DF-API-010 | DF-DB-003, DF-DB-004, DF-DB-005, DF-DB-009, DF-DB-010 | DF-PIPE-001, DF-PIPE-002 | DF-UI-001, DF-UI-003 | DF-TC-025, DF-TC-029, DF-TC-031, DF-TC-067 | R1 §§12–15, official NiFi docs; Sanitized HTTP/DF rows/receipt/audit; NiFi provenance/queue correlation; UI state nếu có |
| DF-BO-005 / DF-UR-007 | DF-FR-027; DF; P0 | DF-BR-026 | DF-UC-020 | DF-API-001, DF-API-005 | DF-DB-004, DF-DB-005, DF-DB-006, DF-DB-007, DF-DB-008, DF-DB-010, DF-DB-011 | N/A — DATA_DEPENDENCY, không direct pipeline step | DF-UI-003 | DF-TC-046, DF-TC-052, DF-TC-056, DF-TC-068 | R1 §§12–15, official NiFi docs; Sanitized HTTP/DF rows/receipt/audit; NiFi provenance/queue correlation; UI state nếu có |
| DF-BO-005 / DF-UR-007 | DF-FR-028; NIFI; P0 | DF-BR-024, DF-BR-026 | DF-UC-018, DF-UC-020 | DF-API-009, DF-API-010 | DF-DB-003, DF-DB-009 | DF-PIPE-001, DF-PIPE-002 | DF-UI-001, DF-UI-003 | DF-TC-069, DF-TC-070 | R1 §§12–15, official NiFi docs; Sanitized HTTP/DF rows/receipt/audit; NiFi provenance/queue correlation; UI state nếu có |
| DF-BO-006 / DF-UR-008 | DF-FR-029; UI; P0 | DF-BR-020, DF-BR-027 | DF-UC-001, DF-UC-011, DF-UC-012 | DF-API-001, DF-API-002, DF-API-003, DF-API-004 | DF-DB-008, DF-DB-011 | N/A — gateway/DF/native, không NiFi writer | DF-UI-008 | DF-TC-015, DF-TC-059, DF-TC-071, DF-TC-072 | Baseline UI/tokens và USER_CONTEXT; Sanitized HTTP/DF rows/receipt/audit; UI state nếu có |
| DF-BO-001 / DF-UR-002 | DF-FR-030; NIFI_DF; P0 | DF-BR-004, DF-BR-005 | DF-UC-002, DF-UC-003 | DF-API-009, DF-API-010 | DF-DB-001, DF-DB-003, DF-DB-004, DF-DB-009 | DF-PIPE-001, DF-PIPE-002 | DF-UI-001, DF-UI-003 | DF-TC-042, DF-TC-073 | USER_CONTEXT limits/back pressure; Sanitized HTTP/DF rows/receipt/audit; NiFi provenance/queue correlation; UI state nếu có |
| DF-BO-005 / DF-UR-007 | DF-FR-031; DEFERRED; DEFERRED | DF-BR-024 | N/A P0 — future UC extension | N/A — deferred | N/A P0 — reserved extension nếu có | N/A — full replay deferred | N/A — deferred | DF-TC-027, DF-TC-028, DF-TC-030, DF-TC-035 | Approved deferred decisions; Chưa yêu cầu evidence P0; future scope approval |
| DF-BO-006 / DF-UR-008 | DF-FR-032; DEFERRED; DEFERRED | N/A — extension chưa đặc tả | N/A P0 — future UC extension | N/A — deferred | N/A P0 — reserved extension nếu có | N/A — full replay deferred | N/A — deferred | DF-TC-074 | Approved deferred decisions; Chưa yêu cầu evidence P0; future scope approval |

## NFR mapping

All thresholds DESIGN_TARGET_NOT_BENCHMARKED; test execution NOT_RUN. NFR targets và measurement method là nguồn chuẩn ở SRS, không định nghĩa threshold mới tại RTM.

| NFR reference | API | Database | Pipeline | UI | Test / acceptance evidence |
|---|---|---|---|---|---|
| DF-NFR-001 | DF-API-001, DF-API-005, DF-API-009, DF-API-010 | DF-DB-003, DF-DB-005, DF-DB-009 | DF-PIPE-001, DF-PIPE-002 | DF-UI-001 | DF-TC-075; Đo ≥ 20 requests warm, một SV, không tính startup; ghi hardware/versions và latency distribution; measurement record NOT_RUN |
| DF-NFR-002 | DF-API-003, DF-API-004, DF-API-009, DF-API-010 | DF-DB-003, DF-DB-009, DF-DB-011 | DF-PIPE-002 | DF-UI-006, DF-UI-008 | DF-TC-076; Fault network/503/lost ACK; đối chiếu attempts, receipts, không report đôi; measurement record NOT_RUN |
| DF-NFR-003 | DF-API-002, DF-API-003, DF-API-007, DF-API-008, DF-API-009, DF-API-010 | DF-DB-003, DF-DB-004, DF-DB-005, DF-DB-006, DF-DB-007, DF-DB-008, DF-DB-009, DF-DB-010, DF-DB-011 | DF-PIPE-001, DF-PIPE-002 | DF-UI-006 | DF-TC-077; Race/rollback/retry trên DB cách ly, so rows và manifests; measurement record NOT_RUN |
| DF-NFR-004 | DF-API-001, DF-API-002, DF-API-003, DF-API-004, DF-API-005, DF-API-006, DF-API-007, DF-API-008, DF-API-009, DF-API-010 | DF-DB-001, DF-DB-002, DF-DB-008, DF-DB-011 | DF-PIPE-001, DF-PIPE-002 | DF-UI-008 | DF-TC-078; Dùng synthetic accounts, session/CSRF/revoke race; kiểm 0 unauthorized writes; measurement record NOT_RUN |
| DF-NFR-005 | DF-API-001, DF-API-005, DF-API-006, DF-API-008, DF-API-009, DF-API-010 | DF-DB-004, DF-DB-008, DF-DB-010, DF-DB-011 | DF-PIPE-001, DF-PIPE-002 | DF-UI-003, DF-UI-008 | DF-TC-079; Canary synthetic markers, log/attribute inspection, không credential thật; measurement record NOT_RUN |
| DF-NFR-006 | DF-API-002, DF-API-003, DF-API-007, DF-API-008, DF-API-009, DF-API-010 | DF-DB-010 | DF-PIPE-001, DF-PIPE-002 | DF-UI-003 | DF-TC-080; Join effect/receipt/audit theo correlation và event key, kiểm completeness; measurement record NOT_RUN |
| DF-NFR-007 | N/A — source/module review | N/A — UI/source quality, không table riêng | N/A — không ingestion behavior | N/A — source review | DF-TC-081; Source change review và contract regression, không coi số dòng code là chất lượng; measurement record NOT_RUN |
| DF-NFR-008 | DF-API-001, DF-API-003, DF-API-004, DF-API-005, DF-API-008, DF-API-009, DF-API-010 | DF-DB-009, DF-DB-011 | DF-PIPE-002 | DF-UI-006, DF-UI-007 | DF-TC-082; Restart/reopen trong TTL và sau TTL, read-only recovery/UNVERIFIED; measurement record NOT_RUN |
| DF-NFR-009 | DF-API-009, DF-API-010 | DF-DB-003, DF-DB-009 | DF-PIPE-001, DF-PIPE-002 | DF-UI-001 | DF-TC-083; Đo CPU/RAM/disk trong ≥ 20 phút ở Gate A/QA; phần mềm song song được ghi nhận, không tắt phiên khác; measurement record NOT_RUN |
| DF-NFR-010 | DF-API-001, DF-API-002, DF-API-003, DF-API-004 | DF-DB-008, DF-DB-011 | N/A — không ingestion behavior | DF-UI-001, DF-UI-002, DF-UI-003, DF-UI-004, DF-UI-005, DF-UI-006, DF-UI-007, DF-UI-008 | DF-TC-084; Walkthrough task-based, xác nhận preserved input và thông báo tiếng Việt; measurement record NOT_RUN |
| DF-NFR-011 | DF-API-001, DF-API-002, DF-API-003, DF-API-004 | N/A — UI/source quality, không table riêng | N/A — không ingestion behavior | DF-UI-001, DF-UI-002, DF-UI-003, DF-UI-004, DF-UI-005, DF-UI-006, DF-UI-007, DF-UI-008 | DF-TC-085; Browser tests sau triển khai, bảng scroll nội bộ, không thiết kế mobile; measurement record NOT_RUN |
| DF-NFR-012 | DF-API-001, DF-API-002, DF-API-003, DF-API-004 | N/A — UI/source quality, không table riêng | N/A — không ingestion behavior | DF-UI-001, DF-UI-002, DF-UI-003, DF-UI-004, DF-UI-005, DF-UI-006, DF-UI-007, DF-UI-008 | DF-TC-086; Kiểm keyboard/accessible names và đo contrast token thực tế, không tự tuyên bố certification; measurement record NOT_RUN |
| DF-NFR-013 | DF-API-001, DF-API-005, DF-API-009, DF-API-010 | DF-DB-003, DF-DB-009, DF-DB-010, DF-DB-011 | DF-PIPE-001, DF-PIPE-002 | DF-UI-001, DF-UI-003, DF-UI-007 | DF-TC-087; Đối chiếu UI/counters/audit/provenance với ground truth, không thêm monitoring stack; measurement record NOT_RUN |
| DF-NFR-014 | DF-API-001, DF-API-002, DF-API-003, DF-API-004, DF-API-005, DF-API-006, DF-API-007, DF-API-008, DF-API-009, DF-API-010 | DF-DB-001, DF-DB-003, DF-DB-004, DF-DB-005, DF-DB-006, DF-DB-007, DF-DB-008, DF-DB-009, DF-DB-010, DF-DB-011 | DF-PIPE-001, DF-PIPE-002 | DF-UI-001, DF-UI-006, DF-UI-007 | DF-TC-088; CSV/JSON synthetic, NiFi/HTTP UTB↔DF thật; không thay acceptance bằng mocks; measurement record NOT_RUN |

## Reverse API coverage

| API reference | Related P0 FR | UC / UI purpose | Tests (REQUIREMENT_COVERAGE) |
|---|---|---|---|
| DF-API-001 | DF-FR-001, DF-FR-007, DF-FR-009, DF-FR-012, DF-FR-016, DF-FR-019, DF-FR-024, DF-FR-026, DF-FR-027, DF-FR-029 | Theo current contract, execution owner gateway/DF | DF-TC-008, DF-TC-009, DF-TC-010, DF-TC-011, DF-TC-012, DF-TC-013, DF-TC-015, DF-TC-017, DF-TC-019, DF-TC-025, DF-TC-029, DF-TC-031, DF-TC-034, DF-TC-036, DF-TC-037, DF-TC-038, DF-TC-039, DF-TC-040, DF-TC-046, DF-TC-049, DF-TC-050, DF-TC-051, DF-TC-052, DF-TC-053, DF-TC-056, DF-TC-058, DF-TC-059, DF-TC-061, DF-TC-065, DF-TC-067, DF-TC-068, DF-TC-071, DF-TC-072 |
| DF-API-002 | DF-FR-007, DF-FR-009, DF-FR-010, DF-FR-011, DF-FR-013, DF-FR-014, DF-FR-015, DF-FR-029 | Theo current contract, execution owner gateway/DF | DF-TC-015, DF-TC-039, DF-TC-050, DF-TC-051, DF-TC-052, DF-TC-053, DF-TC-054, DF-TC-055, DF-TC-056, DF-TC-057, DF-TC-059, DF-TC-060, DF-TC-071, DF-TC-072 |
| DF-API-003 | DF-FR-016, DF-FR-017, DF-FR-018, DF-FR-019, DF-FR-029 | Theo current contract, execution owner gateway/DF | DF-TC-004, DF-TC-005, DF-TC-014, DF-TC-015, DF-TC-019, DF-TC-034, DF-TC-036, DF-TC-037, DF-TC-059, DF-TC-061, DF-TC-062, DF-TC-063, DF-TC-064, DF-TC-065, DF-TC-071, DF-TC-072 |
| DF-API-004 | DF-FR-018, DF-FR-019, DF-FR-023, DF-FR-024, DF-FR-029 | Theo current contract, execution owner gateway/DF | DF-TC-004, DF-TC-005, DF-TC-007, DF-TC-008, DF-TC-009, DF-TC-010, DF-TC-011, DF-TC-012, DF-TC-013, DF-TC-014, DF-TC-015, DF-TC-016, DF-TC-017, DF-TC-034, DF-TC-036, DF-TC-037, DF-TC-059, DF-TC-061, DF-TC-064, DF-TC-065, DF-TC-066, DF-TC-071, DF-TC-072 |
| DF-API-005 | DF-FR-001, DF-FR-007, DF-FR-009, DF-FR-012, DF-FR-016, DF-FR-019, DF-FR-024, DF-FR-026, DF-FR-027 | Theo current contract, execution owner gateway/DF | DF-TC-008, DF-TC-009, DF-TC-010, DF-TC-011, DF-TC-012, DF-TC-013, DF-TC-017, DF-TC-019, DF-TC-025, DF-TC-029, DF-TC-031, DF-TC-034, DF-TC-036, DF-TC-037, DF-TC-038, DF-TC-039, DF-TC-040, DF-TC-046, DF-TC-049, DF-TC-050, DF-TC-051, DF-TC-052, DF-TC-053, DF-TC-056, DF-TC-058, DF-TC-061, DF-TC-065, DF-TC-067, DF-TC-068 |
| DF-API-006 | DF-FR-016, DF-FR-017, DF-FR-018 | Theo current contract, execution owner gateway/DF | DF-TC-004, DF-TC-005, DF-TC-014, DF-TC-019, DF-TC-034, DF-TC-061, DF-TC-062, DF-TC-063, DF-TC-064 |
| DF-API-007 | DF-FR-007, DF-FR-009, DF-FR-010, DF-FR-011, DF-FR-013, DF-FR-014, DF-FR-015 | Theo current contract, execution owner gateway/DF | DF-TC-015, DF-TC-039, DF-TC-050, DF-TC-051, DF-TC-052, DF-TC-053, DF-TC-054, DF-TC-055, DF-TC-056, DF-TC-057, DF-TC-059, DF-TC-060 |
| DF-API-008 | DF-FR-016, DF-FR-017, DF-FR-018, DF-FR-019, DF-FR-023, DF-FR-024 | Theo current contract, execution owner gateway/DF | DF-TC-004, DF-TC-005, DF-TC-007, DF-TC-008, DF-TC-009, DF-TC-010, DF-TC-011, DF-TC-012, DF-TC-013, DF-TC-014, DF-TC-016, DF-TC-017, DF-TC-019, DF-TC-034, DF-TC-036, DF-TC-037, DF-TC-061, DF-TC-062, DF-TC-063, DF-TC-064, DF-TC-065, DF-TC-066 |
| DF-API-009 | DF-FR-002, DF-FR-003, DF-FR-004, DF-FR-005, DF-FR-007, DF-FR-008, DF-FR-025, DF-FR-026, DF-FR-028, DF-FR-030 | Theo current contract, execution owner gateway/DF | DF-TC-018, DF-TC-019, DF-TC-020, DF-TC-021, DF-TC-022, DF-TC-023, DF-TC-024, DF-TC-025, DF-TC-026, DF-TC-029, DF-TC-031, DF-TC-032, DF-TC-033, DF-TC-039, DF-TC-041, DF-TC-042, DF-TC-043, DF-TC-044, DF-TC-045, DF-TC-046, DF-TC-047, DF-TC-049, DF-TC-050, DF-TC-051, DF-TC-067, DF-TC-069, DF-TC-070, DF-TC-073 |
| DF-API-010 | DF-FR-002, DF-FR-003, DF-FR-004, DF-FR-005, DF-FR-006, DF-FR-007, DF-FR-008, DF-FR-025, DF-FR-026, DF-FR-028, DF-FR-030 | Theo current contract, execution owner gateway/DF | DF-TC-018, DF-TC-019, DF-TC-020, DF-TC-021, DF-TC-022, DF-TC-023, DF-TC-024, DF-TC-025, DF-TC-026, DF-TC-029, DF-TC-031, DF-TC-032, DF-TC-033, DF-TC-039, DF-TC-041, DF-TC-042, DF-TC-043, DF-TC-044, DF-TC-045, DF-TC-046, DF-TC-047, DF-TC-048, DF-TC-049, DF-TC-050, DF-TC-051, DF-TC-067, DF-TC-069, DF-TC-070, DF-TC-073 |

## Reverse UI/data/pipeline coverage

| Registry reference | Purpose / related requirements | Acceptance mapping (REQUIREMENT_COVERAGE) |
|---|---|---|
| DF-UI-001 | DIRECT_EXECUTION: DF-FR-001, DF-FR-002, DF-FR-003, DF-FR-004, DF-FR-005, DF-FR-006, DF-FR-007, DF-FR-008, DF-FR-012, DF-FR-025, DF-FR-026, DF-FR-028, DF-FR-030 | DF-TC-018, DF-TC-019, DF-TC-020, DF-TC-021, DF-TC-022, DF-TC-023, DF-TC-024, DF-TC-025, DF-TC-026, DF-TC-029, DF-TC-031, DF-TC-032, DF-TC-033, DF-TC-038, DF-TC-039, DF-TC-040, DF-TC-041, DF-TC-042, DF-TC-043, DF-TC-044, DF-TC-045, DF-TC-046, DF-TC-047, DF-TC-048, DF-TC-049, DF-TC-050, DF-TC-051, DF-TC-058, DF-TC-067, DF-TC-069, DF-TC-070, DF-TC-073 |
| DF-UI-002 | DIRECT_EXECUTION: DF-FR-009, DF-FR-010, DF-FR-011 | DF-TC-052, DF-TC-053, DF-TC-054, DF-TC-055, DF-TC-056, DF-TC-057 |
| DF-UI-003 | DIRECT_EXECUTION: DF-FR-002, DF-FR-003, DF-FR-004, DF-FR-005, DF-FR-006, DF-FR-007, DF-FR-008, DF-FR-009, DF-FR-010, DF-FR-011, DF-FR-025, DF-FR-026, DF-FR-027, DF-FR-028, DF-FR-030 | DF-TC-018, DF-TC-019, DF-TC-020, DF-TC-021, DF-TC-022, DF-TC-023, DF-TC-024, DF-TC-025, DF-TC-026, DF-TC-029, DF-TC-031, DF-TC-032, DF-TC-033, DF-TC-039, DF-TC-041, DF-TC-042, DF-TC-043, DF-TC-044, DF-TC-045, DF-TC-046, DF-TC-047, DF-TC-048, DF-TC-049, DF-TC-050, DF-TC-051, DF-TC-052, DF-TC-053, DF-TC-054, DF-TC-055, DF-TC-056, DF-TC-057, DF-TC-067, DF-TC-068, DF-TC-069, DF-TC-070, DF-TC-073 |
| DF-UI-004 | DIRECT_EXECUTION: DF-FR-009, DF-FR-010, DF-FR-011 | DF-TC-052, DF-TC-053, DF-TC-054, DF-TC-055, DF-TC-056, DF-TC-057 |
| DF-UI-005 | DIRECT_EXECUTION: DF-FR-013 | DF-TC-054, DF-TC-059 |
| DF-UI-006 | DIRECT_EXECUTION: DF-FR-014, DF-FR-015, DF-FR-016, DF-FR-017, DF-FR-018, DF-FR-019 | DF-TC-004, DF-TC-005, DF-TC-014, DF-TC-015, DF-TC-019, DF-TC-034, DF-TC-036, DF-TC-037, DF-TC-059, DF-TC-060, DF-TC-061, DF-TC-062, DF-TC-063, DF-TC-064, DF-TC-065 |
| DF-UI-007 | DIRECT_EXECUTION: DF-FR-020, DF-FR-021, DF-FR-022, DF-FR-023, DF-FR-024 | DF-TC-001, DF-TC-002, DF-TC-003, DF-TC-004, DF-TC-005, DF-TC-006, DF-TC-007, DF-TC-008, DF-TC-009, DF-TC-010, DF-TC-011, DF-TC-012, DF-TC-013, DF-TC-016, DF-TC-017, DF-TC-066 |
| DF-UI-008 | DIRECT_EXECUTION: DF-FR-029 | DF-TC-015, DF-TC-059, DF-TC-071, DF-TC-072 |
| DF-DB-001 | DIRECT_EXECUTION: DF-FR-001, DF-FR-007, DF-FR-012, DF-FR-014, DF-FR-015, DF-FR-030 | Scoped FK/kind/unique/TX assertions trong tests liên quan |
| DF-DB-002 | DIRECT_EXECUTION: DF-FR-007, DF-FR-014, DF-FR-015 | Scoped FK/kind/unique/TX assertions trong tests liên quan |
| DF-DB-003 | DIRECT_EXECUTION: DF-FR-002, DF-FR-003, DF-FR-004, DF-FR-005, DF-FR-008, DF-FR-012, DF-FR-025, DF-FR-026, DF-FR-028, DF-FR-030 | Scoped FK/kind/unique/TX assertions trong tests liên quan |
| DF-DB-004 | DIRECT_EXECUTION: DF-FR-002, DF-FR-003, DF-FR-004, DF-FR-005, DF-FR-006, DF-FR-007, DF-FR-008, DF-FR-009, DF-FR-012, DF-FR-026, DF-FR-027, DF-FR-030 | Scoped FK/kind/unique/TX assertions trong tests liên quan |
| DF-DB-005 | DIRECT_EXECUTION: DF-FR-002, DF-FR-003, DF-FR-004, DF-FR-005, DF-FR-006, DF-FR-007, DF-FR-008, DF-FR-009, DF-FR-010, DF-FR-012, DF-FR-013, DF-FR-026, DF-FR-027 | Scoped FK/kind/unique/TX assertions trong tests liên quan |
| DF-DB-006 | DIRECT_EXECUTION: DF-FR-009, DF-FR-010, DF-FR-011, DF-FR-012, DF-FR-013, DF-FR-014, DF-FR-015, DF-FR-027 | Scoped FK/kind/unique/TX assertions trong tests liên quan |
| DF-DB-007 | DIRECT_EXECUTION: DF-FR-009, DF-FR-010, DF-FR-011, DF-FR-012, DF-FR-013, DF-FR-014, DF-FR-015, DF-FR-027 | Scoped FK/kind/unique/TX assertions trong tests liên quan |
| DF-DB-008 | DIRECT_EXECUTION: DF-FR-009, DF-FR-010, DF-FR-011, DF-FR-014, DF-FR-015, DF-FR-016, DF-FR-017, DF-FR-018, DF-FR-019, DF-FR-024, DF-FR-027, DF-FR-029 | Scoped FK/kind/unique/TX assertions trong tests liên quan |
| DF-DB-009 | DIRECT_EXECUTION: DF-FR-002, DF-FR-003, DF-FR-005, DF-FR-006, DF-FR-008, DF-FR-025, DF-FR-026, DF-FR-028, DF-FR-030 | Scoped FK/kind/unique/TX assertions trong tests liên quan |
| DF-DB-010 | DIRECT_EXECUTION: DF-FR-009, DF-FR-010, DF-FR-011, DF-FR-014, DF-FR-016, DF-FR-017, DF-FR-019, DF-FR-023, DF-FR-025, DF-FR-026, DF-FR-027 | Scoped FK/kind/unique/TX assertions trong tests liên quan |
| DF-DB-011 | DIRECT_EXECUTION: DF-FR-016, DF-FR-017, DF-FR-018, DF-FR-019, DF-FR-023, DF-FR-024, DF-FR-027, DF-FR-029 | Scoped FK/kind/unique/TX assertions trong tests liên quan |
| DF-PIPE-001 | DIRECT_EXECUTION: DF-FR-002, DF-FR-003, DF-FR-004, DF-FR-005, DF-FR-007, DF-FR-008, DF-FR-026, DF-FR-028, DF-FR-030 | DF-TC-018, DF-TC-025, DF-TC-026, DF-TC-029, DF-TC-031, DF-TC-039, DF-TC-041, DF-TC-042, DF-TC-043, DF-TC-044, DF-TC-045, DF-TC-046, DF-TC-047, DF-TC-049, DF-TC-050, DF-TC-051, DF-TC-067, DF-TC-069, DF-TC-070, DF-TC-073 |
| DF-PIPE-002 | DIRECT_EXECUTION: DF-FR-002, DF-FR-003, DF-FR-005, DF-FR-006, DF-FR-008, DF-FR-025, DF-FR-026, DF-FR-028, DF-FR-030 | DF-TC-018, DF-TC-019, DF-TC-020, DF-TC-021, DF-TC-022, DF-TC-023, DF-TC-024, DF-TC-025, DF-TC-026, DF-TC-029, DF-TC-031, DF-TC-032, DF-TC-033, DF-TC-041, DF-TC-042, DF-TC-043, DF-TC-044, DF-TC-045, DF-TC-047, DF-TC-048, DF-TC-049, DF-TC-067, DF-TC-069, DF-TC-070, DF-TC-073 |

## Coverage và orphan policy

| Registry | Specified count | Evidence execution |
|---|---:|---|
| Business objectives / user requirements | 6 / 8 | Mục tiêu chưa đo hiệu quả thực nghiệm |
| Functional requirements | 32 =30 P0 +2 deferred | Tests NOT_RUN |
| Non-functional requirements | 14 | Targets chưa benchmark |
| Business rules / use cases | 27 /20 | Rule/UC mappings được kiểm bằng registry |
| Actors | 8 | Không đồng nghĩa 8 database roles |
| API operations / logical tables | 10 /11 | Chưa source/migration |
| Pipelines / Process Groups | 2 /2 | NiFi chưa chạy |
| UI page / areas / components / action rows | 1 /3 /8 /12 | Chưa frontend code |
| Tests | 88 | 82 P0_REQUIRED,4 DEFERRED,1 N/A,1 optional; tất cả NOT_RUN |

QA cuối phải tính orphan từ registry thực tế, không gán mapping giả để đạt phần trăm. P0 FR phải có ít nhất một P0_REQUIRED TC; NFR có measurement TC; API/UI/rule/UC/DB/pipe có mục đích và references tồn tại. Nếu có orphan, công khai trong audit, không coi coverage là 100% runtime.

Các technical assumptions không phải orphan: NiFi installed relationship/property compatibility, literal-colon routing, current-authority race, existing ledger scoped read/TTL và DB generated-key/kind constraints; đều có Gate A/B/tests. Nếu gate fail dẫn đổi scope/schema/API/effort, cần change control; không làm mất integrity để giữ số đếm.

## G0.4B-R1 — Canonical mapping semantics và reverse registries (R10)

Nguồn chuẩn mapping là bảng forward Objective→FR và NFR mapping ở trên; business UR→BO là canonical ở business document. Bảng reverse được sinh từ cùng registry, không phải quyết định mapping độc lập. DIRECT_EXECUTION nghĩa là bước thực thi trong logical pipeline gồm NiFi orchestration **và Spring ingest endpoint**, không gán NiFi làm owner của rules. PIPE001 có identity/source validation step do Spring009, PIPE002 business row validation do Spring010. Snapshot/preview/user decisions không direct pipeline steps; chỉ DATA_DEPENDENCY từ results đã nhập.

11forward-only pairs đã xử lý theo semantics: PIPE001 bỏFR001/027; PIPE002 bỏFR007/009/010/011/012/013/014/015/027. Không bổ sung ngược máy móc. FR007 giữPIPE001 ở scope-source prepare; đọc/confirm guard của FR007 là gateway/DF. FR031deferred không P0pipeline. DATA_DEPENDENCY cho FR001/007/009–015/027 không được cộng vào directedge set; không claim NiFi thực thi nghiệp vụ confirmation.

API/UI/PIPE↔TC có semantics REQUIREMENT_COVERAGE, là test của FR có dùng component, không khẳng định từng TC trực tiếp gọi mọi endpoint hoặc là runtime path coverage. NativeFR020–022/deferred không ép API/DB/PIPE giả; N/A có lý do ở forward.

| Relation | Reverse left reference | Canonical FR references |
|---|---|---|
| UR ↔ FR | DF-UR-001 | DF-FR-001 |
| UR ↔ FR | DF-UR-002 | DF-FR-002, DF-FR-003, DF-FR-004, DF-FR-005, DF-FR-030 |
| UR ↔ FR | DF-UR-003 | DF-FR-006, DF-FR-007, DF-FR-008, DF-FR-009, DF-FR-010, DF-FR-011, DF-FR-012 |
| UR ↔ FR | DF-UR-004 | DF-FR-013, DF-FR-014, DF-FR-015 |
| UR ↔ FR | DF-UR-005 | DF-FR-016, DF-FR-017, DF-FR-018, DF-FR-019, DF-FR-020, DF-FR-021, DF-FR-022 |
| UR ↔ FR | DF-UR-006 | DF-FR-023, DF-FR-024 |
| UR ↔ FR | DF-UR-007 | DF-FR-025, DF-FR-026, DF-FR-027, DF-FR-028, DF-FR-031 |
| UR ↔ FR | DF-UR-008 | DF-FR-029, DF-FR-032 |
| BR ↔ FR | DF-BR-001 | DF-FR-001, DF-FR-007, DF-FR-017, DF-FR-023 |
| BR ↔ FR | DF-BR-002 | DF-FR-001 |
| BR ↔ FR | DF-BR-003 | DF-FR-001 |
| BR ↔ FR | DF-BR-004 | DF-FR-002, DF-FR-003, DF-FR-005, DF-FR-030 |
| BR ↔ FR | DF-BR-005 | DF-FR-002, DF-FR-003, DF-FR-005, DF-FR-030 |
| BR ↔ FR | DF-BR-006 | DF-FR-004, DF-FR-005, DF-FR-026 |
| BR ↔ FR | DF-BR-007 | DF-FR-006 |
| BR ↔ FR | DF-BR-008 | DF-FR-006 |
| BR ↔ FR | DF-BR-009 | DF-FR-006, DF-FR-012 |
| BR ↔ FR | DF-BR-010 | DF-FR-007 |
| BR ↔ FR | DF-BR-011 | DF-FR-008 |
| BR ↔ FR | DF-BR-012 | DF-FR-009 |
| BR ↔ FR | DF-BR-013 | DF-FR-009, DF-FR-013 |
| BR ↔ FR | DF-BR-014 | DF-FR-010 |
| BR ↔ FR | DF-BR-015 | DF-FR-010, DF-FR-013 |
| BR ↔ FR | DF-BR-016 | DF-FR-011 |
| BR ↔ FR | DF-BR-017 | DF-FR-012 |
| BR ↔ FR | DF-BR-018 | DF-FR-013, DF-FR-014, DF-FR-015 |
| BR ↔ FR | DF-BR-019 | DF-FR-014, DF-FR-017, DF-FR-024 |
| BR ↔ FR | DF-BR-020 | DF-FR-015, DF-FR-029 |
| BR ↔ FR | DF-BR-021 | DF-FR-016, DF-FR-017, DF-FR-019 |
| BR ↔ FR | DF-BR-022 | DF-FR-017, DF-FR-018, DF-FR-020, DF-FR-021, DF-FR-022 |
| BR ↔ FR | DF-BR-023 | DF-FR-018, DF-FR-022, DF-FR-023, DF-FR-024 |
| BR ↔ FR | DF-BR-024 | DF-FR-019, DF-FR-025, DF-FR-026, DF-FR-028, DF-FR-031 |
| BR ↔ FR | DF-BR-025 | DF-FR-024 |
| BR ↔ FR | DF-BR-026 | DF-FR-027, DF-FR-028 |
| BR ↔ FR | DF-BR-027 | DF-FR-029 |
| UC ↔ FR | DF-UC-001 | DF-FR-001, DF-FR-007, DF-FR-029 |
| UC ↔ FR | DF-UC-002 | DF-FR-002, DF-FR-030 |
| UC ↔ FR | DF-UC-003 | DF-FR-003, DF-FR-030 |
| UC ↔ FR | DF-UC-004 | DF-FR-004, DF-FR-005, DF-FR-006, DF-FR-007 |
| UC ↔ FR | DF-UC-005 | DF-FR-005, DF-FR-006, DF-FR-026 |
| UC ↔ FR | DF-UC-006 | DF-FR-008 |
| UC ↔ FR | DF-UC-007 | DF-FR-009 |
| UC ↔ FR | DF-UC-008 | DF-FR-010 |
| UC ↔ FR | DF-UC-009 | DF-FR-011 |
| UC ↔ FR | DF-UC-010 | DF-FR-012 |
| UC ↔ FR | DF-UC-011 | DF-FR-013, DF-FR-014, DF-FR-015, DF-FR-029 |
| UC ↔ FR | DF-UC-012 | DF-FR-016, DF-FR-017, DF-FR-018, DF-FR-029 |
| UC ↔ FR | DF-UC-013 | DF-FR-020 |
| UC ↔ FR | DF-UC-014 | DF-FR-021 |
| UC ↔ FR | DF-UC-015 | DF-FR-023, DF-FR-024 |
| UC ↔ FR | DF-UC-016 | DF-FR-018, DF-FR-024 |
| UC ↔ FR | DF-UC-017 | DF-FR-022 |
| UC ↔ FR | DF-UC-018 | DF-FR-025, DF-FR-026, DF-FR-028 |
| UC ↔ FR | DF-UC-019 | DF-FR-016, DF-FR-019, DF-FR-025 |
| UC ↔ FR | DF-UC-020 | DF-FR-004, DF-FR-027, DF-FR-028 |

### BO ↔ UR reverse

| BO reference | UR references |
|---|---|
| DF-BO-001 | DF-UR-002 |
| DF-BO-002 | DF-UR-003 |
| DF-BO-003 | DF-UR-004 |
| DF-BO-004 | DF-UR-001, DF-UR-005, DF-UR-006 |
| DF-BO-005 | DF-UR-007 |
| DF-BO-006 | DF-UR-008 |

### TC ↔ requirements / design reverse

| TC reference | FR / NFR references | API (REQUIREMENT_COVERAGE) | UI (REQUIREMENT_COVERAGE) | PIPE (REQUIREMENT_COVERAGE) |
|---|---|---|---|---|
| DF-TC-001 | DF-FR-020, DF-FR-021 | N/A — không direct relation | DF-UI-007 | N/A — không direct relation |
| DF-TC-002 | DF-FR-020 | N/A — không direct relation | DF-UI-007 | N/A — không direct relation |
| DF-TC-003 | DF-FR-021 | N/A — không direct relation | DF-UI-007 | N/A — không direct relation |
| DF-TC-004 | DF-FR-018, DF-FR-020 | DF-API-003, DF-API-004, DF-API-006, DF-API-008 | DF-UI-006, DF-UI-007 | N/A — không direct relation |
| DF-TC-005 | DF-FR-018, DF-FR-022 | DF-API-003, DF-API-004, DF-API-006, DF-API-008 | DF-UI-006, DF-UI-007 | N/A — không direct relation |
| DF-TC-006 | DF-FR-022 | N/A — không direct relation | DF-UI-007 | N/A — không direct relation |
| DF-TC-007 | DF-FR-021, DF-FR-023 | DF-API-004, DF-API-008 | DF-UI-007 | N/A — không direct relation |
| DF-TC-008 | DF-FR-024 | DF-API-001, DF-API-004, DF-API-005, DF-API-008 | DF-UI-007 | N/A — không direct relation |
| DF-TC-009 | DF-FR-024 | DF-API-001, DF-API-004, DF-API-005, DF-API-008 | DF-UI-007 | N/A — không direct relation |
| DF-TC-010 | DF-FR-024 | DF-API-001, DF-API-004, DF-API-005, DF-API-008 | DF-UI-007 | N/A — không direct relation |
| DF-TC-011 | DF-FR-023, DF-FR-024 | DF-API-001, DF-API-004, DF-API-005, DF-API-008 | DF-UI-007 | N/A — không direct relation |
| DF-TC-012 | DF-FR-022, DF-FR-024 | DF-API-001, DF-API-004, DF-API-005, DF-API-008 | DF-UI-007 | N/A — không direct relation |
| DF-TC-013 | DF-FR-023, DF-FR-024 | DF-API-001, DF-API-004, DF-API-005, DF-API-008 | DF-UI-007 | N/A — không direct relation |
| DF-TC-014 | DF-FR-018 | DF-API-003, DF-API-004, DF-API-006, DF-API-008 | DF-UI-006 | N/A — không direct relation |
| DF-TC-015 | DF-FR-015, DF-FR-029 | DF-API-001, DF-API-002, DF-API-003, DF-API-004, DF-API-007 | DF-UI-006, DF-UI-008 | N/A — không direct relation |
| DF-TC-016 | DF-FR-023 | DF-API-004, DF-API-008 | DF-UI-007 | N/A — không direct relation |
| DF-TC-017 | DF-FR-024 | DF-API-001, DF-API-004, DF-API-005, DF-API-008 | DF-UI-007 | N/A — không direct relation |
| DF-TC-018 | DF-FR-008, DF-FR-025 | DF-API-009, DF-API-010 | DF-UI-001, DF-UI-003 | DF-PIPE-001, DF-PIPE-002 |
| DF-TC-019 | DF-FR-016, DF-FR-025 | DF-API-001, DF-API-003, DF-API-005, DF-API-006, DF-API-008, DF-API-009, DF-API-010 | DF-UI-001, DF-UI-003, DF-UI-006 | DF-PIPE-002 |
| DF-TC-020 | DF-FR-025 | DF-API-009, DF-API-010 | DF-UI-001, DF-UI-003 | DF-PIPE-002 |
| DF-TC-021 | DF-FR-025 | DF-API-009, DF-API-010 | DF-UI-001, DF-UI-003 | DF-PIPE-002 |
| DF-TC-022 | DF-FR-025 | DF-API-009, DF-API-010 | DF-UI-001, DF-UI-003 | DF-PIPE-002 |
| DF-TC-023 | DF-FR-025 | DF-API-009, DF-API-010 | DF-UI-001, DF-UI-003 | DF-PIPE-002 |
| DF-TC-024 | DF-FR-025 | DF-API-009, DF-API-010 | DF-UI-001, DF-UI-003 | DF-PIPE-002 |
| DF-TC-025 | DF-FR-025, DF-FR-026 | DF-API-001, DF-API-005, DF-API-009, DF-API-010 | DF-UI-001, DF-UI-003 | DF-PIPE-001, DF-PIPE-002 |
| DF-TC-026 | DF-FR-008, DF-FR-025 | DF-API-009, DF-API-010 | DF-UI-001, DF-UI-003 | DF-PIPE-001, DF-PIPE-002 |
| DF-TC-027 | DF-FR-031 | N/A — không direct relation | N/A — không direct relation | N/A — không direct relation |
| DF-TC-028 | DF-FR-031 | N/A — không direct relation | N/A — không direct relation | N/A — không direct relation |
| DF-TC-029 | DF-FR-026 | DF-API-001, DF-API-005, DF-API-009, DF-API-010 | DF-UI-001, DF-UI-003 | DF-PIPE-001, DF-PIPE-002 |
| DF-TC-030 | DF-FR-031 | N/A — không direct relation | N/A — không direct relation | N/A — không direct relation |
| DF-TC-031 | DF-FR-025, DF-FR-026 | DF-API-001, DF-API-005, DF-API-009, DF-API-010 | DF-UI-001, DF-UI-003 | DF-PIPE-001, DF-PIPE-002 |
| DF-TC-032 | DF-FR-025 | DF-API-009, DF-API-010 | DF-UI-001, DF-UI-003 | DF-PIPE-002 |
| DF-TC-033 | DF-FR-025 | DF-API-009, DF-API-010 | DF-UI-001, DF-UI-003 | DF-PIPE-002 |
| DF-TC-034 | DF-FR-016, DF-FR-017, DF-FR-019 | DF-API-001, DF-API-003, DF-API-004, DF-API-005, DF-API-006, DF-API-008 | DF-UI-006 | N/A — không direct relation |
| DF-TC-035 | DF-FR-031 | N/A — không direct relation | N/A — không direct relation | N/A — không direct relation |
| DF-TC-036 | DF-FR-019 | DF-API-001, DF-API-003, DF-API-004, DF-API-005, DF-API-008 | DF-UI-006 | N/A — không direct relation |
| DF-TC-037 | DF-FR-019 | DF-API-001, DF-API-003, DF-API-004, DF-API-005, DF-API-008 | DF-UI-006 | N/A — không direct relation |
| DF-TC-038 | DF-FR-001 | DF-API-001, DF-API-005 | DF-UI-001 | N/A — không direct relation |
| DF-TC-039 | DF-FR-001, DF-FR-007 | DF-API-001, DF-API-002, DF-API-005, DF-API-007, DF-API-009, DF-API-010 | DF-UI-001, DF-UI-003 | DF-PIPE-001 |
| DF-TC-040 | DF-FR-001 | DF-API-001, DF-API-005 | DF-UI-001 | N/A — không direct relation |
| DF-TC-041 | DF-FR-002, DF-FR-005 | DF-API-009, DF-API-010 | DF-UI-001, DF-UI-003 | DF-PIPE-001, DF-PIPE-002 |
| DF-TC-042 | DF-FR-002, DF-FR-030 | DF-API-009, DF-API-010 | DF-UI-001, DF-UI-003 | DF-PIPE-001, DF-PIPE-002 |
| DF-TC-043 | DF-FR-002, DF-FR-004 | DF-API-009, DF-API-010 | DF-UI-001, DF-UI-003 | DF-PIPE-001, DF-PIPE-002 |
| DF-TC-044 | DF-FR-003, DF-FR-005 | DF-API-009, DF-API-010 | DF-UI-001, DF-UI-003 | DF-PIPE-001, DF-PIPE-002 |
| DF-TC-045 | DF-FR-003, DF-FR-004 | DF-API-009, DF-API-010 | DF-UI-001, DF-UI-003 | DF-PIPE-001, DF-PIPE-002 |
| DF-TC-046 | DF-FR-004, DF-FR-027 | DF-API-001, DF-API-005, DF-API-009, DF-API-010 | DF-UI-001, DF-UI-003 | DF-PIPE-001 |
| DF-TC-047 | DF-FR-005 | DF-API-009, DF-API-010 | DF-UI-001, DF-UI-003 | DF-PIPE-001, DF-PIPE-002 |
| DF-TC-048 | DF-FR-006 | DF-API-010 | DF-UI-001, DF-UI-003 | DF-PIPE-002 |
| DF-TC-049 | DF-FR-006, DF-FR-008, DF-FR-012 | DF-API-001, DF-API-005, DF-API-009, DF-API-010 | DF-UI-001, DF-UI-003 | DF-PIPE-001, DF-PIPE-002 |
| DF-TC-050 | DF-FR-007 | DF-API-001, DF-API-002, DF-API-005, DF-API-007, DF-API-009, DF-API-010 | DF-UI-001, DF-UI-003 | DF-PIPE-001 |
| DF-TC-051 | DF-FR-007 | DF-API-001, DF-API-002, DF-API-005, DF-API-007, DF-API-009, DF-API-010 | DF-UI-001, DF-UI-003 | DF-PIPE-001 |
| DF-TC-052 | DF-FR-009, DF-FR-027 | DF-API-001, DF-API-002, DF-API-005, DF-API-007 | DF-UI-002, DF-UI-003, DF-UI-004 | N/A — không direct relation |
| DF-TC-053 | DF-FR-009 | DF-API-001, DF-API-002, DF-API-005, DF-API-007 | DF-UI-002, DF-UI-003, DF-UI-004 | N/A — không direct relation |
| DF-TC-054 | DF-FR-010, DF-FR-013 | DF-API-002, DF-API-007 | DF-UI-002, DF-UI-003, DF-UI-004, DF-UI-005 | N/A — không direct relation |
| DF-TC-055 | DF-FR-010 | DF-API-002, DF-API-007 | DF-UI-002, DF-UI-003, DF-UI-004 | N/A — không direct relation |
| DF-TC-056 | DF-FR-011, DF-FR-027 | DF-API-001, DF-API-002, DF-API-005, DF-API-007 | DF-UI-002, DF-UI-003, DF-UI-004 | N/A — không direct relation |
| DF-TC-057 | DF-FR-011 | DF-API-002, DF-API-007 | DF-UI-002, DF-UI-003, DF-UI-004 | N/A — không direct relation |
| DF-TC-058 | DF-FR-012 | DF-API-001, DF-API-005 | DF-UI-001 | N/A — không direct relation |
| DF-TC-059 | DF-FR-013, DF-FR-014, DF-FR-029 | DF-API-001, DF-API-002, DF-API-003, DF-API-004, DF-API-007 | DF-UI-005, DF-UI-006, DF-UI-008 | N/A — không direct relation |
| DF-TC-060 | DF-FR-014, DF-FR-015 | DF-API-002, DF-API-007 | DF-UI-006 | N/A — không direct relation |
| DF-TC-061 | DF-FR-016, DF-FR-019 | DF-API-001, DF-API-003, DF-API-004, DF-API-005, DF-API-006, DF-API-008 | DF-UI-006 | N/A — không direct relation |
| DF-TC-062 | DF-FR-017 | DF-API-003, DF-API-006, DF-API-008 | DF-UI-006 | N/A — không direct relation |
| DF-TC-063 | DF-FR-017 | DF-API-003, DF-API-006, DF-API-008 | DF-UI-006 | N/A — không direct relation |
| DF-TC-064 | DF-FR-018 | DF-API-003, DF-API-004, DF-API-006, DF-API-008 | DF-UI-006 | N/A — không direct relation |
| DF-TC-065 | DF-FR-019 | DF-API-001, DF-API-003, DF-API-004, DF-API-005, DF-API-008 | DF-UI-006 | N/A — không direct relation |
| DF-TC-066 | DF-FR-023 | DF-API-004, DF-API-008 | DF-UI-007 | N/A — không direct relation |
| DF-TC-067 | DF-FR-026 | DF-API-001, DF-API-005, DF-API-009, DF-API-010 | DF-UI-001, DF-UI-003 | DF-PIPE-001, DF-PIPE-002 |
| DF-TC-068 | DF-FR-027 | DF-API-001, DF-API-005 | DF-UI-003 | N/A — không direct relation |
| DF-TC-069 | DF-FR-028 | DF-API-009, DF-API-010 | DF-UI-001, DF-UI-003 | DF-PIPE-001, DF-PIPE-002 |
| DF-TC-070 | DF-FR-028 | DF-API-009, DF-API-010 | DF-UI-001, DF-UI-003 | DF-PIPE-001, DF-PIPE-002 |
| DF-TC-071 | DF-FR-029 | DF-API-001, DF-API-002, DF-API-003, DF-API-004 | DF-UI-008 | N/A — không direct relation |
| DF-TC-072 | DF-FR-029 | DF-API-001, DF-API-002, DF-API-003, DF-API-004 | DF-UI-008 | N/A — không direct relation |
| DF-TC-073 | DF-FR-030 | DF-API-009, DF-API-010 | DF-UI-001, DF-UI-003 | DF-PIPE-001, DF-PIPE-002 |
| DF-TC-074 | DF-FR-032 | N/A — không direct relation | N/A — không direct relation | N/A — không direct relation |
| DF-TC-075 | DF-NFR-001 | N/A — không direct relation | N/A — không direct relation | N/A — không direct relation |
| DF-TC-076 | DF-NFR-002 | N/A — không direct relation | N/A — không direct relation | N/A — không direct relation |
| DF-TC-077 | DF-NFR-003 | N/A — không direct relation | N/A — không direct relation | N/A — không direct relation |
| DF-TC-078 | DF-NFR-004 | N/A — không direct relation | N/A — không direct relation | N/A — không direct relation |
| DF-TC-079 | DF-NFR-005 | N/A — không direct relation | N/A — không direct relation | N/A — không direct relation |
| DF-TC-080 | DF-NFR-006 | N/A — không direct relation | N/A — không direct relation | N/A — không direct relation |
| DF-TC-081 | DF-NFR-007 | N/A — không direct relation | N/A — không direct relation | N/A — không direct relation |
| DF-TC-082 | DF-NFR-008 | N/A — không direct relation | N/A — không direct relation | N/A — không direct relation |
| DF-TC-083 | DF-NFR-009 | N/A — không direct relation | N/A — không direct relation | N/A — không direct relation |
| DF-TC-084 | DF-NFR-010 | N/A — không direct relation | N/A — không direct relation | N/A — không direct relation |
| DF-TC-085 | DF-NFR-011 | N/A — không direct relation | N/A — không direct relation | N/A — không direct relation |
| DF-TC-086 | DF-NFR-012 | N/A — không direct relation | N/A — không direct relation | N/A — không direct relation |
| DF-TC-087 | DF-NFR-013 | N/A — không direct relation | N/A — không direct relation | N/A — không direct relation |
| DF-TC-088 | DF-NFR-014 | N/A — không direct relation | N/A — không direct relation | N/A — không direct relation |

## G0.4C — Approved corrections and planning baseline

Kếthừa15nhómbidirectionalsets và 44mandatoryP0requirements; G0.4C thêm [Requirement↔Task/phase/day-or-backlog/API/DB/PIPE/UI/test/acceptance](../03-implementation-plan/09_IMPLEMENTATION_BACKLOG_AND_DEPENDENCIES.md),[correction↔test](../03-implementation-plan/11_TEST_EXECUTION_AND_ACCEPTANCE_PLAN.md),DF-DEC-010–012↔scope.P1fourchildrequirementsC-P1-REQ-001–004 là approveddirection;DF-FR-032oldDEFERREDumbrella không loạibỏchúng.

Historical88testroots/133variants được giữ; new54correctionvariants+20P1roots map riêng, không xóabỏ37R1mappings. F01/F02/F03/F04 currentcorrections có precedence với quan hệ acceptance cũ xungđột; runtimeNOT_RUN, không claimcoverageexecution.
