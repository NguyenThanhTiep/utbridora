# Approved EXPANSION-B integration plan

| Thuộc tính | Giá trị |
|---|---|
| Document ID | C-DOC-08 |
| Version / date | G0.4C v1.0 / 23/12/2026 |
| Status | PLANNING_BASELINE; application implementation NOT_STARTED; runtime NOT_RUN |
| Baseline | G0.4B-R2 v1.2, 19 nguồn đã đối chiếu SHA-256; branch feature/utb-dataflow, HEAD e5b2cc25ab62a050882fee15291412c9a5ab6f0f |
| Related | [Điều hướng ](README.md), [Backlog chuẩn ](09_IMPLEMENTATION_BACKLOG_AND_DEPENDENCIES.md), [Audit](13_G04C_PLANNING_AUDIT_RESULT.md) |

## Phê duyệt và technical change boundary

Bốn P1 đã APPROVED_PRODUCT_DIRECTION_P1 theo DF-DEC-010. Chưa có credential, external grants hoặc phê duyệt mọi API/physical schema. Core ổn định theo Gate C và từng connector Gate D trước khi triểnkhai. Giữ P0; không chuyển P1 thành OUT_OF_SCOPE chỉ vì chưa xếp trong100 h. Source AI chưa merge không là dependency.

| Requirement | Approved scope | P0 reused | Point effort/tasks | Technical decisions / fallback |
|---|---|---|---|---|
| C-P1-REQ-001 | NiFi GitHub REST read-only,1repo/1mappedSV/week, commits+PRs | Raw/manifest/quality/link/snapshot, DF-FR-004–015/025/027 | 13 h;DF-G8-T001–006 | Grants/page-cache schema/fullweek materialization; offline labelled fixture |
| C-P1-REQ-002 | Jira CSV import thật, không Jira REST | Producer/NiFi/CSV/generation/identity | 6 h;DF-G8-T007–009 | Export schema/status/identity/time semantics; synthetic CSV |
| C-P1-REQ-003 | Excel XLSX binary native nhật ký template kiểm soát | Rawstore/manifest/CHUNK/locator/quality | 10 h;DF-G8-T010–014 | POI dependency/security/schema/APIv2; template CSV fallback không gọi XLSX |
| C-P1-REQ-004 | Word DOCX export từREPORT_READY | Snapshot/currentauthority/apiBlob/audit | 8 h;DF-G8-T015–018 | Download contracts/template/rendering; native report remains authoritative |
| Cross-P1 QA | Integration/regression/render | Existing P0 tests | 4 h;DF-G8-T019–020 | Gate D perfeature; fulltestevidence |

T ổn gP1point41 h nằm trong range30–52 h của assessment cũ. Không cộng41 h vào taskledger lần nữa. Jira REST/XLSX export/AI/VPS là P2, không thuộc bốnP1 trên.

## GitHub — auto collection with full-week proof

Actor:SV mapped alias; operator cấu hình một repoallowlist được cấp quyền. NiFi timer nhận canonicalweekUTCwindow/ref/repoID; InvokeHTTP GET commits và pullrequests, không đọc sourcecode/diff. Token provision riêng, read-only Contents/Pullrequests; Issuesoptional cần scope riêng. Không dùng repoAI hoặc tài khoản thật tại G0.4C.

StableIDs:repositoryID+commitSHA; PR dùng repoID+PRnumber/nodeID, không gộp commit/PR thành work. Map confirmedGitHubuserID→source_identity trongcase/week, khôngmapname/emailfuzzy. Branch/ref và URLallowlist được lưu locator. Merge/squash/forcepush/deletedbranch là trạng thái nguồn, không đo productivity bằng số commit.

Pagination:theoLinknextURL đã validatecùngAPIhost/repo/endpoint; timeout/rate429/403revoke/partialpage giữ PARTIAL/stale. Không forwardcredential sangredirecthost. NiFi thu toànpages→DFdurablepagecache→verifycompleteness/canonicalweek→materializefull-weeklygeneration; highwatermark chỉ advance saufullmaterializecommit. Overlap/rescan/upsert theo stableIDs;thiếu page khôngcoidelta/page là FULL_WEEK_SNAPSHOT. Nếuweeklydataset>200, báo unsupportedscope theoP0limit, khôngtruncate/sampling/chiafilegiảfull-week.

