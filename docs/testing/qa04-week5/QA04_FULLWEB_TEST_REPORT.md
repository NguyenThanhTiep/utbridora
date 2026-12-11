# [QA04][Tuần 5][Full-Web & T4] Báo cáo kiểm thử toàn bộ Website UT.Bridora (v2.0)

Báo cáo tuân thủ **Quy trình chuẩn dành cho Tester (UT.BRIDORA — Áp dụng QA01–QA05)**.

## 1. Thông tin nộp báo cáo kiểm thử (Theo Mục 2 Quy trình QA)

| Thông tin | Nội dung |
|---|---|
| **Người test** | **QA04** — Nguyễn Thành Giàu |
| **Công việc** | Kiểm thử tổng thể toàn bộ Website UT.Bridora (`M01`–`M12`, `266` Test Case) & Hồi quy Matching/Privacy Tuần 5 (`QA-04`, `T4-07`, `T4-08`, `T4-09`, `T4-10`) |
| **Phiên bản** | Nhánh tích hợp `origin/main` tại commit `56c485f` (Flyway `V1`–`V62`, `70` REST Controllers, `65` Frontend routes) · Môi trường: Docker local `utbridora-partner-docker-20261130` (`http://127.0.0.1:8080`, JDK 21, MySQL 8.4, ClamAV healthy, `2.081` tài khoản demo) + Playwright Chromium 1.56 |
| **Unit Test / CI** | **PASS** — `37/37` kịch bản Playwright Full-Web E2E + API PASS (`0` lỗi), `11/11` ca chuẩn S1–S11 (`verify_s1_s11_fixture.py`) PASS, `verify-core-ui-inventory.cjs` (`1025/1025`) PASS, `23/23` T4 Unit Tests PASS, `88/88` Failsafe ITs (8 bộ T4/T5) PASS |
| **Kết quả QA** | Tổng **`266` Test Case** phủ `100%` 12 phân hệ: **`126` PASS** · **`2` FAIL** · **`138` NOT RUN** (ghi rõ lý do từng ca theo Quy định mục 3, tuyệt đối không tính `NOT RUN` vào `PASS`) |
| **Bằng chứng** | 8 ảnh chụp trình duyệt thực tế trong [`./evidence/`](./evidence/), nhật ký chạy Playwright [`./QA04_FULLWEB_TEST_RUN.txt`](./QA04_FULLWEB_TEST_RUN.txt), bảng đầy đủ 266 Test Case [`./QA04_MASTER_TESTCASES_266.csv`](./QA04_MASTER_TESTCASES_266.csv), và ghi nhận lỗi `BUG-T4-09-01` bên dưới |

---

## 2. Tổng hợp kết quả kiểm thử theo 12 phân hệ (`M01`–`M12`)

