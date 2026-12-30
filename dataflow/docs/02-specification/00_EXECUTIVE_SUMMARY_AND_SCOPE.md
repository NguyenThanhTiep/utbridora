> **G0.4C — Approved corrections and planning baseline / 23-12-2026.** Current corrections and decisions are recorded in the G0.4C section at the end and in [implementation planning](../03-implementation-plan/README.md). Non-conflicting v1.2 content remains inherited; conflicting v1.2 statements are historical. Application/runtime verification: NOT_RUN.

# UTB DataFlow — Executive summary and scope

| Thuộc tính | Giá trị |
|---|---|
| Document ID | DF-DOC-01 |
| Version / date | 1.2 / 23/12/2026 |
| Status | CURRENT_SPECIFICATION — G0.4B-R2 v1.2; RUNTIME_VERIFICATION = NOT_RUN |
| Purpose / scope | Tổng quan độc lập cho người dùng và giảng viên. |
| Approved baseline | G4AR1-DEC-001–008; USER_CONFIRMED, trừ DEC-004 là USER_CONFIRMED_AS_DESIGN_BASELINE |
| Related documents | [Điều hướng](README.md), [Approved baseline](01_APPROVED_DECISION_BASELINE.md), [RTM](15_REQUIREMENTS_TRACEABILITY_MATRIX.md) |
| Assumptions | NEEDS_RUNTIME_VERIFICATION: Gate A/B; mọi ngưỡng hiệu năng là DESIGN_TARGET_NOT_BENCHMARKED |

## Định nghĩa sản phẩm

UTB DataFlow bổ trợ UTBridora để thu thập, chuẩn hóa, đối soát dữ liệu minh chứng đa nguồn và chuẩn bị báo cáo tuần có thể truy nguồn. Tên đề tài đề xuất: **Xây dựng hệ thống thu thập, chuẩn hóa và đối soát dữ liệu minh chứng thực tập đa nguồn bằng Apache NiFi, tích hợp hai chiều với nền tảng UTBridora**. Tên ngắn: **Tích hợp minh chứng thực tập đa nguồn với Apache NiFi**. Chưa coi tên học thuật là được giảng viên duyệt.

AS-IS: SV đối chiếu nhiều file/công cụ rồi nhập lại report, khó phân biệt trùng, trạng thái khác và nội dung được Mentor nhận xét. Đây là vấn đề thiết kế cần đo/phỏng vấn, chưa có mức tiết kiệm thực nghiệm. TO-BE: NiFi lấy hai nguồn, DF giữ raw/locator và kết quả chất lượng, SV quyết định/confirm, UTB nhận DRAFT; submit/review vẫn là nghiệp vụ chính thức của UTB.

## P0 và phân công

Một SV An, Mentor Bình, DN ABC, case và tuần 21–27/12/2026; dữ liệu synthetic. Source A CSV xuất từ Excel, source B JSON mô phỏng task system; không giả là XLSX/Jira live. Một trang desktop 3 khu vực qua một login UTB.

NiFi: scheduled discovery, fetch, HTTP raw preparation, whole-envelope guard do Spring kiểm qua HTTP, record normalization, split, delivery/error routing/retry, queue/back pressure/provenance. DF: raw/locators, identity/quality, exact/manual evidence links, conflict/exclusion, immutable snapshot, command/receipts, audit và revision mirror. UTB: current authority, canonical report writer, submit/review/revision chính thức.

Contracts: [10 API operations](07_REST_API_CONTRACTS.md), [11 logical tables](08_DATABASE_ERD_AND_DATA_DICTIONARY.md). Đây là TO_BE/SPECIFIED, chưa có source. Giả định 0 bảng integration UTB mới cần Gate B. Không có distributed transaction hoặc cookie SV đi vào NiFi/DF.

## Ngoài P0

P1 sau core: GitHub scheduled có grant, native XLSX hoặc Jira CSV theo nhu cầu. P2: Word, Jira live, dashboard nâng cao, background sync, full business replay/UI. OIDC/SSO mới, AI mới, multi-tenant admin, public deployment và mobile nằm ngoài phạm vi hiện tại. Chưa thiết kế triển khai chi tiết các extension.

R14 full business replay chưa đạt; retry/receipt/error routing/audit vẫn P0. Khi đóng trang không khởi tạo feedback sync mới; lastSyncAt phải rõ. Raw/provenance hết hạn có thể không replay được.

## Giá trị và giới hạn

Giá trị độc lập với AI là quality, tránh đếm trùng, record-level lineage và recovery. AI weekly draft khảo sát trong R1 có logic Java/local DB, không là external ingestion P0. Không phụ thuộc AI chưa merge. Backend có thể tự viết scheduling/queue, nên giá trị NiFi phải được chứng minh bằng flow và vận hành thật, không chỉ canvas.

Capacity target100h đã được DF-DEC-009 USER_CONFIRMED_OPTION_B giữ nguyên; không tự cắt chức năng. Historical R1 estimate113h gồm contingency12h, chênh13h so với target; actualUNKNOWN, chưa đủ căn cứ cam kết10ngày. R2 incremental và expansion estimates ghi riêng. Các đề xuất thực tế tại [assessment](17_PRACTICAL_INTEGRATION_EXPANSION_ASSESSMENT.md) chưa là P0 được duyệt. Runtime/tests vẫnNOT_RUN; G0.4C chưa bắt đầu.

## G0.4C — Approved corrections and planning baseline

EXPANSION-B được USER_CONFIRMED: giữ toàn P0, thêm P1 GitHubRESTread-only/JiraCSV/XLSXnative/DOCX. Chi tiết mới theo [approved baseline](../03-implementation-plan/00_APPROVED_IMPLEMENTATION_BASELINE.md), không tự cấp grants hoặc duyệt mọi contract/schema.

Planningpoint164 h=111hP0+41hP1+12hreserve; schedule100 h=88hP0+12hreserve; remaining23hP0+41hP1. Không cắt P0/P1 hoặc tự tăngdeadline. Historical113h/actualUNKNOWN vẫn đúng; F05 còn 0.5 h ALLOCATION_UNRESOLVED. G1 chưa thực hiện.
