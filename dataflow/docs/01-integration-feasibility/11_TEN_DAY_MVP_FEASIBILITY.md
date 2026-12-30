# G0.4A — Ten-day MVP feasibility

Ngày khảo sát 23/12/2026. Phiên bản 1.0. Thiết kế mới mang trạng thái PROPOSED / NEEDS_CONFIRMATION. RUNTIME_VERIFICATION = NOT_RUN. Bằng chứng nguồn tại [Source Audit](02_UTBRIDORA_SOURCE_INTEGRATION_AUDIT.md).

## Ước lượng mới từ đầu

Một developer, giờ/ngày thực tế UNKNOWN. Công việc G0.4A đã dùng bao nhiêu giờ UNKNOWN, không loại actual khỏi tổng dự án. Các số sau là forward estimate từ sau duyệt và runtime spike. Không lấy100/114/142 h cũ làm ngân sách mới. Codex hỗ trợ không triệt tiêu QA/setup/manual work.

| Package | Option 1 best | Option 1 expected | Option 1 worst | Option 2 expected | Option 3 expected |
|---|---:|---:|---:|---:|---:|
| Spike runtime/contract | 4 | 6 | 10 | 8 | 10 |
| Auth integration client + intent | 10 | 14 | 22 | 18 | 24 |
| UTB gateway + minimal context | 6 | 8 | 14 | 10 | 14 |
| DF model/atomic ingest | 8 | 12 | 20 | 14 | 18 |
| NiFi và file/source adapters | 6 | 10 | 18 | 18 | 32 |
| Quality/linking/snapshot | 6 | 8 | 14 | 10 | 14 |
| 3 khu vực UI tối thiểu | 6 | 8 | 14 | 12 | 18 |
| Report delivery/feedback | 8 | 12 | 20 | 16 | 22 |
| Replay reason audit | 3 | 4 | 8 | 6 | 8 |
| QA security/reliability | 12 | 12 | 22 | 16 | 22 |
| Docs/demo rehearsal | 6 | 6 | 10 | 8 | 10 |
| Contingency | 8 | 12 | 20 | 16 | 22 |
| TỔNG | 83 | 112 | 192 | 152 | 214 |

Option 1 expected112h gồm82h spike/setup/implementation, 12 h QA, 6 h docs/demo và 12 h contingency. Best83h giữ nguyên18h QA/docs với8h buffer. Worst192h phản ánh rework và rủi ro runtime/auth. Confidence thấp-trung bình, không phải xác suất đo được.

## Ba phương án sản phẩm

| Option | Feature list / nguồn / role / exclusions | Best / expected / worst | Dependency và cut line | Verdict |
|---|---|---|---|---|
|1 Minimum defensible |2nguồn nghiệp vụ synthetic qua CSV+JSON, NiFi thật, quality/manual links, snapshot, UTBdraft API+feedback loop, SV/Mentor, reasonedreplay; 3 UIbasic. Submit/revision thao tác trongUTB |83/112/192 h |Gateway/service grant/current actor adapter +UTB ownerreview+NiFi spike; cut UI phụ và source config nhưng không cắt2nguồn/APIfeedback/auth/QA |Expected không fit≤100 h, 100 h chỉ best-case có điều kiện |
|2 Recommended product sau minimum |Option 1+GitHub live, source package tăng8h, delegatedsubmit/revision, errorUX tốt hơn, UI12h; XLSX nếu thay scope được duyệt, không mặc định cùng GitHub |120/152/260 h |Repo read grant, identity mapping, structured setup; cut liveGitHub(-8 hsource increment), UIextra, delegatedsubmit để về Option 1 |Không khuyến nghị cam kết10ngày |
|3 Extended |Option 2+Jira live, XLSXnative, Word, webhooks hoặc OIDC theo tradeoff, advanceddashboard |164/214/360 h |External owner permissions, provider setup, newtests; defer Jira/Word/webhook/SSO trước |Vượt ngân sách10ngày |

Các best/worst Option 2/3 là khoảng ước lượng tổng, không có độ tin cậy thống kê. Không ép toàn bộ extras vào một release. SSO/Webhook/Jira đồng thời có thể vượt worst, phải estimate lại khi chọn. Option 1 đề xuất ưu tiên về business integrity và demo,**cần đổi deadline hoặc xác nhận capacity cao hơn** nếu giữ expected112h. Option 2 là hướng sản phẩm sau đó. Nếu hard limit80h, đề xuất technical spike+vertical slice draft roundtrip và feedback, đánh dấu thiếu completeMVP, không gọi đó Option 1 hoàn tất.

## Capacity và calendar

|10ngày × giờ/ngày|Capacity|Option1expected112h|Kết luận|
|---|---:|---:|---|
|4 h|40 h|Thiếu72h|Không khả thi scope đủ |
|6 h|60 h|Thiếu52h|Không khả thi scope đủ |
|8 h|80 h|Thiếu32h|Không khả thi expected, verticalslice phải giảm claim |
|10 h|100 h|Thiếu12h|Best83h có thể nhưng buffer ít và auth/runtimegate chưa đạt |

Không xác nhận người dùng có bất kỳ capacity nào.112 h cần14ngày ở 8 h hoặc11.2ngày ở 10 h, không tính actual discovery. External approvals/calendar có thể kéo dài thêm dù effort không đổi. TEN_DAY_FEASIBILITY = NOT_FEASIBLE cho expected scope trong bốn mức đã yêu cầu, không tuyên bố không thể làm ởmọi điều kiện.

## Critical path, gates và cut line thực

Gate đầu spike6h kiểm NiFi/JVM/resources + contract/current actor integration. Sau đó auth/client/intent14h→gateway8h+DF model12h→NiFi10h→quality8h→deliveryfeedback12h→UI8h→replay4h. Tổng82h trước QA/docs/buffer. Single developer chỉ xen kẽ UI bằng fixture, không thêm nguồn lực song song. Functionalcomplete trước18hQA/docs, chỉ sửa defect sau đó. Scopefreeze sau spike/capacity review, chưa đóng băng hiện tại.

Manualsetup gồm grant repo/Jira, operator mapping và demo accounts từ UTB, không được tính0h bằng giả định có sẵn. External credential không nằm criticalpathOption1. Runtime verification phải ghi flag report, wiring, migration, file scanner thực/mock, separateDB, ports, memory. CutOption1 thật có thể fixed2templates, bỏ secondary filters/historydiff/PDFextras, giao diện2tabs thay3areas tiết kiệm ước6–10 h sau thiết kế,**vẫn không đủ kéo112→80 h**. Không lấy việc bỏ fuzzy/SSO/liveJira vốn ngoài scope để tuyên bố savings.

