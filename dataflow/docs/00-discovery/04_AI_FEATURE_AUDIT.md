# G0.3 — AI Feature Audit

Ngày khảo sát: 22/12/2026. Hiện trạng và giới hạn dựa trên [Evidence Register](01_SOURCE_AND_EVIDENCE_REGISTER.md); mọi đề xuất là **DESIGN_V1 / NEEDS_CONFIRMATION**, chưa là SRS, code hoặc phạm vi được duyệt. Trạng thái runtime không được suy từ sự tồn tại source.

## Phạm vi roadmap và phiên bản

V1: EVD-097 nghiên cứu 7 tính năng, là checkpoint lịch sử (các lỗi F01/F02 ở đó không được coi vẫn còn sau G4C). V2: **UNKNOWN**, chưa tìm được bản gốc có thể đọc ở vị trí tài liệu đã xác định; không suy nội dung. V3: Markdown kế hoạch EVD-100 và tiến độ EVD-096. Trạng thái AI thực tế gồm AI_COMMITTED A và AI_WORKING_TREE; không dùng diff branch thay thế source local. EVD-052 phân biệt phần chưa có tại A và nội dung khác A.

| AI ID / tên | Actor / mục đích | Input / output | Trigger / API sau /api/v1 | Service / provider / LLM / fallback | Business write | Permission / ownership | Trạng thái / test | DataFlow / overlap |
|---|---|---|---|---|---|---|---|---|
| AI-01 Soạn nhu cầu | ENTERPRISE soạn demand | mô tả + catalog/version → fields/facts preview | Nút gợi ý; POST /enterprise/demands/ai-draft | DemandDraftService→AiConnection; Gemini/Ollama khi được bật; local-java giữ facts | Preview không ghi demand; save canonical riêng | DemandDraftAccess recheck organization/context, kể cả fallback | IMPLEMENTED trong working source; CODE_VERIFIED/TEST_PRESENT EVD-090,109,110; lịch sử EVD-096 | Không xây lại; không phải ingest evidence |
| AI-02 Kế hoạch/đề/rubric tuyển chọn | Nhân sự có quyền screening | snapshot + rounds/window → public plan/private questions/scoring preview | POST /screening/ai/plan-draft; /ai/content-draft; /ai/validate-context | ScreeningAiDrafts→AiConnection, Gemini/Ollama/Java; schema theo part | Draft không phát hành; draft-bundle save là endpoint riêng | ScreeningAiAccess trước/sau provider, không đáp án/tự chấm | IMPLEMENTED code, feature flag; TEST_PRESENT EVD-091,092,112; mock lịch sử | OUT_OF_SCOPE DataFlow; không tái sinh đề |
| AI-03 HR chuẩn bị đợt | HR kiểm danh sách/nhóm/Mentor | cohort/cases/versions → grouping proposal, schedule, warnings | HrPreparationService.read/check; endpoint chính xác chưa đưa vào integration catalogue | Java deterministic; không AiConnection | Không add/move/invite trong preview | requireHr + current case/term; coverage giới hạn công khai | IMPLEMENTED code EVD-093,111; TEST_PRESENT, MOCK_ONLY cho test đã đọc | Tái sử dụng roster/scope sau duyệt; không coi thiếu skill là đủ để cân bằng kỹ năng |
| AI-04 Mentor planning | MENTOR lập/giao task | rawText + sanitized members + scope → draft task/roadmap 2–12 tuần | POST /t3/groups/{groupId}/ai-task-plan; /ai-roadmap-draft; /ai-task-plan/commit | AiTaskPlannerService/Client→AiConnection, Gemini/Ollama hoặc deterministic fallback | Chỉ commit được xác nhận → runtime.createTaskBatch, ledger | Current group/case/context + recheck; client không cấp quyền | IMPLEMENTED EVD-003,098,108; test/receipt liên quan EVD-050/096 | REUSE task writer; không nhân bản task/planner |
| AI-05 Cá nhân và báo cáo | STUDENT ưu tiên/checklist/tổng hợp tuần | task/version hoặc event timeline → checklist phiên / 3 trường report | checklist-draft; next-actions; GET /t3/cases/{caseId}/ai-weekly-draft?weekStart | StudentChecklist có LLM tùy điều kiện + Java fallback; InternshipNextActions Java; WeeklyDraftTimeline **luôn Java local-db** | Preview/tick không ghi; report save/submit chuẩn do SV | self + active approved placement + tuần + versions | IMPLEMENTED code; EVD-001–009,015–025,031; TEST_RESULT_REPORTED EVD-050 | EXTEND đầu vào có xác nhận; không xây AI báo cáo riêng |
| AI-06 Bước tiếp theo | Role có scope hiện hành | persisted state/version → action/reason/target/missing/coverage | GET next-actions và resolve; mentor-next-actions/resolve | Java rules, không LLM cho lựa chọn action. Không đồng nhất với chatbot PortalAssistant | Đọc/resolve không ghi; điều hướng không tự nộp/duyệt | Recompute quyền/trạng thái/version trước navigation | IMPLEMENTED từng module; EVD-006,015,024,098; giới hạn trang Mentor khác SV | REUSE navigation; không route do LLM tự chọn |
| AI-07 Freelance assistant | Từng bên dự án | Proposed private/public context → draft terms/application/review | /freelance/ai/draft **chỉ đề xuất trong V3**, chưa chứng minh endpoint code | Provider chưa triển khai theo V3; không suy từ FreelanceController nghiệp vụ | Chưa có AI write được xác minh | Theo workflow Freelance, không trộn internship screening | PLANNED; EVD-080; EVD-096:3,60; EVD-100:127–153; NEEDS_VERIFICATION | DEFER; không thuộc MVP evidence internship |

