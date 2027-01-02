# 05. Vai trò, quyền và phạm vi

> Audit source ngày 20/12/2026, HEAD `c4468edfbfa7e43c49b0ef5207b03b2a94d6c8d2`. Chưa triển khai. Trạng thái runtime/DB/provider thật được ghi riêng là UNVERIFIED.


## Nguyên tắc

Role hiển thị không thay permission catalog và current subject. Chính sách kiểm account ACTIVE/securityVersion, membership active/org hợp lệ, grant/mandate/delegation còn hạn, đúng trường–doanh nghiệp–kỳ–nhóm–case và source status. Header/browser selection chỉ là selector. Không cấp Admin để đi tắt. `src/main/java/vn/utbridora/auth/authorization/AuthorizationPolicy.java:43` — `AuthorizationPolicy.holdOrganization`; `src/main/java/vn/utbridora/auth/modules/internship/infrastructure/WorkspaceAuthority.java:66` — `WorkspaceAuthority.requireMentor`; `src/main/java/vn/utbridora/auth/screening/ScreeningAuthority.java:24` — `ScreeningAuthority.can`; `src/main/java/vn/utbridora/auth/freelance/FreelanceAuthority.java:6` — `FreelanceAuthority`.


| Tính năng / người xử lý | Ranh giới quyền phải dùng | Dữ liệu tối thiểu gửi provider |
| --- | --- | --- |
| AI-01 — Tạo nhu cầu thực tập | cooperation:enterprise:create + account/membership/org hiện hành; giữ DemandService.authorize và references.validate; endpoint mới cần đăng ký authenticated route trong SecurityConfig. | DTO được phép từ source loader; alias case/member; bỏ tên, email, mã, URL riêng và secret; không gửi entity/raw SQL rows |
| AI-02 — Kế hoạch tuyển chọn, đề và phỏng vấn | SCREENING_MANAGE cho kế hoạch; SCREENING_TEMPLATE_MANAGE cho mẫu; INTERVIEW/ASSESS theo grant và root mandate hợp lệ. Không dùng nhãn người phụ trách chung để cấp mọi quyền. | DTO được phép từ source loader; alias case/member; bỏ tên, email, mã, URL riêng và secret; không gửi entity/raw SQL rows |
| AI-03 — Thiết lập đợt và phân nhóm HR | HR hiện hành đúng enterprise/school/term + t3:cohorts:manage; Mentor chỉ được gợi ý trong dữ liệu HR có quyền đọc; không tự tạo grant/lời mời. | Đếm/chia/lịch bằng Java; chỉ diễn đạt nếu cần, không gửi roster nguyên văn |
| AI-04 — Lộ trình và chia công việc Mentor | Mentor đúng group/case, internship:enterprise:task_write và chain còn hiệu lực; HR chỉ preview/chuyển đề xuất. Mỗi case kiểm riêng ở createTask. | DTO được phép từ source loader; alias case/member; bỏ tên, email, mã, URL riêng và secret; không gửi entity/raw SQL rows |
| AI-05 — Trợ lý cá nhân và báo cáo tuần sinh viên | Self + quyền student submission/workspace theo case/placement hiện hành; dùng lại report/case policies, không chỉ kiểm student_user_id. | DTO được phép từ source loader; alias case/member; bỏ tên, email, mã, URL riêng và secret; không gửi entity/raw SQL rows |
| AI-06 — Điều phối quy trình và bước tiếp theo | Dùng lại policy của mỗi resource và mutation; AI-06 không cấp quyền. Backend từ chối resource ngoài phạm vi theo mẫu 403/404 hiện hành. | Không cần provider cho lựa chọn action |
| AI-07 — Trợ lý quản lý dự án Freelance | Enterprise FREELANCE_PROJECT_MANAGE theo mandate/grant; school PROJECT_REVIEW theo term và no-interest; student enrolled/self/consent đúng application/agreement. Không dùng role string từ body. | DTO được phép từ source loader; alias case/member; bỏ tên, email, mã, URL riêng và secret; không gửi entity/raw SQL rows |


