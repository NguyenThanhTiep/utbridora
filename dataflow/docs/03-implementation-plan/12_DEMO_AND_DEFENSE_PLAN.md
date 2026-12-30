# Demo and defense plan

| Thuộc tính | Giá trị |
|---|---|
| Document ID | C-DOC-13 |
| Version / date | G0.4C v1.0 / 23/12/2026 |
| Status | PLANNING_BASELINE; application implementation NOT_STARTED; runtime NOT_RUN |
| Baseline | G0.4B-R2 v1.2, 19 nguồn đã đối chiếu SHA-256; branch feature/utb-dataflow, HEAD e5b2cc25ab62a050882fee15291412c9a5ab6f0f |
| Related | [Điều hướng ](README.md), [Backlog chuẩn ](09_IMPLEMENTATION_BACKLOG_AND_DEPENDENCIES.md), [Audit](13_G04C_PLANNING_AUDIT_RESULT.md) |

## Nguyên tắc

Đây là kế hoạch, chưa có demo/runtime evidence của DataFlow. Chỉ trình diễn chức năng đã triểnkhai và có bằng chứng; phần còn lại ghi PLANNED/NOT_RUN. Operator dùng NiFi UI;sinh viên và Mentor dùng UTB desktop. Chỉ dữ liệu synthetic, tài nguyên cách ly, không lỗi chủ động vào AI/production.

## Bốn kịch bản

| Demo | Preconditions / actors | Main steps | Expected counts/result | Exceptions/recovery/evidence |
|---|---|---|---|---|
| 1 — Core success | SV/Mentor synthetic currentassignment;realNiFi/DF/UTB; emptyownedweek | UTBlogin→DFinitialstate→publishjournalCSV+tasksJSONready→NiFi→quality→confirm→DRAFT→nativeSVsubmit→Mentorreview→DFrefresh | Golden20 records=12valid+4dup+4invalid;6works/12links→selected5works/10evidence;0fakeattachments | Missing source blocksconfirm; manualedit409preservesinput;saveHTTP/receipt/snapshot/nativeversion/reviewproof |
| 2 — Data quality | Goldenfixture+unknownidentity/statusconflict; currentSV | Inspectduplicates/baddate/wrongidentity→openlocator→resolveconflict→manuallinkifauthorized→exclude→preview | Distin ctworkcount không sumsourceevents; selected-onlyprojection; excludedUTH47 không lọt | Unresolvedblockingconflict không confirm;captureerror/decisionversion/previews/DBdiff |
| 3 — NiFi reliability | Realowned18instances/2PG; syntheticDFfaultcontrol; safeisolatedDB | Showprocessors/queues→temporaryownedbackendunavailable→boundedretry→restoreownedservice→lostACK→reconcile→slowownedsink/backpressure→resume | Attempts≤3/unit;21recordslastchunkreplay=2CHUNKreceipts/21terminal;5×200load=55durablereceipts/60initialHTTP | Errorqueue giữ original;notretry409/429; backendCOMPLETE cùng transporterror hợp lệ;saveflow/provenance/DB/auditdiff/resource |
| 4 — Expansion B | ChỉfeaturequaGate D; liveGitHub có ngrantrepo được phép;JiraCSV/XLSXsynthetic | Collect8commits+2PR, import5Jiratasks+6Excelrows→normalize/reconcile→SVconfirm→DRAFT→feedback→DOCX | 21source,20valid,1invalid,1unmatched,19linkedevidence,5works→4selected/17evidence,3DONE+1IN_PROGRESS | LabelsourceLIVEvsSYNTHETIC; missinggrantusefixtureclearlylabelled; DOCXonlyifimplemented, neverfakefile |

## Timelines

| Duration | Sequence | Nếu feature chưa sẵn sàng |
|---|---|---|
| 5 phút | 0:00scope/source;0:30readyfile/NiFi;1:30quality;2:30confirm/DRAFT;3:30review/feedback;4:30value/limits | Dùngpreparedsyntheticbusinessstate nhưng ghi đúng điểm seed; không claimliveAPI |
| 10 phút | 0–2coreingest;2–4quality;4–6handoff/nativeworkflow;6–8retry/provenance;8–9P1implemented;9–10limits | Ưu tiêncore/NiFi/recovery, không demoP1 chưa quaGate D |
| 15 phút | 0–3core;3–6quality/confirmation;6–9nativefeedback;9–12lostACK/backpressure;12–14ExpansionB/DOCX;14–15architecture/limits | Stopfaulttimebox, read-onlyreconcile; presentremainingbacklogtrungh thực |

## Offline fallback, backup và reset

Chu ẩn bị dependency/images trước buổi bảo vệ theo quyền được cấp; sau đó core CSV/JSON/NiFi/API/DB vẫn thật khi mất Internet. GitHubfallback là capturedsyntheticfixture có nhãn, không liveclaim. Jiraexportfile do người dùng cung cấp hợp lệ; XLSXnative phải là filebinary thật; DOCX phải mở được, không đổi extensiontừtext.

Backup trước rehearsal:ownedDFDB/nativeUTBdemoDB/raw/fixtures/flowexport và manifestversions theo runbook được duyệt. Reset bằng disposableprojectnamespace hoặc syntheticcase/weekmới; khôngsharedDB/AIvolumes, khôngsystemprune/broadcomposedown. Không tạo backup/dump/flow ởG0.4C. Khi demo lỗi: giữ logs/state, showdurableproof, khôngresetcounter/key để giả success; khôi phục chỉ ownedservice theo authorization; không autodeploy.

