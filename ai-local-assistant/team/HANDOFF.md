# Giao việc UTBridora Local AI

Thuận dùng file này để phát hành đầu bài. Thành viên mở phiếu theo tên, lấy **task đầu tiên** và báo người nhận khi có kết quả chạy được. [README](../README.md) chỉ vị trí mã nguồn. [Kế hoạch G0–G5](IMPLEMENTATION_PLAN.md) chỉ thứ tự và điều kiện qua mốc. [PROGRESS](PROGRESS.md) ghi các quyết định, PR và bằng chứng.

## 1. Thuận phát hành đầu bài

1. Push bộ tài liệu lên `feature/ai-local-assistant` và kiểm tra SHA trên GitHub. `cf88894` là mốc CI đã xanh trước cập nhật tài liệu. Dùng SHA chứa bộ giao việc này làm mốc tách nhánh.
2. Điền SHA, thời gian bắt đầu và ngày D1, D3, D5 vào tin nhắn bên dưới. D0 là lúc phát hành, D1 là ngày làm việc đầu tiên. D3 là mục tiêu demo nội bộ và D5 là mục tiêu nghiệm thu. Xác nhận người trực nếu lịch đi qua cuối tuần. Tính hạn theo giờ Việt Nam.
3. Chốt ai quyết định từng đầu vào ở bảng [điểm cần xác nhận](PROGRESS.md#điểm-cần-xác-nhận). Ưu tiên máy train/máy nhận, quyền sử dụng dữ liệu, quyền file T1, nhà cung cấp local cho câu chat không kèm file và tài khoản/catalog thử T5. Có thể bắt đầu rà soát, mock và fixture giả lập trong lúc chờ.
4. Thu xác nhận của bốn người gồm nhánh, SHA gốc, phiên bản công cụ, kết quả mock và vướng mắc. Chỉ đánh dấu G0 đạt sau khi đủ bằng chứng trong [kế hoạch](IMPLEMENTATION_PLAN.md#g0).

## 2. Thành viên bắt đầu từ đây

Clone một lần nếu chưa có repo. Repo private yêu cầu tài khoản GitHub đã được cấp quyền. Lệnh dưới đây chỉ lấy mã dự án.

```powershell
git clone --branch feature/ai-local-assistant https://github.com/NguyenThanhTiep/utbridora.git
Set-Location utbridora
```

Nếu đã clone, mở PowerShell ở gốc checkout, chạy `git status --short --branch` và `git fetch origin`. Trong cả hai trường hợp, đối chiếu `git rev-parse origin/feature/ai-local-assistant` với SHA Thuận công bố. Mở gốc repo trong IDE để thấy [AGENTS.md](../../AGENTS.md), [quy tắc dữ liệu](../docs/DATA_POLICY.md), [contract](../contracts/API_CONTRACT.md) và các mô-đun Java/React cần tái sử dụng. Khi working tree sạch và đúng SHA, tạo nhánh theo phiếu. Nếu đã có nhánh đang làm, giữ nguyên và theo [hướng dẫn đồng bộ](../docs/SETUP.md#tách-nhánh-sau-khi-có-sha-g0).

```powershell
python -B ai-local-assistant/qa/test_mock.py
```

Dùng Python 3.11 hoặc 3.12. Kỳ vọng 8/8 bài kiểm tra HTTP mock. Gửi kết quả thật cho Quang. Gói ZIP cũng chạy được mock, còn phát triển và tích hợp cần checkout repo.

| Người | Nhánh | Việc đầu tiên | Bàn giao đầu tiên |
|---|---|---|---|
| [Hậu](../src/model/01-HAU.md) | `feature/ai-training` | LAI-M01 · Đọc PoC, kiểm gói và baseline local | Manifest kích hoạt được và một request/response cho Hưng, Toàn |
| [Hưng](../src/rag/02-HUNG.md) | `feature/ai-rag` | LAI-R01 · Chạy reader với PDF text, DOCX, TXT | Một đoạn có vị trí ở D1 12h và kết quả 3 định dạng cho Toàn, Quang |
| [Toàn](../src/assistant/03-TOAN.md) | `feature/ai-assistant` | LAI-I01 · Lần theo chat, quyền và form T5 | Bảng mapping và fixture preview, ghi rõ phần còn mock |
| [Quang](../qa/04-QUANG.md) | `feature/ai-devops-qa` | LAI-Q01 · Chạy mock và tổng hợp môi trường | Ma trận máy và kết quả tái lập cho Thuận |
| [Thuận](00-THUAN.md) | `feature/ai-local-assistant` | LAI-L01–L03 · Chốt SHA, giao diện và phạm vi fixture | SHA chung, trạng thái 4/4, ai gỡ từng vướng mắc |

## 3. Cách bàn giao và mở PR

- Bốn người bắt đầu việc G0 song song. Làm phần G tiếp theo khi đủ đầu vào của task được giao. Review theo từng phần nhỏ. G3 dùng đầu ra của Hậu và Hưng. Toàn có thể làm preview G4 bằng fixture từ G1. Chỉ nghiệm thu G5 sau khi G3 và G4 đạt trên cùng phiên bản.
- Trước khi mở PR, chạy các kiểm thử của task trong phiếu. Đích PR là `feature/ai-local-assistant`. Hậu và Hưng review chéo. Toàn và Quang review chéo. Thuận duyệt. Khi giao diện giữa module đổi, mời cả bên dùng review.
- Đính kèm lệnh tái lập và dữ liệu giả lập đã duyệt. Không đưa mật khẩu, token, nội dung file thật, dataset nội bộ, log nhạy cảm, index hay trọng số vào PR. Dùng ID và phiên bản để đối chiếu.
- Với việc kẹt, ghi rõ đầu vào thiếu, người xử lý, hạn cần và phần còn làm được. Báo ngay nếu có rò rỉ quyền hoặc ghi dữ liệu khi chưa xác nhận. Kết quả mock, rule, model thật và E2E cần báo riêng. CI xanh kiểm tra mã theo workflow hiện tại. Dùng [TEST_PLAN](../qa/TEST_PLAN.md) để nghiệm thu Local AI.

Mẫu nội dung PR hoặc bàn giao cho người tiếp theo.

```text
Task / mốc / owner
Nhánh nguồn / SHA gốc / SHA bàn giao / PR
Phần đã làm và vị trí file
Đầu vào cần dùng và người nhận
Lệnh chạy / phiên bản / fixture
Kỳ vọng → thực tế / đạt trên tổng / MOCK, RULE, REAL_MODEL hoặc E2E
Phần chưa chạy, blocker và hạn cần
Ảnh hưởng giao diện / cách quay lại / người review
Trạng thái TODO, IN_PROGRESS, BLOCKED, REVIEW hoặc DONE
```

## 4. Tin nhắn Thuận gửi nhóm

Điền phần trong dấu `< >` trước khi gửi.

> Mọi người lấy nhánh `feature/ai-local-assistant` tại SHA `<SHA sau khi push>`. D0 bắt đầu `<ngày giờ>`. D1 `<ngày>`, demo nội bộ D3 `<ngày 17h>`, mục tiêu bàn giao D5 `<ngày 17h>` nếu đủ điều kiện.
>
> Mở `ai-local-assistant/team/HANDOFF.md` mục 2, chọn phiếu theo tên. Đưa `AGENTS.md`, README Local AI và phiếu của mình cho AI Agent đọc, rồi dán prompt cuối phiếu kèm mã task. Hậu bắt đầu LAI-M01, Hưng LAI-R01, Toàn LAI-I01, Quang LAI-Q01. Cả bốn làm song song.
>
> Phản hồi `nhánh | SHA gốc | Python | mock đạt/tổng | môi trường | vướng mắc`. D1 12h đổi mẫu đầu tiên, 17h gửi kết quả và PR. Nếu thiếu đầu vào, ghi ai đang giữ và giờ cần. PR nhánh cá nhân vào nhánh Local AI. Bắt đầu với dữ liệu giả lập đã duyệt.
