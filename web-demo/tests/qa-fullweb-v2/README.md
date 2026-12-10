# UT.Bridora — QA Full-Web Automated Test Suite v2.0 (`M01`–`M12`)

Bộ kiểm thử tự động **Playwright E2E + API (TypeScript)** thay thế các file test QA cũ đã ngưng cập nhật (`qa01-week1.spec.ts`), bao phủ toàn bộ **12 phân hệ (`M01`–`M12`)** trên nhánh `main` (`56c485f` / Flyway `V62`).

## 1. Cấu trúc 12 file spec theo phân hệ

| Phân hệ | File spec | Phạm vi kiểm thử tự động |
|---|---|---|
| `M01` | `m01-public-auth.spec.ts` | Trang đích công khai, bài viết/đánh giá, CSRF, validate form, đăng nhập 5 vai trò, phiên/quyền, đăng xuất thu hồi cookie, chống Open Redirect & `/404` |
| `M02` | `m02-onboarding-org.spec.ts` | Đăng ký tổ chức `/dang-ky-to-chuc`, `/onboarding` đại diện chờ duyệt, Admin xét duyệt `/admin/organization-applications` & `/admin/sensitive-decisions`, `/school/setup`, chặn RBAC |
| `M03` | `m03-partner-network.spec.ts` | Khám phá đối tác (ẩn liên hệ), chặn đại diện chưa xác minh, Danh bạ đối tác đầy đủ (`X-Organization-Id`), Kết nối, Vụ việc, Chiến dịch xuất bản & Bài viết Admin |
| `M04` | `m04-admin-core-files.spec.ts` | Quản trị người dùng/tổ chức/nhật ký kiểm toán, Danh mục kỹ năng Taxonomy đa vai trò, Ủy quyền `/workspace/delegations`, Bảo mật File/ClamAV |
| `M05` | `m05-student-t2.spec.ts` | Không gian Sinh viên (`/tong-quan`, `/ho-so`, `/ho-so/ky-nang`, `/ho-so/nang-luc` 4 tab, `/co-hoi`, `/loi-moi`, `/nguyen-vong`), Consent, Roster sinh viên & kiểm tra ngữ cảnh bắt buộc |
| `M06` | `m06-demand-coop-t5a.spec.ts` | Xác minh thuế/doanh nghiệp theo trường, Nhu cầu thực tập (`Demands`), Quy trình Hợp tác (`Cooperations`), Kỳ học (`Terms`) & cô lập đa tổ chức |
| `M07` | `m07-matching-privacy-t4.spec.ts` | Đối chiếu trường (`/school/matching`, `/school/reports`, xuất CSV), Cổng bảo mật thống kê `k=5` Zero-PII (`/enterprise/statistics`), Thống kê Admin & regression check `BUG-T4-09-01` (lệch mốc UTC) |
| `M08` | `m08-proposal-screen-place.spec.ts` | Đề xuất ứng viên (`Proposals`), Lời mời (`Invitations`), Trạng thái Sàng lọc tuyển chọn (`V55` `/tuyen-chon`), Tiếp nhận thực tập (`Placements`) & chặn duyệt trái quyền |
| `M09` | `m09-internship-t3.spec.ts` | Không gian thực tập HR/Mentor/Trường (`/workspace/internship/*`, `/enterprise/mentor-invitations`, `/workspace/evaluations`, `/workspace/operations`) & Sinh viên (`/thuc-tap/*`) + chặn IDOR |
| `M10` | `m10-chat-meetings.spec.ts` | Trạng thái & phân quyền Trao đổi nhóm (`/api/v1/collaboration/*`, `/trao-doi`) và Họp trực tuyến (`/api/v1/meetings/*`) theo Feature Flag `V50`–`V54` |
| `M11` | `m11-freelance.spec.ts` | Không gian Dự án Freelance (`/freelance`, `/api/v1/freelance/*`) theo Feature Flag `app.freelance.enabled` (`V56`–`V57`) |
| `M12` | `m12-e2e-nfr-security.spec.ts` | Thông báo, Ma trận bảo mật RBAC/CSRF liên phân hệ, Responsive 5 kích thước màn hình (`360px`–`1920px`), Khả năng tiếp cận (WCAG 2.2 AA baseline) & Hiệu năng phản hồi |

## 2. Cách chạy

Từ thư mục `web-demo/` (khi Docker stack local đang chạy tại `http://127.0.0.1:8080`):

```powershell
# Chạy toàn bộ 12 phân hệ M01–M12
npm run test:qa-fullweb

# Chạy riêng 1 phân hệ (ví dụ M01 hoặc M07)
npx playwright test --config playwright.qa-fullweb.config.ts m01
npx playwright test --config playwright.qa-fullweb.config.ts m07

# Chạy trỏ tới môi trường khác
$env:QA_BASE_URL = "http://localhost:8080"; npm run test:qa-fullweb
```

> **Bảo mật:** Bộ test tuyệt đối không hardcode mật khẩu trong source code. Mặc định helper tự đọc tệp `.local-data/utbridora-partner-docker-20261130/LOGIN.private.txt` (đã nằm trong `.gitignore`) hoặc nhận qua biến môi trường `QA_ADMIN_EMAIL`, `QA_ADMIN_PASSWORD`, `QA_SCHOOL_EMAIL`, `QA_ENTERPRISE_EMAIL`, `QA_STUDENT_EMAIL`, `QA_PENDING_REP_EMAIL`, `QA_DEMO_PASSWORD`.