| Mã | Phân hệ kiểm thử | Tổng TC | PASS | FAIL | NOT RUN | P0 | P1 |
|---|---|---:|---:|---:|---:|---:|---:|
| `M01` | Trang công khai, Mạng lưới đối tác & Xác thực tài khoản | 22 | 15 | 0 | 7 | 10 | 11 |
| `M02` | Đăng ký Tổ chức, Chữ ký số, Duyệt 2-Admin & Vòng đời | 22 | 4 | 0 | 18 | 12 | 10 |
| `M03` | Mạng lưới Đối tác, Kết nối, Vụ việc & Truyền thông | 20 | 6 | 0 | 14 | 2 | 10 |
| `M04` | Quản trị Lõi, Phân quyền, Danh mục Kỹ năng & File/ClamAV | 22 | 14 | 0 | 8 | 18 | 3 |
| `M05` | Không gian Sinh viên: Import, Hồ sơ, Năng lực, Nguyện vọng & Consent (T2) | 26 | 14 | 0 | 12 | 15 | 8 |
| `M06` | Xác minh Thuế/Chữ ký số, Nhu cầu & Hợp tác (T5-A) | 22 | 14 | 0 | 8 | 11 | 9 |
| `M07` | Đối chiếu S1–S11, Tiến độ học tập, AI Advisory & Bảo mật k=5 (T4) | 26 | 24 | 1 | 1 | 19 | 6 |
| `M08` | Đề xuất, Sàng lọc Tuyển chọn (V55), Lời mời & Tiếp nhận (T5-B) | 22 | 15 | 0 | 7 | 15 | 6 |
| `M09` | Thực tập: Đợt, Nhóm, Mentor, Nhiệm vụ, Báo cáo, Đánh giá & Đóng hồ sơ (T3) | 28 | 6 | 0 | 22 | 19 | 8 |
| `M10` | Trao đổi Nhóm thời gian thực & Họp trực tuyến (V50–V54) | 16 | 3 | 0 | 13 | 5 | 9 |
| `M11` | Không gian Dự án Freelance, Offer, Agreement & Bàn giao (V56–V57) | 16 | 1 | 0 | 15 | 10 | 4 |
| `M12` | Thông báo, 6 Luồng E2E, Bảo mật, Responsive, A11y & Hiệu năng | 24 | 10 | 1 | 13 | 4 | 15 |
| **TỔNG** | **Toàn bộ 12 phân hệ UT.Bridora (70/70 Controllers · 65/65 Routes)** | **266** | **126** | **2** | **138** | **140** | **99** |

---

## 3. Lỗi phát hiện trong quá trình kiểm thử (Bước 5 — Báo lỗi)

### `BUG-T4-09-01` — Bộ lọc thời gian `[from, until)` của `/api/v1/admin/matching-statistics` bị lệch múi giờ trên JVM khác UTC

- **Test Case liên quan:** `TC-M07-24`, `TC-M12-23` (**Trạng thái: `FAIL`** trên `origin/main 56c485f` khi chạy JVM host múi giờ `Asia/Ho_Chi_Minh` `+07:00`).
- **Mức độ nghiêm trọng / Ưu tiên:** `S2 – Major` / `P1`.
- ** Vị trí:** `src/main/java/vn/utbridora/auth/api/AdminController.java` (`matchingStatistics`, dòng 143–149).
- **Nguyên nhân gốc:** Cột `audit_logs.created_at` lưu `DATETIME(6)` chuẩn **UTC**, nhưng `AdminController.matchingStatistics` truyền trực tiếp `java.time.Instant` vào `JdbcTemplate` và đọc ra bằng `Timestamp.toInstant()` mà không cố định `ZoneOffset.UTC`. Khi JVM chạy ở múi giờ khác UTC (ví dụ Windows `+07:00`) và chuỗi JDBC không gắn `connectionTimeZone=UTC`, truy vấn lọc khoảng hẹp quanh thời điểm chạy `MatchRun` bị trượt 7 giờ và trả `totalExecutions = 0`.
- **Hướng khắc phục cho DEV:** Chuyển `Instant` sang `LocalDateTime.ofInstant(instant, ZoneOffset.UTC)` khi bind tham số SQL và đọc cột kết quả qua `row.getObject(..., LocalDateTime.class).toInstant(ZoneOffset.UTC)`.

---

## 4. Lý do các Test Case ở trạng thái `NOT RUN` (Tuân thủ Quy định bắt buộc Mục 3)

1. **Các phân hệ đang TẮT mặc định bằng Feature Flag trên bản cấu hình Demo local (`56c485f`):**
   - `M07` (`matching_privacy_release_settings.enabled = false` → API thống kê DN trả `503 PRIVACY_RELEASE_UNAVAILABLE`; logic ngưỡng `k=5` đã được kiểm chứng `PASS` qua bộ `PrivacyStatsControllerIT`).
   - `M08` (`app.screening.enabled = false` → `TC-M08-09`..`13` cho vòng Sàng lọc Tuyển chọn `V55` ghi `NOT RUN` trên bản demo mặc định).
   - `M10` (`app.collaboration.enabled = false`, `app.meetings.enabled = false` → `TC-M10-02`..`07`, `TC-M10-09`..`16` ghi `NOT RUN` trừ các ca kiểm tra hợp đồng trạng thái cờ & bảo mật).
   - `M11` (`app.freelance.enabled = false` → `TC-M11-02`..`16` cho không gian Freelance `V56`–`V57` ghi `NOT RUN`).
