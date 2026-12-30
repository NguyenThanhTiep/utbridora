# Business requirements and processes

| Thuộc tính | Giá trị |
|---|---|
| Document ID | DF-DOC-03 |
| Version / date | 1.1 / 23/12/2026 |
| Status | DESIGN_V1_1 — G0.4B-R1; kiểm tra tài liệu tĩnh, RUNTIME_VERIFICATION = NOT_RUN |
| Purpose / scope | Nguồn chuẩn mục tiêu, yêu cầu người dùng và quy trình. |
| Approved baseline | G4AR1-DEC-001–008; USER_CONFIRMED, trừ DEC-004 là USER_CONFIRMED_AS_DESIGN_BASELINE |
| Related documents | [Điều hướng](README.md), [Approved baseline](01_APPROVED_DECISION_BASELINE.md), [RTM](15_REQUIREMENTS_TRACEABILITY_MATRIX.md) |
| Assumptions | NEEDS_RUNTIME_VERIFICATION: Gate A/B; mọi ngưỡng hiệu năng là DESIGN_TARGET_NOT_BENCHMARKED |

## Bối cảnh và stakeholder

SV chịu trách nhiệm nội dung báo cáo; Mentor kiểm tra minh chứng và nhận xét; HR/cán bộ trường hưởng lợi gián tiếp từ report UTB hiện hữu, chưa có dashboard DF riêng. Operator cấu hình demo, quan sát NiFi và xử lý lỗi theo quyền. Nguyên nhân phân tán: mỗi nguồn có ID/schema/status/time khác nhau; tên công việc giống nhau chưa chứng minh cùng work.

## Business objectives

| Objective ID | Mục tiêu | Cách đo tương lai |
|---|---|---|
| DF-BO-001 | Giảm nhập lại dữ liệu tuần | Đo thời gian và số field/dòng nhập lại, không bịa tỷ lệ tiết kiệm |
| DF-BO-002 | Nâng chất lượng minh chứng | Precision/recall lỗi và duplicate theo ground truth, đếm false links |
| DF-BO-003 | Truy nguồn được selected evidence | Tỷ lệ selected evidence có rawRef/locator/source version hợp lệ |
| DF-BO-004 | Tích hợp đúng nghiệp vụ UTB | 0 report đôi, 0 overwrite, feedback đúng revision |
| DF-BO-005 | Chứng minh giá trị vận hành NiFi | Quan sát queue/routing/provenance/back pressure/recovery thật |
| DF-BO-006 | Hoàn thành scope có thể bảo vệ | Theo acceptance 100 giờ capacity; không chấm điểm khi chưa có rubric |

## User requirements

| User requirement ID | Yêu cầu | Objective |
|---|---|---|
| DF-UR-001 | SV dùng một login và đúng dữ liệu của mình | DF-BO-004 |
| DF-UR-002 | Hai nguồn được lấy và giữ bằng chứng gốc | DF-BO-001 |
| DF-UR-003 | Thấy lỗi, trùng, nguồn thiếu và đối soát được | DF-BO-002 |
| DF-UR-004 | SV preview, quyết định và xác nhận tuần | DF-BO-003 |
| DF-UR-005 | Chuyển DRAFT an toàn rồi submit/review tại UTB | DF-BO-004 |
| DF-UR-006 | Xem phản hồi đúng nội dung/revision | DF-BO-004 |
| DF-UR-007 | Lỗi được khôi phục và truy vết | DF-BO-005 |
| DF-UR-008 | Desktop rõ ràng và demo offline được | DF-BO-006 |

## AS-IS và TO-BE

~~~mermaid
flowchart LR
 A[SV làm việc - nhiều nguồn] --> B[SV đọc journal và task riêng]
 B --> C[SV tự dò lỗi và trùng]
 C --> D[SV nhập lại report UTB]
 D --> E[SV submit UTB]
 E --> F[Mentor nhận xét UTB]
 F --> G[SV tự đối chiếu nhận xét với nguồn]
