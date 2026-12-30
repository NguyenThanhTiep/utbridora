# G0.4A — Role workflows và end-to-end

Ngày khảo sát 23/12/2026. Phiên bản 1.0. Thiết kế mới mang trạng thái PROPOSED / NEEDS_CONFIRMATION. RUNTIME_VERIFICATION = NOT_RUN. Bằng chứng nguồn tại [Source Audit](02_UTBRIDORA_SOURCE_INTEGRATION_AUDIT.md).

## Role matrix và desktop screens

| Role | Login/platform | Read / giới hạn | Edit / confirm | Notification / API / trạng thái |
|---|---|---|---|---|
| STUDENT |1UTB login, gateway sangDF |Selfcase/term/source, không case SV khác |Source mapping candidate, manual links, confirm/send intent |UTBnotifications+DFsyncstatus,G4A-API-025/026 mới |
| MENTOR |UTB, không DF account |Currentassignedreports/files, không grant all enterprise |Reviewcomment UTB, không confirm thay SV |G4A-API-008/012existing, gatewayfeedback mới |
| HR |UTB, không DF account P0 |Scopedmanagement/progress, không mọi raw/companysource |Assignment theo quyền cũ, không report writer |G4A-API-018/021adapter, không dashboard DF riêng |
| SCHOOL_STAFF |UTB, không DF account P0 |Delegatedschool/termaggregates, giữ private enterprise evidence |Quyền trường hiện hữu, không SV confirm |G4A-API-020, notificationexisting |
| UTB ADMIN |UTB |Provisionintegrationclient/grants, không mặc định đọc mọi evidence |Revokeclient/intents, hạn chế permission |Newintegrationadminrunbook, không shared admin student |
| DF OPERATOR |UTBgateway+assignedoperatorcapability mới |Runs/error metadata đúng scope; raw access riêng |Replayreason request, không confirm/nộp thaySV |G4A-API-030 mới, NiFi UI riêng |

9screens mong muốn gộp thành3khu vực desktop mới. Tab1 tuần/context/sourceconnections. Tab2 sync/history/quality/lineagedrawer. Tab3 reconcile/preview/confirm/send/feedback. Template/setupconnection UI phức tạp hoãn Option 1, operatorprovision fixed sources. UTB login/report/Mentorreview tái dùng. Không mobile/mockupcode. Loading/empty/error/stale/inputpreservation cần test. Không dashboard trang trí, không NiFi UI cho SV.

## Sáu kịch bản — tất cả PLANNED_ONLY, dữ liệu synthetic

| Scenario ID | Actor / preconditions | Main và automated flow | APIs / owner / dữ liệu ghi | Expected / exception / acceptance |
|---|---|---|---|---|
| G4A-SC-001 |SVAn, caseactive, Mentor Bình, 2 source grant |Journalupdate+repometadatafixture hoặc GitHub live Option 2→NiFi→quality→SVdashboard |G4A-API-027ingest, 028context, 026portal; DF source/results/receipts, UTBreadcontext |1work2evidence; wrongauthorunmatched; missingpagecoveragepartial, không auto confirm |
| G4A-SC-002 |SV, weekvalid, sourcebatches terminal |Summaryrule-based từ selected work→SVedit/confirm→explicitCREATE/UPDATEintent→DFdelivery |G4A-API-025/031, canonical005/006; DFsnapshot/report_sync, UTBDRAFT+ledger |Report xuất hiện UTB qua API và đúng case/week/version; 409giữ input, không overwrite |
| G4A-SC-003 |SVsubmitted, currentMentor |Mentor review comment bổ sung UTH-42→feedbackpoll→SVnewrevision+evidence→explicitresubmit |G4A-API-008/012/029/009/007/031; UTBhistory, DFfeedback mirror |REVIEWEDcomment hiển thị DF đúng revision; không gọi đó structured REQUEST_CHANGES; revokedMentordeny |
| G4A-SC-004 |HRchainvalid |XemprogressUTB, đối chiếu case aggregate |G4A-API-021/018; không DF business write |Onlyscopedrows, không private evidence link mặc định |
| G4A-SC-005 |Staffdelegatedschool/term |Xemschoolprogress, không raw lộ DN |G4A-API-020, UTBreadguard, không new DF UI |Wrongschool/termdenied, aggregate không suy toàn UTH |
| G4A-SC-006 |Operator được cấp, sources/versionsretained |Errorquarantine→reasonedrequest→approvedreplay→3retry/reprocessv2 |G4A-API-030/027; DFaudit+parent+receipt, NiFi provenance |No duplicate effect; MISSING_CONTENT không replay giả; UTB report version không tăng do3replay |

Commonpreconditions gồm service grants hợp lệ, currentaccount/case/context đúng và runtime được giao sau. NiFi chỉ thu thập/chuẩn hóa/routing/queue, DF sở hữu quality/snapshot/retry, UTB sở hữu official writer/permission. Không AI DataFlow P0. Mỗi exception phải hiển thị lỗi có action và correlation Id, không mất manual edits.

## API sequence đề xuất và gate R16

```mermaid
sequenceDiagram
 participant S as Student
 participant U as UTB Gateway
 participant D as DataFlow
 participant M as Mentor
 D->>U: Scoped context API + service grant
 U-->>D: Current minimal case context
 S->>U: Confirm snapshot and explicit send action
 U->>U: Validate user and persist one-use intent
 U->>D: Start delivery with intent reference
 D->>U: Delivery API with frozen payload + intent
 U->>U: Current guards + canonical writer + ledger
 U-->>D: reportId revision version receipt
 M->>U: Review current report
 D->>U: Feedback API scoped report/revision
 U-->>D: REVIEWED + comment + version
 D-->>S: Show feedback through gateway
```

R16 chỉ đạt khi runtime chứng minh2chiều bằng HTTP thật giữa services, SV/Mentorcurrentguard, reportId/revision/version/correlation receipts khớp, feedback đúng revision, 3retry không duplicate, revoked actor bị deny. Save DRAFT gate đủ Option 1, submit/revision trong UTB native manual cũng phải là đúng lifecycle. Option 2 mới delegatedsubmit/resubmit. FilePDF/Word hoặc mock HTTP không đủ gate. Không có kết quả runtime G0.4A.

## Report lifecycle hiện hữu

```mermaid
stateDiagram-v2
 [*] --> DRAFT: create
 DRAFT --> DRAFT: update CAS
 DRAFT --> SUBMITTED: submit
 SUBMITTED --> REVIEWED: Mentor comment
 SUBMITTED --> DRAFT: new revision
 REVIEWED --> DRAFT: new revision
```

Option1 Mentor đọc danh sách minh chứng ngắn ngay trong completedWork qua UI report UTB hiện hữu. Full raw không chia sẻ mặc định. API delivery kiểm giới hạn text trước gửi,giữ manifest và frozen snapshot phía DF. Detailed lineage pane trong UTB là mở rộng ngoài Option1,không làm dependency của gate roundtrip.

