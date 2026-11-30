# Trải nghiệm khám phá và hồ sơ đối tác

Thiết kế tổng thể v0.1, DRAFT_FOR_REVIEW. Áp dụng cả người mới sau email proof, đại diện tổ chức đủ quyền và tổ chức mới/lâu năm. Chế độ khám phá sớm, số liệu mới và release audience còn cần delta contract; hình thức hồ sơ/card và công bố nội bộ kế thừa NET-PRF/NET-DIR hiện hành.

## 1 Hành trình và điểm vào

| Người dùng | Điểm vào | Trình tự | Kết quả |
| --- | --- | --- | --- |
| Chưa có tài khoản | Trang giới thiệu nền tảng | Đăng ký → mở email → thiết lập tài khoản → Khám phá đối tác | Không phải hoàn thành application để khám phá |
| ACTIVE chưa email proof | Đăng nhập → Khám phá | Giải thích cần xác thực → gửi/mở liên kết theo nền → trở lại màn đã chọn | Không mất tài khoản hay tạo application hộ người dùng |
| ACTIVE đã proof, chưa application | Nút “Khám phá đối tác” sau xác thực và trong onboarding | Chọn xem trường/doanh nghiệp/cả hai → tìm/lọc → xem hồ sơ giới hạn | Nhìn thấy giới thiệu, lĩnh vực, nhu cầu và điều kiện đã được công bố cho nhóm này |
| Có application đang chờ | Onboarding và menu Khám phá | Khám phá như trên; CTA “Theo dõi hồ sơ xác minh” | Không được gửi đề nghị, không yêu cầu nộp lại hồ sơ |
| Đại diện đủ quyền | Chọn workspace → Khám phá | Danh bạ đầy đủ → chi tiết → đề nghị trao đổi khi đủ guard | Tạo request thuộc lượt 4, không thay T5 |
| Đại diện sửa hồ sơ | “Hồ sơ đối tác của tôi” | Lưu nháp → preview từng audience → chọn công bố → xác nhận phần hiển thị | Current publication và release rõ ràng |

Đường đề xuất `/discover/partners` và `/discover/partners/{organizationId}` dành cho khám phá giới hạn; `/partners` và `/partners/{organizationId}` giữ workspace đầy đủ; `/partners/me` giữ quản lý hồ sơ. URL không mang token/proof hoặc tự cấp quyền. Chuyển sang workspace cần người dùng chọn rõ tổ chức; không tự chọn membership đầu tiên.

## 2 Màn Khám phá đối tác

### Khung thông tin

- Header UT.Bridora, tên màn “Khám phá đối tác”; menu tài khoản. Người có workspace có nút chuyển chế độ “Giới hạn” hoặc workspace cụ thể.
- Tiêu đề: “Tìm đối tác cho kỳ hợp tác tiếp theo”. Dòng phụ nói nhu cầu trường/doanh nghiệp; không dùng tổng số tổ chức toàn hệ thống làm quảng cáo.
- Chế độ sớm có thanh thông tin ngắn: “Bạn đang xem những hồ sơ đã đồng ý chia sẻ với tài khoản xác thực email. Hoàn tất xác minh tổ chức để gửi đề nghị trao đổi.” Có thể đóng nội dung giải thích dài; nhãn chế độ vẫn còn.
- Ô tìm tên rõ ràng, label thường trực. Tabs Trường / Doanh nghiệp / Tất cả là filter. Chọn ngành, địa phương, thời gian, đang nhận đề nghị; nút Xóa bộ lọc và chip đang áp dụng.
- Số kết quả chỉ trong scope. Sort mặc định tên A→Z, có tie-breaker server. Không nút “Uy tín nhất”, không xếp tổ chức lâu năm lên trước vì số hợp tác.
- Desktop 1366px: tối đa ba card mỗi hàng, filter trên đầu hoặc cột gọn. Mobile390/320px: một card, filter mở trong panel có Áp dụng/Xóa; chips cuộn trong vùng riêng, không tràn trang.
- Page25/max100; pager giữ filter, URL an toàn và focus. Thông báo loading/empty/error không giả số kết quả.

### Thẻ chung

Thứ tự: logo/placeholder → loại tổ chức và nhãn trạng thái có phạm vi → tên chính thức → địa phương → summary tối đa hai/ba dòng trên card → tối đa ba ngành/lĩnh vực với “+n” → nhu cầu ngắn và thời gian → trạng thái tiếp nhận → Xem hồ sơ. Nội dung đầy đủ có trong detail, không dựa tooltip để đọc trên mobile.

