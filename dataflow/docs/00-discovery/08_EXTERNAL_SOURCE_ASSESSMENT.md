# G0.3 — External Source Assessment

Ngày khảo sát: 22/12/2026. Hiện trạng và giới hạn dựa trên [Evidence Register](01_SOURCE_AND_EVIDENCE_REGISTER.md); mọi đề xuất là **DESIGN_V1 / NEEDS_CONFIRMATION**, chưa là SRS, code hoặc phạm vi được duyệt. Trạng thái runtime không được suy từ sự tồn tại source.

## Hiện trạng và phương pháp

Chưa gọi API nghiệp vụ bên ngoài; chỉ đọc tài liệu kỹ thuật công khai. EVD-051 chưa tìm được connector GitHub/Jira/NiFi trong source đã tìm. EVD-032/076 xác nhận roster import, không phải weekly evidence sync. Bảng là đánh giá **thiết kế**, effort là giờ tăng thêm ước lượng sau pipeline nền, không kết quả thực nghiệm. Chi phí subscription, quota thực, tài khoản và API permissions của người dùng đều UNKNOWN khi không có bằng chứng; không mặc định có token.

| Nguồn | Use case / role | Dữ liệu / format / external ID | Auth & scope đề xuất | Incremental / pagination / rate / retry | Privacy / identity | Offline | Effort / dependency / priority |
|---|---|---|---|---|---|---|---|
| GitHub Commits | SV CNTT, Mentor đối chiếu sản phẩm | commit metadata JSON; repo immutable ID + SHA | read quyền repo đã cấp; public không đồng nghĩa được lấy PII tùy ý | since/until có overlap + SHA dedupe; Link pagination; rate header/Retry-After; bounded backoff | actor immutable ID đã map; email author không là account proof; không lấy code diff mặc định | JSON fixture/import snapshot | +10 h connector P1 ngoài BALANCED v1.1; Internet, repo grant; EVD-220/221 |
| GitHub Pull Requests | Liên kết review/merge với việc | PR node/id + repo; state/timestamps JSON | read PR đã cấp | updated watermark nếu endpoint hỗ trợ; Link, reconcile deleted/closed; quota theo auth | PR merge không chứng minh SV hoàn thành toàn task; hạn chế text/code | JSON fixture | +6–10 h P2; không gộp vào10h commits |
| GitHub Issues | Liên kết yêu cầu và evidence | repo+issue ID, labels/state JSON | read issues được phép | endpoint-specific since/updated/page; dedupe revision | issue có thể là PR trong list tùy endpoint, phải phân loại; assignee không là người thực hiện | fixture | +6–10 h P2 |
| Jira | Một công việc Jira + nhiều bằng chứng | immutable issue ID + cloud/site + key display; JSON | quyền read project, OAuth/token theo tenant được cấp | JQL/search/version cursor theo endpoint thực; không hardcode API search cũ; 429/backoff | mapping accountId xác nhận, nội dung ticket có dữ liệu DN | export CSV/JSON | +12–20 h P2; kiểm version/site/auth; EVD-222 |
| Jenkins | Bằng chứng build theo commit/PR | job full-name+build number/server, result/artifact metadata JSON/XML | read Job/View đúng scope; không build trigger | cursor build number; timeout/5xx hữu hạn; API instance-dependent | không lấy console/environment/credentials; build PASS không thay Mentor review | receipt JSON giả | +6–10 h P2; EVD-223 |
| SonarQube | Bằng chứng chất lượng tại analysis | project/branch+analysis ID, measures JSON | token read đúng project | API theo version server, date/analysis cursor; 429/5xx bounded | điểm chất lượng không suy điểm thực tập; không tải source | snapshot JSON | +6–10 h P2; EVD-224 |
| Excel | Nhật ký Logistics/Kinh tế/Kỹ thuật | XLSX/XLS, sheet+row + explicit activityId | user upload authorized, không external OAuth | whole-file fingerprint + row business ID/revision; schemaVersion, không coi rowNumber là identity lâu dài | cột sinh viên/sourceAccountId đã map; không nhận file ngoài schema tự đoán | Có | P1 có điều kiện, +8 h sau spike ngoài114 h; EVD-204 |
| CSV | Mẫu đa ngành, dễ sửa lỗi | UTF-8 header/schema; sourceConnection+activityId+revision | upload scoped | file batch + stable row ID; duplicate rows báo rõ; lỗi encoding/quotes không âm thầm bỏ | định danh tối thiểu; escape formula khi export | Có | Gói lexical ingress12h chung CSV+JSON, P0; EVD-205 |
| JSON | API fixture hoặc snapshot đối tác | versioned record/envelope JSON + source ID | upload scoped/service identity tương lai | P0 chọn versioned array envelope, NDJSON hoãn; pagination capture metadata | không tin actor/tenant từ payload không xác thực | Có | Cùng nền, P0; EVD-206/207 |
| Google Sheets | Nhật ký dùng chung nhiều ngành | spreadsheet/sheet + activityId; row index chỉ locator | OAuth/service-account được chia sẻ đúng sheet, chưa có account | không có row updatedAt đáng tin tự động; quét range snapshot + compare; quota/minute/backoff | permission workbook rộng có thể lộ sinh viên khác; không map theo tên | export CSV/XLSX | +10–16 h P2; EVD-225 |
| UTBridora REST | Lấy ref case/task/version/permission | API-003/010/015–017/022 theo [API Audit](06_API_INTEGRATION_AUDIT.md) | session hiện hữu là browser auth, service grant mới chưa có | pagination theo controller; report không có updatedSince generic; snapshot/diff cần adapter | scope identity/tenant phải backend kiểm; không lấy toàn profile | export snapshot được cấp phép | +10–16 h P2 sau duyệt adapter, không nằm114 h; EVD-010/068/082 |
| Nhật ký thủ công | Hoạt động ngoài IT, thiếu connector | activityId, ngày, đầu ra/quantity/unit/evidence URL | sinh viên tự khai dưới account | version/CAS; ghi rõ SELF_DECLARED, không nâng trust | student confirm khác Mentor accept; không xác thực nội dung chỉ từ lời khai | Có | Có thể nhập qua CSV P0; form riêng +4–6 h P1 |

