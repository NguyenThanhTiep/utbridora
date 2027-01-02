# 11. Khuyến nghị triển khai — chưa thực hiện

> Audit source ngày 20/12/2026, HEAD `c4468edfbfa7e43c49b0ef5207b03b2a94d6c8d2`. Chưa triển khai. Trạng thái runtime/DB/provider thật được ghi riêng là UNVERIFIED.


## Quyết định kiến trúc đề xuất

Giữ modular monolith, ranh giới policy theo nghiệp vụ, identity/session/audit/ledger hiện tại. Một transport/provider generative dùng chung; DTO gợi ý và nguồn dữ liệu theo module. Java xử lý phép tính, lịch, quyền, state và next action; model soạn nội dung trong giới hạn. Không phục hồi school advisory đã retirement. `src/main/java/vn/utbridora/auth/authorization/AuthorizationPolicy.java:43` — `AuthorizationPolicy.holdOrganization`; `src/main/java/vn/utbridora/auth/operations/OperationLedger.java:72` — `OperationLedger.executeScoped`; `src/main/java/vn/utbridora/auth/modules/internship/ai/AiTaskPlannerClient.java:75` — `AiTaskPlannerClient.generate`; `src/main/java/vn/utbridora/auth/modules/matching/api/AdvisoryController.java:18` — `AdvisoryController.retired`.

Không đề xuất bảng mới cho preview hoặc read-only action. Dùng evidence audit/task/submission/report hiện có cho báo cáo tuần sau khi xác minh completeness/retention. Nếu về sau cần lưu roadmap/dependency/checklist bền, phải chứng minh nhu cầu query/enforcement và duyệt contract trước migration. `src/main/java/vn/utbridora/auth/audit/AuditService.java:93` — `AuditService.taskAssigned`; `src/main/java/vn/utbridora/auth/modules/internship/infrastructure/JdbcWorkspaceSession.java:85` — `JdbcWorkspaceSession.insertTask`; `src/main/java/vn/utbridora/auth/modules/internship/ai/AiWorkflowAssistService.java:90` — `AiWorkflowAssistService.weeklyReportDraft`.

## Thứ tự xử lý


| Ưu tiên / đợt | Thay đổi PROPOSED | Điều kiện ra khỏi đợt |
| --- | --- | --- |
| P0 — quyền nguồn | F01: dùng canonical read/review policy, đúng case/source/state/version trước khi dựng prompt. Mutation vẫn recheck. | Regression sai case cùng group, grant/revoke, stale/latest, provider spy không gọi khi denied. |
| P1 — sự thật dữ liệu và ý định người dùng | F02/F03/F04/F08/F09: tuần từ event, preview không đổi verdict, retry cùng key/body, không bịa chất lượng, skill JSON đúng canonical. | Unit/query tests và HTTP tests đúng policy; UI hủy/đổi context/uncertain retry; không tạo state AI riêng. |
| P1 — nền provider | F05/F06/F07/F10/F18: provider boundary, schema/size/deadline/usage nullable, quota tổng, fallback rõ; xác định đường nạp cấu hình. | Fake provider phủ off/429/timeout/network/malformed JSON; log/prompt privacy; API key không vào browser/repo. |
| P1 — mở khóa baseline backend | F15: môi trường build/cache cách ly có quyền phù hợp; giữ strict checksum và assertion. | Compile sạch; Java tests liên quan và CI đầy đủ chạy thật, không báo pass từ source đọc. |
| AI-01 rồi AI-02 | Draft nhu cầu trước, sau đó kế hoạch/đề theo nguồn đã xác nhận và capability. | Hủy/duplicate/date/catalog, template published, 5 rounds/30 phút, không lộ đáp án. |
| AI-03/04/05 + AI-06 dọc từng màn | HR setup theo preview hiện có; roadmap theo phase; weekly theo tuần; next actions theo policy. | 20 case demo đúng một lần; stale preview; Mentor per-case; submit/revise/review; toàn nhóm nhiều trang. |
| AI-07 | Trợ lý Freelance theo revision/role, không tái dùng screening internship như cùng quy trình. | Revision phải review lại, 1–5 mốc, resubmit trực tiếp, consent và fee thiếu. |
| Phát hành riêng | Linux build, cấu hình được nạp, sáu phiên, provider thật có dữ liệu giả và evidence mode/usage, bảo toàn dịch vụ/dữ liệu. | Exact SHA CI, backup/restore thử, đầy đủ ba lượt nghiệm thu theo kế hoạch; rollback tương thích schema. |


Ước lượng 15–23 ngày công trong kế hoạch là PROPOSED, chưa phải cam kết. Cần cập nhật sau khi có prototype, backend baseline và quyết định persistence/answer-key/scope. Không suy chỉ cần bật biến môi trường là hoàn thành bảy tính năng.

## Kiểm thử và bằng chứng cần tạo trong đợt triển khai

- Policy/unit: same group khác case, scope/permission/grant, source version/state, tuần VN, missing evidence, canonical skill shape, JSON limits/enum/date, quota và provider errors.
- Integration trên MySQL riêng: transaction audit/ledger, retry sau commit mất response, preview stale, revision/unique/FK và HTTP IDOR/CSRF. Không dùng Docker/DB demo đang chạy.
- Desktop Playwright: preview/apply/cancel, giữ draft/verdict, late response, revoke, multi-page/multi-session, canonical workflow của screening/Freelance.
- Provider thật: mỗi feature dùng model có request dữ liệu giả và mode/model/latency/usage; tài liệu/log đã lọc không giữ prompt/key. Fallback được đánh giá riêng. Audit này không thực hiện bước có phí.
- Sáu phiên: sáu user giả, hồ sơ độc lập, khoảng gửi 10 giây; không vượt deadline đề xuất 30 giây mà không có hướng xử lý rõ; đo tài nguyên/quota và chất lượng, không chỉ HTTP 200.

Các command Java, npm build và internship/screening/Freelance tests phải chạy theo harness cách ly đã xét. Giữ đầy đủ test bắt buộc ở CI; mock/component không thay DB/provider/model-quality evidence. Xem 10 cho những gì thực sự đã chạy trong audit.

## Tránh hồi quy và đường phục hồi

Mỗi đợt thiết kế diff nhỏ có thể rà soát; nhưng audit hiện tại không commit/merge/push. Khi về sau được phép triển khai: cấu hình off/manual vẫn dùng được, phân biệt lỗi sinh gợi ý và lỗi ghi, giữ original draft và cùng idempotency attempt. Tắt generative feature không được xóa dữ liệu nghiệp vụ hoặc rollback DB bằng SQL tùy tiện.

Production là hệ đang có dữ liệu/dịch vụ/flags và monitoring; fresh inspect, backup/restore trên bản sao và exact target CI thuộc đợt triển khai riêng. Không dùng lại installer/Compose internal-only lịch sử. Không nâng framework, đổi password/quyền, tắt worker hoặc migration unrelated để làm AI.