Không có logo vẫn dùng ký hiệu trường/doanh nghiệp hoặc chữ cái, cùng kích thước/khung. Không tô xám card tổ chức mới. Không có vùng bốn số0. “Đang nhận đề nghị” là lựa chọn tự khai của tổ chức, không chứng minh còn quota/capacity T5. Số chỗ dự kiến chỉ ở detail đầy đủ, có nhãn tự khai.

Card chế độ sớm không hiện pair state, contacts hoặc chỉ số lịch sử. Card đầy đủ có thể có một dòng hoạt động đủ quyền/nguồn; không đổi vị trí/ưu tiên CTA vì tuổi đời. Không có nguồn thì không để khoảng trống lớn hoặc gắn nhãn đánh giá thấp.

## 3 Một trang hồ sơ cho tổ chức mới và lâu năm

| Vùng theo thứ tự | Nội dung chung | Chế độ sớm | Chế độ đầy đủ |
| --- | --- | --- | --- |
| Hero | Cover, logo, pháp danh, loại, địa phương | Ảnh/nội dung từ released snapshot | Ảnh/nội dung current publication |
| Dải nguồn | Thông tin tổ chức tự khai; trạng thái kích hoạt trên nền tảng | Nhãn phạm vi ngắn, không tác nhân/giấy tờ | Mở giải thích nguồn/phạm vi được phép |
| Giới thiệu | Summary, ngành/lĩnh vực | Summary và structured fields | Thêm description đầy đủ |
| Nhu cầu và điều kiện | Công việc/chương trình, thời gian, điều kiện, khả năng hướng dẫn | Các field allowlist đã đồng ý chia sẻ | Thêm expectedPlaces, website và kênh liên hệ chủ động công bố |
| Thông tin đã kiểm tra | Tên/trạng thái tổ chức, phạm vi quyết định nền tảng | Không raw legal evidence; không dùng email proof như badge tổ chức | Hiển thị phần trạng thái/nguồn được phép, trường xác minh nào được ghi rõ trường đó |
| Hoạt động trên UT.Bridora | Khung hoạt động cùng vị trí | Bản đầu không phát hành metrics/timeline cho audience sớm | Trạng thái theo nguồn/quyền ở mục 4; tổ chức lâu năm có dữ liệu mới có thêm số/timeline |
| Quan hệ với workspace đang xem | Connection, school verification, Cooperation riêng | Không có vì không có sender workspace | Chỉ record/CTA đúng quyền; không diễn đạt kết nối thành hợp tác |
| Hành động | CTA theo điều kiện hiện tại | Hoàn tất/Theo dõi xác minh | Đề nghị trao đổi, xem request đã có hoặc đi T5 nếu hợp lệ |

Một component bố cục dùng typed projection theo audience; không phải tải full data rồi ẩn một vài section. Ở chế độ sớm, vùng hoạt động/quan hệ có thể không render, không đưa nội dung bị ẩn vào DOM/HTML/a11y tree. Giữ cùng phong cách, khoảng cách và thứ tự phần chung.

Không có description hoặc điều kiện: ghi “Tổ chức chưa cung cấp nội dung này”, không dùng AI điền. Website HTTPS là liên kết người dùng chủ động mở, không tự crawl. Contact tổ chức không phải số điện thoại/email cá nhân lấy từ user record.

## 4 Hoạt động thực tế và trạng thái thiếu dữ liệu

| Trạng thái nguồn trong projection | Hiển thị cho đối tác đầy đủ | Hiển thị owner | Điều kiện |
| --- | --- | --- | --- |
| AVAILABLE | Chỉ số/timeline được phép, tên định nghĩa, asOf và nút “Cách ghi nhận” | Nguồn, quyền, lần cập nhật và tùy chọn công bố | Có adapter/source, coverage và release hợp lệ |
| NO_RECORDED_ACTIVITY | “Chưa ghi nhận hoạt động hợp tác trên UT.Bridora trong phạm vi này.” Nội dung giới thiệu vẫn nổi bật | Hướng dẫn khối hoạt động xuất hiện từ nghiệp vụ thực tế | Source đã đọc thành công, coverage xác định, kết quả bằng0 |
| NOT_PUBLISHED | “Chỉ hiển thị hoạt động được tổ chức cho phép công bố.” Không nói có bao nhiêu bị ẩn | Nhóm nào có thể công bố và lựa chọn hiện tại | Không tiết lộ sự tồn tại/số lượng private events |
| SOURCE_INCOMPLETE | “Chưa có đủ dữ liệu để hiển thị lịch sử trong phạm vi này.” | Chỉ rõ nguồn thiếu và phạm vi chưa bao phủ | Không suy bằng0 từ legacy/import thiếu nguồn |
| TEMPORARILY_UNAVAILABLE | “Tạm chưa tải được hoạt động. Thử lại.” Phần hồ sơ vẫn dùng được | Lý do nguồn an toàn + thử lại | Không thay bằng sample/0; không refresh ngày asOf giả |
| WITHHELD | Cùng thông báo công khai như NOT_PUBLISHED | Lý do thiếu quyền/consent nếu owner được biết | Không nói nhóm nhỏ hoặc công bố số bị ẩn |
| STALE | Chỉ hiện giá trị nếu policy cho phép, ghi “Cập nhật đến…”; quá ngưỡng ẩn giá trị | Cảnh báo cập nhật | Ngưỡng theo từng metric trước triển khai, chưa tự đặt TTL chung |

