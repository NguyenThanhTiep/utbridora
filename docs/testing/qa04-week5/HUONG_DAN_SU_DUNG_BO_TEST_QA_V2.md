# HƯỚNG DẪN SỬ DỤNG BỘ KIỂM THỬ TỰ ĐỘNG & BỘ 266 TEST CASE (UT.BRIDORA QA v2.0)

**Phạm vi áp dụng:** Nhánh `qa04/week5-fullweb-tests` ([PR #72](https://github.com/NguyenThanhTiep/utbridora/pull/72)) — Nền `origin/main` `56c485f` (tương thích Docker tới `V63`)  
**Đối tượng sử dụng:** Toàn bộ thành viên nhóm QA/Tester (`QA01`–`QA05`), QA Lead và DEV phối hợp nghiệm thu.

---

## 1. Bộ Test v2.0 có gì mới so với bộ cũ?

Trước đây, bộ test cũ (`qa01-week1.spec.ts`, `week2-runtime.spec.ts` dùng mock) chỉ kiểm thử rời rạc ở các tuần đầu và không còn bám kịp tiến độ dự án (`V62`–`V63`). Bộ **QA Full-Web v2.0** thay thế hoàn toàn bộ cũ với 4 nâng cấp cốt lõi:

1. **Chạy trình duyệt thật + API thật trên hệ thống đầy đủ (không mock):** Sử dụng Playwright Chromium kết nối trực tiếp tới Docker stack `2.080+` tài khoản (`ADMIN`, `SCHOOL_STAFF`, `ENTERPRISE`, `STUDENT`, `PENDING_REP`).
2. **Kiểm thử trọn luồng nghiệp vụ & bảo mật thực tế:**
   - **12 file phân hệ `m01`–`m12`** (bao gồm Responsive `360px`–`1920px`, kiểm tra tốc độ API, và quét Accessibility WCAG 2.2 AA bằng `@axe-core/playwright`).
   - **Luồng E2E 14 bước liên hoàn (`e2e-main-flow.spec.ts`)** từ SV tải CV CLEAN → Xác minh DN → Demand/Cooperation → Matching → Lời mời + Consent/Share → Placement → Đợt/Nhóm/Mentor T3 → Nộp bài `v1`/`v2` → Báo cáo tuần → Chấm Rubric & Triple Gate ẩn/hiện điểm → Đóng hồ sơ `COMPLETED` → Kiểm tra Audit Log.
   - **5 kịch bản phụ (`e2e-subscenarios.spec.ts`):** Doanh nghiệp từ chối Proposal, SV từ chối & hết hạn lời mời (`INVITATION_EXPIRED`), nộp bài trễ hạn (`lateAllowed=false` bị chặn `422` vs `lateAllowed=true` đánh dấu `lateFlag=true`), bấm gửi 2 lần / replay `Idempotency-Key`, và hết phiên đăng nhập giữa biểu mẫu (`401`).
   - **Kiểm thử IDOR trên dữ liệu thật cô lập tiền tố `QA04-` (`idor-real-data.spec.ts`):** Đối chứng chính chủ nhận `200`/`201`/`206`, tài khoản khác tổ chức/khác sinh viên bị chặn `403`/`404` và không rò rỉ dữ liệu.
3. **Liên kết tự động Code ↔ Bảng 266 Test Case (không ghép tay thủ công):** Mọi bài test đều gắn `annotateTc('TC-Mxx-yy')`. Script `scripts/qa/build_qa04_matrix.py` tự đọc `target/qa-fullweb-v2/json-results.json` để sinh file `QA04_MASTER_TESTCASES_266.csv` và bảng tổng hợp trong báo cáo.
4. **Tích hợp sẵn GitHub Actions CI & chế độ VPS chỉ đọc:** Tự động kiểm tra khi mở PR qua `.github/workflows/qa-fullweb.yml` và có cờ `QA_READONLY=true` khi trỏ test lên server thật `https://utbridora.com`.

---

## 2. Cấu trúc thư mục & Tài liệu đi kèm

| Đường dẫn | Vai trò |
|---|---|
| `web-demo/playwright.qa-fullweb.config.ts` | Cấu hình riêng cho bộ test QA v2 (timeout, reporter HTML/JUnit/JSON). |
| `web-demo/tests/qa-fullweb-v2/helpers/qa-env.ts` | Đọc tài khoản test từ `.local-data/.../LOGIN.private.txt` hoặc biến `QA_*`; cung cấp `uiLogin`, `createApiSession`, `annotateTc`, `assertZeroPiiKeys`. |
| `web-demo/tests/qa-fullweb-v2/helpers/qa-fixtures.ts` | Tạo dữ liệu test cô lập tiền tố `QA04-<yyyymmdd>-` & guard `requireWritableTarget()`. |
| `web-demo/tests/qa-fullweb-v2/m01..m12*.spec.ts` | 12 file kiểm thử cho 12 phân hệ `M01`–`M12`. |
| `web-demo/tests/qa-fullweb-v2/idor-real-data.spec.ts` | 5 bộ đối chứng IDOR dữ liệu thật (`M03`, `M04`, `M05`, `M06`, `M08`, `M09`). |
| `web-demo/tests/qa-fullweb-v2/e2e-main-flow.spec.ts` | Luồng nghiệp vụ chính 14 bước liên hoàn đến `COMPLETED`. |
| `web-demo/tests/qa-fullweb-v2/e2e-subscenarios.spec.ts` | 5 kịch bản biên & ngoại lệ nghiệp vụ. |
| `scripts/qa/tc_catalog_266.json` | Danh mục chuẩn 266 Test Case (tiền điều kiện, input, các bước, expected output). |
| `scripts/qa/build_qa04_matrix.py` | Sinh tự động `QA04_MASTER_TESTCASES_266.csv` & bảng báo cáo từ `json-results.json` (hỗ trợ `--check`). |
| `scripts/qa/run_utc_probe.py` & `BugT409UtcProbe.java` | Tái hiện lỗi lệch múi giờ `+07:00` trên `AdminController.matchingStatistics` (`BUG-T4-09-01`). |
| `docs/testing/qa04-week5/QA04_MASTER_TESTCASES_266.csv` | Bảng 266 Test Case đầy đủ Input/Output & trạng thái `PASS / FAIL / NOT RUN`. |
| `docs/testing/qa04-week5/QA04_FULLWEB_TEST_REPORT.md` | Báo cáo tổng thể QA04 theo quy trình SOP. |
| `.github/workflows/qa-fullweb.yml` | Pipeline CI dựng Docker, nạp dữ liệu demo ở V49 và chạy toàn bộ bộ test. |

---

## 3. Chuẩn bị môi trường & Bật Docker local

### 3.1. Yêu cầu trên máy QA
- **Docker Desktop** đang bật (chế độ Linux containers).
- **Node.js `>= 22`** & **Python `>= 3.10`**.
- **Java JDK 21** (chỉ cần khi chạy lại `StrictClassifierTest` và `run_utc_probe.py` trong bài `m07`).
- Cài dependencies frontend & trình duyệt Playwright (chỉ cần làm 1 lần đầu):
  ```powershell
  cd web-demo
  npm ci
  npx playwright install chromium
  cd ..
  ```

### 3.2. Bật Docker local (Lưu ý quan trọng tránh lỗi `dataset-init exit 1`)

1. **Bước 1 — Kiểm tra xem container đã chạy sẵn chưa:**
   ```powershell
   powershell -ExecutionPolicy Bypass -File scripts/run-partner-demo.ps1 -Action status
   ```
   - Nếu thấy `backend`, `frontend`, `mysql`, `scanner`, `mailpit` đang `Up (healthy)` → **bỏ qua bước bật Docker**, chuyển thẳng sang **Mục 4** để chạy test.

2. **Bước 2A — Nếu máy mới khởi động lại và DB đã từng nạp trước đó (`Up` -> `Exited`):**
   - **KHÔNG** chạy lại `run-partner-demo.ps1 -Action start`, vì `dataset-init` chỉ chấp nhận DB ở mốc `V44`/`V49` nên sẽ thoát `exit 1` khi DB đã ở `V62`/`V63`.
   - Hãy dùng lệnh khởi động trực tiếp 5 service đang có:
     ```powershell
     docker compose --project-name utbridora-partner-docker-20261130 --env-file .local-data/utbridora-partner-docker-20261130/compose.env -f compose.partner-docker.yaml start mysql scanner mailpit backend frontend
     ```

3. **Bước 2B — Chỉ dùng `run-partner-demo.ps1 -Action start` khi dựng mới từ đầu (chưa có dữ liệu/volume):**
   ```powershell
   powershell -ExecutionPolicy Bypass -File scripts/run-partner-demo.ps1 -Action start
   ```
   *(Lần đầu dựng mới, hệ thống tự tạo tài khoản ngẫu nhiên vào `.local-data/utbridora-partner-docker-20261130/LOGIN.private.txt` — tuyệt đối không commit tệp này lên Git).*

---

## 4. Hướng dẫn chạy bộ test

Đứng tại thư mục `web-demo/` trong PowerShell:

### 4.1. Chạy toàn bộ 50 kịch bản (`M01`–`M12` + `IDOR` + `E2E`)
```powershell
cd web-demo
npm run test:qa-fullweb
```

### 4.2. Chạy kèm chụp ảnh bằng chứng mới nhất
```powershell
cd web-demo
$env:QA_CAPTURE_EVIDENCE = "true"
npm run test:qa-fullweb
Remove-Item Env:QA_CAPTURE_EVIDENCE -ErrorAction SilentlyContinue
```
Ảnh chụp được lưu vào `docs/testing/qa04-week5/evidence/`.

### 4.3. Chạy lẻ từng luồng / phân hệ khi debug hoặc kiểm tra bug DEV vừa sửa
```powershell
cd web-demo

# Chỉ chạy luồng chính 14 bước
npx playwright test --config playwright.qa-fullweb.config.ts e2e-main-flow

# Chỉ chạy 5 kịch bản phụ
npx playwright test --config playwright.qa-fullweb.config.ts e2e-subscenarios

# Chỉ chạy bộ đối chứng IDOR dữ liệu thật
npx playwright test --config playwright.qa-fullweb.config.ts idor-real-data

# Chỉ chạy M07 (Matching S1-S11 + BUG-T4-09-01) hoặc M12 (Responsive + axe-core WCAG)
npx playwright test --config playwright.qa-fullweb.config.ts m07
npx playwright test --config playwright.qa-fullweb.config.ts m12
```

### 4.4. Mở trình duyệt thật để xem trực tiếp quá trình chạy (`--headed` / `--ui`)
```powershell
cd web-demo

# Xem trình duyệt chạy tự động từng bước
npx playwright test --config playwright.qa-fullweb.config.ts e2e-main-flow --headed

# Mở giao diện chọn & xem từng bước của Playwright Test Runner
npx playwright test --config playwright.qa-fullweb.config.ts --ui
```

---

## 5. Xem kết quả, Xuất bảng 266 Test Case & Mở bằng Excel

### 5.1. Sinh lại bảng CSV & Báo cáo sau khi chạy test
Đứng tại thư mục gốc `utbridora/`:
```powershell
python scripts/qa/build_qa04_matrix.py
python scripts/qa/build_qa04_matrix.py --check
```
- Lệnh trên tự đọc `target/qa-fullweb-v2/json-results.json`, cập nhật toàn bộ 266 dòng của `docs/testing/qa04-week5/QA04_MASTER_TESTCASES_266.csv` và bảng tổng hợp trong `docs/testing/qa04-week5/QA04_FULLWEB_TEST_REPORT.md`.
- Tuyệt đối không sửa tay trạng thái `PASS/FAIL` trong file CSV; dùng cờ `--check` để chắc chắn CSV và JSON khớp nhau 100%.

### 5.2. Xem báo cáo HTML trực quan & báo cáo lỗi giao diện (`axe-core`)
```powershell
cd web-demo
npx playwright show-report ..\target\qa-fullweb-v2\html-report
```
- Chi tiết 5 vi phạm WCAG 2.2 AA nằm tại: `target/qa-fullweb-v2/axe-a11y-report.json`.

### 5.3. Cách mở `QA04_MASTER_TESTCASES_266.csv` bằng Excel không lỗi font tiếng Việt
File CSV dùng chuẩn `UTF-8`. Nếu bấm đúp mở trực tiếp bằng Excel cũ có thể bị lỗi dấu tiếng Việt. Hãy mở đúng cách:
1. Mở **Microsoft Excel** → tạo bảng tính trống.
2. Vào tab **Data** → chọn **From Text/CSV**.
3. Chọn tệp `docs/testing/qa04-week5/QA04_MASTER_TESTCASES_266.csv`.
4. Ở ô **File Origin**, chọn **`65001: Unicode (UTF-8)`** → bấm **Load**.
5. Có thể dùng Filter theo cột `Trạng thái` (`PASS`, `FAIL`, `NOT RUN`), `Phân hệ` (`M01`–`M12`) hoặc `Độ ưu tiên` (`P0`–`P2`).

---

## 6. Chạy kiểm tra an toàn trên VPS (`https://utbridora.com`)

Khi chạy lên server đang hoạt động thật, **BẮT BUỘC** bật biến `QA_READONLY="true"` để hệ thống tự bỏ qua (`test.skip`) toàn bộ bài test có thao tác tạo/sửa dữ liệu:

```powershell
cd web-demo
$env:QA_BASE_URL = "https://utbridora.com"
$env:QA_READONLY = "true"
$env:QA_ADMIN_EMAIL = "<email-admin>"
$env:QA_ADMIN_PASSWORD = "<mat-khau-admin>"
$env:QA_SCHOOL_EMAIL = "<email-truong>"
$env:QA_ENTERPRISE_EMAIL = "<email-doanh-nghiep>"
$env:QA_STUDENT_EMAIL = "<email-sinh-vien>"
$env:QA_DEMO_PASSWORD = "<mat-khau-demo>"

npm run test:qa-fullweb

# Xóa biến môi trường sau khi xong để quay về chạy local
Remove-Item Env:QA_BASE_URL, Env:QA_READONLY, Env:QA_ADMIN_EMAIL, Env:QA_ADMIN_PASSWORD, Env:QA_SCHOOL_EMAIL, Env:QA_ENTERPRISE_EMAIL, Env:QA_STUDENT_EMAIL, Env:QA_PENDING_REP_EMAIL, Env:QA_DEMO_PASSWORD -ErrorAction SilentlyContinue
```

> **Nguyên tắc bảo mật:** Không bao giờ ghi mật khẩu hoặc token vào code test, báo cáo, log hay GitHub Issue.

---

## 7. Quy trình cập nhật & thêm Test Case mới (khi DEV lên tính năng mới như `V63`)

Mỗi khi nhánh `main` cập nhật thêm tính năng hoặc sửa bug:

1. **Đồng bộ code mới về nhánh test QA (không commit trực tiếp lên `main`):**
   ```powershell
   git fetch origin main
   git checkout qa04/week5-fullweb-tests
   git merge origin/main
   ```
2. **Nếu viết thêm Test Case mới:**
   - Thêm định nghĩa TC mới (Input, Các bước, Expected Output) vào `scripts/qa/tc_catalog_266.json` theo đúng định dạng `TC-Mxx-yy`.
   - Viết hàm `test(...)` tương ứng trong `web-demo/tests/qa-fullweb-v2/` và gắn dòng đầu tiên:
     ```ts
     annotateTc('TC-M12-25'); // Mỗi mã 1 chuỗi nguyên tử, KHÔNG viết dạng dải ".."
     ```
3. **Kiểm tra bắt buộc trước khi commit & push PR:**
   ```powershell
   cd web-demo
   npm run test:qa-fullweb
   npm run typecheck:tests
   node scripts/verify-core-ui-inventory.cjs   # Bắt buộc giữ đúng 1025/1025
   cd ..
   python scripts/qa/build_qa04_matrix.py
   python scripts/qa/build_qa04_matrix.py --check
   python -m unittest scripts/qa/test_build_qa04_matrix.py
   ```
4. **Đảm bảo QA không sửa `src/main/java` trên PR test**, sau đó commit và push lên nhánh `qa04/*`:
   ```powershell
   git diff --stat origin/main -- src/main/java   # Phải trống trên nhánh test thuần
   git push origin qa04/week5-fullweb-tests
   ```

---

## 8. Kết quả thực tế hiện tại & Các lỗi đã ghi nhận

| Chỉ số / Hạng mục | Kết quả xác minh thực tế |
|---|---|
| **Playwright Suite (`50` kịch bản)** | `48` passed (gồm `2` expected-fail bug probes), `2` skipped (cổng `k=5` `503`, Freelance tắt `404`), `0` lỗi bất ngờ |
| **Tổng hợp `266` TC (`QA04_MASTER_TESTCASES_266.csv`)** | **`126` PASS · `3` FAIL · `137` NOT RUN** (`97,7%` PASS trên các ca đã chạy tự động) |
| **Maven T4 Unit & Fixture** | `11/11` T4 Unit PASS · `11/11` ca S1–S11 PASS · `verify-core-ui-inventory`: `1025/1025` |
| **CI trên [PR #72](https://github.com/NguyenThanhTiep/utbridora/pull/72)** | **17/17 check `success`**, bao gồm `Full-Web Playwright E2E/API (Docker)`, `contracts`, `fast`, `integration (1..5)`, `verify` |
| **Lỗi `BUG-T4-09-01` ([Issue #73](https://github.com/NguyenThanhTiep/utbridora/issues/73))** | `TC-M07-24`, `TC-M12-23` `FAIL` — `AdminController.matchingStatistics` lệch `-07:00` trên JVM `Asia/Ho_Chi_Minh`. Đã mở [PR #75](https://github.com/NguyenThanhTiep/utbridora/pull/75) (`fix/matching-stats-utc`) để DEV review |
| **Lỗi `BUG-QA04-A11Y-01` ([Issue #74](https://github.com/NguyenThanhTiep/utbridora/issues/74))** | `TC-M12-17` `FAIL` — Quét `axe-core` WCAG 2.2 AA phát hiện 5 vi phạm trên `/dang-nhap` (2) và `/tong-quan` (3) |
| **Báo cáo tổng kết QA04** | [Issue #76](https://github.com/NguyenThanhTiep/utbridora/issues/76) & `docs/testing/qa04-week5/QA04_FULLWEB_TEST_REPORT.md` |

### Khi nào các ca `NOT RUN` (`137` TC) chuyển thành `PASS/FAIL`?
- **Nhóm tắt Feature Flag (`M07 k=5`, `M08 V55`, `M10 Chat/Họp`, `M11 Freelance`):** Khi DEV bật cờ tương ứng trên môi trường test, chạy lại `npm run test:qa-fullweb` là các test đang `skip` sẽ tự thực thi.
- **Nhóm NFR Staging (`TC-M12-15` đa trình duyệt Edge/Firefox/Safari, `TC-M12-18` trình đọc màn hình, `TC-M12-21` tải 5.000 người dùng, `TC-M12-24` backup/restore DB):** Chạy theo kế hoạch Staging riêng, không chạy trong Docker local.