~~~

~~~mermaid
flowchart LR
 A[Manual - SV đặt hai file ready] --> N[New - NiFi tự lấy theo lịch]
 N --> D[New - DF quality và evidence]
 D --> S[Manual - SV resolve và preview]
 S --> C[Manual - SV confirm snapshot]
 C --> H[New - UTB gateway HTTP handoff]
 H --> R[Existing - UTB DRAFT]
 R --> U[Manual - SV submit native]
 U --> M[Manual - Mentor review native]
 M --> F[New - refresh mirror đúng revision]
~~~

## Quy trình qua nền tảng

~~~mermaid
sequenceDiagram
 actor S as Sinh viên An
 participant N as NiFi mới
 participant D as DataFlow mới
 participant U as UTBridora hiện hữu và gateway mới
 actor M as Mentor Bình
 S->>N: Đặt journal.ready.csv và tasks.ready.json trong inbox
 N->>D: HTTP raw prepare và ingest bằng NiFi service
 D-->>N: Durable receipts
 S->>U: Mở DataFlow bằng session hiện hữu
 U->>D: HTTP scoped preview
 D-->>U: Candidate, errors, coverage và command history
 U-->>S: Hiển thị 3 khu vực desktop
 S->>U: Preview rồi CONFIRM decisions
 U->>D: HTTP confirmation bằng gateway service
 D-->>U: Immutable snapshot
 S->>U: Chuyển DRAFT bằng explicit POST
 U->>D: Reserve command và lấy snapshot qua HTTP
 D-->>U: Binding và frozen content
 U->>U: Local writer TX sau HTTP, current guard và ledger
 U->>D: HTTP committed observation ngoài TX
 S->>U: Submit native
 M->>U: Review SUBMITTED native
 S->>U: Refresh feedback
 U->>D: HTTP revision-bound observations
 D-->>U: ACK
 U-->>S: Feedback đúng revision
~~~

Không phải mọi bước tự động: tạo file, giải quyết conflict, confirm, chuyển, submit và review là hành động có chủ đích. Không coi receipt mất sau commit là lý do tự tạo report mới.

## Ví dụ và giá trị theo role

An thấy 20 occurrences, 4 lỗi/4 trùng, W42 khác trạng thái. An chọn IN_PROGRESS có lý do, loại W47, xem 5 works/10 evidence rồi xác nhận. Bình đọc report đã SUBMITTED trong UTB và nhận xét, không cần tài khoản DF. HR/cán bộ trường dùng report/dashboard UTB theo scope hiện hữu; lợi ích tổng hợp mới chưa được đo. Operator xem queue/provenance và correlation, không mặc nhiên có quyền raw của mọi SV.

Ngoài CNTT: journal xử lý đơn hàng CSV và snapshot phiếu công việc JSON dùng workRef chung. Đây là hướng áp dụng schema trung lập ngành, chưa có nghiên cứu người dùng logistics/kinh tế để khẳng định hiệu quả.

Business rules được định nghĩa duy nhất tại [Data quality](10_DATA_QUALITY_AND_RECONCILIATION.md); security/report rules tham chiếu ở đó và các đặc tả chuyên sâu. Chỉ số đo thời gian thủ công/có DF, nhập lại, precision/recall, false links, traceability, duplicate report và feedback latency chưa có kết quả.

## G0.4B-R1 — Process clarifications

Hai nguồn đều là snapshot đầy đủ mỗi tuần, không chia nhiều fileparts; vượt giới hạn báoUNSUPPORTED thay vì nhập thiếu âm thầm. PREVIEW→CONFIRM lưu cả quyết địnhloại UNMATCHED vào history dù không có work link. Report chỉ selected projection, reason nội bộ không tự gửi Mentor. Command sau đóngtab được lấy lại từ server: đủ NOT_COMMITTED proof thì explicit retry cùng lệnh, unknown/expired chỉđốisoát. BO/UR không thay, lợi ích chưa có runtime measurement.
