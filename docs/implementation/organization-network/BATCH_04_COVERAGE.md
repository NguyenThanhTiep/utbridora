# Lượt 4 — cách đọc coverage

Biên nhận ở `outputs/organization-onboarding-batch-04-20261129` của workspace, kết quả cuối được tổng hợp sau khi các lần chạy đã kết thúc. Log lỗi và kết quả chạy lại giữ riêng; không đổi một lần chạy thất bại thành thành công. Số ca tổng hợp dùng kết quả mới nhất của từng method, có ghi phase, không cộng trùng wrapper trình duyệt với các ca bên trong.

| Phạm vi | Nhóm kiểm thử phát triển | Giới hạn bằng chứng |
| --- | --- | --- |
| B4-01 / NET-CON-01..05,07 | PartnerNetworkIT network01..04,08,15..18,20; DTO/route tests | Cạnh tranh dùng nhiều thread/transaction cùng MySQL, không phải chứng nhận hai app node production |
| B4-02 / NET-CON-06 | network01,11; BusinessModulesIT và T309WorkflowBrowserIT hồi quy điểm nối | Các harness dùng fixture riêng; không tuyên bố một tổ chức thật đã đi qua toàn bộ quy trình vận hành |
| B4-03 / QD-06, DPR activity, NET-GOV-07 | network05,12,13,19 và browser activity | Chỉ activation có proof; ba metric đếm hoãn. Fixture không là dữ liệu hoạt động thật hoặc nghiệm thu nguồn LIVE |
| B4-04 / NET-GOV-04..06,08 | network06,07,10,14,17; OrganizationOnboardingIT governance | Queue metadata khác private dossier; không cấp Admin quyền đọc toàn bộ connection hoặc tệp của mọi tổ chức |
| B4-05 / NET-UX, QD-01..05 | Browser danh bạ, network, onboarding/operations; frontend unit | Có desktop/mobile, form/version/error/redaction. Không thay usability, accessibility audit đầy đủ hoặc QA độc lập |
| B4-06 / NET-NFR | Unit; MigrationUpgradeIT, OrganizationOnboardingMigrationIT, Week4ConvergenceIT; PrivateFileServiceIT, T307SubmissionRuntimeIT, CleanTaskSubmissionBrowserIT; StudentImportIT | Database mới/nâng cấp và lineage tổng hợp riêng. Không rehearsal trên bản sao production chứa dữ liệu thật, không R31 hoặc LIVE acceptance |

`network16` kiểm hai transaction cùng tranh suất gửi thứ 10 sau 9 lần đã commit; `network17` kiểm suất case thứ 5 và accept/withdraw cạnh tranh; `network18` kiểm hai worker reminder cùng lúc và bổ sung sau mốc nhắc việc. `network19` kiểm activation timeline, recertification cùng artifact, nguồn legacy và rút ACTIVITY riêng theo audience. `network20` kiểm visibility trước lỗi khác loại tổ chức, để không dò hồ sơ chưa công bố qua mã lỗi. Kết quả cụ thể phải đọc trong receipt; tài liệu mapping này không tự gán PASS.

`CleanTaskSubmissionBrowserIT` chạy luồng sinh viên nộp hai PDF trên mobile, scanner CLEAN, tải lại giữ bộ tệp, Mentor tải đúng bytes và chấp nhận. Fixture thực tập được thiết lập riêng; ca này không chứng minh một tổ chức thật đã đi từ đăng ký đến duyệt T5 và thực tập trong cùng một hành trình. Ảnh Mentor được chụp sau chấp nhận, khi phần nhận xét phụ đang tải; ảnh không thay kết quả HTTP/DB của ca kiểm thử.

Danh bạ population dùng 1.000 projection fixture DEMO, 500 early opt-in, page 25, 8 mẫu đọc tuần tự. Đây là dữ liệu SQL tổng hợp để kiểm lọc/count/projection, không chứng minh 1.000 tổ chức đã đồng ý công bố qua workflow. Import 1.000 resume và 5.000 dòng/200 dòng không hợp lệ là kiểm toàn vẹn nghiệp vụ trong database riêng, không throughput/p95 production.

Các ca QA trong Contract/SRS niêm phong giữ NOT_RUN. Một ca symlink unit có thể bị skip trên Windows và phải được nêu đúng trong RESULT. Các điều kiện crash/restart thực, hai node, LIVE provider, môi trường Linux đầy đủ, retention/legal hold vận hành và tải production cần bằng chứng riêng; không suy từ ảnh hoặc fixture.

Những lỗi phát hiện trong lượt này được phân biệt: lỗi harness cũ chờ `/onboarding` thay vì discovery đã duyệt; selector/count quá rộng; điều kiện fault-injection audit khớp bản ghi cũ; và lỗi adapter API cũ trả action ngoài enum niêm phong. Lỗi cuối được sửa trong mã nguồn và có schema regression riêng. Không sửa bundle đã niêm phong để hợp thức hóa response sai.
