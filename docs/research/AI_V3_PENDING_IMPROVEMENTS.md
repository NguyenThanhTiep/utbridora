# UTbridora AI V3 — Theo dõi tồn đọng và việc cần kiểm chứng

Cập nhật ban đầu: 21/12/2026, G4A. Phân biệt lỗi đã xác nhận, giới hạn thiết kế/dữ liệu, việc cần kiểm chứng và đề xuất cải tiến trong mô tả. Không mặc định các mục sau là lỗi production.

## Lịch sử G4B — 21/12/2026

- Giữ nguyên 12 mục OPEN và lịch sử G4A; không tự coi cải thiện riêng màn Mentor là đã xử lý toàn bộ UX-01 đến UX-04. Prompt bổ sung nhắc UX-01 đến UX-06; tracker hiện chỉ có UX-01 đến UX-04, vì vậy áp dụng nguyên tắc phù hợp chứ không tự sáng tạo hai quyết định nghiệp vụ/mã tồn đọng đã duyệt.
- G4B mở rộng trực tiếp AiTaskPlanner: khung 2–12 tuần và checklist/phụ thuộc chỉ trong phiên đúng Q03/Q04, nhiệm vụ xác nhận ghi qua batch/ledger chuẩn. Giữ khóa/body/phạm vi khi chưa rõ kết quả. TECH-02 về cưỡng bức đóng tab vẫn OPEN; không dùng localStorage để lách hợp đồng lưu.
- VERIFY-01 vẫn OPEN: có proof MySQL subset thực với nguồn/quyền giả, bao gồm lô, replay, concurrency, rollback, nhiều giai đoạn và biên 29/30/31; không phải full authentication/CSRF/current grants/Flyway/VPS. Không suy fake login UI thành đăng nhập HTTP thực.
- VERIFY-02/03 vẫn OPEN: chỉ transport/route giả, không đọc key hoặc gọi model thật; chưa kiểm model, quota, mạng, độ trễ VPS hay sáu người demo thật. Kết nối/quota/usage G2A giữ nguyên, token thiếu vẫn unknown/null.
- Nguồn alias được giới hạn theo người nhận nhưng vẫn che tên thành viên nhìn thấy mà không được chọn; bổ sung che UUID dán vào văn bản. Test dữ liệu tổng hợp không chứng minh bộ lọc biểu thức chính quy nhận diện mọi dạng dữ liệu cá nhân tự do.
- Không có dữ liệu kỹ năng/năng lực đáng tin cậy qua hợp đồng planner hiện tại: cân bằng theo tải nhiệm vụ và ưu tiên, không chấm phần trăm phù hợp hoặc coi thiếu dữ liệu là năng lực thấp. G4A-DATA-01/02 không thay đổi vì G4B không thêm nguồn chuyên môn hay ngày riêng của cohort.
- TECH-01 và TECH-03 giữ OPEN: quota/dedupe trong RAM một instance; build vẫn có cảnh báo chunk lớn, không tăng ngưỡng để che.
- Bằng chứng và kết quả cuối: [G4B outputs](../../../../outputs/ai-v3-g4b-20261221-r1/). Chỉ dùng RESULTS.md/receipt cuối đã hoàn tất; các lượt lỗi vẫn được giữ, không gán PASS cho chúng.

## Quy ước cập nhật

G4B, G4C, G5, G6A và G6B bổ sung theo mã duy nhất; không xóa mục hoặc ghi đè lịch sử. Trạng thái hợp lệ: OPEN / IN_PROGRESS / DONE / BLOCKED / DEFERRED. Mỗi lần đổi ghi giai đoạn, ngày và bằng chứng. Chỉ DONE khi đạt tiêu chí nghiệm thu, có test thực chạy/receipt hoặc bằng chứng phù hợp; nêu rõ mock/thật và phần chưa kiểm. G4A ghi nhận các tồn đọng cũ, không tự sửa vượt phạm vi.

## UX-01