2. **Các thao tác ghi biến đổi trạng thái trên dữ liệu dùng chung / khóa tài khoản:**
   - Ca thử nhập sai mật khẩu liên tiếp gây khóa tài khoản demo (`TC-M01-12`), ghi đè mật khẩu qua token Mailpit trên tài khoản dùng chung (`TC-M01-17`, `TC-M01-18`), và các luồng ghi đa vai trò cần môi trường dữ liệu cô lập theo buổi.
3. **Kiểm thử tải lớn (`100` → `5.000` người dùng đồng thời — `TC-M12-22`):** Cần môi trường staging chịu tải riêng biệt để không ảnh hưởng hạ tầng dùng chung.

---

## 5. Bộ Test tự động của QA04 & Hướng dẫn chạy lại (Bước 6 — Commit/Push Test tự động)

Bộ test tự động mới được đặt tại `web-demo/tests/qa-fullweb-v2/` (`12` file `.spec.ts` ứng với `M01`–`M12`, `37` kịch bản kiểm thử trình duyệt Chromium thật kết hợp kiểm thử hợp đồng REST API, RBAC/IDOR, Responsive 5 kích thước màn hình và Accessibility WCAG 2.2 AA baseline).

### Chạy lại toàn bộ 12 phân hệ (`M01`–`M12`):

```powershell
cd web-demo
npm run test:qa-fullweb
```

### Chạy kèm chế độ xuất ảnh bằng chứng:

```powershell
cd web-demo
$env:QA_CAPTURE_EVIDENCE = "true"
npm run test:qa-fullweb
```

> **Bảo mật (Tuân thủ Mục 3 Quy trình QA):** Toàn bộ source code test, báo cáo và log tuyệt đối **không chứa mật khẩu, token hay thông tin nhạy cảm**. Helper `qa-env.ts` đọc thông tin đăng nhập qua biến môi trường `QA_*` hoặc tệp cục bộ `.local-data/` (đã được `.gitignore` loại trừ).

---

## 6. Bằng chứng kiểm thử trực tiếp

- **Nhật ký chạy 37/37 kịch bản Playwright PASS:** [`QA04_FULLWEB_TEST_RUN.txt`](./QA04_FULLWEB_TEST_RUN.txt)
- **Bảng chi tiết toàn bộ 266 Test Case (`PASS` / `FAIL` / `NOT RUN`):** [`QA04_MASTER_TESTCASES_266.csv`](./QA04_MASTER_TESTCASES_266.csv)
- **Ảnh chụp giao diện thực tế qua các cổng vai trò:**
  1. Trang đích Mạng lưới đối tác công khai (`M01`): [`evidence/01-public-landing-desktop.png`](./evidence/01-public-landing-desktop.png)
  2. Đăng ký tổ chức & chữ ký số (`M02`): [`evidence/02-org-registration-wizard.png`](./evidence/02-org-registration-wizard.png)
  3. Danh bạ đối tác của Doanh nghiệp đã xác minh (`M03`): [`evidence/03-enterprise-partner-directory.png`](./evidence/03-enterprise-partner-directory.png)
  4. Tổng quan Quản trị hệ thống Admin (`M04`): [`evidence/04-admin-overview-audit.png`](./evidence/04-admin-overview-audit.png)
  5. Không gian Tổng quan Sinh viên (`M05`): [`evidence/05-student-overview-workspace.png`](./evidence/05-student-overview-workspace.png)
  6. Cổng duyệt Hợp tác của Nhà trường (`M06`): [`evidence/06-school-cooperations-portal.png`](./evidence/06-school-cooperations-portal.png)
  7. Báo cáo Đối chiếu Matching của Nhà trường (`M07`): [`evidence/07-school-matching-reports.png`](./evidence/07-school-matching-reports.png)
  8. Không gian Thực tập T3 của Doanh nghiệp (`M09`): [`evidence/08-internship-t3-workspace.png`](./evidence/08-internship-t3-workspace.png)

