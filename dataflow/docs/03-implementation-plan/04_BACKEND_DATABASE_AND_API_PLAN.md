# Backend, database and API implementation plan

| Thuộc tính | Giá trị |
|---|---|
| Document ID | C-DOC-05 |
| Version / date | G0.4C v1.0 / 23/12/2026 |
| Status | PLANNING_BASELINE; application implementation NOT_STARTED; runtime NOT_RUN |
| Baseline | G0.4B-R2 v1.2, 19 nguồn đã đối chiếu SHA-256; branch feature/utb-dataflow, HEAD e5b2cc25ab62a050882fee15291412c9a5ab6f0f |
| Related | [Điều hướng ](README.md), [Backlog chuẩn ](09_IMPLEMENTATION_BACKLOG_AND_DEPENDENCIES.md), [Audit](13_G04C_PLANNING_AUDIT_RESULT.md) |

## Implementation groups A–Z

Nguồn chuẩn task/file/method/effort nằm [09](09_IMPLEMENTATION_BACKLOG_AND_DEPENDENCIES.md); bản g dưới là execution sequence và business purpose, không cộng thêm giờ.

| Nhóm | Task references | Implementation responsibilities | TX / validation / evidence |
|---|---|---|---|
| A–B Bootstrap/config | DF-G1-T001, DF-G1-T002 | Independent Maven DF; typed validated URLs, scope/service secrets; fail closed | Không đổi UTBrootpom; compile/run chỉ G1sauauthorization |
| C–E service auth/gateway/current scope | DF-G1-T003, DF-G2-T001, DF-G2-T002, DF-G2-T006 | DataflowScopeAdapter gọicurrentauthority;DataflowClienttimeout/error;ingest/gatewayprincipal riêng | Freshguards trước receipt; mockcontract sớm rồi realIT; no HTTPinTX |
| F source identity | DF-G2-T003, DF-G4-T002 | Connection/alias scoped tostudent/case/term; không matchtheo tên | UQbusinessscope; unknownINVALID, wrongsubjectredacted |
| G–J raw/generation/manifest | DF-G1-T006, DF-G3-T001, DF-G3-T002, DF-G3-T003 | RawPreparationService.prepare giữ bytes/hash;CSVlines/JSONpointers; immutablemanifest | Rawdurable→parse→metadata/receiptDFTX;file200records/2MiB |
| K–L atomic chunk/receipt | DF-G3-T004, DF-G3-T010 | IngestChunkService.accept lockrun→lookreceipt→hash/binding→replaybeforestate→new effect | F02state matrix;alloccurrences/result/link/counters/receipt/effectaudit1TX |
| M native preservation | DF-G3-T002, DF-G3-T006 | Preserve native cells/types/lexical envelope; NiFi không coercenative | Fieldsinvalid vẫn lưu occurrence; no silentdrop |
| N–P quality/dedup/work mapping | DF-G4-T001, DF-G4-T002, DF-G4-T003, DF-G4-T004 | QualityService.validate; DeduplicationService.classify; ReconciliationService.linkExact | Golden20=12valid+4dup+4invalid; oneworkmanyevidence |
| Q–S conflicts/manual decisions/selection | DF-G5-T001, DF-G5-T002 | Preview proposed resolution/link/exclude no writes; CONFIRM tạo immutabledecisionversion | Reasonrequired;CAScandidate/mapping/source/link/rules;409 giữ proposal |
| T–U snapshot/projection | DF-G5-T002, DF-G5-T003, DF-G5-T004 | Freeze selected-only evidence; ProjectionRenderer deterministic target nativeDTO | Readonlysnapshot; decision-only không reporteligible; EMPTYguardproofF03 |
| V–W CREATE/UPDATE DRAFT | DF-G6-T001, DF-G6-T002, DF-G6-T003 | DurableCOMMAND trước UTBwrite; newfacadereusecanonicalcommands; updateguardedDRAFT | HTTP ngoài TX; freshguard+outerledger+writer cùng nativeTX |
| X recovery | DF-G6-T004, DF-G2-T006 | ScopedLedgerReadAdapter/fence;browserclose/reopencommandfromDF | LostACKsamekey; expiredread-only; absencewithoutfenceUNVERIFIED |
| Y feedback/revisions | DF-G6-T005, DF-G6-T007 | Native reads/review history→scopedobservation;delivered/current/submitted/reviewprojection riêng | No watermarkregression; no writerinsync; revoke stopsread |
| Z audit/retention | DF-G2-T007, DF-G4-T005, DF-G9-T001 | Scoped log/audit;rawretention/orphanrecovery;timestamp/coverageprojection | Do notlograw/secrets; transporterror≠DBFAILED;cleanupneverlive/AIvolume |