- **Nguồn phát hiện:** G3B.1
- **Chức năng/module:** Giao diện AI-06
- **Hiện trạng và loại vấn đề:** Thuật ngữ kỹ thuật như Java/LLM còn xuất hiện tại phần tuyển chọn đã bàn giao.
- **Ảnh hưởng:** Nội dung khó hiểu với người dùng nghiệp vụ.
- **Ưu tiên:** P2
- **Phương án đề xuất:** Đổi nhãn hiển thị dễ hiểu; giữ chi tiết kỹ thuật ở nơi phù hợp, không đổi API/identifier.
- **Giai đoạn dự kiến xử lý:** Trước G6A
- **Tiêu chí nghiệm thu:** Không còn thuật ngữ kỹ thuật không cần thiết; nguồn nội dung vẫn minh bạch; browser/accessibility đạt.
- **Trạng thái:** OPEN
- **Bằng chứng và lịch sử:** RESULTS G3B.1, mục AI-06; chưa sửa lại màn tuyển chọn trong G4A.

## UX-02

- **Nguồn phát hiện:** G3B.1
- **Chức năng/module:** Tên nút AI-06
- **Hiện trạng và loại vấn đề:** Một số nút hiện có mang tên Mở đúng đối tượng/Chưa thể mở.
- **Ảnh hưởng:** Không rõ thao tác sẽ mở gì.
- **Ưu tiên:** P2
- **Phương án đề xuất:** Đặt tên theo hành động và quyền hiện hành. G4A mới dùng Tiếp tục phân nhóm, Phân công Mentor, Xem lời mời.
- **Giai đoạn dự kiến xử lý:** Trước G6A
- **Tiêu chí nghiệm thu:** Nhãn đúng ngữ cảnh, đối tượng và quyền; kiểm browser cả allowed/blocked.
- **Trạng thái:** OPEN
- **Bằng chứng và lịch sử:** RESULTS G3B.1; phạm vi cũ chưa sửa, không đánh DONE chỉ vì G4A áp dụng tốt hơn.

## UX-03

- **Nguồn phát hiện:** G3B.1
- **Chức năng/module:** Thuật ngữ nghiệp vụ
- **Hiện trạng và loại vấn đề:** Consent/reservation/scope/capability/fallback/provider/snapshot/validation/version/LLM có thể còn ở nội dung hiển thị cũ.
- **Ảnh hưởng:** Tăng khó hiểu và nguy cơ thao tác sai.
- **Ưu tiên:** P2
- **Phương án đề xuất:** Việt hóa chuỗi UI theo ngữ cảnh, giữ nguyên tên kỹ thuật/API/enum; không mở rộng G4A để rà toàn bộ UI.
- **Giai đoạn dự kiến xử lý:** Trước G6A
- **Tiêu chí nghiệm thu:** Rà từng luồng được giao, nhãn tiếng Việt rõ và test theo quyền.
- **Trạng thái:** OPEN
- **Bằng chứng và lịch sử:** RESULTS G3B.1; cần rà theo phạm vi giai đoạn sau.

## UX-04

- **Nguồn phát hiện:** G3B.1
- **Chức năng/module:** AI-01 đến AI-07
- **Hiện trạng và loại vấn đề:** Các luồng phát triển theo từng giai đoạn, chưa có lượt rà nhất quán cuối.
- **Ảnh hưởng:** Icon, preview, nguồn, hủy/áp dụng và cảnh báo có thể khác nhau.
- **Ưu tiên:** P2
- **Phương án đề xuất:** Rà đồng bộ Sparkles, nhãn, trạng thái chờ, preview/áp dụng, thu/mở, dữ liệu chưa lưu, nguồn và gợi ý bước tiếp theo. Giữ màu và desktop.
- **Giai đoạn dự kiến xử lý:** Sau G5, trước G6A
- **Tiêu chí nghiệm thu:** Ma trận UX đủ AI-01..07; ảnh hai desktop và browser đạt, không thiết kế lại diện rộng.
- **Trạng thái:** OPEN
- **Bằng chứng và lịch sử:** Các bàn giao G3A.1/G3B.1; chưa thực hiện lượt rà tổng thể.

## TECH-01

