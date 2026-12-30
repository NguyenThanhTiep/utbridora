# G2A · Service authentication và current scope

**G2A PASS trong phạm vi T001–T002.** DataFlow có 40 ca security unit/contract và 9 ca Maven hồi quy G1A đạt. Adapter UTBridora có 19 ca unit/contract đạt. Kết quả live, browser E2E và Gate A–E vẫn **NOT_RUN**.

## Phạm vi và checkpoint

Chủ dự án duyệt tách G2 thành G2A (T001–T002, 4 giờ), G2B (T003–T005, 6 giờ) và G2C (T006–T008, 6 giờ). G2A được thực hiện trước G1B-FIX02 vì các dependency trực tiếp của T001 là DF-G1-T001, T002, T003 đã có bằng chứng G1A-FIX01. T002 phụ thuộc T001. Registry vẫn giữ điều kiện DF-G1-T005 của G3.

Workspace `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow`, branch `feature/utb-dataflow`, HEAD `e5b2cc25ab62a050882fee15291412c9a5ab6f0f`. Thực hiện ngày 24/12/2026 (+07:00). G1A PASS, G1B/G1/Gate 0 PARTIAL theo checkpoint, T005 NiFi runtime BLOCKED. Baseline DF-DEC-001–012, ARCH-B2 + AUTH-D, C01–C03, 82 task, 100 cạnh, 44 yêu cầu P0, 82 ca P0, 108 test roots, 187 core variants, 164 giờ point estimate và target 100 giờ được đối chiếu bằng hash. Actual effort **UNKNOWN**.

Nguồn đã đối chiếu gồm P00–P04, P08–P11, S01, S03–S08, S13–S15, isolation plan, Compose và evidence G1A/G1B. [P09](../../03-implementation-plan/09_IMPLEMENTATION_BACKLOG_AND_DEPENDENCIES.md), [S06](../../02-specification/06_AUTHENTICATION_AND_SECURITY.md), [S07](../../02-specification/07_REST_API_CONTRACTS.md), [S14](../../02-specification/14_TEST_SPECIFICATION_AND_ACCEPTANCE.md), [G1A-FIX01](../G1A/VERIFICATION.md), [G1B-FIX01](../G1B/VERIFICATION.md).

## Nghiệm thu theo task

