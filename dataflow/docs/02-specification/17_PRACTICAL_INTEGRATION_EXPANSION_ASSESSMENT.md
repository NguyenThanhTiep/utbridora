> **G0.4C — Approved corrections and planning baseline / 23-12-2026.** Current corrections and decisions are recorded in the G0.4C section at the end and in [implementation planning](../03-implementation-plan/README.md). Non-conflicting v1.2 content remains inherited; conflicting v1.2 statements are historical. Application/runtime verification: NOT_RUN.

# Practical Integration Expansion Assessment — G0.4B-R2

| Thuộc tính | Giá trị |
|---|---|
| Document ID | DF-DOC-18 |
| Version / date | 1.2 / 23/12/2026 |
| Status | PROPOSED_EXPANSION; current core giữ nguyên; implementation/runtime NOT_RUN |
| Purpose | Đánh giá ứng dụng thực tế và đầu vào cho phê duyệt sau core; không triển khai connector/export/deployment |
| Related documents | [Baseline](01_APPROVED_DECISION_BASELINE.md), [API](07_REST_API_CONTRACTS.md), [NiFi](09_NIFI_PIPELINE_SPECIFICATION.md), [Audit](16_G04B_DESIGN_AUDIT_RESULT.md) |

## 1. Ranh giới được duyệt và đề xuất

CURRENT_APPROVED_BASELINE vẫn là một SV An, Mentor Bình, doanh nghiệp ABC, case/tuần, journal CSV UTF-8 và task JSON synthetic đặt vào inbox; NiFi chạy theo lịch, DF giữ quality/lineage/decisions, UTB sở hữu DRAFT→SUBMITTED→REVIEWED. Chưa có live collector hoặc native XLSX/DOCX/XLSX export.

DF-DEC-009=USER_CONFIRMED_OPTION_B chỉ xác nhận planning target10ngày×10h=100h. Không đồng nghĩa chọn EXPANSION-B; không tự cắt UPDATE_DRAFT/JSON, không duyệt connector. DF-DEC-008 giữ nguyên. Trạng thái RECOMMENDED_FOR_NEXT_APPROVAL là khuyến nghị, không USER_CONFIRMED.

Ước lượng dưới đây là khoảng incremental implementation sau core, không actual và không cộng vào historical R1=113h. Shared auth/materialization/export infrastructure có thể tái sử dụng; chưa có grant/runtime để định lượng chắc chắn. Không báo kết quả fixture như live integration.

## 2. Integration responsibility/effort matrix

| Integration | Approval status | Business value / role | NiFi responsibility | Spring DF responsibility | UTBridora responsibility | Auth/dependency | Incremental estimate | Confidence / demo |
|---|---|---|---|---|---|---|---|---|
| GitHub REST API | RECOMMENDED_FOR_NEXT_APPROVAL | SV/mentor: truy nguồn hoạt động phát triển | InvokeHTTP theo lịch, pagination, routing/rate pause, provenance | DTO allowlist, identity/workRef mapping, staging, full-week materialization | Current case/subject/grant; nhận DRAFT sau SV confirm | 1repo được cấp quyền; read-only Contents/Pull requests/Issues theo endpoint; credential sensitive parameter | 12–20h | LOW–MEDIUM; cần grant/network, offline fixture có nhãn |
| Jira REST API | EXPANSION_CANDIDATE | SV/mentor: trạng thái và lịch sử task | InvokeHTTP scheduled + page tokens; không JQL tùy ý | Jira accountId/status/changelog mapping và materialization | Current role/case, không tạo hoặc sửa Jira task | 1project allowlist; Browse/issue-security + API scopes đủ read; access revoked fail closed | 16–28h | LOW; pagination, status-time semantics, scope phụ thuộc tenant |
| Jira CSV | RECOMMENDED_FOR_NEXT_APPROVAL | Đối soát task từ doanh nghiệp không cấp API | ListFile/FetchFile có lịch; không gọi Jira | Parser/schema/mapping cho CSV export khác journal | Không thay lifecycle/role UTB | Template/export có quyền, source ID/provenance; không token | 4–8h | MEDIUM; manual export, offline tốt |
| XLSX native import | RECOMMENDED_FOR_NEXT_APPROVAL | SV nhiều ngành dùng workbook thật | Fetch raw và HTTP; ExcelReader là phương án so sánh | Khuyến nghị POI parse raw, giữ native types và sheet/row/cell | Cùng identity/assignment guard | Template1sheet/size limits; extension009/schema/locator cần duyệt | 8–14h | LOW–MEDIUM; không coi CSV là XLSX |
| DOCX export | RECOMMENDED_FOR_NEXT_APPROVAL | SV nộp bản đọc được theo mẫu trường sau này | Không cần NiFi cho synchronous document rendering | POI XWPF/template từ frozen REPORT_READY snapshot | Gateway export current-authorized; không ký/submit thay | Template/format/permission/download operation mới cần duyệt | 6–10h | MEDIUM cho template đơn giản, offline tốt |
| XLSX report export | EXPANSION_CANDIDATE | SV xem và đối soát dữ liệu thành bảng | NiFi chỉ có thể batch nếu sau này cần, không bắt buộc | POI workbook với typed text cells, sheet selection/redaction | Gateway current scope, download audit | Chung export contract; Mentor feedback chỉ đúng quyền/revision | 4–8h | MEDIUM; chưa có download API P0 |
| Cross-source reconciliation mở rộng | EXPANSION_CANDIDATE | Một công việc liên kết nhiều minh chứng khác loại | Transport không quyết định work completion | Exact key+scope, user confirmation, evidence types và typed links | Snapshot/report lifecycle giữ nguyên | Schema nguồn mới; incremental closure cần change review | 4–8h | LOW–MEDIUM; core reuse, không fuzzy title auto-merge |
| Existing AI reuse | DEFERRED | Hỗ trợ narrative sau khi có nhu cầu được xác minh | Không gọi model từ NiFi P0 | Adapter dữ liệu đã confirm, provider policy qua UTB nếu được merge | Reuse preview/canonical writer/current guards | Chỉ evidence lịch sử; current AI branch không được kiểm | UNKNOWN; assessment/spike sau merge | LOW; core hoạt động không AI |
| Local deployment | CURRENT_APPROVED_BASELINE | Phát triển/demo cách ly, offline sau chuẩn bị dependencies | NiFi thật, queues/provenance/back pressure | DF backend/DB riêng, raw volumes | UTB session/gateway và canonical writer | Tài nguyên/ports/accounts phải được cấp và đo Gate A/B | Trong core estimate; đo lại sau gate | UNKNOWN runtime; không tự chạy hạ tầng |
| VPS demo/production | DEFERRED | Chia sẻ demo; production cần hardening riêng | Private NiFi management plane và storage riêng | DF private backend/DB/retention/backup | Public UTB qua TLS; current guards | Server/owner/domain/network policy/resource budget chưa có bằng chứng | 8–16h demo sau core; production UNKNOWN | LOW; không coi VPS đã đủ tài nguyên hoặc đã deploy |

