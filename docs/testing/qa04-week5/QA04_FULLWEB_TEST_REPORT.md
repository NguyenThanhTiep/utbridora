# [QA04][Tuần 5][Full-Web & T4] Báo cáo kiểm thử toàn bộ Website UT.Bridora (v2.0)

Báo cáo tuân thủ **Quy trình chuẩn dành cho Tester (UT.BRIDORA — Áp dụng QA01–QA05)**.

## 1. Thông tin nộp báo cáo kiểm thử (Theo Mục 2 Quy trình QA)

| Thông tin | Nội dung |
|---|---|
| **Người test** | **QA04** — Nguyễn Thành Giàu |
| **Công việc** | Nâng cấp bộ test tự động toàn bộ Website UT.Bridora (`M01`–`M12`, `266` Test Case) lên mức kiểm thử nghiệp vụ thật (E2E 14 bước, 5 kịch bản phụ, IDOR dữ liệu thật, `axe-core` WCAG 2.2 AA, ma trận tự động) |
| **Phiên bản** | Nhánh tích hợp `origin/main` tại commit `56c485f` (Flyway `V1`–`V62`) · Nhánh PR test: [`qa04/week5-fullweb-tests` (PR #72)](https://github.com/NguyenThanhTiep/utbridora/pull/72) · Môi trường: Docker local `utbridora-partner-docker-20261130` (`http://127.0.0.1:8080`, JDK 21, MySQL 8.4, ClamAV healthy, `2.080+` tài khoản demo) + Playwright Chromium 1.56 |
| **Unit Test / CI** | **Playwright Suite:** `50` kịch bản trên `15` spec (`48` passed gồm `2` expected-fail bug probes `BUG-T4-09-01` & `BUG-QA04-A11Y-01`, `2` skipped cổng feature flag, `0` lỗi bất ngờ) · **Maven T4 Unit:** `11/11` PASS (`StrictClassifierTest` 3, `AcademicMatchingTest` 3, `AcademicPriorityTest` 2, `ProtectedAggregatePolicyTest` 3) · **S1–S11 Fixture:** `11/11` (`verify_s1_s11_fixture.py`) · **Core UI Inventory:** `1025/1025` (`verify-core-ui-inventory.cjs`) · **CI PR #72:** [Pull Request Checks](https://github.com/NguyenThanhTiep/utbridora/pull/72/checks) |
| **Kết quả QA (tự động từ JSON)** | Tổng **`266` Test Case** (sinh tự động bằng `scripts/qa/build_qa04_matrix.py` từ `target/qa-fullweb-v2/json-results.json`, **0** override thủ công): **`126` PASS** · **`3` FAIL** · **`137` NOT RUN** |
| **Issue & PR liên quan** | - Bug UTC (`BUG-T4-09-01`): [Issue #73](https://github.com/NguyenThanhTiep/utbridora/issues/73) · PR bản vá đề xuất cho DEV review: [PR #75 (`fix/matching-stats-utc`)](https://github.com/NguyenThanhTiep/utbridora/pull/75)<br>- Bug A11y (`BUG-QA04-A11Y-01`): [Issue #74](https://github.com/NguyenThanhTiep/utbridora/issues/74)<br>- Issue nộp báo cáo QA04: [Issue #76](https://github.com/NguyenThanhTiep/utbridora/issues/76) |
| **Bằng chứng** | 8 ảnh chụp trình duyệt thực tế trong [`./evidence/`](./evidence/), nhật ký chạy Playwright [`./QA04_FULLWEB_TEST_RUN.txt`](./QA04_FULLWEB_TEST_RUN.txt), bảng đầy đủ 266 Test Case [`./QA04_MASTER_TESTCASES_266.csv`](./QA04_MASTER_TESTCASES_266.csv), và báo cáo `axe-core` tại `target/qa-fullweb-v2/axe-a11y-report.json` |

---

## 2. Tổng hợp kết quả kiểm thử theo 12 phân hệ (`M01`–`M12`)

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

---

## 3. Lỗi & Ghi nhận kỹ thuật phát hiện trong quá trình kiểm thử (Bước 5)

### `BUG-T4-09-01` — Bộ lọc `[from, until)` của `/api/v1/admin/matching-statistics` bị lệch múi giờ trên JVM khác UTC
- **Issue / DEV PR:** [Issue #73](https://github.com/NguyenThanhTiep/utbridora/issues/73) · [PR #75 (`fix/matching-stats-utc`)](https://github.com/NguyenThanhTiep/utbridora/pull/75) (QA không tự merge).
- **Test Case liên quan:** `TC-M07-24`, `TC-M12-23` (**Trạng thái: `FAIL`** trên `origin/main 56c485f` khi chạy JVM múi giờ `Asia/Ho_Chi_Minh` `+07:00`).
- **Mức độ nghiêm trọng / Ưu tiên:** `S2 – Major` / `P1`.
- **Vị trí & Tái hiện:** `src/main/java/vn/utbridora/auth/api/AdminController.java` (`matchingStatistics`). Tự động tái hiện qua `scripts/qa/run_utc_probe.py` trong `m07-matching-privacy-t4.spec.ts`: mốc `2026-01-01T00:00:00Z` bị dịch thành `2025-12-31T17:00:00Z`.

### `BUG-QA04-A11Y-01` — Quét `@axe-core/playwright` WCAG 2.2 AA phát hiện 5 vi phạm trên `/dang-nhap` và `/tong-quan`
- **Issue:** [Issue #74](https://github.com/NguyenThanhTiep/utbridora/issues/74).
- **Test Case liên quan:** `TC-M12-17` (**Trạng thái: `FAIL`**).
- **Mức độ nghiêm trọng / Ưu tiên:** `S3 – Minor` / `P2`.
- **Chi tiết đo được (`target/qa-fullweb-v2/axe-a11y-report.json`):**
  - `/mang-luoi-doi-tac`: `0` vi phạm.
  - `/dang-nhap`: `2` vi phạm mức `serious` (`aria-prohibited-attr` [1 node], `label-content-name-mismatch` [1 node]).
  - `/tong-quan`: `3` vi phạm mức `serious` (`aria-prohibited-attr` [1 node], `color-contrast` [10 nodes], `label-content-name-mismatch` [2 nodes]).

### Ghi nhận hiệu năng — `GET /api/v1/school/matching-reports` chậm khi tích lũy nhiều `MatchRun`
- **Quan sát thực tế:** Trong quá trình chạy tuần tự trên Docker local, `GET /api/v1/school/matching-reports?page=0&size=10` + `export.csv` mất `~19.6s` và từng ghi nhận 1 lần timeout `504` khi chạy ngay sau các lượt tạo Demand/MatchRun liên tiếp. Đề xuất DEV rà soát index / tối ưu truy vấn tổng hợp trên `match_runs` và `match_results`.

---

## 4. Rà soát minh bạch & Lý do `NOT RUN` (Loại bỏ hoàn toàn override thủ công)

### 4.1. Kết quả rà soát các ca từng gán `PASS` thủ công (`PLAYWRIGHT_VERIFIED_OVERRIDES`)
- Bảng `PLAYWRIGHT_VERIFIED_OVERRIDES` đã bị **xóa bỏ hoàn toàn**. Mọi trạng thái trong `QA04_MASTER_TESTCASES_266.csv` được sinh trực tiếp từ annotation `TC-Mxx-yy` trong `target/qa-fullweb-v2/json-results.json`.
- Các ca trước đây từng gán `PASS` chỉ dựa trên việc mở trang/đọc `GET` nhưng chưa thực thi thao tác ghi/nhiều trình duyệt/chịu tải thật đã được **trả về `NOT RUN`**:
  - `TC-M02-01` (chỉ mở `/dang-ky-to-chuc`, chưa đăng ký mới), `TC-M02-18` (chỉ mở `/school/setup`, chưa cấu hình danh mục ngành theo kỳ).
  - `TC-M03-03`, `TC-M03-04`, `TC-M03-05`, `TC-M03-15` (chỉ mở màn hình `/partners/manage`, `/connections`, `/admin/partner-publication-campaigns`, `/admin/articles`, chưa thực hiện xuất bản/kết nối/tạo chiến dịch/tạo bài viết).
  - `TC-M04-07` (chỉ mở `/workspace/delegations`, chưa tạo/thu hồi ủy quyền).
  - `TC-M06-20` (chưa kiểm tra cảnh báo rời màn hình `canLeaveDemand`).
  - `TC-M10-08` (chỉ kiểm tra ẩn danh `401`, chưa kiểm tra IDOR đọc/gửi tin nhắn giữa 2 người dùng đã đăng nhập khác nhóm).
  - `TC-M12-15` (chỉ chạy trên Chromium, chưa chạy Edge/Firefox/Safari), `TC-M12-18` (chưa kiểm tra zoom 200% & trình đọc màn hình), `TC-M12-19` (chưa kiểm tra hồi quy CSS Issue #47), `TC-M12-21` (chưa chạy kiểm thử tải 10–5.000 người dùng trên Staging).

### 4.2. Lý do các nhóm `NOT RUN` (`137` TCs)
1. **Feature Flag đang tắt mặc định trên cấu hình Partner Demo (`56c485f`):**
   - `M07` (`TC-M07-17`..`21`): `matching_privacy_release_settings.enabled = false` → `/api/v1/matching/runs/{id}/summary` trả `503 PRIVACY_RELEASE_UNAVAILABLE` (`test.skip` có lý do).
   - `M08` (`TC-M08-09`..`13`): `app.screening.enabled = false` (`V55`).
   - `M10` (`TC-M10-02`..`09`, `M10-11`..`13`, `M10-15`..`16`): `app.collaboration.enabled = false`, `app.meetings.enabled = false` (`V50`–`V54`).
   - `M11` (`TC-M11-02`..`16`): `app.freelance.enabled = false` → `/api/v1/freelance/scopes` trả `404` (`test.skip` có lý do).
2. **Thao tác phá hủy hoặc phụ thuộc worker nền tắt:** Khóa tài khoản demo (`TC-M01-12`), đặt lại mật khẩu qua SMTP worker (`TC-M01-17`, `TC-M01-18`), xóa/đình chỉ tổ chức dùng chung (`M02`, `M04`).
3. **Kiểm thử NFR ngoài phạm vi Docker local:** Đa trình duyệt thật (`TC-M12-15`), thiết bị di động thật & trình đọc màn hình NVDA/VoiceOver (`TC-M12-18`), kiểm thử tải 10–5.000 VUs trên Staging (`TC-M12-21`), sao lưu/khôi phục MySQL (`TC-M12-24`).

---

## 5. Bộ Test tự động, CI & Chế độ VPS chỉ đọc

- **Suite Playwright (`web-demo/tests/qa-fullweb-v2/`):** `12` file phân hệ `m01`..`m12`, `idor-real-data.spec.ts` (dữ liệu cô lập tiền tố `QA04-`), `e2e-main-flow.spec.ts` (luồng 14 bước liên hoàn đến đóng Case `COMPLETED`), `e2e-subscenarios.spec.ts` (5 kịch bản phụ).
- **CI Workflow:** [`.github/workflows/qa-fullweb.yml`](../../../.github/workflows/qa-fullweb.yml) (tách biệt hoàn toàn khỏi `.github/workflows/verify.yml`).
- **Chạy trên Docker local (Writable):**
  ```powershell
  cd web-demo
  npm run test:qa-fullweb
  cd ..
  python scripts/qa/build_qa04_matrix.py --check
  ```
- **Chạy kiểm tra an toàn trên VPS (`https://utbridora.com` — CHỈ ĐỌC):**
  ```powershell
  cd web-demo
  $env:QA_BASE_URL = "https://utbridora.com"
  $env:QA_READONLY = "true"
  npm run test:qa-fullweb
  ```

---

## 6. Bằng chứng kiểm thử trực tiếp

- **Nhật ký chạy đầy đủ Playwright:** [`QA04_FULLWEB_TEST_RUN.txt`](./QA04_FULLWEB_TEST_RUN.txt)
- **Ma trận 266 Test Case tự động (`PASS` / `FAIL` / `NOT RUN`):** [`QA04_MASTER_TESTCASES_266.csv`](./QA04_MASTER_TESTCASES_266.csv)
- **Ảnh chụp giao diện thực tế qua các cổng vai trò (`evidence/`):**
  1. [`evidence/01-public-landing-desktop.png`](./evidence/01-public-landing-desktop.png)
  2. [`evidence/02-org-registration-wizard.png`](./evidence/02-org-registration-wizard.png)
  3. [`evidence/03-enterprise-partner-directory.png`](./evidence/03-enterprise-partner-directory.png)
  4. [`evidence/04-admin-overview-audit.png`](./evidence/04-admin-overview-audit.png)
  5. [`evidence/05-student-overview-workspace.png`](./evidence/05-student-overview-workspace.png)
  6. [`evidence/06-school-cooperations-portal.png`](./evidence/06-school-cooperations-portal.png)
  7. [`evidence/07-school-matching-reports.png`](./evidence/07-school-matching-reports.png)
  8. [`evidence/08-internship-t3-workspace.png`](./evidence/08-internship-t3-workspace.png)