## API operation plan

P0 vẫn10operations/3families; current contracts có G0.4C F01–F03 overlay ở [07 spec](../02-specification/07_REST_API_CONTRACTS.md). Không tự thay native report endpoints.

| Operation | Boundary/implementation | Tasks | Validation / test |
|---|---|---|---|
| DF-API-001 GET /api/v1/dataflow/work-preview | UTB DataflowGatewayController→facade/client | DF-G1-T003, DF-G1-T004, DF-G2-T001, DF-G2-T002, DF-G2-T003, DF-G2-T004, DF-G2-T005, DF-G2-T006, DF-G2-T007, DF-G2-T008, DF-G3-T008, DF-G3-T009, DF-G3-T010, DF-G4-T002, DF-G4-T004, DF-G4-T005, DF-G4-T006, DF-G5-T001, DF-G5-T003, DF-G5-T004, DF-G6-T001, DF-G6-T004, DF-G6-T005, DF-G6-T006, DF-G6-T007, DF-G7-T001, DF-G7-T002, DF-G7-T003, DF-G7-T004, DF-G7-T005, DF-G9-T001, DF-G9-T004, DF-G9-T005, DF-G10-T001, DF-G10-T002, DF-G10-T003 | Current scope/service auth; native types; response/error/ownership contract; tests theo task registry |
| DF-API-002 POST /api/v1/dataflow/confirmations | UTB DataflowGatewayController→facade/client | DF-G1-T004, DF-G2-T001, DF-G2-T002, DF-G2-T003, DF-G2-T004, DF-G2-T008, DF-G4-T002, DF-G4-T004, DF-G4-T006, DF-G5-T001, DF-G5-T002, DF-G5-T003, DF-G5-T004, DF-G5-T005, DF-G7-T001, DF-G7-T002, DF-G7-T003, DF-G7-T004, DF-G7-T005, DF-G9-T004, DF-G9-T005, DF-G10-T001 | Current scope/service auth; native types; response/error/ownership contract; tests theo task registry |
| DF-API-003 POST /api/v1/dataflow/handoffs | UTB DataflowGatewayController→facade/client | DF-G1-T004, DF-G2-T005, DF-G2-T006, DF-G5-T004, DF-G6-T001, DF-G6-T002, DF-G6-T003, DF-G6-T004, DF-G6-T006, DF-G7-T001, DF-G7-T002, DF-G7-T003, DF-G7-T004, DF-G7-T005, DF-G9-T004, DF-G9-T005, DF-G10-T001 | Current scope/service auth; native types; response/error/ownership contract; tests theo task registry |
| DF-API-004 POST /api/v1/dataflow/refresh | UTB DataflowGatewayController→facade/client | DF-G1-T004, DF-G2-T005, DF-G2-T006, DF-G5-T003, DF-G6-T001, DF-G6-T002, DF-G6-T003, DF-G6-T004, DF-G6-T005, DF-G6-T006, DF-G6-T007, DF-G7-T001, DF-G7-T002, DF-G7-T003, DF-G7-T004, DF-G7-T005, DF-G9-T004, DF-G9-T005, DF-G10-T001 | Current scope/service auth; native types; response/error/ownership contract; tests theo task registry |
| DF-API-005 GET /internal/v1/work-previews | DF private controller/service | DF-G1-T003, DF-G2-T001, DF-G2-T002, DF-G2-T003, DF-G2-T004, DF-G2-T005, DF-G2-T006, DF-G2-T007, DF-G2-T008, DF-G3-T008, DF-G3-T009, DF-G3-T010, DF-G4-T002, DF-G4-T004, DF-G4-T005, DF-G4-T006, DF-G5-T001, DF-G5-T003, DF-G5-T004, DF-G6-T001, DF-G6-T004, DF-G6-T005, DF-G6-T006, DF-G6-T007, DF-G7-T001, DF-G7-T002, DF-G7-T003, DF-G7-T005, DF-G9-T001, DF-G9-T004, DF-G10-T002, DF-G10-T003 | Current scope/service auth; native types; response/error/ownership contract; tests theo task registry |
| DF-API-006 GET /internal/v1/confirmed-snapshots/{id} | DF private controller/service | DF-G2-T005, DF-G2-T006, DF-G5-T004, DF-G6-T001, DF-G6-T002, DF-G6-T003, DF-G6-T006, DF-G7-T002, DF-G9-T004 | Current scope/service auth; native types; response/error/ownership contract; tests theo task registry |
| DF-API-007 POST /internal/v1/confirmations | DF private controller/service | DF-G2-T001, DF-G2-T002, DF-G2-T003, DF-G2-T004, DF-G2-T008, DF-G4-T002, DF-G4-T004, DF-G4-T006, DF-G5-T001, DF-G5-T002, DF-G5-T003, DF-G5-T004, DF-G5-T005, DF-G7-T002, DF-G7-T005, DF-G9-T004 | Current scope/service auth; native types; response/error/ownership contract; tests theo task registry |
| DF-API-008 POST /internal/v1/report-observations | DF private controller/service | DF-G2-T005, DF-G2-T006, DF-G5-T003, DF-G5-T004, DF-G6-T001, DF-G6-T002, DF-G6-T003, DF-G6-T004, DF-G6-T005, DF-G6-T006, DF-G6-T007, DF-G7-T002, DF-G7-T003, DF-G7-T005, DF-G9-T004 | Current scope/service auth; native types; response/error/ownership contract; tests theo task registry |
| DF-API-009 POST /internal/v1/raw-files:prepare | DF private controller/service | DF-G1-T005, DF-G1-T006, DF-G2-T001, DF-G2-T002, DF-G2-T003, DF-G2-T004, DF-G2-T005, DF-G2-T007, DF-G2-T008, DF-G3-T001, DF-G3-T002, DF-G3-T003, DF-G3-T004, DF-G3-T005, DF-G3-T006, DF-G3-T007, DF-G3-T008, DF-G3-T009, DF-G3-T010, DF-G4-T002, DF-G4-T003, DF-G4-T005, DF-G4-T006, DF-G9-T001, DF-G9-T002, DF-G9-T004, DF-G10-T001, DF-G10-T003 | Current scope/service auth; native types; response/error/ownership contract; tests theo task registry |
| DF-API-010 POST /internal/v1/ingest-chunks | DF private controller/service | DF-G1-T005, DF-G1-T006, DF-G2-T001, DF-G2-T002, DF-G2-T003, DF-G2-T004, DF-G2-T005, DF-G2-T007, DF-G2-T008, DF-G3-T001, DF-G3-T002, DF-G3-T003, DF-G3-T004, DF-G3-T005, DF-G3-T006, DF-G3-T007, DF-G3-T008, DF-G3-T009, DF-G3-T010, DF-G4-T001, DF-G4-T002, DF-G4-T003, DF-G4-T005, DF-G4-T006, DF-G9-T001, DF-G9-T002, DF-G9-T004, DF-G10-T001, DF-G10-T003 | Current scope/service auth; native types; response/error/ownership contract; tests theo task registry |