## 3. Common integration contract và privacy

Mọi collector cần source connection riêng với repository/project allowlist, confirmed account→student mapping và case/week scope. Tên, email hoặc title giống nhau không đủ để ghép. Unknown identity giữ lỗi/UNMATCHED theo schema được duyệt; không tự gán cho An. Service token không là quyền xem tất cả dữ liệu của sinh viên hoặc doanh nghiệp.

NiFi giữ orchestration/schedule/pagination/retry/routing/provenance; Spring kiểm native types, identity, schema, business keys, mapping, duplicate và source closure. UTB giữ authentication/current authority và report lifecycle. Không cookie người dùng đi vào NiFi; không ghi trực tiếp DB UTB.

Chỉ lưu dữ liệu cần cho evidence: source IDs/URL, actor mapping, loại sự kiện và timestamps. Không thu source code, diff, comment riêng tư, attachment bytes hoặc worklog description nếu chưa chứng minh cần thiết và được cấp quyền. Token ở sensitive Parameter Context/secret provider khi triển khai; không FlowFile attributes, logs, screenshots hoặc source URL query. Endpoint/host allowlist ngăn source URL trở thành đích HTTP tùy ý.

401/403/revocation phải dừng nguồn và hiển thị thiếu coverage; không fallback credential khác. 404 có thể là deleted hoặc inaccessible: không suy xóa nghiệp vụ và không xóa snapshot cũ. Network/5xx có bounded retry; collector tương lai muốn retry429 phải thực hiện Retry-After/throttle đã kiểm chứng bằng change proposal, không âm thầm thay P0 policy noauto409/429. Offline fixture là source khác có nhãn, không chuyển sang fixture mà vẫn hiển thị LIVE.

## 3.1. Mapping contract đề xuất

Các mapping dưới đây cần source schema version/approval; không sửa schema P0 bằng giả định.

| Source / field | Canonical proposed mapping | Rule / identity / limit |
|---|---|---|
| GitHub repository.id + commit.sha | source kindGH_COMMIT,externalId=repoId/SHA; committedAt→activityAt;message→boundedtitle/reference | Author.id mapping đã xác nhận;message referenceUTH-42 chỉ dùng khi repo/project/case mapping đúng, không fuzzytitle |
| GitHub PR id/number | GH_PR,sourceURL,created/updated/merged times riêng | PRstate/merged không tự thành workDONE;issue endpoint cópull_request phải tránh duplicate PR sourcekind |
| GitHub issue id/number | GH_ISSUE,summary/title,statusclaim theo schema riêng | Không trộn issue vàtaskdone; labels/milestone không tự xác định completion |
| Jira issue.id + key | Stable externalId theoissueID,workRef=key+projectmapping,title=summary | Assignee.accountId→subject;status.id→versioned OPEN/IN_PROGRESS/DONE mapping;unknownstatus không tựdefaultDONE |
| Jira updated/changelog/worklog | UpdatedAt cho collection;transition history cho Done-in-week;worklogclaimedtime riêng | Không đồng nhất ba semantics;visibility/grant cho mỗi endpoint |
| Jira CSV | Issue ID/key/account/status/time→source-specific native schema | Original header/row locator giữ;empty/missing columns không tựđổi thànhvalidjournal |
| XLSX Journal sheet/cell | Template recordId/studentRef/workRef/date/status→journal source | Preserve native cell type/row/column;numericIDs/formulas/datebase cần policy rõ,khôngcoerceđểpass |
| DOCX/XLSX export | Frozen snapshot4projectionfields +selected evidence references | Không truyền excluded/private reason;file IDs/UTBattachments khácsourceevidence |
| Future AI adapter | Selected normalized evidence+snapshot/version+scope | Chỉ saumerge/approval,currentauthority vàminimization;no raw/token/autosubmit |

## 4. GitHub REST API — một repository read-only

Đề xuất tối thiểu: repository allowlist duy nhất, owner/name và stable repository ID được xác nhận, một GitHub user ID/login mapping tới An, một tuần và branch/ref được cấu hình. Dùng GET list commits, pull requests và issues theo tài liệu chính thức; không gọi tài khoản thật ở R2.

Commit identity là repository ID+SHA; PR/issue dùng repository ID+numeric ID/number cùng source kind. Issue response có thể chứa PR: phải phân biệt để không thu PR lần hai như issue. Actor từ GitHub user ID khi có; commit author account có thể không nối được tài khoản. Không ghép chỉ bằng author email. Giữ authoredAt/committedAt/createdAt/updatedAt/mergedAt riêng theo loại sự kiện, chuẩn UTC và giữ offset raw; thời gian commit không chứng minh giờ làm.