## Giai đoạn đã đối chiếu

| Giai đoạn | Trạng thái theo tiến độ / bằng chứng | Cách sử dụng |
|---|---|---|
| G0 | Historical baseline runner/cache; EVD-096:47 | Không thực hiện lại |
| G1 | Guard nhận xét; EVD-026 và EVD-096:48 | Có code guard; con số regression cũ là TEST_RESULT_REPORTED |
| G2A | Shared connection/quota/deadline; EVD-033,094,095 | CODE_VERIFIED; quota RAM một instance |
| G2B | Timeline/preview/retry fixes; EVD-096:50 | Lịch sử, forced-close vẫn giới hạn |
| G3A / G3A.1 / G3A.2 | AI-01 và UX; EVD-090,109,110,096 | Có source/test; không gọi provider lại |
| G3A.2-L | Có báo cáo lịch sử 3 Gemini outbound/2 accepted và HTTP/MySQL; EVD-096:58; EVD-096:99–109 | TEST_RESULT_REPORTED; không coi khảo sát này trực tiếp nghiệm thu Gemini |
| G3A.3 | Snapshot mới EVD-096:3–15 báo PASS mock; code helper EVD-113/114 và test EVD-110 hiện có | PARTIAL phần mở rộng tự nhiên; CODE_VERIFIED/TEST_PRESENT;480 ca chỉ TEST_RESULT_REPORTED, xem cập nhật cuối |
| G3B / G3B.1 | AI-02/AI-06 screening; EVD-091/092/112; EVD-096:53–54 | Code/test hiện có; full runtime ngoài scope |
| G4A | HR Java không LLM; EVD-093,111 | CODE_VERIFIED/TEST_PRESENT |
| G4B | Roadmap/task commit; EVD-003,098,108 | Code và writer thật; demo lịch sử có subset MySQL |
| G4C | Checklist/weekly/next-action/Friday; EVD-040 | Receipt mock + native cách ly; không cộng regression với G4C.1 |
| G4C.1 | UX01–08; EVD-041–043,050 | Parse JUnit và đối chiếu 33 source input độc lập |
| G5/G6A/G6B | PENDING theo EVD-096 | PLANNED, không production-ready |

## Hạ tầng AI dùng chung

AiConnection là lớp transport/policy dùng chung, không là quyền nghiệp vụ hoặc agent tự ghi. Gemini và Ollama có nhánh provider; model name/config thực tế không được đọc từ secret. Defaults trong code: external cloud và Ollama tắt, chain tối đa20s, Gemini mặc định12s, user RPM≤15, max concurrent≤6; quota project/model cần cấu hình, không coi mặc định0 là có quota dùng. Admission giữ map/window trong RAM; dedup scope/prompt có thời hạn, không cache kết quả nghiệp vụ bền vững (EVD-033,094,095). Usage record status/token/elapsed không chứng minh chất lượng câu trả lời. Không thêm gateway/client/quota/cache riêng cho DataFlow.

Prompt/schema: AI-01 giữ facts; AI-02 part schema/1–5 rounds/không answer key; checklist 3–8 bước action đóng và quote thuộc vocabulary; review chỉ comment, không quyết định verdict (EVD-005,001,092,109,110,112). Guard đầu vào nằm trong adapter; callback trước failover và recheck sau kết quả/fallback. Không gán an toàn tuyệt đối cho regex PII; phạm vi dữ liệu model phải tiếp tục tối thiểu.

