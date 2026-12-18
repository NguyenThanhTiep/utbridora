# Bộ thiết kế tổ chức và mạng lưới đối tác v1.0

[SRS v1.0](../ORGANIZATION_NETWORK_SRS_v1.0.md) đã được Codex rà và duyệt theo quyền người dùng giao ngày 29/11/2026. Giữ DEC-01..10, chỉnh DEC-11 về tạm khóa khẩn cấp và rà độc lập 24 giờ. [Quyết định và lý do](DESIGN_APPROVAL.md) ghi đúng phạm vi ủy quyền và hash; G0 hoàn tất, chuyển sang G1 viết contract bổ sung.

## Tài liệu

- [ACCEPTANCE](ACCEPTANCE.md) và [JSON](ACCEPTANCE.json): 130 ca thuận/nghịch cho 65 yêu cầu, 7 kịch bản E2E, tất cả NOT_RUN.
- [TRACEABILITY](TRACEABILITY.json): yêu cầu, owner, căn cứ, quyết định và ca thiết kế.
- [DESIGN_APPROVAL](DESIGN_APPROVAL.json): quyền người dùng giao, người rà, kết luận từng lựa chọn, hash và trạng thái cổng.
- [DEPENDENCIES](DEPENDENCIES.json): 26 file thiết kế vòng đời tổ chức được nhập nguyên trạng; không có env.
- [MANIFEST](MANIFEST.json) và [VALIDATION](VALIDATION.json): hash và kiểm nhất quán tài liệu, không phải chạy ứng dụng.

Giữ validator, normalizer, adapter MST, job T5, upload minh chứng, FileDropzone và cải tiến portal/báo cáo của commit nền `86c0292`. ORG-01..36 và contract vòng đời tiếp tục là nguồn thiết kế kế thừa. Các phần application context, LIVE không fallback MOCK, lịch sử recheck, reviewer evidence access, hồ sơ/danh bạ/kết nối, quyết định nhạy cảm và nộp tệp cần contract/amendment và implementation như SRS chỉ rõ.

## Phạm vi phê duyệt và lịch sử

G0 là phê duyệt thiết kế theo ủy quyền. Bước tiếp theo là G1: DTO/OpenAPI, capabilities, owner ports, state/policy, audit/error, retention và migration. Không cần hỏi lại 11 quyết định đã chốt; thay đổi sản phẩm ngoài căn cứ này phải được ghi bằng quyết định có lý do. Việc duyệt thiết kế không tự thành QA acceptance hoặc triển khai runtime.

Bộ v0.1 giữ nguyên bytes và biên nhận lịch sử. Mục lục chung đã đổi để trỏ bản hiện hành; [snapshot mục lục cũ](DRAFT_CATALOG_SNAPSHOT.txt) giữ bytes mà manifest v0.1 đã ghi. Không chạy lại generator/checker cũ để ghi đè biên nhận. Bộ v1.0 không niêm phong mục lục chung vì đây là file điều hướng còn thay đổi.

## Kiểm tài liệu

```powershell
node docs/srs/extensions/organization-network-v1.0/verify.mjs
```

Checker chỉ đọc file, kiểm quyết định/hash/ca/truy vết/link và nguồn kế thừa. Không ghi file, chạy ứng dụng, gọi DB/provider hoặc thay cấu hình. Công cụ kiểm tính nhất quán; chất lượng runtime cần bằng chứng riêng.