Fine-grained token chỉ repository đã chọn, read-only Contents cho commits, Pull requests cho PR, Issues cho issue; kiểm quyền từng endpoint khi được cấp grant. Contents read có thể cho phép đọc code, nên collector vẫn phải giới hạn fields và không fetch code/diff. Không dùng broad token chỉ vì API gọi được. GitHub App có thể phù hợp khi nhiều tổ chức nhưng ngoài minimal proposal.

| Trường hợp | Chính sách đề xuất |
|---|---|
| Pagination | Theo Link/next của từng endpoint; validate next host/path; không đánh dấu full snapshot khi thiếu page |
| Incremental | Overlap time window và re-fetch PR/issue updated; cache theo stable IDs, không chỉ watermark timestamp đơn lẻ |
| Duplicate commit | Same repo/SHA dùng lại evidence; commit khác SHA không tự coi trùng dù message/title giống |
| Merge/squash | Merge commit hoặc squash SHA là sự kiện khác; PR và commit có thể là nhiều evidence cho cùng work, không hai completed works |
| Force push/deleted branch | Giữ raw/history/snapshot; current visibility/reachability ghi riêng; không xóa evidence đã confirm hoặc khẳng định đã bị xóa nếu thiếu quyền |
| Private repo | Current grant và quyền chia sẻ source link phải được xác nhận; Mentor có thể không mở được URL, cần hiển thị availability, không tự upload code |
| Rate limit | Đọc rate headers, tuân thủ primary/secondary limits theo auth; không hardcode quota chung cho mọi token/account |

NiFi có thể dùng InvokeHTTP + record processors cho response JSON; Spring adapter cần paging state/closed materialization trước khi tạo full-week source. Đây là CHANGE_PROPOSAL, không source kind đang hoạt động trong API009. Giá trị demo cao nếu có repository được cấp quyền và offline capture synthetic dự phòng.

## 5. Jira Cloud và Jira CSV

Jira Cloud v3 enhanced JQL search được tài liệu hiện tại mô tả với route /rest/api/3/search/jql và nextPageToken. Không giả toàn bộ API dùng startAt/total hoặc search cũ còn tương thích. JQL do server cấu hình theo project/account/week, không nhận JQL tùy ý từ browser. Project allowlist không thay Browse Projects/issue security permissions của Jira.

Assignee accountId mapping phải xác nhận. Issue ID là identity bền vững hơn issue key có thể thay khi chuyển project; giữ cả ID/key và project scope. Summary, assignee, status ID/name/category, updatedAt là fields tối thiểu; worklogs/changelog chỉ khi nghiệp vụ cần và đủ quyền/visibility cho endpoint riêng. Không lấy email avatar/comment hàng loạt chỉ vì response mặc định chứa chúng.

| Câu hỏi nghiệp vụ | Dữ liệu cần / giới hạn |
|---|---|
| Task hiện đang Done | Current status tại observedAt; không chứng minh thời điểm hoàn thành |
| Task chuyển Done trong tuần | Changelog transition cùng timezone/window; current search alone không đủ |
| Task cập nhật trong tuần | updatedAt trong window; có thể chỉ sửa summary hoặc bị reopen |
| Reopened | Giữ transition history, current status khác; không overwrite completed history của snapshot cũ |
| Deleted/inaccessible | Giữ last-known evidence và availability UNKNOWN/RESTRICTED; không suy deletion từ404 |
| Worklog | Time spent là claim được khai, không tự đánh giá năng lực; quyền xem riêng có thể hạn chế |

| Phương án | Demo / effort / tradeoff |
|---|---|
| Jira CSV | 4–8h incremental, offline, không token; cần template header/key/account/status/time mapping, không giả export có đủ changelog/worklog; người dùng phải xuất file |
| Jira REST | 16–28h incremental, tự động hơn, cần tenant/project grant/network; pagination/consistency/rate/revoke phức tạp. Chỉ đề nghị sau khi GitHub/core ổn và có quyền |

Khuyến nghị Jira CSV cho demo nếu chưa có tenant/grant đáng tin cậy. Với sử dụng thực tế có grant, REST scheduled collection đem lại giá trị, nhưng không gọi CSV hoặc JSON synthetic là Jira API live. Export CSV vào adapter source riêng, không ép Jira headers thành journal CSV rồi mất nguyên locator/schema.

## 6. XLSX native import — lựa chọn ít rủi ro

NiFi reference2.13.0 có **ExcelReader Controller Service**, nifi-poi-nar, đọc Excel records; không phải một processor tên ExcelReader. Khả năng hỗ trợ không chứng minh installed NAR hoặc fidelity cho formula/locator. Không coi CSV xuất từ Excel là native XLSX.

| Cách | Ưu / hạn chế | Kết luận |
|---|---|---|
| A — NiFi đọc trực tiếp | ConvertRecord+ExcelReader dễ demo; cần chứng minh sheet/row/native type/error locators và reader version | PoC sau duyệt, không default |
| B — NiFi gửi raw tới Spring POI | Raw authority và typed validation gần logic hiện có; dễ giữ sheet/row/cell | Khuyến nghị parser responsibility |
| C — Controlled template+Spring parse | Một sheet/header/schema cố định, hạn chế tính năng Excel không rõ | Khuyến nghị kết hợpB+C để giảm rủi ro |

CHANGE_REQUEST_REQUIRED trước triển khai: API009 hiện chỉ UTF-8 CSV/JSON. Muốn nhận binary XLSX cần format/MIME/schema version mới, bounded archive parsing và XLSX locator {sheet,row,column}; output lexical/010 có thể reuse nhưng không tự nhận format mới. Chuyển XLSX thành CSV trước009 chỉ là import CSV nếu raw XLSX/lineage chưa giữ; không quảng cáo native support hoàn chỉnh.

Template đề xuất: một sheet “Journal”, required headers/version, ID cells phải text để giữ leading zero, Unicode tiếng Việt; optional sheets bị reject hoặc bỏ qua theo policy được duyệt có cảnh báo, không silently concatenate. Empty rows không là business records nhưng locator phải giữ physical row; nhiều sheet cần chọn rõ, không tự dùng sheet đầu. Unknown/duplicate/missing header là file schema error.