## G4C và G4C.1 Discovery

| Nhóm / UX | Xác minh code/test | Giới hạn |
|---|---|---|
| Checklist | EVD-005:20–52; EVD-016:14–36; versions, fallback, tick chỉ useState | Không lưu server; vocabulary hạn chế, ngành ngoài IT có thể generic fallback |
| Ưu tiên / UX01 | EVD-015:24–78; EVD-024:12–48: quá hạn/cần sửa/48 h/đang làm; tách SUBMITTED chờ Mentor, giờ VN | Rank Java không phải đánh giá chất lượng hoặc giờ làm |
| Xem thêm / UX02 | EVD-024:42–48: 3 mục, mở rộng/thu gọn/count riêng chờ phản hồi; EVD-019 | Đếm gợi ý được trả về, không toàn hệ thống; SV cap100 trang |
| Tiến độ / UX03 | EVD-016:15–35; EVD-022/023/019: confirm regen, keepPreview khi lỗi/fallback | Scope/revoke phải xóa; không khôi phục checklist sau reload |
| Preview / UX04 | EVD-008:60–91/137–162; EVD-017:35–64: form và preview controlled | Component fixture; không xác nhận full portal UI live |
| No-op / UX05 | EVD-017:38–48/59–63; EVD-025:31–36 và EVD-019 | Chặn rỗng/giống nhau; thay input thủ công không bị apply đè |
| Java report / UX06 | EVD-002:62–109; EVD-020/021/031 | SUBMITTED khác ACCEPT; yêu cầu sửa đã ACCEPT không làm khó khăn đang tồn |
| Nhãn / UX07 | EVD-024/008/023: giờ VN, semantic badges | CSS zoom stress không là browser native zoom certification |
| Desktop / UX08 | EVD-019:44–60, EVD-041/050 | Test routes giả, 1366×768/1440×900 theo receipt; không mở ảnh trong G0.3 |
| AI-06 permission/state trước mở | EVD-015:61–64; EVD-024:31–41 | Mentor group next action ở EVD-098:343–364 còn tối đa20 task trang đầu, khác SV |
| Friday in-app | EVD-007:47–77; EVD-106:16–17; EVD-040 | Key case/week, worker cờ cấu hình; chưa xác minh worker runtime |
| Nộp/nhận xét | EVD-029,026,102; report EVD-010–014,027 | File metadata/binding chưa là đánh giá nội dung artifact |

## Weekly Report Data Lineage

| Bước | Dữ liệu / xử lý | Điểm thực hiện | Evidence |
|---|---|---|---|
| Nguồn | Internal task assignment của đúng case/student, title hiện tại | CTE own | EVD-002:20–24 |
| Sự kiện | audit TASK_ASSIGNED; TASK_UPDATED→IN_PROGRESS; submission submitted_at/version; review verdict/comment/version | UNION ALL, join đúng reviewed version | EVD-002:25–40 |
| Chọn tuần | [Monday00:00, nextMonday00:00) giờ VN; query UTC | draft + WeeklyReportPolicy | EVD-002:42–57,013:52–67 |
| Chuẩn hóa/tổng hợp | Kiểm timestamp/kind/title, gom assignment, dedupe chữ ký event; narrative Java | WeeklyDraftTimeline | EVD-002:62–98 |
| Minh chứng | Count CLEAN, undeleted, owner/binding/submission đúng tuần | files + submission_files + file_bindings | EVD-002:99–108 |
| AI / fallback | Report local-db không LLM; review Mentor là nhánh LLM/Java khác | AiWorkflowAssistService | EVD-001:62–71/129–165 |
| Preview/chỉnh | 3 trường completedWork/difficulties/nextPlan; recheck dữ liệu/version trước apply | StudentWeeklyReports / AiDraftPreview / AiPreviewSession | EVD-008,017,025 |
| Lưu draft | Canonical create/PATCH qua commands/ledger; file IDs report-root-bound | WeeklyReportController/Commands/Service | EVD-010,011,027,028 |
| Nộp | expectedVersion, file guard CLEAN, DRAFT→SUBMITTED, audit | Report domain/service | EVD-012:106–131,011 |
| Mentor nhận xét | Current Mentor, SUBMITTED, version/revision, comment; report→REVIEWED | Service/reviews API | EVD-011:66–75/198–206,026 |