## Dataset/evidence checklist

- Golden20 CSV11+JSON9;transport21records/20+1;boundary0/1/20/21/200/201; load5×200.
- Expansionfixture21 sources (8commit,2PR,5Jira,6Excel), UTH45conflict, unmatchedGH-C08, baddateExcelX06; excludeUTH46→selected4/17.
- Wrongstudent/Mentor/case, revokedgrants, manualedit,submitted/reviewed/native revision,receiptTTL/lostACK fixtures.
- Screenshots:3areas/empty/loading/partial/error/stale; drawerlocator; selectedpreview;nativeDRAFT/SUBMITTED/REVIEWED/revision;NiFipipeline/queue/provenance/retry; DOCXrenderifimplemented.
- Evidence:exactsource/version/flowexport, ownedresourceIDs,HTTPrequests/receipts/counters/auditdiff,rawlocator/hash,resource/latencymeasurements, testreports, demotimestamps.
- Không chụp credential/cookie/token/rawproductionPII; ảnhsynthetic/mockphảighi rõ.

## Câu hỏi bảo vệ và ý trả lời

| Câu hỏi | Ý trả lời có thể kiểm chứng |
|---|---|
| 1. Tại sao Apache NiFi? | Visual flow, recordprocessing,queue/backpressure/provenance/retry;showactualflow/evidence, không chỉ wrapperHTTP. |
| 2. Vì sao không dùng Spring Scheduler toàn bộ? | Có thể tự codepolling; NiFi cung cấpoperatorflow/queues/provenance và resourcecontrol; Spring giữ businessTX. |
| 3. NiFi khác backend ở đâu? | NiFi vận chuyển/recordflow;DFbusinessvalidation/identity/reconciliation/snapshot; SQLintegrity. |
| 4. Tự động đến mức nào? | Saufile.ready hoặc grantedGitHubschedule;JiraCSVexport/SVconfirmation/native submit/review là humansteps. |
| 5. Vì sao cần DF khi đã có UTB? | DF xửlýmultisourceevidence/quality/traceability; UTB giữ officialreport và roles. |
| 6. Chống trùng thế nào? | Stablegeneration/sourceversion/occurrencekeys và receiptuq/hash/currentauth; không claimexactly-oncetransport. |
| 7. Dữ liệu nào đángtin? | Preserveraw/locator/currentidentity,showconflicts/coverage; SV quyết định, không suycommitcount là năng suất. |
| 8. API lỗi thì sao? | Boundedretry thích hợp; timeoutUNKNOWN; read-onlyreconcile;no409/429autoretry. |
| 9. Mất mạng thì sao? | Corelocal vẫn hoạt động với dependencies chuẩn bị; GitHubnguồnSTALE/fixturelabelled. |
| 10. Restart khôi phục thế nào? | Persistqueues/state/immutablegeneration/key/counter; verifiedreceiptreplay; showrestarttestevidence. |
| 11. Back pressure là gì? | Queue ngưỡng chặn producerupstream khi downstream chậm; demo pause/drain trênownedsink. |
| 12. Provenance là gì? | FlowFile events; recordbusinesslineage cầnDFsource/occurrence/work/snapshotlinks, không đồng nhất. |
| 13. Vì sao NiFi không ghi thẳng UTB DB? | Giữcurrentauthorization/nativeworkflow/transactionboundary, giả mcoupling và bypass. |
| 14. Bảo vệsinh viên thế nào? | Case/term/orgscope, currentauthority, private services/no cookieforward,redactedlogs/downloadguards. |
| 15. GitHub commit chứng minh năng suất không? | Không;commits/PR là minh chứng có context,merge/squash/bot/author phải đối chiếu. |
| 16. Vì sao không auto-submit? | Sinh viên chịu trách nhiệm nội dung và nativeworkflow; DF chỉ tạo/updateDRAFT đúng guard. |
| 17. Mentor feedback sync thế nào? | Scopednativecurrentreport/reviewreads, observationmirror đúng revision; không newreviewworkflow. |
| 18. Giao dịch hai hệ thống thế nào? | LocalTX/ledger/command+idempotentrecovery; HTTP ngoài TX; không XA. |
| 19. Hạn chế hiện tại? | TạiG0.4C chỉ planning; runtimeNOT_RUN;100htargetthiếu 64hpointbacklog; P1technicalgatespending. |
| 20. Mở rộng tương lai? | ApprovedfourP1theogates;JiraREST/AI/VPS/multirepo/businessreplaycầnthiết kế /grants riêng. |
| 21. ACK4097 có gì nguy hiểm? | 4096prefix có thể validJSON; captureoversize+encoding/ASCIIbyteproof, khôngtin Content-Length; runtimeGateA. |
| 22. COMPLETE rồi mất ACK? | Currentauth→binding/hash→receipt-first200;noeffect/counter/auditlầnhai, không chỉ PREPAREDguard. |

DF-G10-T001–003 chuẩn bị và diễn tập demo ngày 10. DF-G10-T004 chốt Gate E ở backlog sau khi có đủ bằng chứng bắt buộc. Trình bày phần đã chạy và ghi rõ ca còn NOT_RUN.
