# G0.4A — External connectors assessment

Ngày khảo sát 23/12/2026. Phiên bản 1.0. Thiết kế mới mang trạng thái PROPOSED / NEEDS_CONFIRMATION. RUNTIME_VERIFICATION = NOT_RUN. Bằng chứng nguồn tại [Source Audit](02_UTBRIDORA_SOURCE_INTEGRATION_AUDIT.md).

## Automation matrix

Mức dưới đây là thiết kế. Cấu hình và grant thực chưa có. Không gọi GitHub/Jira API người dùng.

| Nguồn | Setup / người cấp quyền | Hằng ngày | NiFi | Backend | Mức / rủi ro |
|---|---|---|---|---|---|
| UTBridora |Admin cấp integration client, owner scope/case grants |SV refresh khi cần, operator xử lý revoke |Không cookie SV |Poll context và feedback qua scoped service API |SCHEDULED_AUTOMATIC có expiry/grant, cache stale |
| GitHub |Repo owner cấp metadata read, SV xác nhận immutable account mapping |Không upload khi live collector hoạt động |Poll15phút, Link pagination, overlap watermark |Mapping/ownership/receipt/coverage |SCHEDULED_AUTOMATIC P1, private/rate/revoke |
| Jira |Org/project owner cấp grant, không mặc định doanh nghiệp đồng ý |Không thao tác nếu live; CSV fallback phải export/upload lại |Poll JQL/page token nếu live |Project/account mapping+quality |P2 live, SEMI_AUTOMATIC CSV, worklog quyền riêng |
| Excel |SV upload hoặc operator cấu hình thư mục chia sẻ đúng scope |Cập nhật file, upload lại nếu máy cá nhân không shared |ListFile/FetchFile+reader, route |Raw/lexical/error store |SEMI_AUTOMATIC upload, SCHEDULED_AUTOMATIC chỉ thư mục server đã mount |
| Word |Owner template/schema được duyệt |SV chọn export nếu mở scope |Không cần pipeline tài liệu riêng |POI XWPF template rendering |MANUAL export P2, không phải integration gate |
| Weekly report |Admin grants, SV chọn tuần/case |SV sửa/confirm và send rõ action |Chuẩn bị data trước confirm |Draft delivery, receipt, CAS |USER_CONFIRMED, không auto-submit theo lịch |
| Mentor feedback |Mentor dùng UTB hiện hữu |Mentor review một nơi |Không NiFi cookie |Poll scoped revision30/60s đề xuất |SCHEDULED_AUTOMATIC, stale/revoke cần notice |

Mọi nguồn có disconnect thì coverage PARTIAL/FAILED, giữ lastSuccessfulSync và timestamp. Kết nối lại overlap window + stable object/revision+payload hash và durable receipts, không nhân work count. Revoke dừng thu thập và chặn truy cập theo current grant, không xóa lịch sử xác nhận âm thầm.

## Excel và Word

Upload .xlsx qua DF backend có size/ZIP bomb/sheet/row bounds rồi chuyển reader envelope hoặc ExcelReader sau spike. Server NiFi không tự nhìn thấy file laptop SV. HTTP ingress có thể qua backend thay vì mở NiFi management publicly. Multi-sheet cần explicit sheet allowlist+sheet/row locator. Header/schema mapping cố định P0, Unicode, date1900/1904/timezone, blank và formula cần policy. P1 XLSX chỉ nhận cached scalar values, không chạy macro/external links, formula stale phải WARNING hoặc reject theo field. File corrupt/unsupported schema quarantine. Duplicate rows không làm hai work. Cập nhật workbook cần source business ID/revision, raw file hash không thay record identity. Tài liệu ExcelReader và POI spreadsheet trong register là căn cứ công nghệ, behavior exact cần spike.

Word input không có activity schema tự nhiên, table/narrative ambiguities nên DEFER. Word output .docx fixed template hợp lý cho Spring+Apache POI XWPF, điền student refs, tables, evidence, progress/comment theo quyền và đúng revision. Unicode/font/page breaks cần kiểm, PDF conversion cần renderer/dependency khác và licensing review nếu chọn. Không giao NiFi toàn bộ rendering. DOCX export không chứng minh bidirectional API.

## GitHub

REST commits metadata gồm repository ID, SHA, message, author identity nếu có, timestamps, url, branch. Không tải code/diff doanh nghiệp mặc định. Commit author git email không là proof account ownership. Pagination Link, rate headers/Retry-After, overlap time+SHA stable tie-break. Merge commit không cộng lại mirrored work, bot lọc/flag, force push giữ availability/branch membership riêng thay vì xóa source cũ. Commit thiếu issue key UNMATCHED cho SV resolve. Changed files filenames có thể nhạy cảm nên ngoài minimum. PR/Issues P2 với endpoint/schema riêng. Webhook EVENT_DRIVEN cần signature verification bằng thư viện chuẩn, delivery ID dedupe và replay protection, không có trong Option 1. Căn cứ[GitHub REST best practices](https://docs.github.com/en/rest/using-the-rest-api/best-practices-for-using-the-rest-api).

## Jira

Cloud v3 project/issue ID và issue key tách biệt, accountId mapping, summary/status/priority/created/updated/dueDate, worklogs chỉ khi được cấp. Enhanced search endpoint/version/page token phải kiểm theo tài liệu hiện hành, không hardcode search API cũ. Bounded JQL project+time window, updated watermark overlap, id tie-break. Assignee mới không sửa ownership lịch sử, ticket deleted/denied cần availability notice. Status history/worklogs là permissions/pagination riêng. Một project nhiều SV không cho lấy toàn bộ nội dung ngoài grant. CSV synthetic hoặc sandbox project được cấp là fallback có nhãn. [Jira issue search](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issue-search/) và[rate limiting](https://developer.atlassian.com/cloud/jira/platform/rate-limiting/) đã mở, quota tenant thực UNKNOWN.

## External synchronization đề xuất

```mermaid
flowchart LR
 O[Source owner grant] --> C[Connection + identity mapping]
 C --> P{Source mode}
 P --> F[Upload CSV hoặc XLSX có điều kiện]
 P --> G[GitHub scheduled read]
 P --> J[Jira scheduled read P2]
 F --> V[Versioned envelopes]
 G --> V
 J --> V
 V --> R[Atomic receipt]
 R --> W[Advance cursor sau đủ pages]
 W --> Q[Coverage và source availability]
```

