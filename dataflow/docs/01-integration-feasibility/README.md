# G0.4A — Integration Feasibility v1.0

Ngày khảo sát 23/12/2026. Phiên bản 1.0. Thiết kế mới mang trạng thái PROPOSED / NEEDS_CONFIRMATION. RUNTIME_VERIFICATION = NOT_RUN. Bằng chứng nguồn tại [Source Audit](02_UTBRIDORA_SOURCE_INTEGRATION_AUDIT.md).

## Mục tiêu và trạng thái

G0.4A khảo sát API hai chiều, authentication, NiFi automation và khả thi10ngày. Baseline DataFlow `e5b2cc25ab62a050882fee15291412c9a5ab6f0f`, branch `feature/utb-dataflow`. Discovery v1.1 là immutable research input. RUNTIME_VERIFICATION=NOT_RUN, USER_APPROVAL=PENDING, IMPLEMENTATION=NOT_STARTED.

## Mục lục16tài liệu

- [00_EXECUTIVE_DECISION_SUMMARY.md](00_EXECUTIVE_DECISION_SUMMARY.md)
- [01_BASELINE_AND_CHANGE_ANALYSIS.md](01_BASELINE_AND_CHANGE_ANALYSIS.md)
- [02_UTBRIDORA_SOURCE_INTEGRATION_AUDIT.md](02_UTBRIDORA_SOURCE_INTEGRATION_AUDIT.md)
- [03_BIDIRECTIONAL_API_MATRIX.md](03_BIDIRECTIONAL_API_MATRIX.md)
- [04_AUTH_IDENTITY_AND_PERMISSION_OPTIONS.md](04_AUTH_IDENTITY_AND_PERMISSION_OPTIONS.md)
- [05_NIFI_AUTOMATION_FEASIBILITY.md](05_NIFI_AUTOMATION_FEASIBILITY.md)
- [06_EXTERNAL_CONNECTORS_ASSESSMENT.md](06_EXTERNAL_CONNECTORS_ASSESSMENT.md)
- [07_DATA_QUALITY_AND_RECONCILIATION.md](07_DATA_QUALITY_AND_RECONCILIATION.md)
- [08_ARCHITECTURE_AND_DATA_OWNERSHIP.md](08_ARCHITECTURE_AND_DATA_OWNERSHIP.md)
- [09_ROLE_AND_END_TO_END_WORKFLOWS.md](09_ROLE_AND_END_TO_END_WORKFLOWS.md)
- [10_AI_OVERLAP_AND_MERGE_RISK.md](10_AI_OVERLAP_AND_MERGE_RISK.md)
- [11_TEN_DAY_MVP_FEASIBILITY.md](11_TEN_DAY_MVP_FEASIBILITY.md)
- [12_DEMO_AND_DEFENSE_STRATEGY.md](12_DEMO_AND_DEFENSE_STRATEGY.md)
- [13_DECISION_AND_RISK_REGISTER.md](13_DECISION_AND_RISK_REGISTER.md)
- [14_G04A_AUDIT_RESULT.md](14_G04A_AUDIT_RESULT.md)

## Thứ tự đọc và quy ước

Summary→API Matrix→Auth→NiFi→Architecture→MVP→Decision Register→Audit. G4A-EVD dùng register source ở 02, G4A-API dùng03, G4A-FEAT dùng10, G4A-SC dùng09, G4A-GAP dùng07, G4A-DEC/G4A-RISK dùng13. PIPE-001–010 là catalogue logic G0.4A, không có nghĩa tương ứng số PIPE Discovery. Sources DATAFLOW_BASELINE/AI_WORKING_TREE_READ_ONLY/DISCOVERY_V1_1/USER_REQUIREMENT/OFFICIAL_DOCUMENTATION/DESIGN_PROPOSAL/ASSUMPTION. Implementation IMPLEMENTED/PARTIAL/PLANNED/NOT_FOUND/UNKNOWN. Verification CODE_VERIFIED/TEST_PRESENT/TEST_RESULT_REPORTED/RUNTIME_VERIFIED/MOCK_ONLY/NEEDS_VERIFICATION. Proposal chưa USER_CONFIRMED.

## Kết luận đang khuyến nghị

ARCH-B gateway dùng session UTB, DF backend/database riêng.24existingoperations được đánh giá, 7proposedfamilies mới.12DFlogicaltables+2UTBintegrationtables đề xuất. NiFi2processgroupsP0, 10 logicalPIPE. Option1best83/expected112/worst192h. Các capacity40/60/80/100 h đều chưa đủ expected scope, actual giờ/ngày UNKNOWN.8 decisiongroups cần phản biện.

## Phạm vi kiểm chứng và tiếp tục

Đã đọc22Discovery và 81selectedsource observations. Không Git AI, không secret/provider/APIbusiness/runtime. G5AI workingcode/progress mới được đối chiếu, không merge vào baseline. RAMquery bị chặn, không nâng quyền. Mọi sơ đồ cần ghi MERMAID_RENDER_NOT_VERIFIED khi chưa có parser/render thật.

Khi chuyển phiên, đọc Audit và Evidence trước, rà checkpoint và hash thay vì quét lại repository. G0.4B chỉ bắt đầu sau user/independentreview cho phép, actualcapacity rõ và decision blocking được xử lý. G0.4A kết thúc tại16Markdown trong thư mục này. Không tạo ZIP, G0.4B/G0.4C/SRS/sourcecode chưa bắt đầu.