GitHub cách đi trang dựa Link header/per_page theo endpoint, hạn mức khác phương thức xác thực; không ấn định con số quota cho hệ thống chưa cấp quyền. [GitHub pagination](https://docs.github.com/en/rest/using-the-rest-api/using-pagination-in-the-rest-api), [GitHub limits](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api). Jira, Jenkins, Sonar và Sheets chỉ được mở tài liệu chính thức tương ứng EVD-222–225, chưa xác minh cấu hình instance.

## Non-IT Student Applicability

Mẫu CSV/Excel DESIGN_V1 dùng cho Logistics, Kinh tế, Quản trị, Kỹ thuật và ngành khác:

| Cột | Kiểu / yêu cầu | Ví dụ synthetic / validation |
|---|---|---|
| schemaVersion | string bắt buộc | df.activity.v1; version ngoài hỗ trợ bị reject |
| activityId | string stable trong source | ACT-0001, không dùng tên làm key |
| sourceAccountId | string bắt buộc | learner-demo-01, chờ mapping nếu chưa biết |
| occurredAt / timezone | ISO8601 có offset; timezone lưu riêng | 2026-12-21T09:00:00+07:00 / Asia/Ho_Chi_Minh |
| title | text bắt buộc | Đối chiếu vận đơn của lô mô phỏng |
| description / output | text tùy chọn | Bảng đối chiếu đã soạn, không ghi dữ liệu khách hàng thật |
| quantity / unit | decimal + unit tùy chọn | 12 / vận đơn; không suy thành số giờ |
| durationMinutes | integer không âm, self-declared tùy chọn | 90; không suy từ Git commit timestamps |
| evidenceRef | source object/URL có allowlist hoặc reference | demo-evidence-001; URL không tự fetch trong G0.3 |
| sourceStatus / sourceRevision | string | REVIEW_PENDING / 2; không map trực tiếp ACCEPT |
| caseRef / taskRef | reference do người có quyền đối chiếu | không tin payload để cấp quyền |

Cùng activity có nhiều evidence dùng bảng quan hệ, không nhân số hoạt động. Chỉ gộp chắc chắn nếu có shared stable reference và scope đúng; cùng title chỉ là candidate. Chỉ ingest nguồn được phép; source down phải báo coverage thiếu, không làm dashboard trông đủ. Giá trị với ngành ngoài IT là schema, đối soát và minh bạch nguồn, không là LLM hoặc phụ thuộc GitHub/Jira.

## Cần duyệt

DEC-004/005/014/020 chọn phạm vi ngành, nguồn P0/P1, identity và retention. Demo dùng dữ liệu synthetic có nhãn và offline fixtures; chưa có số đo tiết kiệm thời gian thực tế. Không mua tài khoản/dịch vụ hay xin API key trong khảo sát.

## G0.3.2 — Hai nguồn nghiệp vụ, không đếm định dạng thành nguồn

| Bộ fixture đề xuất | Nguồn nghiệp vụ 1 | Nguồn nghiệp vụ 2 độc lập | Shared ref / expected |
|---|---|---|---|
| CNTT synthetic |Nhật ký do SV tự khai, journal.csv, J-001/rev1, 60 phút |Repo activity system mô phỏng, repo-activity.json, commit-demo-001/SHA giả có nhãn |Cùng workRef W-001 nhưng khác sourceConnection/sourceActor/locator; 1 work, 2 evidence; không tự cộng duration 2 lần |
| Logistics synthetic |Nhật ký SV, journal.csv, J-L 01/rev1, 12 vận đơn |Hệ thống thực thi kho mô phỏng, warehouse-execution.json, dispatch-demo-01/rev2, 12 vận đơn |Cùng workRef W-L 01, scope/case được cấp; 1 work, 2 evidence, quantity chọn nguồn có căn cứ chứ không24 |

Mỗi file mang nhãn SYNTHETIC/FIXTURE, sourceSystem/sourceConnectionId đã provision, immutable external ID/revision, capturedAt, schemaVersion, sourceAccountId assigned và original locator. “Độc lập” là hai xuất xứ nghiệp vụ mô phỏng với người/hệ thống phát sinh khác nhau, **không phải tích hợp hệ thống thật hoặc bằng chứng nội dung được DN xác thực**. Tạo hai file khác định dạng nhưng copy cùng nhật ký không chứng minh đa nguồn. P0 demo có ít nhất bộ CNTT hoặc Logistics đủ hai xuất xứ; mẫu ngoài IT là acceptance, không bắt có GitHub/Jira/token.

Fixture file import không chạy HTTP. HTTP mock 2 trang/429 chỉ PIPE-002/TC-005 P1, không dependency nhập file P0. Nguồn dự kiến+coverageWindow được operator/SV khai báo theo grant, không coi file đến là cả nguồn complete. Hồ sơ input cần thêm sharedWorkRef (tùy chọn, scope-bound), sourceRevision bắt buộc ổn định, sourceSystem, collection mode=FIXTURE và expected Source Window; không cấp quyền từ cột caseRef. XLSX là format P1 sau spike, không “nguồn thứ ba”.

114 h v1.1 không bao gồm live source/SSO/Jira/UTB adapter, cũng không mua dịch vụ/API key. So chi phí thực còn UNKNOWN, không gọi API thật trong G0.3.2. Hai nguồn đáp ứng demo nghiên cứu, chưa có khảo sát chứng minh nhu cầu/ROI toàn trường.

Hai nguồn được tính **trong từng case/demo đang chạy**: journal và execution-system fixture. Hai bộ nội dung CNTT/Logistics tái dùng đúng hai schema/connection slots, chỉ đổi nhãn xuất xứ và record; không thu thập đồng thời nguồn thứ ba hoặc tạo connector mới. Source label repo/kho mô tả xuất xứ mô phỏng, không chứng minh kết nối hệ thống thật.