- **Nguồn phát hiện:** G2A
- **Chức năng/module:** Quota/dedupe
- **Hiện trạng và loại vấn đề:** Giới hạn thiết kế đã ghi nhận: admission/quota/dedupe ở RAM, trong một backend instance.
- **Ảnh hưởng:** Chưa bảo đảm hạn mức/replay AI thống nhất qua nhiều instance hoặc restart.
- **Ưu tiên:** P2
- **Phương án đề xuất:** Giữ điều kiện một instance cho demo; chỉ thiết kế lưu dùng chung khi có yêu cầu vận hành nhiều instance được duyệt.
- **Giai đoạn dự kiến xử lý:** G6A/G6B
- **Tiêu chí nghiệm thu:** Xác minh cấu hình instance thực tế; test restart/multi-instance nếu triển khai được phép.
- **Trạng thái:** OPEN
- **Bằng chứng và lịch sử:** Giới hạn kế thừa G2A; không tự coi là lỗi production hoặc thêm hạ tầng trong G4A.

## TECH-02

- **Nguồn phát hiện:** G2B
- **Chức năng/module:** Thao tác chưa có kết quả
- **Hiện trạng và loại vấn đề:** Khóa/body của thao tác pending nằm trong bộ nhớ phiên; đã có chặn rời và đối chiếu khi còn phiên.
- **Ảnh hưởng:** Đóng cưỡng bức tab có thể mất ngữ cảnh đối chiếu phía client.
- **Ưu tiên:** P1
- **Phương án đề xuất:** Thiết kế phục hồi an toàn gắn đúng tài khoản/phạm vi và biên nhận, không tự phát khóa mới; cần đánh giá lưu trữ phù hợp trước thay đổi.
- **Giai đoạn dự kiến xử lý:** Trước phát hành/G6A
- **Tiêu chí nghiệm thu:** Mô phỏng đóng tab sau server lưu, mở lại đối chiếu trước gửi; không tạo bộ dữ liệu trùng.
- **Trạng thái:** OPEN
- **Bằng chứng và lịch sử:** RESULTS G2B/G3B; G4A tái dùng useWorkflowCommand, không tuyên bố khắc phục đóng cưỡng bức.

## VERIFY-01

- **Nguồn phát hiện:** G3B/G3B.1
- **Chức năng/module:** HTTP/CSRF/quyền/transaction/replay
- **Hiện trạng và loại vấn đề:** Việc cần kiểm chứng trên full schema Flyway/MySQL cách ly; mock và boundary không thay thế toàn runtime.
- **Ảnh hưởng:** Chưa có bằng chứng tích hợp đầy đủ cho môi trường thật.
- **Ưu tiên:** P1
- **Phương án đề xuất:** Dùng dữ liệu tổng hợp, schema/datadir riêng; current grants/revocation, transaction rollback, mất phản hồi và concurrency.
- **Giai đoạn dự kiến xử lý:** G6A
- **Tiêu chí nghiệm thu:** HTTP auth/CSRF thật, replay và rollback SQL có receipt/exit code; không dùng DB người dùng.
- **Trạng thái:** OPEN
- **Bằng chứng và lịch sử:** RESULTS G3B.1, phần Giới hạn; không gán lỗi production khi chưa kiểm.

## VERIFY-02

- **Nguồn phát hiện:** G2A trở đi
- **Chức năng/module:** Provider/quota/token/mạng/VPS
- **Hiện trạng và loại vấn đề:** Chưa được phép gọi provider thật trong các giai đoạn triển khai mock.
- **Ảnh hưởng:** Chưa chứng minh model/quota, token, latency và cấu hình VPS thực.
- **Ưu tiên:** P1
- **Phương án đề xuất:** Kiểm thử đúng giai đoạn/ủy quyền bằng secret manager; timeout toàn chuỗi và fallback, không lộ prompt/secret.
- **Giai đoạn dự kiến xử lý:** G6A/G6B khi được phép
- **Tiêu chí nghiệm thu:** Receipt riêng mock/thật, model/quota xác minh, token thiếu là chưa đo, deadline và fallback đạt.
- **Trạng thái:** OPEN
- **Bằng chứng và lịch sử:** SAFETY_PROOF các giai đoạn; không gọi thật trong G4A.

## VERIFY-03

