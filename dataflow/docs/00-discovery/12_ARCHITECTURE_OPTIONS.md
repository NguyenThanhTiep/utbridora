# G0.3 — Architecture Options

Discovery v1.1, cập nhật G0.3.2 ngày 22/12/2026. Hiện trạng dẫn [Evidence Register](01_SOURCE_AND_EVIDENCE_REGISTER.md). Mọi thiết kế mới là **DESIGN_V1 / NEEDS_CONFIRMATION**; chưa là SRS hoặc scope được duyệt. Test DataFlow bên dưới là dự kiến, chưa chạy.

## So sánh bốn phương án

| Tiêu chí | A — độc lập/file | B — một chiều REST | C — hai chiều REST | D — sau portal UTB |
|---|---|---|---|---|
| Dòng dữ liệu |2 nguồn fixture→DF→PDF+JSON→SV tự dùng report UTB |UTB authorized refs→DF theo grant |2 phía có version/receipt/origin/conflict |UTB UI/session→boundary→DF/NiFi |
| Complexity / thời gian |Thấp nhất; 114 h công việc còn phải làm ước lượng, không gồm actual discovery UNKNOWN |A +10–16 h adapter/auth tối thiểu, chưa gồm đổi UI |Chưa estimate đáng tin; vượt V1, DEFER |Cần quyền sửa/release UTB và UI pane, estimate lại |
| Reuse / trùng |Giữ report/task/review UTB; demo auth tối thiểu |Tái dùng ref, cần adapter |Dễ trùng report states nếu không SoT |Tái dùng UI/guard tốt, coupling release |
| UX |SV2 login; Mentor chỉ UTB nếu PDF gate đạt |2 app nếu không SSO |2 app+conflict UI |SV/Mentor 1 portal; operator NiFi riêng |
| Demo / độc lập đồ án |Offline, giá trị queue/replay/quality quan sát được |Phụ thuộc auth/API; fixture fallback |Rủi ro nhiều dependency |Độc lập kỹ thuật NiFi nhưng phụ thuộc UTB runtime |
| Bảo trì / mở rộng |File schema/version và manual handoff |Grant/schema/cursor/adapter |Loop+version conflict+compensation |Release compatibility portal/service |
| Phân quyền / dữ liệu |DF grants synthetic riêng, UTB kiểm file riêng |Trusted service scopes, không mượn cookie |Write guards cả 2 phía |UTB user guards + internal service |
| Hạ tầng / DB / local Docker |DB riêng10 bảng logic, NiFi repositories, port/resource tách |NhưA+approved adapter |Thêm receipt/outbox bên chủ dữ liệu |DB DF riêng, không direct UTB write |
| Giá trị thực tế |Chuẩn bị minh chứng độc lập; lợi ích Mentor phụ thuộc PDF |Có thể giảm nhập ref nếu nhu cầu xác thực |Chỉ đáng làm khi cần 2 chiều đã xác thực |Hướng dài hạn nếu tổ chức duyệt; chưa là nhu cầu đo được |

## Khuyến nghị và dự phòng — DESIGN_V1

**A là phương án chính**, hai nguồn nghiệp vụ synthetic qua CSV+JSON, exact-reference/manual links, 3 khu vực UI, 2 NiFi process groups, backend export PDF phụ lục+JSON manifest. XLSX P1 có điều kiện sau spike, không live connector/SSO/AI mới/VPS P0. 114 h là ước lượng công việc phía trước; actual đã dùng/còn lại và công suất ngày UNKNOWN, chưa đủ căn cứ cam kết 15 ngày. D là hướng tích hợp tương lai P2; B/C không lén thêm vào budget A.

Dự phòng A rút gọn 100 h dùng fixed templates, bớt lịch sử so sánh/import filters và PDF format, vẫn giữ hai nguồn độc lập, row errors, atomic receipts, confirmation và queue/replay; chi tiết delta ở [Scope](15_MVP_SCOPE_AND_ESTIMATION.md). Không lấy “cắt live/fuzzy” để tiết kiệm P0 vốn không có. Nếu NiFi không chạy được sau spike thì REDEFINE, không âm thầm bỏ NiFi.