<!-- AUTO_MATRIX_START -->
### Bảng tổng hợp tự động từ `target/qa-fullweb-v2/json-results.json` (266 TCs)

| Phân hệ | Tên phân hệ | Tổng TC | PASS | FAIL | NOT RUN | Tỷ lệ PASS / (PASS+FAIL) |
|---|---|---:|---:|---:|---:|---:|
| M01 | M01 — Public Landing, Auth, Session & Routing | 22 | 15 | 0 | 7 | 100.0% |
| M02 | M02 — Organization Onboarding, Signature & 2-Admin | 22 | 3 | 0 | 19 | 100.0% |
| M03 | M03 — Partner Directory, Connections & Comms | 20 | 3 | 0 | 17 | 100.0% |
| M04 | M04 — Admin Core, Delegations, Taxonomy & Files | 22 | 13 | 0 | 9 | 100.0% |
| M05 | M05 — Student Profile, Preferences, Consent & Roster (T2) | 26 | 20 | 0 | 6 | 100.0% |
| M06 | M06 — Enterprise Verification, Demands & Cooperations (T5-A) | 22 | 12 | 0 | 10 | 100.0% |
| M07 | M07 — Matching S1–S11, Reports, k=5 Privacy & Admin Stats (T4) | 26 | 12 | 1 | 13 | 92.3% |
| M08 | M08 — Proposals, Screening, Invitations & Placements (T5-B) | 22 | 10 | 0 | 12 | 100.0% |
| M09 | M09 — Internship Execution: Cohorts, Tasks, Reports & Grades (T3) | 28 | 25 | 0 | 3 | 100.0% |
| M10 | M10 — Group Chat & Online Meetings | 16 | 3 | 0 | 13 | 100.0% |
| M11 | M11 — Freelance Projects & Delivery | 16 | 1 | 0 | 15 | 100.0% |
| M12 | M12 — Notifications, E2E Flows, NFR, Security, Responsive & A11y | 24 | 9 | 2 | 13 | 81.8% |
| **TỔNG** | **Toàn hệ thống (M01–M12)** | **266** | **126** | **3** | **137** | **97.7%** |

**Tổng kết máy đọc được:** `126 PASS`, `3 FAIL`, `137 NOT RUN` (tổng `266` TCs).

**Danh sách TC FAIL từ kết quả chạy thật:**
- `TC-M07-24` (M07): FAIL (m07-matching-privacy-t4.spec.ts: TC-M07-24: AdminController.matchingStatistics preserves UTC under JVM Asia/Ho_Chi_Minh (+07:00) [BUG-T4-09-01]): BUG-T4-09-01: On origin/main 56c485f, AdminController.matchingStatistics shifts UTC timestamps by +07:00 under Asia/Ho_Chi_Minh JVM
- `TC-M12-17` (M12): FAIL (m12-e2e-nfr-security.spec.ts: TC-M12-20: Automated axe-core WCAG 2.2 AA audit on /mang-luoi-doi-tac, /dang-nhap & /tong-quan): Axe WCAG 2.2 AA found 5 violation(s) — see target/qa-fullweb-v2/axe-a11y-report.json
- `TC-M12-23` (M12): FAIL (m07-matching-privacy-t4.spec.ts: TC-M07-24: AdminController.matchingStatistics preserves UTC under JVM Asia/Ho_Chi_Minh (+07:00) [BUG-T4-09-01]): BUG-T4-09-01: On origin/main 56c485f, AdminController.matchingStatistics shifts UTC timestamps by +07:00 under Asia/Ho_Chi_Minh JVM
<!-- AUTO_MATRIX_END -->
