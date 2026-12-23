# QA05 – T5 tuần 4: Placement test cases

**Tester:** Phan Nguyên Khôi (QA05)  
**Trạng thái:** Đã phân tích và lập test; chưa có kết quả chạy/QA sign-off.  
**Nguồn giao việc:** `docs/handoffs/T5_TUAN3_BAN_GIAO_TUAN4.md`, §3, Plan rows 67–69.  
**Jira tasks / shared branch:** UCCT-53, UCCT-54 and UCCT-55 are all tested from `test/basic-be-fe-20261219`. Put the Jira key at the beginning of each commit subject; do not create one branch per task.

## Phân tích chức năng và nghiệp vụ

QA05 được giao ba hạng mục tuần 4:

| Hạng mục | Nghiệp vụ cần bảo vệ | Bằng chứng trong source hiện tại |
|---|---|---|
| T5-10 – danh sách, tìm kiếm, summary | Người dùng trường chỉ đọc dữ liệu thuộc trường/term được cấp quyền. Search/filter không cấp quyền. Summary tính đúng target, placed, pending, remaining và trạng thái tổng hợp. | `PlacementController`, `EnterpriseProposalIT` search/filter, summary, delegation và foreign-reference tests |
| T5-11 – race, capacity, cancel, outbox | Khóa và constraint ở server bảo đảm một Placement active/student/term và không vượt quota khi requests cạnh tranh. Cancel là chuyển trạng thái có lịch sử; outbox phát sau commit và consumer xử lý duplicate/reorder idempotent. | `EnterpriseProposalIT` race 20 approvals/quota; `InternshipRuntimeIT` consumer, duplicate, cancel và retry tests |
| T5-12 – UI trạng thái và phiên bản | Reload giữ dữ liệu từ server; thao tác dùng expected version; stale version báo conflict, refresh đúng dữ liệu mà không mất input hoặc gửi lặp command. | `web-demo/tests/placement-week4.ui.spec.ts` – scope/filter, refresh/focus, conflict, retry idempotency key |

### Quy tắc nghiệp vụ làm oracle

- PLC-07/09: scope do actor, organization, delegation và term phía server xác định; filter `schoolOrgId`, `cooperationId` hay `demandId` không thể mở rộng quyền. Truy cập ngoài scope phải bị từ chối hoặc không lộ record.
- PLC-10/11: `target` là tổng quantity của cooperation đã duyệt; `placed` đếm Placement hợp lệ distinct; `pending` là candidate EnterpriseAccepted còn consent hiệu lực, chưa có Placement; `remaining = max(0, target - placed)`. FULL/SHORT/WAITING/REJECTED/NO_COOP là trạng thái aggregate, không phải Placement state.
- Tạo Placement cần actor trường được ủy quyền, cooperation được duyệt, candidate đủ điều kiện, consent/share hiện hành, enterprise accept và capacity còn. Tối đa một Placement active trên student/term; phải bảo vệ ở transaction/database khi có race.
- PENDING không chiếm active key. APPROVED/ACTIVE chiếm; CANCELLED không còn tính chỗ. Cancel giữ history/audit/outbox và chỉ release một lần. Thu hồi consent sau khi đã có Placement không tự xóa Placement.
- Event chỉ phát sau commit, có version; duplicate/stale event không áp dụng hiệu ứng hai lần và event đến sai thứ tự không hồi sinh trạng thái đã cancel.
- UI lấy state/version mới từ backend; 409 stale command không được hiện như thành công. Retry sau response không rõ phải dùng cùng idempotency key và payload.

## Test cases

