# G0.4A — Demo và defense strategy

Ngày khảo sát 23/12/2026. Phiên bản 1.0. Thiết kế mới mang trạng thái PROPOSED / NEEDS_CONFIRMATION. RUNTIME_VERIFICATION = NOT_RUN. Bằng chứng nguồn tại [Source Audit](02_UTBRIDORA_SOURCE_INTEGRATION_AUDIT.md).

## Demo10phút đề xuất, chưa thực hiện

3UTB accounts synthetic gồm SV An, Mentor Bình, operator. HR/staff là hai accounts tùy chọn ngoài minimal live demo. Một SV, một activecase, một tuần, 6work, 12validsourceversions, 4duplicate occurrences, 4invalid occurrences như groundtruth filequality.5commit metadata synthetic nếu cần profileCNTT, 0Jiraissue live mặc định. Tất cả mang nhãn SYNTHETIC_DATA. Không giả triển khai UTH.

| Phút | Hành động | Mode / expected |
|---|---|---|
|0–1 |Nêu fragmented evidence và case của An |PLANNED_ONLY hiện tại, sau triển khai LIVE_DEMO với SYNTHETIC_DATA |
|1–2 |LoginUTB, mở DF qua gateway, context đúng |1login, không truyền token URL |
|2–3 |Đổi journalCSV và task-systemJSON fixture |Hai xuất xứ nghiệp vụ, không coi2format là 2nguồn |
|3–4.5 |Mở NiFi thật, flow/queue/errorbranch |LIVE_DEMO sau runtimegate, không screenshot thay flow |
|4.5–6 |DFquality, 1work nhiều evidence, manualresolve |Showrawlocator/invalid/excludereason |
|6–7.5 |SVconfirm snapshot và send DRAFT |ServiceHTTPdelivery, UTB reportId/version/receipt phải khớp |
|7.5–8.5 |SVsubmit trên UTB, Mentorcomment |Lifecycle DRAFT→SUBMITTED→REVIEWED |
|8.5–9.5 |DFpoll feedback |Comment/revision/version xuất hiện đúng scope |
|9.5–10.5 |Retry cùng payload, replayreason audit |0duplicateeffect, currentauthorization trước receipt lookup |

Giới hạn8–12phút, preseedsource grants/caseaccounts thay vì setup ngay. GitHublive Option2cần Internet, Option1filefixture và services local không cần Internet sau dependencies được chuẩn bị. BrowserUTB/NiFi/DF các tab riêng, SV không vận hành NiFi.

Fallback giữ raw fixtures và record ed evidence từ lần run đúng phiên bản, nêu RECORDED_EVIDENCE. HTTPmock phải ghi MOCK. Nếu thực tế chỉ file export hoặc mock delivery thìR16 chưa đạt, chưa được gọi integratedMVP. Không yêu cầu tạo recording hiện tại.

## Bộ đo sau triển khai

Recordhardware/version/config, data checksum, expectedcounts, inputvsworkcounts, queuecount/bytes/pause/drain, receiptids/reportversions, errorcodes, replaydelta và revoke denials. Userstudy hiệnn=0. Pilot3người tối đa nếu được đồng ý, chạy cùng task/data trước-sau, ghi từng thời gian và lỗi, báo small-n/orderbias, không ngoại suy ROI UTH. Không dùng số commit làm năng suất.

## Phản biện và hướng trả lời

| Câu hỏi | Trả lời có cơ sở / giới hạn |
|---|---|
| Vì sao có DataFlow khi đã UTB? | UTB giữ nghiệp vụ chính thức, DataFlow bổ sung external quality và lineage, gate đo roundtrip thay vì lặp reportCRUD. |
| Vì sao không module trong UTB? | ARCH-C giảm authwork nhưng coupling/mergecao; weightedcomparison choARCH-B tốt hơn trong giả định đã ghi. |
| Vì sao chọn NiFi? | Visualrouting, queues, provenance, recovery cần trình diễn thực; chưa runtime thì chỉ design feasible. |
| Vì sao không Spring Scheduler? | Scheduler làm polling được; NiFi chỉ có giá trị khiqueue/backpressure/replay/flowinspection được chứng minh. |
| NiFi thêm gì so backend? | Orchestration/flowcontrol; backend giữ authority/atomicreceipt/domainrules. |
| NiFi có thật cần? | Nếu demo chỉ upload-insert thì cần REDEFINE; Option1bảo toàn queue/error/replay. |
| Vì sao không AI tổng hợp hết? | Identity/permission/dedupe/CAS cần deterministic contracts, LLM không cấp quyền hoặc xác nhận truth. |
| Khác AI weekly report? | AI working Java timeline từ events nội bộ, DF chuẩn hóa external source và mapping source→work. |
| Dữ liệu đúng SV? | CanonicalUTB user/case/term+immutable source mapping+currentgrants, không email/tên. |
| Tránh report trùng? | UTBunique case/week, commandkey+requesthash, CAS, receipt, không create blind sau timeout. |
| Mất mạng? | Localfilefixture vẫn demo nguồn, livecoveragepartial, không tuyên bố complete. |
| NiFi dừng? | UTB vẫn reportnative, DFsyncpending; đã ingest data không tự mất. |
| API UTB lỗi? | Persistreport_sync, retrybounded/lookupreceipt, không nhân report. |
| DN không cấp Jira? | CSV synthetic/sandbox được cấp nhãn rõ, không giả API live. |
| Bảo vệ dữ liệu DN? | Metadata-minimal, grantcase-scoped, raw ACL, retention, provenance không body/token. |
| Dữ liệu giả chứng minh gì? | Correctness/flow/designdemo, không adoption/ROI thực tế. |
| Laptop có chạy? | RAM chưa đo, spike riêng, 8GiBriskcao, 16/24/32vẫn cần RSS/diskmeasure. |
| Điểm mới đề tài? | Cross-source work/evidence reconciliation + recordtrace + reliable API feedback loop. |
| Ngoài ngành CNTT? | Journal và task-system schema activity/output/unit, time, evidence, không bắt GitHub. |
| Đo tiết kiệm thời gian? | Fixedgroundtruth, before/aftertask với order counterbalanced, ghin người/lượt và manual handoff cost. |
| REVIEWED có nghĩa approve? | Chỉ đã có Mentor comment, theoenum hiện hữu; không đặt approvalstatus giả. |
| Ai xác nhận replay? | Authenticatedoperatorrequest có reason, NiFi UUID chỉ correlation kỹ thuật. |
| Logout trong lúc backgroundwrite? | Boundintent/sessionref/expiry, currentaccountguards; runtimeTC phải chứng minh deny, không hứa hookđãcó. |
| 100giờ đủ không? | ExpectedOption1112h, best83h có điều kiện, không cam kết10ngày từ kịch bản tốt nhất. |

