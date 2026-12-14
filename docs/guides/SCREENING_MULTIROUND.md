# Tuyển chọn nhiều vòng

Một kế hoạch có từ 1 đến 5 vòng bắt buộc. Vòng 1 giữ nguyên hình thức, đề và tiêu chí của kế hoạch cũ. Các vòng sau có tên, hình thức phỏng vấn hoặc tự luận/thực hành, đề đã phát hành và tiêu chí riêng.

## Demo bài test → phỏng vấn → tiếp nhận

1. Người có quyền quản lý tạo/phát hành đề tự luận hoặc thực hành trong đúng doanh nghiệp/trường.
2. Tạo kế hoạch với vòng đầu **Tự luận/thực hành**, chọn đề và các hạn thời gian phù hợp nguồn chia sẻ/giữ chỗ.
3. Trong **Quy trình tuyển chọn**, chọn **Thêm vòng tuyển chọn**. Nhập tên **Phỏng vấn chuyên môn**, chọn **Phỏng vấn**, nhập tiêu chí và lưu. Nên thiết lập đủ các vòng trước khi phát hành.
4. Phát hành kế hoạch và cấp phân công theo nhiệm vụ. MANAGE không tự có INTERVIEW hoặc ASSESS; các quyền theo kế hoạch áp dụng ở các vòng có nhiệm vụ tương ứng.
5. Chọn cách chuyển vòng trong bản nháp: `AUTO` (giao diện mặc định), `MANAGER` hoặc `EACH_ROUND` giữ cách cũ. Mời sinh viên một lần cho kế hoạch AUTO/MANAGER; sinh viên đọc đủ các vòng và xác nhận với phiên bản kế hoạch hiện hành. Với EACH_ROUND, mời sinh viên ở vòng 1. Sinh viên nhận lời, bắt đầu, nộp bài; người chấm lưu và công bố kết quả Đạt.
6. AUTO mở hồ sơ vòng 2 ở CONFIRMED và gửi thông báo sau khi công bố Đạt; MANAGER yêu cầu người có MANAGE nhập căn cứ và **Cho tiếp tục vòng tiếp theo**. Sinh viên không nhận lời lại. EACH_ROUND giữ danh sách mời vòng 2 và xác nhận riêng. Không bắt đầu tính giờ bài test hoặc tự tạo lịch họp khi vừa chuyển vòng.
7. Tạo lịch phỏng vấn của hồ sơ vòng 2. Chủ trì mở phòng; người tham dự RSVP và vào theo admission. Kết thúc lịch, ghi nhận thực tế, chấm và công bố kết quả.
8. Chỉ khi mọi vòng đã công bố Đạt, còn đúng nguồn và chưa có bản sửa kết quả đang chờ, doanh nghiệp mới quyết định tiếp nhận tại **Ứng viên đề xuất → Xem hồ sơ → Tiếp nhận thực tập**.

## Kế hoạch đã công bố

- Có thể chủ động thêm vòng nếu chưa hết hạn hoạt động và hợp tác chưa có ứng viên ENTERPRISE_ACCEPTED/PLACED. Giao diện bắt xác nhận tác động: kết quả cũ được giữ nhưng chưa đủ để tiếp nhận nếu thiếu vòng mới.
- Đóng kế hoạch không xóa nghĩa vụ nhiều vòng. Kế hoạch thay thế phải giữ đủ số lượng và loại hình của các vòng bắt buộc đã gắn cho hồ sơ; không dùng kế hoạch mới một vòng để bỏ bài test/phỏng vấn.
- Không bỏ vòng đã công bố. Trong bản nháp chỉ bỏ được vòng cuối cùng thêm sau vòng 1, có xác nhận và version check.
- Các vòng dùng chung lịch hoạt động/hạn quyết định của kế hoạch. Không tự gia hạn consent, bản chia sẻ, nguồn hoặc thời gian giữ chỗ.
- Kết quả sửa của cùng một hồ sơ vòng trước tạm khóa vòng sau và tiếp nhận; hoàn tất sửa Đạt thì có thể tiếp tục trong hạn. Không tự xóa bài đang làm ở vòng sau.
- Mời lại một vòng trước là lần thực hiện mới: các vòng sau cũ bị hủy hiệu lực và phải thực hiện lại sau khi vòng trước đạt. Bài nộp/kết quả cũ vẫn có lịch sử bất biến.
- Thay consent hoặc bản chia sẻ vẫn làm nguồn tuyển chọn thay đổi như trước. Không tự chuyển kết quả sang nguồn mới.