Dates: POI DateUtil/format metadata, kiểm1900/1904 date system và timezone; không ép mọi numeric cell thành ngày. Numeric student ID bị reject nếu không còn bằng chứng leading zero. Formula mặc định không evaluate và reject trong required data; cached result có thể stale. Merged cells trong header/data bị reject theo controlled template. Sai cell nghiệp vụ giữ lỗi/locator, không lọc làm lệch ordinal.

Security proposal: reject password-protected, macro-enabled/unsupported formats; kiểm extension/MIME/archive structure, compressed/uncompressed bytes, zip entry count/inflate ratio, shared strings/cell length/row count và timeout/heap. Không fetch external links/resources hoặc evaluate formula. Dùng POI ZipSecureFile controls sau khi pin phiên bản; không tuyên bố mặc định thư viện đủ an toàn. Raw retention/provenance theo quyền hiện hữu; XLSX parse test riêng gồm dates, formulas, leading zero, Unicode, merged cell, oversized/hostile archive. Chưa chạy các test này.

## 7. DOCX và XLSX report export

### DOCX từ confirmed snapshot

Dùng Apache POI XWPF/template đơn giản: paragraphs/table rows/hyperlinks, mapping An/ABC/Bình/week, completedWork/difficulties/nextPlan, selected work/evidence và snapshot version. Font tiếng Việt từ template trường nếu được cung cấp; không suy glyph/layout đúng khi chưa render Word/LibreOffice. Không nhận Word tự do để parse trong proposal này.

Chỉ REPORT_READY snapshot có projection được export; DECISION_ONLY không là báo cáo. Ghi loại tài liệu rõ: bản xuất cá nhân từ snapshot, DRAFT, SUBMITTED hoặc REVIEWED đúng source proof. REVIEWED là đã nhận xét, không “đã ký/đã duyệt”. Không chèn chữ ký/biểu trưng xác nhận giả hoặc đổi report chính thức; canonical report vẫn ở UTB. exportedAt là export metadata, không sửa collectedAt/confirmedAt đã freeze.

### XLSX export

Các sheet đề xuất: Weekly Summary, Work Items, Evidence, Data Quality, Conflicts; Mentor Feedback chỉ khi current authorization và report/revision binding đủ. SV export own snapshot; Mentor export là permission extension cần duyệt, không mặc định quyền đọc raw/decision reasons của mọi sinh viên.

Mặc định loại excluded evidence/private reason/wrong-subject raw/errors nhạy cảm. Chỉ aggregate quality counts hoặc redacted codes theo quyền. Source URLs allowlisted HTTPS, không token/query secret. Mọi user-supplied cell dùng STRING, không tạo formula từ tiền tố =,+,-,@; không external workbook references hoặc formula HYPERLINK từ dữ liệu không tin cậy. Không tự upload raw evidence như UTB attachment.

Export là synchronous Spring/gateway responsibility, NiFi không cần nằm trên request download path. P0 chưa có download operation: nếu thêm một export workflow với formatDOCX/XLSX thì phải duyệt contract/permission/audit, có thể tăng operation count; không giấu endpoint11. GET006 có thể reuse để gateway đọc snapshot đúng scope, nhưng không tự trở thành download endpoint.

Audit export gồm actor/scope/snapshot/version/format/export time/result; không full nội dung/secret. Streaming response hoặc temp file có TTL, ACL và cleanup đề xuất riêng; không lưu thêm business table nếu không cần, nhưng export history persistence phải review trước claim đủ schema.

## 8. Incremental collection không phải full-week snapshot

Đây là rủi ro quan trọng nhất của expansion. Core nhận một FULL_WEEK_SNAPSHOT/source/generation, không nhận delta/page như một file hoàn chỉnh.

~~~mermaid
flowchart LR
 API[Approved external API] --> P[Collect every required page with overlap]
 P --> C[Scoped staging cache by stable source IDs]
 C --> G{Window and pagination closure proven}
 G -->|No| E[PARTIAL source retain old active with stale label]
 G -->|Yes| F[Materialize full source week generation]
 F --> V[DF raw envelope validation and chunk delivery]
 V --> S[Current candidate plus user reconciliation]
~~~

Collector phải giữ watermark/page token, page set, source window và source grant context bền vững. Chỉ advance checkpoint sau khi đủ trang và materialization đã durable. Overlap+upsert tránh mất sự kiện đồng timestamp; recent Jira search có thể eventual consistency nên cần reconcile/re-fetch policy, không claim API snapshot isolation.

Missing page/429/API unavailable hoặc revoke → source PARTIAL, không publish active full snapshot. Một page mới không thay source cũ. Deleted/inaccessible cần reconciliation policy/tombstone có proof; không xóa lịch sử đã confirm. Nếu toàn tuần vượt200records/2MiB thì core limit vẫn reject: cần đề xuất tăng limit/aggregation/segmentation có scope review, không sampling/truncate hoặc chia file để lách full-week semantics.

11tables hiện hữu có raw/source/processing nhưng **chưa chứng minh** đủ durable API paging/cache/watermark với lifecycle đa nguồn mới. Phải khảo sát schema/constraint/retention cụ thể khi duyệt; thêm columns/table hoặc connection kind là CHANGE_REQUEST_REQUIRED, không coi JSON blob chung là giải pháp tự đủ. NiFi state/provenance không thay business checkpoint sau content expiry.

## 9. Existing AI reuse — bằng chứng lịch sử, không dependency P0

Nguồn: [AI audit Discovery](../00-discovery/04_AI_FEATURE_AUDIT.md), SHA-256464089D631D5697FA60E5CE0A13D6779A796759890EDACEB46A608CB416123BD. Đây là workspace external reference ngoài ZIP19files; không đọc source AI trong R2. Trạng thái hiện tại/merge của AI không được xác minh.