| ID | Task | Ưu tiên | Tiền điều kiện / dữ liệu | Bước thực hiện | Kết quả mong đợi |
|---|---|---|---|---|---|
| QA05-T510-01 | T5-10 | P0 | Hai trường A/B, hai term; mỗi trường có cooperation và Placement riêng. Actor A có delegation đúng term A. | Đăng nhập A; gọi school placements, summary, tìm theo student/keyword và phân trang; thử query thêm org/cooperation của B. | Chỉ A’s scope xuất hiện; tham số giả mạo không tiết lộ B. Total/page và summary nhất quán. Foreign reference bị từ chối/ẩn theo contract. |
| QA05-T510-02 | T5-10 | P0 | Một demand có approved cooperation quantity tổng 5; 3 Placement hợp lệ, 1 candidate accepted còn consent/share active, 1 rejected và 1 cooperation chưa approved. | Gọi summary/list; đối chiếu từng record và status aggregate. | `target=5`, `placed=3`, `pending=1`, `remaining=2`; rejected/unapproved không làm tăng target/placed; aggregate state đúng contract. |
| QA05-T510-03 | T5-10 | P1 | Có dữ liệu qua nhiều trang và nhiều trạng thái. | Search/filter theo từng trường được hỗ trợ, đổi page/size; thử malformed hoặc foreign filter. | Filter được áp dụng trước paging; tổng số và nội dung trang đúng; malformed trả schema error; filter không bypass authorization. |
| QA05-T510-04 | T5-10 | P1 | Candidate chưa tạo Placement; lần lượt chuẩn bị consent hết hạn/thu hồi, share không active, delegation hết hạn. | Đọc list/summary sau mỗi thay đổi quyền/consent. | Candidate pending bị loại khỏi pending khi điều kiện hết hiệu lực; request ngoài delegation bị chặn; số liệu cập nhật không dựa vào snapshot stale. |
| QA05-T511-01 | T5-11 | P0 | Một student/term đủ điều kiện, Placement ở trạng thái chờ duyệt, 20 request approve cạnh tranh với version hợp lệ. | Phát 20 approvals đồng thời. | Tối đa một active Placement key và một hiệu ứng approved/outbox; request còn lại conflict/đang xử lý theo contract, không tạo duplicate. |
| QA05-T511-02 | T5-11 | P0 | Demand quota còn 1 chỗ; tối thiểu hai student đủ điều kiện, mỗi người có request riêng. | Gửi approve đồng thời cho hai student. | Chỉ một request chiếm slot cuối; quota không âm/overbook; tổng placed không vượt target. |
| QA05-T511-03 | T5-11 | P0 | Placement ACTIVE hoặc APPROVED có version hiện tại và audit/outbox. | Gửi cancel hợp lệ; replay cùng idempotency key; sau đó thử lại bằng key mới trên trạng thái đã cancel. | Chuyển CANCELLED một lần, lưu history/audit và phát event sau commit; replay không release quota/phát hiệu ứng lần hai; command không hợp lệ bị từ chối. |
| QA05-T511-04 | T5-11 | P0 | Outbox có PlacementApproved/Activated; consumer có thể nhận cùng event nhiều lần hoặc sai thứ tự. | Gửi duplicate; gửi Activated trước Approved; gửi event cũ sau Cancel; gây lỗi consumer rồi retry. | Không tạo task/case/hiệu ứng trùng; trạng thái terminal không bị hồi sinh; ack chỉ sau commit; retry/DLQ theo policy. |
| QA05-T511-05 | T5-11 | P1 | Placement đã tạo; consent sau đó bị thu hồi. | Thu hồi consent rồi đọc Placement và thử thao tác nghiệp vụ tiếp theo theo quyền hiện tại. | Placement hiện hữu không tự xóa/cancel; thao tác tiếp theo được guard theo quy tắc hiện hành và lưu lịch sử nếu có quyết định. |
| QA05-T512-01 | T5-12 | P1 | School Placement UI có list, filter, summary và chi tiết. | Chọn filter/search; reload; quay lại tab/focus; mở chi tiết record. | UI render state từ API sau reload, giữ filter theo UX; refresh không ghi đè edit/command chưa rõ; scope header đúng. |
| QA05-T512-02 | T5-12 | P0 | Record version N; một actor khác đã cập nhật thành N+1. | UI gửi approve/cancel với expectedVersion N và nhận 409. | UI không báo thành công; hiển thị conflict/trạng thái mới, refresh chi tiết; không mất dữ liệu người dùng đang sửa ngoài quy định. |
| QA05-T512-03 | T5-12 | P0 | POST command timeout sau khi server có thể đã commit. | Retry command từ UI. | Retry giữ cùng idempotency key và body; không tạo Placement/event thứ hai; thao tác mới bị khóa đến khi kết quả rõ. |

## Map tới test tự động hiện có

- **UCCT-53 / T5-10:** Jenkins chọn `EnterpriseProposalIT`; các điểm neo gồm `placementSearchFiltersBeforePagingAcrossBothRouteStyles`, `placementProgressSeparatesReservationConsentPendingAndApproval`, `placementProgressIncludesNoCooperationAndRejectedWithoutInflatingApprovedTargets`, `placementReadFiltersAndSummaryFollowApprovalAndCancellation`, `placementSummaryUsesApprovedSnapshotAndCountsWithoutProposalBacklink`, `placementSummaryExcludesExpiredCandidatesAndExistingPendingPlacements`, `placementReadReferencesRejectForeignMissingDeletedAndMalformedFilters`, `placementReadsSupportReadOnlyDelegationWithoutGrantingMutations`.
- **UCCT-54 / T5-11:** Jenkins chọn `EnterpriseProposalIT,InternshipRuntimeIT`; race/quota cases include `twentyCompetingApprovalsKeepOneActiveKeyAndOneApprovedOutbox`, `twentyApprovalsCannotExceedQuotaWhenLegacyPlacementsHaveNoProposalBacklinks`; runtime cases include `activatedBeforeApprovedProjectsLatestSourceAndDeduplicates`, `cancellationBeforeFirstDeliveryCannotOpenTasksAndDelayedApprovalStaysTerminal`, `outboxDeliversThroughRealConsumerAndMarksAckAfterCommit`, `sourceAndProducerAuditOutboxRollBackTogether`, `committedOutboxDoesNotOverrideSourceScopeAndRetryHasFiveStepsThenDlq`, `cancellationTerminatesWithoutReopeningFromALaterActiveEnvelope`.
- **UCCT-55 / T5-12:** Jenkins selects both Maven integration classes and `web-demo/tests/placement-week4.ui.spec.ts`. UI cases include `placement focus and visibility reload data while an open decision preserves input`, `uncertain placement response preserves its key and blocks focus refresh until retry resolves`, and `school placement table selects one detail and sends the selected record version`. The UI suite uses mock HTTP; backend stale-version/permission authority remains covered by Maven integration tests.
- The shared Jenkinsfile retains its current Basic and CodeceptJS stages. For commits containing UCCT-53/54/55 it additionally runs the mapped Failsafe integration suite and the Placement Playwright spec. Surefire/Failsafe/Codecept/Playwright XML are published; QA05 results participate in Jira PASS/failure reporting.

