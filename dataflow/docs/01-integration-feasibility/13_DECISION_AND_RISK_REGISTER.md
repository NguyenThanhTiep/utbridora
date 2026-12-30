# G0.4A — Decision và risk register

Ngày khảo sát 23/12/2026. Phiên bản 1.0. Thiết kế mới mang trạng thái PROPOSED / NEEDS_CONFIRMATION. RUNTIME_VERIFICATION = NOT_RUN. Bằng chứng nguồn tại [Source Audit](02_UTBRIDORA_SOURCE_INTEGRATION_AUDIT.md).

## Quyết định

USER_CONFIRMED chỉ gồm phạm vi khảo sát G0.4A, 10ngày là mục tiêu, API hai chiều là hướng người dùng yêu cầu, giữ nguyên22Discovery và AI/source. Các đề xuất dưới đây đều NEEDS_CONFIRMATION. Không cần phê duyệt từng processor hoặc schema field trước khi tiếp tục nghiên cứu.

| ID | Vấn đề | Recommended PROPOSED | Alternative | Ảnh hưởng | Cost | Cần chốt trước |
|---|---|---|---|---|---|---|
| G4A-DEC-001 | Scope/giờ/ngày | Option 1 expected112h, đổi lịch nếu≤100 h | Vertical slice80h thiếu complete MVP | Không chốt tiến độ, SRS vẫn mở | 112 h tổng, không cộng thêm | G0.4B |
| G4A-DEC-002 | Kiến trúc/account | ARCH-B gateway, 1UTB login | ARCH-A separate accounts | Tăng auth/UI/setup nếu đổi | Auth14h+gateway8h shared | G0.4B |
| G4A-DEC-003 | Delegation/authority | Opaque service grants+one-use intent, current writer guard | Gateway pull-response trongoriginal userrequest, không backgroundwrite | Phải xem lại userflow nếu không chogateway/directdelivery | Trongauth/delivery packages | G0.4B/securityspike |
| G4A-DEC-004 | UTB schema/data ownership | DF12logicaltables+UTB2integrationtables | Intent in existingledger chỉ sau owner chứng minh đủ semantics | Không được giả existingledger đã chứa grants | DF12h+auth14h shared | G0.4B trước migrationdesign |
| G4A-DEC-005 | Nguồn/automation | 2independentfixturesP0, GitHubliveOption2 | LiveGitHub thay một nguồn fixture nếu grant và giờ đủ | Demo liveInternet dependency | Source10hP0, 18 hOption2 | G0.4B |
| G4A-DEC-006 | Report lifecycle/gate | DRAFTdelivery+reviewfeedbackP0, submit/revisionnativeUTB | Delegatedsubmit/resubmitOption2 | Cần thêm explicitconsenttests nếu mở scope | Delivery12hP0, 16 hOption2 | G0.4B |
| G4A-DEC-007 | Quality/replay/retention | Fixed18rules, authenticatedreasonrequest, immutableversions, syntheticretention | Operatorconsole sau này | Không bypassaudit quaNiFi UI | Quality8h+replay4h shared | G0.4B |
| G4A-DEC-008 | Runtime/demo/AI | Localisolatedruntime sau giao việc, không AI mới, Word/Jira/SSOextrasdefer | ExtendedOption3 | Không có runtimeevidence thì chưa accept integration | QA12+docs6+buffer12hOption1 | G0.4B và runtime task |

## Rủi ro có chủ sở hữu dự kiến

| ID | Cause / dấu hiệu | Khả năng / ảnh hưởng | Mitigation / recovery | Owner / gate |
|---|---|---|---|---|
| G4A-RISK-001 |Current actor adapter không giữ được context guard |UNKNOWN/Cao |Spikeexistingwriter, currentSubject, selectedassignment; không fake admin principal |UTB owner/security, G0.4B |
| G4A-RISK-002 |Scope112h lớn hơn100h |Cao/Cao |Actualcapacity, cut6–10 h vẫn chưa fit80h, đổi lịch hoặc vertical slice claim |Chủ dự án, scopegate |
| G4A-RISK-003 |NiFi/RAM chưa đo, CIMdenied |UNKNOWN/Cao |Isolatedspike, heap/queuebounded, không dừng AI |Dev, runtimegate |
| G4A-RISK-004 |Report state bị hiểu như approve/requestchanges |Có evidence/Cao |Chỉ 3enum, reviewcomment/revision đúng state, CAS |BA/UTB owner, contractgate |
| G4A-RISK-005 |Servicegrant quá rộng, clientclaimsactor |Trung bình/Cao |Currentcaseguards, intentboundactor/action/snapshot, denywrongtenant |Security, negativeTC |
| G4A-RISK-006 |LostACK và double confirm |Trung bình/Cao |Samekey/requesthash, ledger+intentatomic, currentauthorizebeforelookup |Dev, concurrencyTC |
| G4A-RISK-007 |Git/Jiraquota/quyền/privatePII |UNKNOWN/Cao |Metadataonly, scopedgrant, fixturefallback, không production data |Sourceowner, connectorgate |
| G4A-RISK-008 |Replay UI không reason hoặc source expired |Trung bình/Cao |RequestIDrequired, businessaudit trước dispatch, MISSING_CONTENT |Operator, TCreplay |
| G4A-RISK-009 |AIparallelmerge drift |Đã quan sát/Cao |Additiveintegrationpackage, preserveDTO, readtargetSHAfresh trước merge |UTB/AIowner, releasegate |
| G4A-RISK-010 |Sourceerrors/fieldcoercion làm mất lineage |Trung bình/Cao |Raw+locator trước parse, wholefile/rowerror riêng, recordversionstable |Dataengineer, parserTC |
| G4A-RISK-011 |Feedback stale hoặc Mentor đổi |Trung bình/Cao |Pollrevision/version, currentgrant recheck, không coi feedback cache quyền |UTB/DFowner, feedbackTC |
| G4A-RISK-012 |Docsidentifiercorruption |Đã quan sát/Trung bình |ExactSHA/IDs trongcode, ràR13, không global spacing formatter |Docauditor, QA |

Rủi ro runtime chưa được đóng bằng tài liệu. Không dùng bảng này làm quyền triển khai hiện tại.