## Sơ đồ

```mermaid
flowchart TB
 subgraph A["A - file handoff V1.1"]
  S["2 nguồn fixture"] --> N["NiFi"]
  N -->|"API-109 nội bộ"| I["Spring transaction + DB riêng"]
  I --> C["SV confirm immutable snapshot"]
  C --> P["Backend PDF appendix + JSON"]
  P --> U["SV upload PDF vào UTB đúng binding"]
  U --> M["Mentor đọc trong UTB - cần runtime gate"]
 end
 subgraph B["B - một chiều P2"]
  UB["UTB refs"] --> G["Read grant + adapter"]
  G --> DB["DataFlow"]
 end
 subgraph C2["C - hai chiều DEFER"]
  UC["UTB SoT"] --> V["Origin + versions + receipts"]
  V --> DC["DataFlow"]
  DC --> V
  V --> UC
 end
 subgraph D["D - sau portal P2"]
  UI["UTB session UI"] --> BD["Guard + integration boundary"]
  BD --> DF["DF service + NiFi + DB"]
 end
```

## Handoff A khả dụng cho con người

SV xác nhận dữ liệu rồi xuất **PDF phụ lục minh chứng**, mỗi work có title/selected activity, source label, original locator, external ID/revision/raw hash, capturedAt, processing versions, coverage và limitations. JSON manifest cùng snapshot để máy đối chiếu, không phải giao diện Mentor. SV tự mở report UTB, viết/rà summary và upload PDF theo report binding; Mentor xem file và nội dung report UTB, không có login DF hay màn hình reviewer mới P0. Student confirm là tự xác nhận gói chuẩn bị, không do anh nghiệp đã kiểm chứng.

EVD-008: 134, 165–175 có UI PDF/PNG/JPEG, 10 MiB, 20 files, WEEKLY_REPORT; EVD-014/028 có file binding/ownership/CLEAN. Chưa kiểm backend mọi mime/size hoặc upload→scan→Mentor open runtime. Proposal PDF≤5 MiB không là cam kết backend. TC-008/016 phải kiểm đúng quyền/binding/scan/mở file; thất bại thì giảm lợi ích V1 cho Mentor xuống dữ liệu SV chuẩn bị, không tự thêm public link/pane/SSO/API UTB. Dán text không làm WeeklyDraftTimeline tự đọc DataFlow (EVD-002/030).

| Câu hỏi | Trả lời / giới hạn |
|---|---|
| Login/frontend/SSO? |SV2 login khi dùng cảDF+UTB, Mentor 1 UTB; frontend DF 3 khu vực; không SSO P0 |
| DB/domain/deploy? |DB riêng; không cần mua domain/VPS để demo local; runtime/Docker chỉ sau giao việc riêng |
| UTB dừng? |DF vẫn ingest/confirm/export theo demo grants; không biết current revoke UTB; report chính thức chờ UTB |
| NiFi dừng? |UTB không phụ thuộc DF mới; DF báo pending/stale, không COMPLETE giả |
| Hai hệ thống cùng sửa? |UTB giữ report, DF giữ immutable snapshot; source mới tạo candidate, không PATCH report |
| Chống loop? |A không sync 2 chiều; không ingest lại export DF; adapter tương lai phải origin/correlation/revision rules |
| Permission thay đổi? |DF recheck authEpoch/grants mỗi read/confirm/export; UTB recheck file riêng; download ngoài không thu hồi tức thì |

DEC-004/006/007/008/012/017/018/022 chờ người dùng duyệt; không triển khai G0.4 bằng tài liệu này.

PDF cần có bảng minh chứng tự đủ đọc theo snapshot, không chỉ danh sách URL. Link GitHub/kho riêng tư có thể không mở với Mentor; DataFlow không cấp thêm quyền tài khoản nguồn. PDF không là chứng thư doanh nghiệp xác nhận.