Audit lịch sử mô tả AI-05 checklist/weekly: WeeklyDraftTimeline tổng hợp tuần bằng Java local-db, không mặc định là LLM; AI-06 next actions là rule-based theo current scope; AI-04 Mentor planning có preview/commit guard. Không xây lại planner/checklist/weekly AI mới chỉ vì có chữ “AI”.

Điểm tích hợp tương lai là selected normalized evidence **sau student confirmation**, trước narrative preview, nếu AI code được merge và adapter được duyệt. WeeklyDraftTimeline SQL-coupled/package-private theo audit nên chưa nhận JSON ngoài trực tiếp. Reuse current guards/preview/canonical writer, không import AI source từ worktree khác hoặc tự tạo provider gateway/key/quota mới.

AI không xác nhận evidence, ghép identity, tự submit/review, quyết định completion hoặc chấm năng lực theo số commit. Prompt cần whitelist/minimize/redact, output schema và user review. Core vẫn chạy deterministic khi không có AI/provider/network; adapter là DEFERRED/NEEDS_APPROVAL.

## 10. Local, VPS và future production

| Môi trường | Thiết kế / điều kiện | Trạng thái |
|---|---|---|
| Local development | UTB+DF+DB+NiFi cách ly với phiên AI; accounts/ports/volumes riêng, không dừng process khác | CURRENT_APPROVED_BASELINE, setup chưa làm |
| Local demonstration | Dependencies đã chuẩn bị, synthetic/offline dataset, NiFi thật; fault injection chỉ môi trường demo | GateA/B/QA cần bằng chứng |
| VPS demonstration | UTB public gateway qua TLS; DF/DB/NiFi admin private network, firewall/current auth, secret provisioning, backup | DEFERRED, chưa có VPS/resource/network proof |
| Future production | Hardening, restore drills, retention/tenant model, monitoring/access rotation và vận hành | OUT_OF_SCOPE của10ngày hiện tại |

NiFi có JVM heap và FlowFile/content/provenance repositories riêng; backlog/provenance retention làm disk tăng ngoài kích thước source. Không dùng threshold3FlowFiles/128KiB như tổng dung lượng storage cần thiết. Không đặt NiFi admin UI công khai cho sinh viên. Dữ liệu credentials không vào flow attributes hoặc log; TLS/ports/domain chỉ cấu hình trong task triển khai được giao sau này.

Resource budget chỉ là **hypothesis để đo**: NiFi heap2–4GiB, mỗi Spring app0.5–1GiB, DB0.5–1GiB, cộng OS/IDE/browser/page cache và disk repositories; không phải minimum đã benchmark. GateA phải đo combined RAM theo NFR target≤80% host, disk free≥10GiB, CPU/GC/queue/disk I/O trong steady load và backlog drain; không quét máy hoặc mặc định máy/VPS đủ tài nguyên ở R2. Nếu không đạt, giảm concurrency/retention trong test được duyệt hoặc replan, không tắt phiên AI.

Backup cần raw+DF DB+NiFi flow/parameter references+UTB consistency theo owners; test restore và mất content/provenance sau retention. Không copy live secret vào review package. Local deployment effort thuộc core; VPS demo8–16h incremental chỉ giả định sau core, domain/cost/production SLA UNKNOWN.

## 11. Proposed multi-source demo — chưa triển khai

Fixture synthetic An/Bình/ABC, tuần21–27/12/2026. GitHub8distinct commits+2PR, Jira5tasks, Excel6rows. IDs GH-Cxx chỉ display aliases synthetic, không claim SHA/API response thật. Tất cả actor mappings đã xác nhận trong precondition; event dates trong tuần trừ row lỗi.

| Source record | Work reference / state claim | Classification / expected link |
|---|---|---|
| GH-C01/GH-C02 | UTH-42; commit không claim Done | 2evidence khácSHA cho1work |
| GH-C03/GH-C04 | UTH-43; commit | 2evidence cho1work |
| GH-C05/GH-C06 | UTH-44; C06merge commit distinctSHA | 2evidence, không gộp chỉ do cùngtitle |
| GH-C07 | UTH-45; commit | 1evidence |
| GH-C08 | Không issue/work reference | Valid source activity/UNMATCHED theo proposed schema; không auto-link theo title |
| GH-PR01/GH-PR02 | UTH-42/UTH-44, source URLs | 2evidence, không thêm2works |
| J-42/J-43/J-44 | UTH-42/43/44 Done tạiobservedAt | 3task evidence; không tự suy transition trong tuần nếu thiếuchangelog |
| J-45/J-46 | UTH-45 In Progress / UTH-46 To Do | 2task evidence; To Do→OPEN mapping đề xuất |
| X-01/X-02/X-03 | UTH-42/43/44 DONE | 3valid journal evidence, cùngwork vớiJira |
| X-04 | UTH-45 DONE | 1valid journal evidence, conflict vớiJiraIP |
| X-05 | UTH-46 OPEN; khôngGitHubevidence | 1valid evidence; không kết luận không làm việc vì thiếuGitHub |
| X-06 | UTH-48, date2026-02-31 | 1invalid row, giữlocator,khôngwork/link |

| Stage | Occurrences / evidence / work accounting |
|---|---|
| Initial collection | 8+2+5+6=21source occurrences;20valid distinct source activities/results (gồm1UNMATCHED),1invalid,0duplicate |
| Link exact scoped references | 19linked evidence:7commits+2PR+5Jira+5Excel;1UNMATCHED retained;5canonicalworks UTH42–46 |
| Conflict | UTH-45 JiraIP vsExcelDONE:1group/2status flags;commit/PR không thamgia statusclaim |
| Student decisions | ChọnUTH-45IN_PROGRESS;excludeGH-C08unmatched;excludeUTH-46 với2links |
| Confirmed selected set | 4selectedworks,17selectedevidence,3workscó selectedStatusDONE và1IN_PROGRESS;0UTBattachments |
| Duplicate-page variant riêng | NếuAPIpage lặpGH-C01 thêm1occurrence→22=20distinctvalid+1duplicate+1invalid; vẫn19links/5works,selected4/17 |
| LostHTTPACK variant riêng | Sameingestkey/body replay→receiptcũ,khôngthêmoccurrence/effect/counter;khác duplicate sourceeventởpage |