Không gọi tổ chức có NOT_PUBLISHED/SOURCE_INCOMPLETE là “tổ chức mới”. Tuổi đời chỉ là tình huống thiết kế; cả tổ chức lâu năm ngoài nền tảng cũng có thể chưa có lịch sử được ghi nhận. “Đã kích hoạt từ…” không thành “kinh nghiệm n năm”.

Trong thiết kế có vị trí cho distinct partners, hoạt động đang diễn ra/hoàn tất và timeline. Những metric chưa có contract nguồn vẫn chỉ có trạng thái, chưa được bật tính số. Prototype dùng số hư cấu có nhãn mô phỏng để xem bố cục.

## 5 Nhãn và nguồn

- “Thông tin do tổ chức cung cấp”: summary/description/nhu cầu/điều kiện/số chỗ dự kiến.
- “Đã được kích hoạt trên UT.Bridora”: trạng thái quyết định nền tảng, có ngày và giải thích giới hạn, không bảo đảm chất lượng.
- “Được Trường A chấp thuận”: chỉ ở viewer scope được phép, có phạm vi; không trở thành Trường B đã chấp thuận.
- “Hoạt động được hệ thống ghi nhận”: nguồn nghiệp vụ + định nghĩa + asOf; không “điểm uy tín”.
- DEMO/MOCK: “Mô phỏng — không xác minh pháp lý”. Hiển thị gần badge/số; không chỉ giấu trong footer.

Nguồn có thể mở popover/dialog bằng nút, dùng keyboard/mobile, không chỉ hover. Nội dung giải thích không lộ reviewer, tên đại diện, token, giấy tờ hoặc raw provider response.

## 6 Quản lý hồ sơ của tôi

### Các nhóm nhập

1. Thông tin tổ chức từ nguồn đã duyệt: pháp danh/type read-only, trạng thái và lối thay định danh chính thức.
2. Hình ảnh: logo/cover PNG/JPEG tối đa2MiB, preview/crop nếu có phải cho biết nội dung phục vụ sau sanitize, upload riêng → chờ CLEAN → chọn. Không chấp nhận SVG/HTML; ảnh lỗi có thay/xóa rõ.
3. Giới thiệu: summary1–300, description1–5000 khi publish; draft cho phép chưa đủ. Giới hạn ký tự và lỗi gắn field.
4. Nhu cầu/điều kiện: ngành namespace, địa phương, khoảng ngày, công việc, khả năng hướng dẫn; conditions≤3000; expectedPlaces null hoặc1–10000, nhãn dự kiến.
5. Kênh liên hệ công bố: chỉ dữ liệu tổ chức chủ động chọn, không điền PII tài khoản. Không xuất hiện trong DISCOVERY bản đầu.
6. Tiếp nhận và audience: acceptingConnections riêng; lựa chọn công bố nội bộ và chia sẻ với tài khoản xác thực email riêng. Tắt nhận không tự xóa request cũ.
7. Hoạt động hệ thống: owner không sửa giá trị. Có nguồn/thời điểm/permission; mỗi nhóm có thể tắt công bố khi policy cho phép, không ghi số tùy ý.

### Lưu, preview và công bố

Sticky action bar: “Lưu nháp”, “Xem trước”, “Công bố/Cập nhật bản công bố”. Nhãn hiển thị rõ “Bản nháp có thay đổi” và “Bản đang công bố cập nhật lúc…”. Checklist hoàn thiện là danh sách việc cần bổ sung, không phần trăm điểm tin cậy. Logo/cover không bắt buộc khi publish; placeholder vẫn chuyên nghiệp.