DataFlow giữ materializedbusinessidentity/proof, NiFi giữ HTTPpagination/queues/provenance, UTB chỉ currentauthority và officialreport. Proposedconnectorcache được isolated theoowner/repo/week/collectionrun; newcollection thất bại không erase priorcompletegeneration. Gate D cần APIcontractfixtures,grants/identityconfirmed,revoke/ratelimit/pagination/lostpage tests và livevsfixturelabels. Chưa có livecollection.

## Jira CSV — import tự động từ inbox

 Người dùng/hệ thống được quyền xuấttừJira; NiFi tự xửlýtừfile.ready, không claimJiraRESTsync. Required:IssueID hoặc immutableproject-qualifiedkey, Project, Summary, Assigneeidentity, Status, exportedAt. Optional:IssueType, Created, Updated, Resolution, ResolutionDate,sourceURL/description. Preserve rawheader/ordinal/startline/quotedmultiline/Unicode/delimiter.

Header mapping có version, explicitdelimiter;unknownheader/ambiguousmissingrequired→fileerror; badrow→INVALID. Statusmapping controlled, reopened giữ currentstatus và history nếu không có thì UNKNOWN, không suy “DONEtrongtuần” từcurrentDONE hoặc updatedAt. Sameissue duplicate giữ occurrences/versionproof, không countworkhai lần. Missingassignee/unknownidentity không tự gán SV; maymanuallinkonlyafterauthorizedmapping.

Export snapshot là as-ofexportedAt có windowcoveragekhai báo, không hứa incremental live. Duplicatefile/generationcùngbytesreplay, khác bytes409. Offlinefixture đủ quotedcomma/newline/Unicode/reopened/emptyassignee/unknownissue; Gate D verifycount/locator/currentidentity.

## XLSX native — bounded binary parsing

Preferred:NiFiFetchFile giữ binary→versionedrawprepareDF→ApachePOI read-only boundedtemplate→lexicalenvelopes/manifest→existingnormalization/chunk. Khôngtruy ềnXLSX và oP0API009UTF8CSV/JSON. SourceTabularFileReader là customZIP/XML, cần gapassessment trước quyết định reuse hoặc replace; không đưaUTBexecutablejar vào DFdependency.

| Template field | Required | Rules / locator |
|---|---|---|
| studentCode | Yes | Text; leadingzero giữ;confirmedsourceidentity/currentcase |
| fullName | No | Display only, không dùng identitymatching |
| workDate | Yes | Explicitdateformat/date1900/1904 policy;rejectinvalid/ambiguousserial |
| workReference | Yes | Scope-qualified stableworkkey; không fuzzytitle |
| workTitle | Yes | BoundedplainUnicode text |
| description/result/notes | No | Preserve rawcelltype/text, lengthbound |
| status | Yes | Controlledenum/mapping, no productivityinference |
| evidenceReference | No | AllowedURL/plainlocator, no secret-bearingURL |

Sheetexactname/version (vídụNhatKy_v1), headerrow1 và rowlimits cần Gate Dchốt; không tự chọn activesheet. Rejectencrypted/macro/unsupportedXLS,boundedZIPcompressed/uncompressed/entrycounts/timeout,disableexternalentities/links. Defaultrejectformulas ( không evaluate); mergedrequiredcellsreject; blankrows có explicitpolicy và retainlocators nếu countedoccurrence; dateserial giữ nativevalue/format;preserveleadingzero/Unicode. Invalidcellclassification không silentdrop.

Rawbinary giữ hash/ref, locator{sheet, row, column, cellType, rawValue, format};schema/manifest signaturev2 và source_recordlocator extension PROPOSED. APIv2rawlimit/template/writerlimitsmới phải chốt, không tự nângP02MiB/200. GoldenCSVfallback là format khác, UIghi rõ.

## DOCX — snapshot export, no forged official status

