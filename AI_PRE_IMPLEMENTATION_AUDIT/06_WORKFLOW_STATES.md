# 06. Trạng thái và chuyển tiếp

> Audit source ngày 20/12/2026, HEAD `c4468edfbfa7e43c49b0ef5207b03b2a94d6c8d2`. Chưa triển khai. Trạng thái runtime/DB/provider thật được ghi riêng là UNVERIFIED.


## Luồng hiện có và điểm AI được phép đứng


| Miền | Trạng thái/chuyển tiếp có trong source | Điều kiện và AI |
| --- | --- | --- |
| Nhu cầu | DRAFT/READY cùng lifecycle REOPEN/SOFT_DELETE/RESTORE | create/update giữ revision/version; AI chỉ draft, submit-with-cooperation vẫn qua nghiệp vụ. `src/main/java/vn/utbridora/auth/modules/cooperation/application/DemandService.java:40` — `DemandService.create` |
| Hợp tác | SUBMITTED/NEEDS_CHANGES/APPROVED và các trạng thái đóng theo service | Screening chỉ mở khi cooperation APPROVED và term ACTIVE; không coi demand draft là được tuyển chọn. `src/main/java/vn/utbridora/auth/screening/ScreeningPlans.java:78` — `ScreeningPlans.validate` |
| Screening plan | DRAFT → PUBLISHED → CLOSED; tối đa 5 round | WRITTEN cần template PUBLISHED, deadline activity+30 phút, mode EACH_ROUND/AUTO/MANAGER. `src/main/java/vn/utbridora/auth/screening/ScreeningPlans.java:14` — `ScreeningPlans`; `src/main/java/vn/utbridora/auth/screening/ScreeningProgression.java:15` — `ScreeningProgression` |
| Screening case/attempt | Invitation/confirmation → hoạt động INTERVIEW hoặc WRITTEN → kết quả draft → RESULT_PUBLISHED; có declined/withdrawn/expired/cancelled | Chi tiết biến thể ở ScreeningCases/Assessments/Results/Progression; AI không tự phát hành kết quả. `src/main/java/vn/utbridora/auth/screening/ScreeningProgression.java:15` — `ScreeningProgression` |
| Nhóm HR | Chưa nhóm → preview có plan/version/expiry → confirm tạo nhóm; add/move riêng | Preview không cấp grant hoặc nhận Mentor. Stale/expired phải tính lại. `src/main/java/vn/utbridora/auth/modules/internship/infrastructure/WorkspaceRuntime.java:122` — `WorkspaceRuntime.preview`; `src/main/java/vn/utbridora/auth/modules/internship/infrastructure/WorkspaceRuntime.java:143` — `WorkspaceRuntime.confirm` |
| Task assignment | NEW → IN_PROGRESS → SUBMITTED → COMPLETED hoặc REVISION_REQUIRED; REVISION_REQUIRED → IN_PROGRESS → SUBMITTED | Start chỉ NEW/REVISION_REQUIRED, submit chỉ IN_PROGRESS; review đúng current submission và SUBMITTED. `src/main/java/vn/utbridora/auth/modules/internship/infrastructure/WorkspaceTaskActions.java:21` — `WorkspaceTaskActions.start`; `src/main/java/vn/utbridora/auth/modules/internship/domain/SubmissionPolicy.java:52` — `SubmissionPolicy.requireReview` |
| Báo cáo tuần | DRAFT → SUBMITTED → REVIEWED; revise qua phiên bản | Tuần là Monday trong kỳ; due canonical weekStart+8 ngày 23:59:59 VN. Không đổi thành thứ Sáu chỉ vì lịch dự kiến. `src/main/java/vn/utbridora/auth/modules/internship/domain/WeeklyReportPolicy.java:63` — `WeeklyReportPolicy.dueAt` |
| Đóng case | Readiness dựa task/report/evaluation/end date và trạng thái nguồn | Không kết luận sẵn sàng từ một page hoặc từ câu trả lời mô hình. `src/main/java/vn/utbridora/auth/modules/internship/infrastructure/CaseClosureService.java:22` — `CaseClosureService` |
| Freelance project revision | DRAFT → UNDER_REVIEW → APPROVED/NEEDS_CHANGES/REJECTED → PUBLISHED theo quyền; thay đổi qua successor revision | Gợi ý review phải gắn đúng revision được trường đọc; không tự publish. `src/main/java/vn/utbridora/auth/freelance/FreelanceProjects.java:5` — `FreelanceProjects` |
| Freelance agreement | ACTIVE → DELIVERED → ACCEPTED → CLOSED; yêu cầu sửa về REVISION_REQUIRED; nộp sửa được từ REVISION_REQUIRED | Khác task thực tập: không bắt buộc start IN_PROGRESS trước nộp lại. Nghiệm thu đúng latest delivery và mốc. `src/main/java/vn/utbridora/auth/freelance/FreelanceDeliveries.java:18` — `FreelanceDeliveries.submit` |


Các liệt kê là điểm trọng tâm source, không phải toàn bộ automaton thay thế code. API expiry/cancellation/no-show/correction/handover còn kiểm gate riêng. Khi có mâu thuẫn ưu tiên canonical policy/contract đã duyệt, ghi câu hỏi thay vì tự đổi nghiệp vụ.

## Gợi ý nháp — PROPOSED, không phải bảng trạng thái mới

Yêu cầu gợi ý → kiểm quyền + source version → provider hoặc quy tắc local → validate → preview → người dùng chọn áp dụng → canonical mutation kiểm lại. Hủy/timeout/lỗi giữ form; kết quả muộn không khớp context bị bỏ. Read-only next-actions không tự chuyển bất kỳ state nào.

## Ca chuyển tiếp cần chứng minh

Không được submit task từ NEW/REVISION_REQUIRED trực tiếp; được submit Freelance bản sửa trực tiếp. Review bản nộp cũ phải STALE_SUBMISSION; version lệch phải conflict. Task/report COMPLETED/REVIEWED không tự mở lại khi sinh lại gợi ý. Đổi nhóm/thu hồi assignment không cấp quyền theo group cũ nếu thiếu handover canonical. Kế hoạch chưa phát hành không mời ứng viên bằng action AI. Mốc Freelance trước chưa ACCEPT không nhảy mốc sau.

F02/F03/F04 là rủi ro trước lifecycle chuẩn: nội dung nháp sai, lựa chọn thay đổi hoặc retry thành thao tác mới. Giữ các state machine hiện tại khi sửa thay vì tạo state AI song song.