Valid GitHub event chưa có workRef là **schema expansion proposal**, không đưa vào P0 journal/task parser rồi gọi missing-workRef valid. P0 hiện thiếu required workRef→INVALID; phải duyệt source-specific schema nếu muốn UNMATCHED policy cho GitHub. Không đổi rule core bằng ví dụ demo.

~~~mermaid
sequenceDiagram
 actor S as An
 participant GH as GitHub approved repo
 participant J as Jira approved project
 participant N as NiFi proposed collectors
 participant D as DataFlow
 participant U as UTBridora
 actor M as Mentor Binh
 S->>GH: Work and commit PR normally
 S->>J: Update task normally
 S->>N: Place exported journal in controlled inbox
 N->>GH: Scheduled read every required page
 N->>J: Scheduled scoped JQL read
 N->>D: Closed full-week generation and ingestion
 D->>D: Identity schema duplicate links and conflict checks
 S->>U: Open DataFlow page and inspect warnings
 U->>D: Preview proposal then explicit confirmation
 D-->>U: Immutable selected snapshot
 S->>U: Explicit handoff DRAFT
 U->>U: Current guard plus local canonical writer
 S->>U: Inspect and submit native report
 M->>U: Review correct submitted revision
 S->>U: Refresh feedback when page opens
 U->>D: Authorized revision observations
 S->>U: Export DOCX or XLSX only if approved
~~~

Tự động sau khi được duyệt: scheduled collection, normalization, validation, duplicate detection, exact scoped relation suggestions, provenance và retry. An thao tác: source work, file export nếu còn manual, mapping consent, conflict/exclusion/confirm/handoff/native submit. Bình đọc và review tạiUTB; không dùngNiFi. Live connectors và exports trong sequence là PROPOSED_EXPANSION, không runtime evidence.

### Machine-readable synthetic demo fixture

Đây là proposed scenario schema để tính QA tài liệu, không DTO hiện hành của API009/010.

~~~json
{
  "fixtureType": "PROPOSED_EXPANSION",
  "notAcceptedByP0Api": true,
  "caseAlias": "AN-ABC",
  "weekStart": "2026-12-21",
  "identityMap": {
    "an-github": "An",
    "an-jira": "An",
    "AN01": "An"
  },
  "records": [
    {
      "kind": "GH_COMMIT",
      "id": "GH-C01",
      "actorAlias": "an-github",
      "workRef": "UTH-42",
      "status": null,
      "at": "2026-12-22T10:00:00+07:00",
      "displayIdIsSynthetic": true
    },
    {
      "kind": "GH_COMMIT",
      "id": "GH-C02",
      "actorAlias": "an-github",
      "workRef": "UTH-42",
      "status": null,
      "at": "2026-12-22T10:00:00+07:00",
      "displayIdIsSynthetic": true
    },
    {
      "kind": "GH_COMMIT",
      "id": "GH-C03",
      "actorAlias": "an-github",
      "workRef": "UTH-43",
      "status": null,
      "at": "2026-12-22T10:00:00+07:00",
      "displayIdIsSynthetic": true
    },
    {
      "kind": "GH_COMMIT",
      "id": "GH-C04",
      "actorAlias": "an-github",
      "workRef": "UTH-43",
      "status": null,
      "at": "2026-12-22T10:00:00+07:00",
      "displayIdIsSynthetic": true
    },
    {
      "kind": "GH_COMMIT",
      "id": "GH-C05",
      "actorAlias": "an-github",
      "workRef": "UTH-44",
      "status": null,
      "at": "2026-12-22T10:00:00+07:00",
      "displayIdIsSynthetic": true
    },
    {
      "kind": "GH_COMMIT",
      "id": "GH-C06",
      "actorAlias": "an-github",
      "workRef": "UTH-44",
      "status": null,
      "at": "2026-12-22T10:00:00+07:00",
      "displayIdIsSynthetic": true
    },
    {
      "kind": "GH_COMMIT",
      "id": "GH-C07",
      "actorAlias": "an-github",
      "workRef": "UTH-45",
      "status": null,
      "at": "2026-12-22T10:00:00+07:00",
      "displayIdIsSynthetic": true
    },
    {
      "kind": "GH_COMMIT",
      "id": "GH-C08",
      "actorAlias": "an-github",
      "workRef": null,
      "status": null,
      "at": "2026-12-22T10:00:00+07:00",
      "displayIdIsSynthetic": true
    },
    {
      "kind": "GH_PR",
      "id": "GH-PR01",
      "actorAlias": "an-github",
      "workRef": "UTH-42",
      "status": null,
      "at": "2026-12-22T10:00:00+07:00"
    },
    {
      "kind": "GH_PR",
      "id": "GH-PR02",
      "actorAlias": "an-github",
      "workRef": "UTH-44",
      "status": null,
      "at": "2026-12-22T10:00:00+07:00"
    },
    {
      "kind": "JIRA",
      "id": "J-42",
      "actorAlias": "an-jira",
      "workRef": "UTH-42",
      "status": "DONE",
      "at": "2026-12-22T10:00:00+07:00"
    },
    {
      "kind": "JIRA",
      "id": "J-43",
      "actorAlias": "an-jira",
      "workRef": "UTH-43",
      "status": "DONE",
      "at": "2026-12-22T10:00:00+07:00"
    },
    {
      "kind": "JIRA",
      "id": "J-44",
      "actorAlias": "an-jira",
      "workRef": "UTH-44",
      "status": "DONE",
      "at": "2026-12-22T10:00:00+07:00"
    },
    {
      "kind": "JIRA",
      "id": "J-45",
      "actorAlias": "an-jira",
      "workRef": "UTH-45",
      "status": "IN_PROGRESS",
      "at": "2026-12-22T10:00:00+07:00"
    },
    {
      "kind": "JIRA",
      "id": "J-46",
      "actorAlias": "an-jira",
      "workRef": "UTH-46",
      "status": "OPEN",
      "at": "2026-12-22T10:00:00+07:00"
    },
    {
      "kind": "XLSX_JOURNAL",
      "id": "X-01",
      "actorAlias": "AN01",
      "workRef": "UTH-42",
      "status": "DONE",
      "at": "2026-12-22T10:00:00+07:00",
      "workDate": "2026-12-22"
    },
    {
      "kind": "XLSX_JOURNAL",
      "id": "X-02",
      "actorAlias": "AN01",
      "workRef": "UTH-43",
      "status": "DONE",
      "at": "2026-12-22T10:00:00+07:00",
      "workDate": "2026-12-22"
    },
    {
      "kind": "XLSX_JOURNAL",
      "id": "X-03",
      "actorAlias": "AN01",
      "workRef": "UTH-44",
      "status": "DONE",
      "at": "2026-12-22T10:00:00+07:00",
      "workDate": "2026-12-22"
    },
    {
      "kind": "XLSX_JOURNAL",
      "id": "X-04",
      "actorAlias": "AN01",
      "workRef": "UTH-45",
      "status": "DONE",
      "at": "2026-12-22T10:00:00+07:00",
      "workDate": "2026-12-22"
    },
    {
      "kind": "XLSX_JOURNAL",
      "id": "X-05",
      "actorAlias": "AN01",
      "workRef": "UTH-46",
      "status": "OPEN",
      "at": "2026-12-22T10:00:00+07:00",
      "workDate": "2026-12-22"
    },
    {
      "kind": "XLSX_JOURNAL",
      "id": "X-06",
      "actorAlias": "AN01",
      "workRef": "UTH-48",
      "status": "DONE",
      "at": "2026-12-22T10:00:00+07:00",
      "workDate": "2026-02-31"
    }
  ],
  "decisions": {
    "selectedStatus": {
      "UTH-45": "IN_PROGRESS"
    },
    "excludedWorks": [
      "UTH-46"
    ],
    "excludedUnmatched": [
      "GH-C08"
    ]
  }
}
~~~