- **Nguồn phát hiện:** G2A
- **Chức năng/module:** Demo sáu người
- **Hiện trạng và loại vấn đề:** Đã có mock concurrency G2A; chưa chứng minh tải đại diện sáu tài khoản trên VPS.
- **Ảnh hưởng:** Hiệu năng demo thật chưa được xác nhận.
- **Ưu tiên:** P1
- **Phương án đề xuất:** Chạy sáu vai trò/phạm vi với dữ liệu tổng hợp trong môi trường được phép; theo dõi quota, latency và phân quyền.
- **Giai đoạn dự kiến xử lý:** G6A/G6B
- **Tiêu chí nghiệm thu:** Sáu phiên đồng thời có số đo và bằng chứng, không rò phạm vi hoặc gọi trùng.
- **Trạng thái:** OPEN
- **Bằng chứng và lịch sử:** G2A mock không thay cho tải/VPS thật.

## TECH-03

- **Nguồn phát hiện:** G3A trở đi
- **Chức năng/module:** Production bundle
- **Hiện trạng và loại vấn đề:** Build có cảnh báo chunk lớn hơn 500 kB. Đây là cảnh báo đã xác nhận, không phải build lỗi.
- **Ảnh hưởng:** Có thể tăng thời gian tải; mức ảnh hưởng cần đo.
- **Ưu tiên:** P2
- **Phương án đề xuất:** Đo tải desktop rồi chia tải theo route/component phù hợp, không đổi ngưỡng để che cảnh báo.
- **Giai đoạn dự kiến xử lý:** Sau G5, trước G6A nếu cần
- **Tiêu chí nghiệm thu:** Production build giữ ngưỡng, kiểm bundle và đo tải trước/sau; hồi quy navigation.
- **Trạng thái:** OPEN
- **Bằng chứng và lịch sử:** BUILD R5 G3B.1, exit 0 và cảnh báo vẫn tồn tại.

## G4A-DATA-01

- **Nguồn phát hiện:** G4A
- **Chức năng/module:** Mentor
- **Hiện trạng và loại vấn đề:** Giới hạn dữ liệu: chỉ đề xuất Mentor đã có phân công toàn nhóm còn hiệu lực trong đúng tổ chức/trường/kỳ; chưa có chuyên môn đáng tin cậy qua hợp đồng hiện hành.
- **Ảnh hưởng:** Đợt đầu có thể chưa có ứng viên Mentor; không suy người thiếu dữ liệu là năng lực thấp.
- **Ưu tiên:** P3
- **Phương án đề xuất:** Hiển thị nguồn số nhóm/lời mời, cảnh báo thiếu và mở luồng mời chuẩn. Mở rộng nguồn chuyên môn chỉ khi có hợp đồng và quyền được duyệt.
- **Giai đoạn dự kiến xử lý:** G4A hiện tại; mở rộng theo nhu cầu được duyệt
- **Tiêu chí nghiệm thu:** Không điểm phù hợp giả; một Mentor có thể được đề xuất nhiều nhóm; vẫn cần mời/chấp thuận theo chuẩn.
- **Trạng thái:** OPEN
- **Bằng chứng và lịch sử:** Giới hạn thiết kế/dữ liệu; test và bằng chứng G4A được liên kết khi bàn giao.

## G4A-DATA-02

- **Nguồn phát hiện:** G4A
- **Chức năng/module:** Lịch dự kiến
- **Hiện trạng và loại vấn đề:** Schema đợt không có ngày riêng/lịch tham khảo; lấy khoảng ngày chung từ hồ sơ đã xác minh, giới hạn trong kỳ.
- **Ảnh hưởng:** Không có ngày chung thì chưa thể đề xuất lịch; lịch tham khảo không được lưu sau phiên.
- **Ưu tiên:** P3
- **Phương án đề xuất:** Nhãn rõ tham khảo/chưa lưu; không suy toàn kỳ thành thời gian thực tập, không thêm migration chỉ để lưu lịch này.
- **Giai đoạn dự kiến xử lý:** G4A; đánh giá nhu cầu lưu sau khi được duyệt
- **Tiêu chí nghiệm thu:** Mốc trong khoảng ngày chung, thứ Sáu chỉ nhắc, không sửa deadline hoặc tạo thông báo.
- **Trạng thái:** OPEN
- **Bằng chứng và lịch sử:** Đối chiếu CohortDto, PlacementReadPort và V3 mục 4/12; chưa đánh DONE trước lượt cuối.