| Task ID | Acceptance criteria | Implementation status | Test status | Expected result | Actual result | Evidence path | Limitations |
|---|---|---|---|---|---|---|---|
| DF-G2-T001 | Hai principal riêng, credential/expiry/revoke, đúng method/route, freshness, current grant, fail-closed | SOURCE_IMPLEMENTED, STATIC_VERIFIED | UNIT_VERIFIED, CONTRACT_VERIFIED | Chỉ request hợp lệ đi tiếp, chặn trước handler/receipt | 40 ca qua, gồm filter chain Spring trong mock servlet context và grant synthetic | [Kiểm thử](VERIFICATION.md#kết-quả-kiểm-thử) | Provisioning thật, current grant persistence và kết nối TLS runtime thuộc các bước sau. |
| DF-G2-T002 | Actor từ native session, current account/role/case/term/org/assignment/week và native CSRF | SOURCE_IMPLEMENTED, STATIC_VERIFIED | UNIT_VERIFIED, CONTRACT_VERIFIED | Scope từ server, chặn spoof và revoke | 19 ca qua với native session repository và CSRF filter trong test, mock canonical business providers | [Kiểm thử](VERIFICATION.md#kết-quả-kiểm-thử) | DB thật, controller/browser E2E, post-HTTP guard và writer còn NOT_RUN. |

## Phân quyền dịch vụ

| Principal | API | Method và route | Ràng buộc |
|---|---|---|---|
| Gateway | DF-API-005 | GET `/internal/v1/work-previews` | Gateway context, case trong query khớp header, tuần Monday và current grant. |
| Gateway | DF-API-006 | GET `/internal/v1/confirmed-snapshots/{id}` | Gateway context, UUID snapshot và kiểm binding qua current-grant port. |
| Gateway | DF-API-007 | POST `/internal/v1/confirmations` | Gateway context, operation được cấp và current grant. |
| Gateway | DF-API-008 | POST `/internal/v1/report-observations` | Gateway context, operation được cấp và current grant. |
| NiFi | DF-API-009 | POST `/internal/v1/raw-files:prepare` | Connection UUID được cấp, current grant, từ chối subject/actor hints. |
| NiFi | DF-API-010 | POST `/internal/v1/ingest-chunks` | Như API-009, operation riêng. |

DataFlow dùng Spring Security 7.1.2 theo BOM Boot 4.1.2. Service chain yêu cầu HTTPS và opaque Bearer. Cấu hình typed gồm client ID, principal kind, enabled, operations, case/connection scope và credential ID, enabled, expiry, BCrypt verifier. Có thể cấu hình nhiều key để rotation có overlap. Test xác nhận key mới hợp lệ, key cũ bị disable và key hết hạn bị từ chối. Hot reload và quản trị động NOT_RUN.

Gateway context có freshness mặc định 30 giây và future skew 5 giây với `Clock` kiểm soát được. Header nhạy cảm hoặc header scope lặp bị từ chối. 401 trả `DF_SERVICE_AUTH`, 403 trả `DF_PERMISSION_DENIED`, lỗi kèm correlation UUID và `retryable=false`. Log deny chỉ ghi status và correlation đã parse. Spring Security so lại đúng target đã xác minh trước khi qua handler. Thiếu registry hoặc current-grant authority dẫn đến deny. Authorization trên body và business persistence của API-007–010 thuộc handler các bước sau.

## Source reuse và adapter native

| File/class/method | Phân loại | Kết quả |
|---|---|---|
| `SecurityConfig.filterChain`, `securityContextRepository`, `csrfTokenRepository` | REUSE | Native session repository và native CSRF cho browser POST. |
| `AccountGuardFilter`, `AppPrincipal`, `SessionActivity.expired`, `UserRepository.findById` | REUSE | Guard gốc giữ nguyên. Adapter đọc native principal, kiểm active, lock, securityVersion và idle. |
| `AuthorizationPolicy.isSelf/holdOrganization` | REUSE | Current actor, emergency guard và quyền STUDENT `t3:workspace:read`. |
| `CaseRuntime.read`, `PlacementReadPort.readCurrentForGuard`, `JdbcPlacementRead` | REUSE | Kiểm CaseRef owner và T5 placement theo stable ID, school, enterprise, term và phiên bản quan sát. |
| `InternshipActivityPolicy.hasRequiredStateAndStartTime`, `WeeklyReportPolicy.requireWeek` | REUSE | Trạng thái/effective time và tuần thứ Hai giao với placement. |
| `WorkflowValues.failure`, `OperationFailure` | REUSE | Session 401, hidden 404, business week 422 hoặc authority unavailable 503. |
| `DataflowScopeAdapter` và package security của DataFlow | CREATE | Requested case/week tách khỏi server-verified scope. Stateless service auth, route allowlist và fail-closed grant port. |
| `dataflow/backend/pom.xml` | MODIFY | Thêm starter security theo BOM sẵn có. |
| Root `SecurityConfig`, writer, ledger, frontend, existing HTTP clients | DO_NOT_TOUCH | Đã kiểm convention CSRF, timeout và redirect. Controller, facade và HTTP client mới ngoài phạm vi triển khai lần này. |

Adapter đọc authority trong một transaction cục bộ theo hợp đồng shared lock của port T5. Gateway tương lai cần hoàn tất transaction trước HTTP và xác minh lại current scope sau HTTP, trước mutation. Hai lần đọc case phát hiện drift đã quan sát. G2A chưa nghiệm thu fencing hoặc isolation DB thật.

DF-TC-038/039/040/050/051 có bằng chứng từng phần. Provisioning/rotation vận hành, TLS thật, persistence, DB/audit diff, full browser/CSRF/logout và receipt replay giữ NOT_RUN. G2B, G2C và G3 chưa bắt đầu. [Lệnh, exit code và đối chiếu an toàn](VERIFICATION.md).