## 12. EXPANSION-A/B/C — không phải DF-DEC-009 Option B

Dùng định tính LOW/MEDIUM/HIGH theo complexity/dependency; không gán điểm số phần trăm thiếu phương pháp. Estimate là khoảng sau core, cộng các feature đã nêu để minh bạch giả định; chưa trừ shared reuse khi chưa có bằng chứng.

| Dimension | EXPANSION-A — approved core | EXPANSION-B — practical MVP proposal | EXPANSION-C — extended proposal |
|---|---|---|---|
| Functions | CSV/JSON/NiFi/DF/UTB2way/SVconfirm/Mentorfeedback | A+GitHubRO+XLSXimport+DOCX+JiraCSV (JiraREST làalternative) | A+GitHub/JiraREST+XLSXimport+DOCX/XLSXexport+expandedreconciliation |
| Business / practical value | Evidence quality và safe report integration, cần manual source export | Cao: giảm thao tác manual với1live source và workbook thực | Cao nếu có grants, nhưng nhiều dependency chưa đo |
| Defense / NiFi role | Flow/queue/provenance/recovery thật,offline tốt | Thêm scheduled live read và compare nguyên source, demo cóýnghĩa | Mạnh vềorchestration nhưng rủiro integration chiếmthời gian core |
| Automation / complexity | Scheduled files;MEDIUM dointegration/recovery | LiveGitHub+manualJiraCSV;HIGHvừa phải | Multiplelive APIs/consistency;HIGH |
| Core reuse | Toàn bộ core đã duyệt; không khẳng định code đã có | Reuse guards/ingest/snapshot/report, source/export adapters mới | Reusecore nhưngcheckpoint/sourceclosure/permissions cầnmởrộng |
| Credentials / demo risk | Khôngexternalkey;localresource/UTBfixture risk | 1repo grant;fixture fallback;JiraCSV offline | 2platform grants/network/rate/identity risks |
| Offline fallback | Native coreCSV/JSON | Synthetic captured API data, giữnhãnsourcekhác;XLSX/DOCXoffline | Capturedsources,khônggiảLIVEhoặccompletekhi page thiếu |
| API impact | 10operations/3families | 009source schema/formatchange;exportdownloadoperation cầnapproval | Collector/status/exportcontracts phảireview,countUNKNOWN |
| DB impact | 11logicaltables | Checkpoint/native locator changes cầndesignreview,khôngtựkhẳngđịnh11đủ | Durablepagination/cache/watermarktombstones cầnschemareview |
| UI impact | 1page/3areas | Sourceavailability/exportcontrols thêmvàoexistingpage sauduyệt | Sourceconfig/mapping/historyextensions,khôngbuildadminconsoleP0 |
| Privacy / security | Scoped synthetic source/grants | Private repo source links/OOXML parsers/currentdownloadguard | Jiraworklog/changelog/PII/longretention tăngrisk |
| Test impact | Core88scenarios+R2variants,NOT_RUN | Connectorcontract/pagination/parser/export/redaction/offline tests | Thêmrace/delete/revoke/rate/multisourceclosure matrices |
| Incremental estimate | 0 expansion hours;coreestimate riêng | 30–52h vớiJiraCSV;Nếu dùngJiraREST thayCSV: tổng42–72h, chưa xác minhsharedreuse | 50–88h,LOW confidence;khôngcộngvàoP0đãduyệt |
| Recommendation / approval | CURRENT_APPROVED_BASELINE | RECOMMENDED_FOR_NEXT_APPROVAL;chọnmộtlátcắt saucore thayvìcảgói ngay | DEFERRED tới khi core/grants/resources/testevidence đủ |