## Lịch sử G3A.2 — đang thực hiện 21/12/2026

G4B đã được chủ dự án duyệt. G3A.2 hoàn thiện AI-01 theo phản hồi local; G4C tiếp tục PENDING. Các mục OPEN hiện hành không tự đóng. VERIFY-02: telemetry runtime được đọc an toàn cho thấy 5 lượt DEMAND_DRAFT/Gemini INVALID_RESPONSE, có usage; chưa tách được nguyên nhân con của các lượt cũ và không gọi thêm provider trong phiên này. Mã log validationReason hữu hạn được bổ sung để các lần kiểm chứng được phép sau này phân biệt schema/grounding/phrasing, không ghi nội dung. Quota/VPS/6 người/full Flyway và TECH-02 vẫn thuộc G6.

### Bàn giao G3A.2 — 21/12/2026

PASS kỹ thuật mock: 299 Java, 81 unit, 65 browser, typecheck/build; 56 PNG C3. Chi tiết `../../../../outputs/ai-v3-g3a2-20261221-r1/RESULTS.md`. UX-04 cải thiện riêng AI-01: preview theo thứ tự form, ngày Việt Nam, tên ngành/kỹ năng kể cả ngoài trang đầu, mở văn bản dài, thiếu danh mục rõ ràng, giữ lựa chọn thủ công. Không đóng UX-04 cho các module khác. VERIFY-01 vẫn OPEN: round-trip mới là HTTP giả; full SQL/Flyway/auth/CSRF cần G6. VERIFY-02 vẫn OPEN: 5 log Gemini INVALID_RESPONSE là quan sát cũ, chưa xác định lỗi con/chất lượng provider thật. TECH-01/02/03, VERIFY-03 và các giới hạn dữ liệu G4A giữ nguyên. Không thêm migration/biến cấu hình/API/client, không thay Docker đang chạy. Tổng **12 OPEN**, không xóa hoặc ghi đè lịch sử. G4C PENDING.


## Bàn giao G3A.2-L — 21/12/2026

Cập nhật các mục hiện có, không mở mục trùng hoặc đóng toàn bộ phạm vi G6:

- VERIFY-01 vẫn OPEN: đã bổ sung HTTP/auth/CSRF/full Flyway75/MySQL native và UI cách ly riêng AI-01/AI-06,11 trường, replay, bản đối chứng, snapshot, ngưỡng/null, parent grant/kỳ hết hiệu lực; các module khác, fault injection SQL rộng, VPS và tải đại diện còn lại.
- VERIFY-02 vẫn OPEN:3 Gemini thật có2 kết quả được chấp nhận và1 HTTP503 fallback; usage đo được cho2 HTTP200. Chưa xác minh quota/billing Google, khả dụng dài hạn/VPS/Ollama, hoặc nguyên nhân con5 INVALID_RESPONSE lịch sử. Không đổi model/quota/token/timeout.
- VERIFY-03 vẫn OPEN: concurrency sáu người chỉ mock/shared-platform regression, chưa load test Gemini hoặc VPS.
- UX-04 vẫn OPEN cho phạm vi rộng: A31/A35/A36 và UX01–03 của AI-01 đã có source/HTTP/browser/ảnh. Hạn tuyển trong chi tiết trường hiện vẫn trình bày ISO theo formatter cũ; giá trị timestamp đã đối chiếu đúng, đây là giới hạn trình bày được quan sát, không kết luận dữ liệu bị sửa. Không thay formatter ngoài các lỗi đã tái hiện.
- TECH-01/02/03 và các giới hạn dữ liệu G4A không tự đóng. Chunk >500kB còn cảnh báo; chưa giải quyết đóng cưỡng bức trình duyệt/biên nhận sau restart.

Chi tiết [G3A.2-L RESULTS](../../../../outputs/ai-v3-g3a2l-20261221-r1/RESULTS.md). G4C PENDING. Lịch sử, các mục OPEN và quyết định đã duyệt được bảo toàn.
