# 10. Baseline thực tế

> Audit source ngày 20/12/2026, HEAD `c4468edfbfa7e43c49b0ef5207b03b2a94d6c8d2`. Chưa triển khai. Trạng thái runtime/DB/provider thật được ghi riêng là UNVERIFIED.


## Cách ly và bảo toàn

Snapshot tạm trong AI_PRE_IMPLEMENTATION_AUDIT/_isolated chỉ lấy file Git-tracked cần build/test, không lấy .env, private properties, key, DB dump hay dữ liệu runtime. Output build/test vào snapshot/evidence; node_modules mượn dependency có sẵn qua junction từng package, cache output riêng. Child process bỏ biến môi trường cấu hình dịch vụ/AI/DB/proxy kế thừa, chọn provider fallback và proxy loopback không có backend. Không khởi động Spring/MySQL/Docker, migrate, seed, import, mail hay paid AI.

Browser fixtures đã đọc harness: mọi /api/v1 request được mock, Vite dùng port loopback riêng do runner chọn và fallback API tới port không phục vụ. Không dùng cổng/app đang chạy. Đây là browser thật với dữ liệu giả và HTTP mock, không phải E2E backend. Sau 22 dòng ok, runner không thoát sạch trong vài phút; đã ngắt phiên tool (exit 1), không có JUnit summary bình thường. Kết quả cả lượt là INCOMPLETE, không suy các dòng ok thành suite PASS; cần kiểm lại harness/teardown trên môi trường phù hợp.

Maven chạy offline với settings mirror hiện có và strict checksums, chỉ chọn năm suite unit/policy/mock; build bị chặn trước test. Không đổi version, permission cache, assertion hoặc dùng JAR từ target cũ để lách lỗi. Lần compile diagnosis chỉ nhằm lấy nguyên nhân AccessDeniedException; không phải một lượt test pass.

## Lệnh và kết quả


| Kiểm tra | Kết quả | Lệnh đã chạy | Giới hạn bằng chứng | Log trong evidence/ |
| --- | --- | --- | --- | --- |
| Frontend production build + app/test typecheck | PASS | npm.cmd run build | exit 0; TypeScript app + typecheck:tests + Vite; cảnh báo chunk >500 kB | FRONTEND_BUILD.log |
| Frontend unit logic | PASS | npm.cmd run test:unit | 118 passed; exit 0; không chạy browser nghiệp vụ/provider/DB | FRONTEND_UNIT_TESTS.log |
| Browser fixture hiện có | INCOMPLETE / RUNNER INTERRUPTED | playwright test screening-rounds.ui.spec.ts freelance-delivery.ui.spec.ts | 22 ca ghi nhận ok, 0 ca fail quan sát được; chưa có summary bình thường. Tool trả exit 1 sau khi ngắt runner không thoát sạch; không đánh dấu PASS. Chromium/UI thật, HTTP nghiệp vụ mock. | BROWSER_FIXTURES.log |
| Java selected tests | BLOCKED / NOT EXECUTED | mvnw.cmd -o --settings scripts/ci/maven-settings.xml --strict-checksums -Dmaven.repo.local=<existing-local-cache> -Dtest=AiWorkflowAssistServiceTest,TaskPlanAnonymizerTest,SubmissionPolicyTest,WeeklyReportPolicyTest,CohortGroupPolicyTest test | exit 1; compile dừng ở dependency JAR; chưa chạy assertion Java | JAVA_SELECTED_TESTS.log |
| Java compile diagnosis | FAIL môi trường | mvnw.cmd -o -e --settings scripts/ci/maven-settings.xml --strict-checksums -Dmaven.repo.local=<existing-local-cache> -DskipTests compile | exit 1; AccessDeniedException với spring-web-7.0.10.jar trong Maven cache | JAVA_COMPILE_DIAGNOSIS.log |
| MySQL integration / Flyway migrate | NOT RUN | Không chạy | Không có DB/daemon riêng được kiểm chứng an toàn; không dùng DB đang sử dụng | — |
| Full npm run test:internship, runtime screening/Freelance, Codecept | NOT RUN | Không chạy | Một số harness cần backend/DB/container; fixture đã chọn không thay runtime suite | — |
| Paid Gemini / Ollama thật / model E5 thật / sáu phiên VPS | NOT RUN | Không gọi | Không có bằng chứng real provider/model quality/load; không phát sinh phí AI | — |
| GitHub CI trên HEAD hiện tại | NOT RUN | Không trigger/fetch/push | CI main cũ không tính là baseline của audit này | — |


Năm suite Java yêu cầu: AiWorkflowAssistServiceTest, TaskPlanAnonymizerTest, SubmissionPolicyTest, WeeklyReportPolicyTest, CohortGroupPolicyTest. Không có JUnit kết quả pass từ lượt này. Lỗi xuất hiện ở compile dependency path; chưa kết luận backend code đúng/sai chỉ từ lỗi môi trường này.

## Version của dependency có sẵn


| Dependency | Lock | Package có sẵn đọc được |
| --- | --- | --- |
| react | 19.3.1 | 19.3.1 |
| react-dom | 19.3.1 | 19.3.1 |
| typescript | 5.9.3 | 5.9.3 |
| vite | 7.3.7 | 7.3.7 |
| @playwright/test | 1.64.1 | 1.64.1 |
| playwright | 1.64.1 | 1.64.1 |
| codeceptjs | 4.2.12 | 4.2.12 |
| livekit-client | 2.26.2 | 2.26.2 |


Node v24.16.0. Không chạy npm ci/network install; vì vậy build chứng minh snapshot với dependency có sẵn, chưa chứng minh clean install trên Linux. Source pin/range xem 01. Logs và RESULT.json của từng command có thời điểm/exit code; không dùng kết quả build/test từ nghiên cứu trước để báo PASS cho audit này.

## Kiểm tra tĩnh và các phần chưa xác minh

Đã lập chỉ mục 1385 file liên quan, 561 API mapping, 83 migration production và 295 khai báo DDL. FOCUSED_REVIEW trong SOURCE_MAP chỉ file đọc sâu; INDEXED không đồng nghĩa full code review. Parse YAML không nội suy hoặc đọc .env; SQL chỉ là source, không thực thi. Chuỗi environment, API key, token/cookie và dữ liệu cá nhân không được lấy từ runtime.

WORKSPACE_BEFORE.json lưu branch/HEAD/status và hash file source text trước audit; WORKSPACE_AFTER.json cùng VALIDATION.json khi đóng gói ghi đối chiếu cuối, danh sách artifact và kiểm tra bí mật theo mẫu. Scan theo mẫu không là bảo đảm tuyệt đối mọi loại secret; gói được tạo từ allowlist báo cáo/evidence, không từ toàn bộ workspace.