Khuyến nghị sau core: ưu tiên một repo GitHub read-only khi có grant, sau đó DOCX template đơn giản và controlled XLSX import; JiraCSV là fallback thực tế. Có thể nghiên cứu template DOCX/test datasets song song vì ít shared-code risk, nhưng không lấy thời gian bắt buộc của auth/integrity/recovery/QA. XLSX export để cuối nếu còn nhu cầu; JiraREST/live multi-source chỉ khi grant và source-closure PoC đủ. AI mới, Word free-form import, public NiFi console, tự chấm năng lực/auto-submit và production VPS giữ ngoài phạm vi.

Phương án đề xuất cho hướng ứng dụng thực tế là EXPANSION-B triển khai theo lát cắt sau khi core đạt, không tự chuyển toàngói thành100h. Người dùng có thể phê duyệt từng integration/format/grant; khảo sát này không ép timeline để loại chức năng hữu ích hoặc tự cắt core.

## 13. Official documentation register

Ngày truy cập thực tế23/12/2026. “Current reference” là nội dung public tại ngày đọc, không installed/pinned version. Không gọi business API hoặc dùng credential. Kiểm tài liệu không thay test interoperability.

| Source | Component/API / version reference | Conclusion / limit |
|---|---|---|
| [NiFi ExcelReader](https://nifi.apache.org/components/org.apache.nifi.excel.ExcelReader/) | 2.13.0,nifi-poi-nar,ControllerService | Có Excel reader; installed version/formula/locator fidelity chưa kiểm |
| [NiFi InvokeHTTP](https://nifi.apache.org/components/org.apache.nifi.processors.standard.InvokeHTTP/) | 2.13.0reference | HTTP orchestration; không thay business checkpoint |
| [NiFi administration](https://nifi.apache.org/nifi-docs/administration-guide.html) | Current NiFi2guide | Repositories/resources/security cần cấu hình và đo; không VPS proof |
| [GitHub pagination](https://docs.github.com/en/rest/using-the-rest-api/using-pagination-in-the-rest-api) | REST current reference | Follow Link/next; endpoint query bounds có thể khác |
| [GitHub limits](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api) | REST current reference | Quota phụ thuộc auth/endpoint/secondarylimit; không hardcode chung |
| [GitHub commits](https://docs.github.com/en/rest/commits/commits) | REST current reference | Commit identity/time/ref collection; không labor score |
| [GitHub PR](https://docs.github.com/en/rest/pulls/pulls) / [issues](https://docs.github.com/en/rest/issues/issues) | REST current reference | PR/issue types phải phân biệt, có permissions riêng |
| [GitHub token permissions](https://docs.github.com/en/rest/authentication/permissions-required-for-fine-grained-personal-access-tokens) | Fine-grained PAT endpoint permission reference | Least privilege theo endpoint/repo; cần grant thực tế |
| [Jira enhanced search](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issue-search/) | Cloudv3 current reference | search/jql,nextPageToken,visibility/consistency; không suyoldpagination |
| [Jira rate limits](https://developer.atlassian.com/cloud/jira/platform/rate-limiting/) | CurrentCloudreference | Retry-After/rate policies cần implementation đãduyệt |
| [Jira auth](https://developer.atlassian.com/cloud/jira/platform/basic-auth-for-rest-apis/) | CurrentCloudreference | Token không thay projectpermission; không đưa authvalue vào docs |
| [POI spreadsheet guide](https://poi.apache.org/components/spreadsheet/quick-guide.html) | Current guide,library version chưa pin | Read/write workbook/cell/date/formula APIs; chưa test parser |
| [POI XWPF](https://poi.apache.org/components/document/quick-guide-xwpf.html) | Current guide,library version chưa pin | DOCX support cógiới hạn,template/render cần test |
| [POI ZipSecureFile](https://poi.apache.org/apidocs/dev/org/apache/poi/openxml4j/util/ZipSecureFile.html) | dev Javadocs,không pinned release | Boundedarchive controls tồn tại; exact defaults/API cầnpin+test |

## 14. Open approval points và handoff

Các đề xuất cần duyệt thực sự: integration slice (GitHub/JiraCSV/JiraREST), native XLSX format/schema/limits, export format/template/permission/download contract, credentials/allowlists và deployment environment nếu có. Không hỏi duyệt lại9decisions hiện có hoặc tự chọnEXPANSION-B. Mọi change có API/table/permission vượt core phải CHANGE_REQUEST_REQUIRED trước triển khai.

Bộ tài liệu v1.2 chỉ chuẩn bị independent re-review. G0.4C/implementation/NiFi runtime/deployment NOT_STARTED; không tạo source, flow, migration hoặc gọi provider. Nguồn ngoài ZIP gồm AI audit Discovery và các official URLs trong register; reviewer không có workspace cần coi source audit là historical external reference, không tự coi nội dung đó đã ở ZIP.

## G0.4C — Approved corrections and planning baseline

EXPANSION-B đã USER_CONFIRMED quaDF-DEC-010: giữ P0 và thêmP1GitHubRESTread-only/JiraCSV/XLSXnative/DOCX. Nhữngcụm“ chưa duyệt proposal”,“deferredliveconnectors”trongassessmentv1.2phía trên là HISTORICAL về productdirection; không còn áp dụngchobốnP1 này. TechnicalAPI/schema/grants/runtime vẫn chưaautomaticallyapproved/implemented.

[P1 implementation plan](../03-implementation-plan/07_EXPANSION_B_INTEGRATION_PLAN.md) định nghĩaC-P1-REQ-001–004,20tasks41hpoint,5API và 4DBextensionproposals riêng (notapprovedP0),GateD/fallback. JiraREST/XLSXexport/AI/VPSvẫnP2. EXPANSION-B không nhầmDF-DEC-009OptionBcapacity100h.Syntheticfixture21 sources→4selectedworks/17evidencekhôngliveproof.
