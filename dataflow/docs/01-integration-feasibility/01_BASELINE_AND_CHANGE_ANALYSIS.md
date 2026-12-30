# G0.4A — Baseline và change analysis

Ngày khảo sát 23/12/2026. Phiên bản 1.0. Thiết kế mới mang trạng thái PROPOSED / NEEDS_CONFIRMATION. RUNTIME_VERIFICATION = NOT_RUN. Bằng chứng nguồn tại [Source Audit](02_UTBRIDORA_SOURCE_INTEGRATION_AUDIT.md).

## Preflight và baseline

Workspace/root `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow`, branch `feature/utb-dataflow`, HEAD `e5b2cc25ab62a050882fee15291412c9a5ab6f0f` đúng baseline. Git ban đầu chỉ 22Discovery untracked, không tracked modifications. Thư mục đầu ra chưa tồn tại, các ancestor tới D drive được kiểm không reparse point. Writable root bao gồm worktree này. Không test ghi tạm ngoài phạm vi.

Đã đọc đủ 22 file UTF-8. Catalogue đối chiếu126EVD, 93fingerprint, 40FEAT, 42existingAPI, 10DFlogicaltables, 28requirements(4BR+18FR+6NFR), 12rules, 16 TC, 25 risk, 23 decision. Số liệu lịch sử không mô tả source hiện tại. Full bytes Discovery được giữ và hash trước/sau để chứng minh bất biến.

## Thay đổi hướng sản phẩm

| Trước G0.4A | Hướng mới USER_REQUIREMENT | Phân tích |
|---|---|---|
| A file handoff, PDF+JSON |API report delivery và feedback hai chiều |R16 chuyển sang gate HTTP/services thật, export không thay gate |
| Demo account/grants riêng |Giảm duplicate account/login |Gateway dùng session UTB, newintegrationgrants, intents cần storage |
|100/114/142 h cho scope cũ |10ngày, giờ/ngày UNKNOWN |Re-estimate từ packages mới, không tái dùng tổng cũ |
|AI-07 PLANNED, progressG5pending |AI working đã có G5/codeFreelance |Refresh evidence và merge risk, không depend AIunmerged |
|API-109 proposed |Vẫn chưa source triển khai |G4A-API-027 là thiết kế kế thừa atomic ingest |

## R13 đính chính Discovery, không sửa bản cũ

Đã kiểm định danh trong22file.93fingerprint cells đúng64hex ởregister. Tuy nhiên20_G03_AUDIT_RESULT.md dòng7 có hai SHA40 bị chèn khoảng trắng. Đây là lỗi biên tập phiên trước, khẳng định QA identifier integrity trước đây chưa đủ rộng. Không dùng kết quả 93fingerprint hợp lệ để suy mọi commit/source path trong prose đều đúng.

| File / line | Chuỗi lỗi | Đính chính | Bằng chứng |
|---|---|---|---|
|20_G03_AUDIT_RESULT.md:7 |Baseline SHA bị tách ký tự | `e5b2cc25ab62a050882fee15291412c9a5ab6f0f` |Git rev-parse HEAD hiện tại khớp exact40hex |
|20_G03_AUDIT_RESULT.md:7 |AI historical SHA bị tách | `31dd38dfedada2aad895338b2126de8e8c190622` |Discovery Evidence Register header, không xác nhận HEAD AI hiện tại |
| 00_EXECUTIVE_SUMMARY.md:10 | `G4 C.1` | `G4C.1` | USER_REQUIREMENT R13 + spelling chính thức và source G4A-EVD-054/055 nếu liên quan G4C |
| 00_EXECUTIVE_SUMMARY.md:10 | `G3 A.3` | `G3A.3` | USER_REQUIREMENT R13 + spelling chính thức và source G4A-EVD-054/055 nếu liên quan G4C |
| 01_SOURCE_AND_EVIDENCE_REGISTER.md:276 | `G4 C.1` | `G4C.1` | USER_REQUIREMENT R13 + spelling chính thức và source G4A-EVD-054/055 nếu liên quan G4C |
| 01_SOURCE_AND_EVIDENCE_REGISTER.md:285 | `ai-v3-g4 c 1-20261222-r 1` | `ai-v3-g4c1-20261222-r1` | USER_REQUIREMENT R13 + spelling chính thức và source G4A-EVD-054/055 nếu liên quan G4C |
| 01_SOURCE_AND_EVIDENCE_REGISTER.md:302 | `USER_CON TEXT` | `USER_CONTEXT` | USER_REQUIREMENT R13 + spelling chính thức và source G4A-EVD-054/055 nếu liên quan G4C |
| 04_AI_FEATURE_AUDIT.md:118 | `G4 C.1` | `G4C.1` | USER_REQUIREMENT R13 + spelling chính thức và source G4A-EVD-054/055 nếu liên quan G4C |
| 09_NIFI_FEASIBILITY_AND_PIPELINES.md:43 | `exact ly-once` | `exactly-once` | USER_REQUIREMENT R13 + spelling chính thức và source G4A-EVD-054/055 nếu liên quan G4C |
| 09_NIFI_FEASIBILITY_AND_PIPELINES.md:76 | `exact ly-once` | `exactly-once` | USER_REQUIREMENT R13 + spelling chính thức và source G4A-EVD-054/055 nếu liên quan G4C |
| README.md:48 | `USER_CON TEXT` | `USER_CONTEXT` | USER_REQUIREMENT R13 + spelling chính thức và source G4A-EVD-054/055 nếu liên quan G4C |

Known exact identifier errors liệt kê theo lần xuất hiện. Các cụm prose thiếu khoảng cách khác là editorial debt, không dùng chúng để suy endpoint/class mới. Trong bộ mới mọi SHA nằm nguyên trong inline code, đối chiếu chữ số với nguồn. Không thực hiện global formatter lên hashes/paths/technical IDs.

## R14–R16

R14 giải bằng authenticated replay request có reason qua gateway/CLI và API-030, trước khi NiFi dispatch. R15 giải bằng12bảng DF+2bảng UTB đề xuất, account/session vẫn UTB. R16 thay PDF handoff bằng scoped context→confirmed draft delivery→Mentor review→feedback mirror và receipt/correlation/version checks. Các thiết kế chờ duyệt, gate runtime NOT_RUN. Chi tiết tương ứng tại[NiFi](05_NIFI_AUTOMATION_FEASIBILITY.md),[Auth](04_AUTH_IDENTITY_AND_PERMISSION_OPTIONS.md),[Workflows](09_ROLE_AND_END_TO_END_WORKFLOWS.md).

