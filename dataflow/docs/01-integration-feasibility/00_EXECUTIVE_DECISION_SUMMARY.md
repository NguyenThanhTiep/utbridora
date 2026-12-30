# G0.4A — Executive decision summary

Ngày khảo sát 23/12/2026. Phiên bản 1.0. Thiết kế mới mang trạng thái PROPOSED / NEEDS_CONFIRMATION. RUNTIME_VERIFICATION = NOT_RUN. Bằng chứng nguồn tại [Source Audit](02_UTBRIDORA_SOURCE_INTEGRATION_AUDIT.md).

**Khuyến nghị nghiên cứu ARCH-B, UTBridora gateway với session hiện hữu và DataFlow backend/database riêng. API_FEASIBILITY=CONDITIONAL.** Domain report đã có create/update/submit/review/revision/history, nhưng service authentication, scoped delivery/feedback và lineage contract chưa có sẵn. Đề xuất cần7API families mới, DF12logicaltables+UTB2integrationtables và owner review trước triển khai.

Người dùng định hướng API hai chiều và automation. Gateway có thể giữ 1login choSV, Mentor/HR/staff dùng UTB như hiện có. Currentownership/permission vẫn kiểm UTB, DF không copy mật khẩu/sessiondb. NiFi chỉ điều phối source/normalize/queue/recovery, DF giữ quality/snapshot, UTB giữ official report. AI không là dependency P0. Đây là PROPOSED, chưa userapproval.

| Kết luận | Căn cứ / ảnh hưởng |
|---|---|
|24existingoperations |4browserauthREUSE_AS_IS, 19REUSE_WITH_ADAPTER, 1AIweeklyUNSUITABLE làm externalingest.7newfamilies, không gọi31 là 31existingAPI. |
|Không đủ chỉ gọi API frontend |Session/CSRF/current context không tự thành service grant. Cần gateway+clientgrants+userintent/canonical writerfacade. |
|Report3states |DRAFT/SUBMITTED/REVIEWED. Không enum approve/reject/requestchanges. Mentorcomment và SV new revision là workflow thật. |
|R13 lỗi đã xác nhận |DiscoveryauditSHA40tách trắng, USER_CON TEXT/G4 C.1/exact ly-once, cóerrata mới, không sửa22file cũ. |
|R14 auditreplay |Operator nhập reason quaauthenticatedgatewayrequest/API-030 trước dispatch, NiFi provenance không thay business audit. |
|R15 storage |UTB account/sessionexisting, UTBclient/intents2newtables, DFsubject_context_ref/report_sync thêm thành12tables. |
|R16 integrationgate |Scopedcontext→SVconfirm→actualHTTPdraftdelivery→MentorreviewUTB→feedbackDF, versions/receipts và negative authorization. ExportWord/PDF là optional. |
|AI delta |ProgressG5 và Freelance AI code đã có working, Discovery planned đã lỗi thời. Reportcontroller/service working khớp baseline, noAI mergeP0. |
|10ngày |Option1best83/expected112/worst192h.40/60/80/100 h capacity đều dưới expected112h. Chưa cam kết ngày/giờ thực. |

Option 1 Minimum defensible giữ 2nguồn nghiệp vụ fixture CSV+JSON, NiFi thật, quality/manualreconcile, reportDRAFTAPI+feedback, SV/Mentor, receipt/replay và 3 UIbasic. SVsubmit/revision trên UTB native. Option2expected152h thêm GitHub live/delegatedsubmit/UX; Option3expected214h mở Jira/XLSX/Word/webhook/SSO bằng tra de off. Khuyến nghị chọn Option1và điều chỉnh lịch hoặc ngân sách, cần112h công việc dự kiến phía trước. Nếu hard limit80h thì technical vertical slice có giới hạn, chưa được nghiệm thu MVP đầy đủ.

Rủi ro chính gồm current actor adapter, NiFi resources, service grant/CAS/intentatomicity, merge vùng security/frontend, bằng chứng runtime chưa có. RAM bị CIM chặn, không nâng quyền. Không cài/chạy ứng dụng/DB/NiFi/provider trongaudit. Conditionalre-review do user thông báo, không coi tài liệu này là approval kiến trúc.

Đọc[API](03_BIDIRECTIONAL_API_MATRIX.md)→[Auth](04_AUTH_IDENTITY_AND_PERMISSION_OPTIONS.md)→[Architecture](08_ARCHITECTURE_AND_DATA_OWNERSHIP.md)→[MVP](11_TEN_DAY_MVP_FEASIBILITY.md)→[Decisions](13_DECISION_AND_RISK_REGISTER.md).8nhóm quyết định cần chốt, G0.4B/G0.4C và application implementation NOT_STARTED.