## Sai khác phải sửa trước mở rộng

F01 là P0: AiWorkflowAssistService hiện so selected Mentor group với group bài nộp/report; chưa dùng đủ CoreSubmissionAccess.requireReview và WeeklyReportAccessAdapter. authority.selected đã kiểm chain hiện hành, nhưng đúng group vẫn có thể không đúng case scope, quyền ghi hoặc version/state đích. `src/main/java/vn/utbridora/auth/modules/internship/ai/AiWorkflowAssistService.java:152` — `AiWorkflowAssistService.submissionReviewDraft`; `src/main/java/vn/utbridora/auth/modules/internship/ai/AiWorkflowAssistService.java:233` — `AiWorkflowAssistService.weeklyReportReviewDraft`; `src/main/java/vn/utbridora/auth/modules/internship/infrastructure/CoreSubmissionAccess.java:53` — `CoreSubmissionAccess.requireReview`; `src/main/java/vn/utbridora/auth/modules/internship/infrastructure/WeeklyReportAccessAdapter.java:47` — `WeeklyReportAccessAdapter.isCurrentMentor`; `src/main/java/vn/utbridora/auth/modules/internship/infrastructure/WorkspaceAuthority.java:66` — `WorkspaceAuthority.requireMentor`.

PROPOSED: source loader dùng lại policy read/review canonical, trả projection tối thiểu bên trong transaction ngắn. Gọi provider sau khi thả khóa; khi áp dụng/ghi vẫn xác thực lại và kiểm version. Không giữ transaction DB trong 20 giây chờ model, không cache quyền từ lúc preview như quyền ghi vĩnh viễn.

AI-02 phải tách MANAGE, TEMPLATE_MANAGE, INTERVIEW, ASSESS. Template view có thể được học viên đọc khi điều kiện attempt hợp lệ; không nhét đáp án vào instructions/criteria dùng chung (`src/main/java/vn/utbridora/auth/screening/ScreeningTemplates.java:12` — `ScreeningTemplates`).

Freelance school review cần đúng term, quyền PROJECT_REVIEW và no-interest; student cần enrollment/self/consent. Không dùng quyền screening thực tập cho Freelance (`src/main/java/vn/utbridora/auth/freelance/FreelanceAuthority.java:6` — `FreelanceAuthority`). Hồ sơ/academic labels phải đi qua field mask/consent hiện hành; không lấy displayName/email từ account làm fallback vô điều kiện.

## Ma trận test quyền bắt buộc — PROPOSED


| Tình huống | Kết quả mong đợi |
| --- | --- |
| Chưa đăng nhập/stale principal | 401 hoặc semantics hiện hành; không gọi provider |
| Đúng role nhưng thiếu permission/mandate/delegation | 403/404; không lấy dữ liệu nhạy cảm |
| Mentor cùng group nhưng khác case được phân công | Từ chối trước dựng prompt |
| Header org/context không thuộc actor | Từ chối, không đổi scope theo body |
| Revoke/hết hạn khi chờ provider | Không áp dụng dữ liệu cũ; mutation từ chối và UI đóng projection |
| Source bản nộp/report cũ, term đóng, placement không còn hợp lệ | Theo canonical state/version guard |
| HR gọi task commit hoặc student gọi review | Từ chối, không ghi task/review |
| Admin kỹ thuật không có grant business | Không tự được quyền đọc/ghi nghiệp vụ |
| Đọc template/đáp án hoặc draft project ngoài quyền | Không trả nội dung bí mật/phiên bản chưa được phép |
| Retry sau revoke với key cũ | Recheck current authority trước trả kết quả ledger có dữ liệu |


Đây là ca cần bổ sung/kiểm lại, không phải kết quả test đã chạy. Không xác minh quyền sáu tài khoản runtime trong audit và không xuất danh tính/tài khoản mẫu thật.