## API bổ sung

`POST /api/v1/screening/plans/{id}/rounds`

```json
{
  "expectedVersion": 3,
  "title": "Phỏng vấn chuyên môn",
  "method": "INTERVIEW",
  "templateId": null,
  "rubric": ["Giải thích được phương pháp", "Hiểu phạm vi công việc"]
}
```

Vòng WRITTEN phải có templateId đã phát hành đúng phạm vi. Lệnh dùng Idempotency-Key, kiểm quyền hiện hành trước replay, khóa hợp tác/kế hoạch, CAS version và ghi sự kiện/audit.

`POST /api/v1/screening/plans/{id}/rounds/{round}/remove` dùng Reason hiện có; chỉ DRAFT và vòng cuối thêm sau vòng 1.

Lệnh mời thêm `planRoundNo` (1–5). Client cũ bỏ trường này thì mặc định 1. Options hồ sơ trả vòng tiếp theo hợp lệ; client không tự suy đoán.

Plan trả `rounds`; Case trả `planRoundNo`, `roundCount`, `roundProgress`. `roundNo` cũ vẫn là thứ tự lần mời để giữ hợp đồng/lịch sử. Kết quả `effectiveForDecision` chỉ true khi cả quy trình đủ điều kiện.

## Migration và giới hạn

V71 tạo screening_plan_rounds và thêm screening_cases.plan_round_no mặc định 1. Không tạo vòng bổ sung, sửa kết quả, đổi quyền hay cấp consent cho dữ liệu cũ. Giữ migration V1–V70; không repair hoặc sửa checksum đã chạy. Không có role mới.

Giao diện chính sách chia sẻ theo trường/kỳ đã được bổ sung riêng. Nên hoàn tất chính sách → consent sinh viên → trường cấp bản chia sẻ trước khi bắt đầu tuyển chọn. Người thiếu quyền được dẫn về Quản lý quyền & phân công.

## Lời mời chung V72

Migration V72 bổ sung progression_mode mặc định EACH_ROUND cho dữ liệu cũ, enrollment và lịch sử xác nhận dạng append-only. Không suy ra đồng ý từ các lời mời đã tồn tại. Client bỏ progressionMode vẫn dùng EACH_ROUND; giao diện kế hoạch mới mặc định AUTO. Chế độ chỉ sửa ở DRAFT.

- ACCEPT lời mời AUTO/MANAGER cần expectedPlanVersion. Snapshot các vòng, tiêu chí, hình thức và hạn được lưu cùng người xác nhận.
- POST /cases/{id}/advance: MANAGE, Reason, chỉ mở vòng còn thiếu khi tất cả vòng trước PASS đã công bố, nguồn đúng và còn hạn; không cho tự vượt vòng.
- POST /cases/{id}/accept-plan: chính sinh viên, expectedVersion + expectedPlanVersion; xác nhận yêu cầu đã thay đổi, giữ các lần xác nhận cũ.
- Bổ sung vòng sau khi nhận lời làm snapshot khác: tạm chặn hoạt động/quyết định đến khi xác nhận lại; worker không hủy bài chỉ vì đang chờ xác nhận.
- Công bố PASS và tự tạo vòng tiếp theo ở cùng transaction/fence; replay và xử lý đồng thời không tạo vòng trùng.
- Thu hồi quyền/đổi nguồn/consent không tự được xác nhận lại qua endpoint kế hoạch. Không thay source stamp hoặc mở field mask.

Kiểm thử HTTP/MySQL và browser dùng dữ liệu tổng hợp; chưa phải nghiệm thu người dùng trọn luồng.