Input parse ở controller không thay businessscope. GET không ghi lifecycle; PREVIEW không persist decisions; CONFIRM/HANDOFF không auto-submit. HTTP errors giữ sourceCode và message sanitized; transportunknown không fakecommitted. DTO integration tests phải kiểm fullresponsefields, không chỉ JSONparse. P1APIđềxuất5 operations riêng C-P1-API-001–005, không thuộc 10P0.

## Database implementation order

Baseline11logicaltables DF; proposedphysical1:1 chỉ sau GateB/DFmigrationproof. NativeUTB có report/revision/review/file tables và operation_records đã sourceverified, không duplicate.

| Migration proposal | Tables / order | Index/constraints / strategy | Task |
|---|---|---|---|
| V1__connections_and_runs.sql | DF-DB-001 source_connection →002 source_identity →003 ingestion_batch | FK nội DF; identitybusinessUQ; generationUQ(scope, connection, generation); version;queryindexscope/week/current | DF-G2-T003 |
| V2__evidence_and_snapshots.sql | 004source_record →005processing_result →006work_item →007work_evidence →008confirmed_weekly_snapshot | OccurrenceUQ(run, ordinal);version/businessidentityseparate; linkUQwithin_scope; noFKtoUTB; immutable snapshots | DF-G2-T004 |
| V3__receipts_audit_sync.sql | 009ingest_receipt →010audit_log →011report_sync | ReceiptUQ(scope, connection, run, seq), seqPREPARE=-1; hashnotUQ;synccommandbinding/CAS; indexedscopedreceiptlookup | DF-G2-T005 |
| GateB conditional UTB extension | 0newUTBtables chỉ nếu nativeledger/fencing/commandbinding đủ proof | Nếuthiếu durablefence/uniqueness: C-CR-001 proposal,estimate/ownership/approval; không silentnewtable | DF-G2-T006 |
| P1 conditional extensions | Connectorpage/checkpoint proposals và versionedlocators/config | Không viếtmigration trước Gate Dschemaapproval; exportaudit ưu tiênexistingaudit_log | DF-G8-T003, DF-G8-T013, DF-G8-T018 |

