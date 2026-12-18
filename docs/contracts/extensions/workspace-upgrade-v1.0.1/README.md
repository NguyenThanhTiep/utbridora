# Delta kỹ thuật CT125 v1.0.1 — kế hoạch 7 ngày

Bản này bổ sung contract bàn giao BA v1.0 ngày 04/12/2026; không sửa bytes SRS/Contract Word hoặc các contract đã duyệt. Đây là thiết kế triển khai, chưa phải chức năng runtime hoặc biên bản nghiệm thu. Phạm vi Freelance tiếp tục thuộc kế hoạch 7 ngày.

Các file trong `contracts/` là bản JSON/OpenAPI đã hợp nhất. Nguồn nền và hash ở `contracts/MANIFEST.json`. Dùng `tools/workspace-upgrade/resolve_contract.py` để tái tạo; dùng `verify_contract.py` để kiểm với JSON Schema 2020-12 và OpenAPI 3.1.

| Mục | Quy tắc khép kỹ thuật |
| --- | --- |
| CT125-01/02 | Đối chiếu source connection: chỉ DECLINED tạo cooldown 7 ngày; ACCEPTED cần CLOSE trước gửi mới; giữ quota/TTL. Chỉ số đối tác vẫn hoãn đúng Metric Dictionary. |
| CT125-03 | Version phòng, cursor cá nhân và preference tách riêng. GET preference trả default/version0; cursor chỉ tiến, đọc lại không làm lùi. |
| CT125-04 | Lưu ENDING/desired ABSENT trước provider I/O, chặn join ngay. ENDED đòi xác nhận revoke mọi identity đã cấp và room không còn; timeout hiển thị DEGRADED. WAITING tối đa300s; 60s bắt đầu khi APPROVED. |
| CT125-05 | Template thuộc enterprise/school, tạo bằng mandate trước khi có plan; không tự cấp từ global HR. Template đã publish bất biến. |
| CT125-07 | ScreeningRequirement theo proposal sống qua close/replace plan. T5 ACCEPT kiểm nghĩa vụ đã gắn, không chỉ kiểm plan đang active. |
| CT125-08 | Publish CAS đồng thời expectedCaseVersion và expectedResultVersion. Sửa kết quả bằng revision mới, khóa ACCEPT khi đang sửa; chặn sau T5 đã nhận/đặt Placement. |
| CT125-10 | NEEDS_CHANGES tạo successor DRAFT; snapshot cũ giữ nguyên. Resume agreement có payload/version rõ và giữ hạn cũ. |
| CT125-11 | LEASED có đường SUPPRESSED và reclaim với fence. Tối đa5 lần bắt đầu SMTP, tính cả retry thủ công; không reset budget. |
| CT125-12 | Có registry capability/file/event/error và thứ tự migration. Chưa tự cấp quyền, bật worker hoặc áp dụng retention 180/365 ngày. |
| PLAN-01 | Reply chỉ cùng phòng; mention chỉ member hiện hành. Bài tuyển chọn có vòng bổ sung, final versions bất biến, hạn bổ sung được ghi rõ và không vượt nguồn. |

API mới: GET preference; resume agreement; member picker cho mention; request/resume supplement; lịch sử bài nộp. Các DTO public không chứa internalNote hoặc draft bài sinh viên. Chính sách file/download phải được tích hợp đầy đủ trước khi bật module.

Bốn ngoại lệ đã được người dùng trả lời “Duyệt cả gói đề xuất” ngày04/12/2026. Biên nhận gắn hash đề xuất ở `contracts/PRODUCT_APPROVAL.json`; trạng thái chi tiết ở `contracts/product-decisions.json`. Contract đã bổ sung sửa kết quả/thu hồi offer và các guard tương ứng. Đây là phê duyệt nghiệp vụ, chưa phải code/runtime đã đạt. Retention180/365 ngày vẫn chưa được duyệt; chỉ duyệt việc chưa bật tự xóa. AI hiện hữu giữ nguyên; quality/pilot vẫn pending.

Nguồn provider đã đối chiếu ngày 04/12/2026: [token lifecycle](https://docs.livekit.io/frontends/reference/tokens-grants/), [RoomService/revoke_token_ts](https://docs.livekit.io/reference/other/roomservice-api/), [webhooks](https://docs.livekit.io/intro/basics/rooms-participants-tracks/webhooks-events/). TTL token không kết thúc phiên media đang chạy. Cutoff revoke phải theo thời gian hiện tại của Cloud, không gửi timestamp cũ khi retry chậm. DeleteRoom riêng lẻ không đủ ngăn token còn hiệu lực tạo lại room.