Có link FK minh chứng→submission→assignment, và report→file IDs. **Chưa có** cấu trúc trả về nối từng câu report tới event ID/external record ID hoặc work-item–evidence đa nguồn. Title là title hiện tại, không phải immutable title snapshot của thời điểm sự kiện. dataComplete chỉ kiểm một số thiếu audit/row sai, không chứng minh đủ dữ liệu bên ngoài. Dedup hiện tại là event nội bộ theo assignment/kind/time/version/comment; không phát hiện cùng việc GitHub–Jira–Excel hoặc mâu thuẫn giữa nguồn. EVD-051 chưa tìm connector trong scope code; import ROSTER_IMPORT EVD-032/076 không phải evidence sync.

## Existing AI vs DataFlow Responsibilities

UTBridora giữ source of truth cho task/submission/review/report, quyền và duyệt. AI hiện tại giúp nháp hoặc chọn bước hợp lệ. DataFlow đề xuất thu thập, schema/quality, source identity, đối soát và record lineage; không tự ACCEPT/cấp quyền/sửa report đã nộp. Chống trùng evidence khác chống trùng lệnh OperationLedger. Chi tiết 40 nhóm tại [Overlap Matrix](10_FEATURE_OVERLAP_MATRIX.md).

## Reusable AI Services

Tái sử dụng WeeklyDraftTimeline và quy tắc tuần qua adapter đọc dữ liệu **đã xác nhận**; hiện class SQL-coupled/package-private nên chưa cắm JSON trực tiếp. Tái sử dụng report writer, scoped guards, preview/session và dịch vụ review nếu sản phẩm sau này cần. AiConnection chỉ cần khi đã chứng minh nhu cầu LLM mới; hiện không cần model/gateway/token DataFlow riêng. Không đưa raw evidence/credentials/PII vào prompt.

## External Evidence Integration Opportunities

Điểm hợp lý là sau normalize/reconcile/Student confirm và trước compose preview. V1.1 đề xuất PDF phụ lục+JSON manifest để SV rà soát và đính kèm report hiện có (gate upload/scan/Mentor mở chưa kiểm); P2 adapter trình bày evidence đã xác nhận trong UTB; V3 mở contract ingest/query có service auth nếu được duyệt. JSON report whitelist không nhận trường provenance tùy ý; không gán file submission vào report bằng cách chép ID vì binding khác (EVD-030,028). Contract tối thiểu ở [API Audit](06_API_INTEGRATION_AUDIT.md).

## DataFlow Value Without AI

Giá trị độc lập: nhập nhật ký đa ngành; kiểm schema/ngày/giờ/source identity; kết nối nhiều minh chứng vào một việc; chỉ ra thiếu nguồn/mâu thuẫn; lưu raw snapshot có quyền và lineage; retry/replay idempotent; xuất dữ liệu minh bạch. Đây là chức năng xử lý dữ liệu có thể kiểm bằng dataset nhãn, không cần LLM hay số commit thay năng suất.

## Student and Mentor Dual-system Experience / Non-IT Student Applicability

V1 độc lập có thêm đăng nhập và thao tác import/xác nhận/xuất, report chính thức vẫn ở UTB; đây là chi phí thật cần đo. Kiến trúc D giảm màn hình lặp bằng pane evidence trong portal, Mentor chỉ review một report. NiFi UI dành operator, không dành SV/Mentor. Logistics/Kinh tế/Quản trị/Kỹ thuật dùng cột hoạt động/đầu ra/số lượng/đơn vị/thời điểm/evidence; không yêu cầu GitHub/Jira. Vốn từ checklist hiện có có cả từ phổ thông nhưng chưa kiểm user ngoài IT: không quảng cáo model phù hợp mọi ngành.

## Evidence Coverage Limitations

G4C.1 XML lịch sử: Java269+native4, unit156, browser190; EVD-050 parse lại và33/33 input hash khớp. Không cộng G4C994 vào619. Chỉ source/test/receipt, không RUNTIME_VERIFIED production, không browser end-to-end DB trong G0.3. V1/V2 gốc và mọi tính năng ngoài phạm vi file có thể đọc không được tự suy. UI/test cũ có mocks không chứng minh provider thật; AI-07 vẫn PLANNED; G3A.3 đã có code theo cập nhật cuối, phạm vi kiểm chứng còn giới hạn. Lần G0.3 đã có kiểm hash lịch sử; G0.3.2 chỉ đối chiếu 15 file được phản biện, không kiểm toàn AI hiện tại.