Preview có selector “Đối tác đủ quyền” / “Tài khoản đã xác thực email”; nhãn “Bản nháp — chưa công bố”. Mỗi selector gọi đúng projection, không tạo publishedAt giả. Preview nháp được đọc bằng owner quyền quản lý, không dùng reader công khai để vượt publication guard.

Dialog công bố gồm bản sẽ phát hành, phần tự khai, nguồn trạng thái, hai audience, preview chính xác nội dung sớm và lời xác nhận có quyền công bố nội dung. DISCOVERY mặc định không chọn trên dữ liệu cũ; mỗi version mới xác nhận lại. Publish thành công có link “Xem bản đã công bố”; lỗi giữ input và bản cũ. Conflict409 cần tải lại/đối chiếu, không tự merge pháp danh hoặc quyền. Gỡ toàn bộ và chỉ tắt audience sớm là hai hành động khác nhau, hậu quả ghi cụ thể trước xác nhận.

## 7 Ma trận CTA

| Điều kiện hiện hành | Hành động chính | Kết quả |
| --- | --- | --- |
| Chưa đăng nhập | Đăng nhập/Đăng ký | Quay lại route nội bộ hợp lệ sau auth |
| Chưa proof email | Xác thực email | Không bắt application |
| Chế độ sớm, chưa application | Hoàn tất xác minh để kết nối | Chọn loại hồ sơ rồi tạo có chủ đích |
| Chế độ sớm, đang SUBMITTED | Theo dõi hồ sơ xác minh | Mở đúng hồ sơ/danh sách, không nộp trùng |
| Full directory nhưng profile mình chưa công bố | Hoàn thiện và công bố hồ sơ | Mở profile editor, giữ đối tác đích chỉ làm return context an toàn |
| Đủ guard và receiver đang nhận | Đề nghị trao đổi | Form lượt4; kiểm lại phiên bản/quota khi submit |
| Có request mở và được đọc | Xem đề nghị hiện có | Mở đúng record, không tạo mới |
| Receiver tạm ngừng | Xem hồ sơ | Thông báo “Tạm ngừng nhận đề nghị mới”, không giả lỗi hệ thống |
| Quota/cooldown | Xem hồ sơ/đề nghị đã có | Ghi thời điểm có thể thử lại từ server, không dùng browser clock cấp quyền |
| Target không còn trong scope | Trở về danh bạ |404 chung, bỏ cache; không tiết lộ private cause |
| Quyền workspace mất | Chọn workspace hợp lệ hoặc chủ động khám phá giới hạn | Không tự fallback giữ nguyên dữ liệu full |

## 8 Trạng thái và khả năng sử dụng

Loading dùng skeleton theo card; không fake số. Empty do filter có Xóa bộ lọc; chưa có hồ sơ opt-in ghi “Chưa có hồ sơ phù hợp được chia sẻ ở chế độ này”, không nói mạng lưới không có đối tác. Error có thử lại giữ filter;401 đưa đăng nhập;403 giải thích quyền theo scope an toàn;429 có Retry-After;503 không trả fixture. Asset lỗi dùng placeholder, không làm toàn trang sập.

Form đổi route/tab/workspace/back/reload có dirty guard. Input chưa gửi nằm trong bộ nhớ màn; không PII/localStorage. Chuyển audience xoá full projection khỏi bộ nhớ ứng dụng và DOM, revoke ảnh; filter không nhạy cảm có thể ở URL. Không tự mở link từ thông báo tới record đầu tiên.

Kiểm tại1366×768,390×844,320px; tên dài/Unicode không tràn. Label thường trực, heading đúng thứ tự, focus về tiêu đề sau chuyển detail và về card khi quay lại, modal trap/restore focus, Escape đóng, aria-live kết quả/scan/error, reduced motion. CTA sticky mobile không che nội dung hoặc keyboard. Màu và dấu tích luôn đi cùng chữ.

## 9 Đánh giá UX dự kiến

Tác vụ: tài khoản email-proof chưa application tìm và giải thích một đối tác phù hợp; tổ chức mới xuất bản hồ sơ; tổ chức lâu năm kiểm nguồn số liệu; người đã đủ quyền phân biệt kết nối/T5/hợp tác. Ghi hoàn thành, điểm mắc, hiểu đúng nhãn, số bước và thời gian quan sát thực. Chưa có kết quả nghiên cứu hoặc mục tiêu conversion tự đặt. Prototype kiểm bố cục/hành vi mô phỏng; không thay thử với người dùng hoặc test API.