## Commit message routing

Use these subjects on the single shared branch:

```text
UCCT-53 test: Placement list search and summary scope
UCCT-54 test: Placement race capacity cancel and outbox
UCCT-55 test: Placement UI version conflict and retry
```

Jenkins extracts the UCCT key from new commit messages after the last successful build. If more than one Jira key is included in one failed build range, the existing Jira reporter holds automatic Bug creation because it cannot safely select one parent task. Push each task commit separately and wait for its build when per-task automatic Bug routing is required.

## Kết quả hiện tại

Các test tự động đã có trong source là regression của dự án, không phải QA sign-off. Xác minh local trên nhánh `test/basic-be-fe-20261219`:

| Suite | Kết quả | Ghi chú |
|---|---:|---|
| `npm ci` | PASS | Cài dependencies trên nhánh chung. |
| `npm run build` | PASS | Vite build hoàn tất; có cảnh báo chunk lớn. |
| Playwright `placement-week4.ui.spec.ts` | PASS, 33/33 | Chromium, mock HTTP fixture tại port 5178; JUnit `web-demo/test-results/TEST-placement-week4.xml`. |
| `EnterpriseProposalIT` | PASS, 82 passed / 1 skipped | Docker Desktop + Testcontainers MySQL 8.4; 0 failures/errors; unrelated optional real-browser scenario skipped. |
| `InternshipRuntimeIT` | PASS, 13 passed / 1 skipped | Docker Desktop + Testcontainers MySQL 8.4; 0 failures/errors; optional real-browser scenario skipped. |

Jenkins end-to-end, GitHub branch discovery và Jira webhook/Automation chưa được xác minh trong lần local này; job cần dùng filter `^test/basic-be-fe-20261219$`, agent `utbridora-windows` cùng Jira credentials đã mô tả trong setup guide. If XML contains assertion `<failure>`, webhook sends the failing names/details for create-or-update Bug automation. `<error>`, build/setup failure or unavailable report is TEST_ERROR/BLOCKED and does not create product Bugs. PASS updates the source task; QA still reviews the fix and closes its Bug.

The Jira issue keys are confirmed as UCCT-53/54/55. All three use `test/basic-be-fe-20261219`; only the commit subject identifies the task. See `JENKINS_QA05_SETUP.md` for branch and push commands.

### UCCT-53 / T5-10 local evidence

`EnterpriseProposalIT` compiled and passed all 83 cases with no failures, errors or skips. The Placement UI regression spec also passed all 33 cases. These are project regression results and do not replace QA review of a specific Jira defect.

### UCCT-54 / T5-11 local evidence

`EnterpriseProposalIT` and `InternshipRuntimeIT` compiled and ran 97 cases: 95 passed, 2 skipped, and no failures or errors. One separately gated real-browser scenario in each class was skipped because `t5.week3.browser` was not enabled; Docker Desktop provided the Testcontainers MySQL 8.4 database. Covered concurrency, quota, cancellation, outbox delivery, retry and terminal-state behavior.

The reported concurrency checks include `twentyCompetingApprovalsKeepOneActiveKeyAndOneApprovedOutbox` and `twentyApprovalsCannotExceedQuotaWhenLegacyPlacementsHaveNoProposalBacklinks`. Runtime checks include duplicate delivery, out-of-order activation, cancellation before delivery, transaction rollback and retry-to-DLQ behavior. Jenkins runs these Failsafe classes when a new commit starts with `UCCT-54`.

### UCCT-55 / T5-12 local evidence

`placement-week4.ui.spec.ts` passed all 33 Playwright cases using Chromium. Maven integration regressions passed 97 cases total; UI tests use mock HTTP and validate state refresh, conflict presentation, selected record version, and idempotent retry behavior.

The cases `placement focus and visibility reload data while an open decision preserves input`, `uncertain placement response preserves its key and blocks focus refresh until retry resolves`, and `school placement table selects one detail and sends the selected record version` passed in that run. Jenkins sets `E2E_PORT=5178`, uses the closed proxy target `http://127.0.0.1:9`, and records `TEST-placement-week4.xml`; a port collision is reported as an environment error instead of a product Bug.