Actor current authorizedSV, REPORT_READYimmutable snapshot; currentgrant kiểm trước render và download. Chỉselectedworks/evidence;exclude/unmatchedkhônglọt, noMentorsignature/approvalgiả. Metadata student/MSSV/company/Mentor/week lấyauthorizedcontext;Personalexport/DRAFT/SUBMITTED/REVIEWED nhãn đúng nguồn proof. Officialreportworkflow vẫn UTB.

DocxExportService dùngApachePOIXWPF/template tĩnhowned, không externaltemplateURL; Vietnamese font/Unicode,work/evidencetable pagination,header/footer/snapshotversion/exporttimestamp/source references. Filename sanitized Content-Disposition;MIMEapplication/vnd.openxmlformats-officedocument.wordprocessingml.document;private/no-store;buffer/size/time limit, cancel cleanupownedtemp nếu có. Khác404/403 theoownerpolicy;expired/stalesnapshot409; renderfailure503 không trả filehỏng.

Download audit đềxuấtreuseDFaudit_log, gồmactor/snapshot/hash/time/outcome, sanitizekhôngrawcontent/token. Không exporthistorytable mới nếu auditmodel đủ. BrowserapiBlob, revokeobjectURL;actualWord/LibreOfficevisualcheck required, kểcảtablebreak/font. Không lấymockfile là mTEST_PASSED.

## P1 change impact / proposed contracts

Tất cảIDs dưới là PROPOSED_TECHNICAL, không tăng10P0API/11P0tables.

| Proposed ID | Operation/extension | Why / owner | Approval/gate |
|---|---|---|---|
| C-P1-API-001 | POST /internal/v2/connector-pages | Scoped durablepagecapture, full-week completeness; DFowner | Contract/security review + Gate D GitHub |
| C-P1-API-002 | POST /internal/v2/connector-materializations | Materializeverifiedweeklypages→immutablegeneration | No effect ifmissingpages; explicit schema approval |
| C-P1-API-003 | POST /internal/v2/raw-files:prepare | Versioned JiraCSV/XLSXbinary→nativelexicalmanifest | Do not widen v1 silently; Gate D parser/limits |
| C-P1-API-004 | GET /api/v1/dataflow/exports/{snapshotId}.docx | UTBsessiongateway download | Currentauthority and no-store; Gate D DOCX |
| C-P1-API-005 | GET /internal/v2/report-exports/{snapshotId}.docx | DFprivate rendering with current verifiedscope | Contract/streambound/audit approval |
| C-P1-DB-001 | connector_page candidate | Existing11tables do not prove safe pagecache retention/completeness; propose scopedcachetable | Physicaldesign/retention/index review, no migration now |
| C-P1-DB-002 | connector_checkpoint candidate | Durablecursor/fullweekpublishproof separateimmutablebusinesssource | Assessmergewithpagecache beforeaddtable |
| C-P1-DB-003 | Existingmodel extension candidate | source_connectionrepo/config; source_identityexternaluser;source_recordv2sheet/celllocator | ReuseJSONmetadataonlyifconstraints/query/securityadequate |
| C-P1-DB-004 | audit_log extension if needed | Downloadactor/snapshot/outcome, avoidnewexport_historytable | Verifyexistingeventdict/retention first |

NiFiGitHublogicalstages:schedulecontext→HTTPpage→validatenextlink→persistpage→nextpageorcomplete→materialize→versionedprepare. ProposedPG03 và processorinventory chưa đóng băng; không cộng và ocurrent2PG/18instances. Khôngautoaddcache/flowSQL/healthAPI ởG0.4C.

## Gate D definition of done

Mỗi nhánh bắt đầu sau DF-G7-T003, DF-G9-T001 và Gate C đạt đầy đủ. Đối chiếu hợp đồng, fixtures và quyền theo nhánh trong [registry](09_IMPLEMENTATION_BACKLOG_AND_DEPENDENCIES.md). Jira CSV và XLSX chỉ dùng chung API import v2 sau khi hợp đồng dùng chung được duyệt riêng. DOCX giữ REPORT_READY và current grants. Kiểm kết xuất Word/LibreOffice tại DF-G8-T018. DF-G8-T019 hồi quy chung sau bốn nhánh, DF-G8-T020 đối chiếu lại bằng chứng và chốt. Mỗi nhánh giữ các tiêu chí theo hợp đồng và ma trận kiểm thử của riêng mình.