K hóa: scoped ROOT→run→sortedwork/link→snapshot/receipt/audit; child locks không đảo parent order. READcurrentauthority có fenceversion/revalidate ở writeboundary. Newchunk serializedrun; receiptlookup sau lock; onewinnerunique;losercomparesbinding/hashthenreceipt. CASupdates kiểm rowcount, không check-then-write không k hóa. Rollback không để counterlệchreceipts; conflict/deadlock mapbounded503/409 theo typedcontract; không retrybusinesspayloadmù.

generationordering là serverdurableversion trongconnection/scope, không dùng filemtime để thaybusinessgeneration. Chỉactivate sau đủ validation/terminalproof; oldrunreplay không advancecurrentgeneration. Rawstorewrite trước DB có thể tạo orphan khirollback: mark/referencecheck và graceperiodcleanup chỉ ownedpath;neverdeleteinflight/referencedblobs. Receiptretention≥14days theoSRS;raw/provenance independentretention; không purgeunique binding rồi tạo effect mới choCOMPLETEmissingreceipt.

Syntheticseed qua testfixtures/approvednativecommands, không copyproductiondump. Resetdemo chỉ freshnamespace với explicitresourceownership+backup;noDDL/DML/volumeaction trongG0.4C. ExistingmigrationlineagemainV31/nativeV8 không sửa oldSQLchecksum.

## Backend completion evidence

Mỗi nhóm cần unitservice tests, controllercontract tests, repositoryMySQL IT chounique/rollback/lock, concurrency/revoke và sanitized HTTP/DB/auditdiff. GateBminimumcode gồm currentusersession, gateway/serviceidentity, realnative writer+ledger, localDFcommandstore; chưa đủ prerequisites thì PARTIAL/NOT_RUN, không accept bằng mockonly. Chưa có applicationtest execution tại G0.4C.

### F02 lock-order clarification

Receipt replay dùng immutable scoped read dưới ROOT/run locks, không receipt FOR UPDATE trước work/link. Nhánh new effect giữ thứ tự ROOT → run → work/link sắp xếp → snapshot/receipt/audit; cleanup dùng cùng parent locks và giữ key/hash binding khi response hết hạn. Không đổi thứ tự khóa chuẩn để tối ưu lookup.
