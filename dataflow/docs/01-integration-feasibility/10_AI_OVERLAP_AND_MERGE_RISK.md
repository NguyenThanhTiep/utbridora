# G0.4A — AI overlap và merge risk

Ngày khảo sát 23/12/2026. Phiên bản 1.0. Thiết kế mới mang trạng thái PROPOSED / NEEDS_CONFIRMATION. RUNTIME_VERIFICATION = NOT_RUN. Bằng chứng nguồn tại [Source Audit](02_UTBRIDORA_SOURCE_INTEGRATION_AUDIT.md).

## Delta quan sát ngày23/12/2026

G4A-EVD-064 progress hiện có 144dòng, nêu G5 PASS kỹ thuật và 391cases theo lời khai, không parse raw attribution mới nên TEST_RESULT_REPORTED. Source FreelanceAiController/FreelanceAiDrafts có draft, validate-context, next-actions/resolve qua feature flag,G4A-EVD-080/081. Vì vậy AI-07 không còn được giữ PLANNED trên toàn AI working như Discovery. Phạm vi G5 source đọc chỉ hai class và progress, provider/runtime đầy đủ UNKNOWN. Không gọi AI provider.

WeeklyReportController và WeeklyReportService AI working có SHA khớp baseline ở G4A-EVD-060/061 so G4A-EVD-001/004. WeeklyDraftTimeline vẫn Java local-db, khác baseline AiWorkflowAssistService tổng hợp current task states. Checklist/next-actions/preview/review access đã đọc G4A-EVD-054–059/062/063. Đây là snapshot source, không suy mọi file AI unchanged.

| Feature ID / năng lực | UTB / AI hiện hữu | DataFlow đề xuất | Overlap / action | Evidence / conflict risk |
|---|---|---|---|---|
| G4A-FEAT-001 Report workflow |Report writer/revision/review hiện hữu |Chỉ delivery và feedback |HIGH REUSE |G4A-EVD-001–008, mergeReportDtos/ReportJson |
| G4A-FEAT-002 Weekly draft |Java internal task/event summary |External evidence chuẩn hóa+selected values |MEDIUM INTEGRATE |G4A-EVD-034/054/055, không đổi timelineP0 |
| G4A-FEAT-003 Checklist |AI working model/fallback/checklistUI |Không engine checklist riêng |HIGH REUSE |G4A-EVD-056/058 |
| G4A-FEAT-004 Next steps |Java rules/current scope |Hiển thị sync/error action riêng |MEDIUM KEEP |G4A-EVD-059/064, không route business do LLM |
| G4A-FEAT-005 Mentor assistance |AIreview preview guarded |Mentor review chính thức UTB |HIGH REUSE |G4A-EVD-057, không auto submit comment |
| G4A-FEAT-006 Progress |Task states/AIplanning progress |Coverage/dataquality, cấm proxy productivity |MEDIUM EXTEND |G4A-EVD-035/047, không chấm điểm theo commits |
| G4A-FEAT-007 Evidence |Files/metadata/current scope |Many-to-many source/result/work/snapshot |LOW KEEP |G4A-EVD-011/028/054, không file AI đọc ngầm |
| G4A-FEAT-008 Integration |Session APIs, không DF service grant |Gateway/intents/delivery/feedback |LOW EXTEND |G4A-EVD-014/015/068 |
| G4A-FEAT-009 New AI DF |Chưa có nhu cầu độc lập chứng minh |Hoãn model/gateway/prompt riêng |HIGH DEFER |G4A-EVD-054/055/083 |
| G4A-FEAT-010 Freelance |G5workingcode mới có |Không thuộc evidenceMVP |LOW DEFER |G4A-EVD-064/080/081 |

## File conflict và cách giảm

SecurityConfig.java, WeeklyReportController.java, WeeklyReportCommands.java, ReportDtos.java, ReportJson.java, StudentWeeklyReports.tsx, routing/menu/APIclient là các điểm có khả năng cùng sửa. Chỉ là đánh giá từ dependency, không chạy Gitdiff AI. Thêm integration package/controllers/facades độc lập, không đổi DTO report canonical hoặc class AI SQL-coupled. Rà owner/merge trên target commit mới trước implementation, không merge AIuncommitted để có checklist/weeklydraft. Baseline report workflow đủ để MVP hoạt động.

Gateway/menu entry vẫn cần coordinated release và auth tests. Tách migration mới khỏi file Flyway đã áp dụng, không sửa checksum cũ. Regression cần report lifecycle/concurrency/guard/CSRF và AI contract gần vùng thay đổi, không gọi provider thật để chứng minh DataFlow. Nhiệm vụ này không ghi AI/source application. Không suy toàn bộ AI giữ nguyên chỉ từ hai SHA trùng baseline.

## Drift đồng thời được kiểm tra lại

Kiểm hash cuối phát hiện G4A-EVD-054 WeeklyDraftTimeline.java thay117→119dòng,thêm observed-time cutoff và loại event tương lai. G4A-EVD-063 StudentWeeklyReports.tsx vẫn200dòng,thay cách cung cấp weeklyDraftError vào preview hook. Đã đọc lại đúng2file và refresh hash/line trong register. Cảhai vẫn là Java timeline/preview nội bộ,không có external evidence ingest mới trong phần thay đổi. Kết luận không phụ thuộc AIunmerged vẫn giữ. Không ghi/sửa lại source đang thay đổi. Các source khác trong tập đã chọn khớp hash lúc kiểm,không khẳng định toànAI bất biến.