## Cập nhật đồng thời cuối khảo sát — G3A.3

Kiểm hash phát hiện EVD-096 (progress) và EVD-110 (test AI-01) đổi trong lúc G0.3 chạy; đã đọc lại đúng2 file và mở thêm helper phụ thuộc EVD-113/114. Progress mới báo G3A.3 PASS kỹ thuật mock cho AI-01 mô tả tự nhiên. Source hiện có tách câu chỉ dẫn/phủ định và gợi ý Java/Git/ngành từ catalog khi yêu cầu, không thay Spring Boot/MySQL bằng từ gần nghĩa. Đây là mở rộng soạn nhu cầu, không connector hay đối soát work evidence đa nguồn. G5/G6 vẫn PLANNED. Bản progress cũ ghi G3A.3 chỉ đề xuất là **lịch sử**, đã bị thay bởi snapshot mới.

EVD-055 ghi TEST_RESULTS.json mới đã đọc metadata, status `PASS within selected scopes`; progress nêu346 Java/58 unit/76 browser =480. **Chưa parse raw JUnit/attribution của G3A.3**, và RESULTS.md lúc kiểm đầu chưa có; sau đó đã đọc bàn giao mới EVD-115. Vì vậy chỉ TEST_RESULT_REPORTED cho480, không cộng vào619 G4C.1, không RUNTIME_VERIFIED và không claim đã kiểm toàn bộ UX G3A.3. Các kết luận trùng lặp DataFlow giữ nguyên vì scope mới vẫn AI-01/canonical demand; phần catalog normalization hiện hữu càng cần reuse thay vì xây taxonomy/AI riêng.

Bổ sung bàn giao G3A.3 EVD-115: không endpoint/migration/provider client mới, response chỉ bổ sung metadata suggestions, không đổi DTO ghi.346 Java+58 unit+76 browser được báo theo phạm vi lựa chọn, có overlay browser R3/R4; chưa audit raw attribution trong G0.3. Các helper gợi ý hẹp vẫn cần catalog ACTIVE duy nhất và xác nhận; không là taxonomy engine hoặc evidence reconciliation đa nguồn.


## G0.3.1 — Kiểm tra lại dẫn chứng AI

Đã sửa dẫn chiếu dòng theo snapshot progress EVD-096 (129 dòng) và đối chiếu lại trạng thái G0/G1/G2B/G3B/G3A.2-L/G5. G3A.3 vẫn được mô tả source/test có thật,480 ca chỉ TEST_RESULT_REPORTED; báo cáo tuần Java không bị đồng nhất với LLM. Progress bổ sung một lần cập nhật runtime local do tác vụ khác thực hiện sau bàn giao; G0.3.1 không kiểm runtime đó, không đổi phân loại provider/mock/production của khảo sát. Việc hoàn tất G0.3/G0.3.1 là nghiệm thu kỹ thuật tài liệu; USER APPROVAL và INDEPENDENT REVIEW vẫn PENDING.

## G0.3.2 — R04/R12: điều kiện reuse và giới hạn cột trạng thái

WeeklyDraftTimeline chọn dữ liệu DB nội bộ theo scope/tuần rồi Java aggregate; JSON manifest hoặc text paste không tự được đọc vào timeline. **P0 không adapter AI/UTB**, không model mới. DataFlow chuẩn bị immutable selected evidence có nguồn; SV tự viết/rà report và tải PDF phụ lục đúng binding. AI UTB chỉ xử lý theo contract hiện có, không tự tiếp nhận lineage. Nếu về sau dùng adapter, điểm đưa vào là sau source normalize/reconcile/Student confirm trước preview compose, cần grant/schema/privacy riêng (API-106–108 P2), không reuse bằng cách gọi class SQL-coupled trực tiếp.

EVD-033 hash lịch sử được đối chiếu đúng bản lưu test G4 C.1; file working hiện tại đã drift (register ghi cả hai hash). Không re-audit provider semantics mới, không nâng claim runtime hoặc suy whole AI unchanged. Main/C/W trong [Overlap](10_FEATURE_OVERLAP_MATRIX.md) chỉ dùng bằng chứng đúng revision; thiếu so snapshot thì UNKNOWN. Các trích nguồn ở audit này là snapshot lịch sử có locator, không báo tất cả live file còn như cũ. G4 C/G4 C.1, checklist/deadline và 7 AI giữ phân loại LLM/Java/rule/mock như đã kiểm; V2 gốc UNKNOWN không cản P0 không AI.
