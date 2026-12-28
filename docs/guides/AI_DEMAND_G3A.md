# Nhu cầu AI và bước tiếp theo — G3A

G3A bổ sung AI-01 tại `DemandEditor` và AI-06 trong chi tiết nhu cầu/hợp tác. Đây là gợi ý nháp; không tự lưu, gửi hợp tác, thay trạng thái, gửi thông báo hoặc email. Không thêm dependency, biến cấu hình hay migration.

## Hợp đồng API

- `POST /api/v1/enterprise/demands/ai-draft`: `{scope, description}`; mô tả 1–6.000 ký tự.
- `POST /api/v1/enterprise/demands/ai-draft/validate-context`: `{scope, contextVersion}`; chỉ kiểm tra lại quyền/phạm vi/phiên bản trước khi đưa gợi ý vào form.
- `GET /api/v1/enterprise/demands/{id}/next-steps?version=...`.
- `GET /api/v1/{school|enterprise}/cooperations/{id}/next-steps?version=...`.
- `GET /api/v1/screening/manage-scopes/{id}`: đọc một phạm vi bằng guard của bộ chọn hiện hành, phục vụ liên kết `/tuyen-chon?cooperationId=...`.

Các endpoint sử dụng phiên hiện hành và `X-Organization-Id`; POST dùng CSRF chuẩn. `scope` gồm `schoolOrgId`, `termId`, `academicCatalogVersion`, `taxonomyVersion`, `demandId`, `expectedVersion`. Hai trường cuối phải có mặt, mang `null` khi tạo mới. Khi sửa phải là nhu cầu DRAFT đang cho phép sửa, đúng tổ chức/trường/kỳ và phiên bản. Parser dùng strict mapper của DemandJson; không nới quy tắc nullable của DTO lưu cũ.

Response nháp gồm `mode`, `status`, `contextVersion`, `fields`, `required`, `preferred`, `majorCodes`, `durationWeeks`, `supportVndPerMonth`, `missing`, `conflicts`, `notices`. `contextVersion` là dấu nhận biết snapshot, **không cấp quyền**. Mọi lần kiểm tra đều đọc lại quyền và nguồn hiện hành. Lỗi quyền/phiên bản không trở thành fallback.

## Nguồn dữ liệu và giới hạn nhận diện

G3A.2 mở rộng `DemandDraftFacts` bằng hai helper hẹp `DemandDraftDates` và `DemandDraftText`. Bản gốc ở ô trợ lý vẫn được giữ; mô tả có phân mục được tách thành công việc/yêu cầu và quyền lợi thay vì đưa nguyên đầu vào vào trường công việc. Phần chưa phân loại được giữ để kiểm tra. Chỉ bỏ chỉ dẫn trợ lý có tiền tố rõ; không bỏ câu nghiệp vụ chỉ vì chứa từ “gợi ý”. Chỉ ánh xạ kỹ năng/ngành từ nguồn chuẩn đang hoạt động.

Ngày được đọc theo ISO, `d/M/yyyy`, `d-M-yyyy`, nhãn đầy đủ và cách viết “ngày 11 tháng 1 năm 2027”. Hạn cần cả ngày và giờ rõ ràng (`17:00`, `17h30`, `17 giờ 30`); không tự chọn giờ cho ngày chưa có giờ. Thời điểm hạn được preview theo giờ Việt Nam và mapper form chuyển thành Instant với `+07:00`; đọc lại bằng `Asia/Ho_Chi_Minh`, không phụ thuộc timezone trình duyệt. Preview dùng `dd/MM/yyyy HH:mm[:ss]`, ngày dân sự không đổi múi giờ. Ngày sai, mâu thuẫn hoặc ngoài khoảng kỳ đã xác minh không được tự sửa hoặc áp dụng. Không suy ngày kết thúc từ số tuần. Đối chiếu thời lượng tính cả hai đầu: 11/01/2027–04/04/2027 = 84 ngày = 12 tuần; cảnh báo chỉ để người dùng giữ/chỉnh tay.

Ngành được đối chiếu theo tên/mã trong đoạn ngành, kể cả danh sách, “và” và tên không dấu khi duy nhất. Kỹ năng được phân bắt buộc/ưu tiên theo ngữ cảnh, không biến phủ định thành yêu cầu. Cấp độ 1–5 và số năm chỉ điền khi được nêu; tháng chỉ đổi khi biểu diễn chính xác, không làm tròn để tự tạo ngưỡng. Tên không có trong danh mục hoặc mơ hồ phải bổ sung thủ công, không sáng tạo mã. Lựa chọn/ngưỡng thủ công có trước được hợp nhất, không tự xóa hoặc chuyển nhóm.

DemandModels hiện không có cột riêng cho vị trí, thời lượng, hỗ trợ tiền, yêu cầu ứng viên hay nội dung công việc: các thông tin này được giữ trong `description`/`benefits`, kèm dữ kiện nhận diện để đối chiếu. Không tạo cột mới hoặc thay yêu cầu lưu chính thức. Ngành và địa điểm vẫn theo tính bắt buộc hiện hành.

Model nhận **phần nội dung cần thiết đã lọc thông tin liên hệ/ID và phần giới thiệu doanh nghiệp**, không nhận hồ sơ server hoặc phạm vi tổ chức/trường/kỳ. JSON của model chỉ gồm tiêu đề và các đoạn mô tả, vị trí, yêu cầu ứng viên, nội dung công việc; từng giá trị phải trích nguyên văn từ đoạn được cung cấp. Tùy chọn phrasing giữ tập đóng của G3A.1, Java trình bày từ dữ kiện đã xác minh. Với đầu vào phân mục, không nối lại toàn bộ bản gốc hoặc nhân đôi quyền lợi. Quyền lợi giữ các khoản phi tiền; khoảng hỗ trợ/chu kỳ khác tháng/thỏa thuận không được biến thành mức tháng cố định. Giới hạn 200/10.000/2.000 ký tự và grounding giữ nguyên. Bộ lọc không phải chứng minh tuyệt đối không có PII trong mọi văn bản tự do; người dùng được hướng dẫn tránh nhập PII, nghiệm thu mẫu dữ liệu trước khi bật cloud.

Parser ưu tiên không điền hơn đoán. Cách viết không được nhận diện phải bổ sung bằng tay. Catalog kỹ năng đọc tối đa 1.000 mục, thông báo rõ nếu chưa đầy đủ; không kết luận các mục ngoài trang đã đọc. Lưu thực tế tiếp tục kiểm tra toàn bộ reference, quyền, trạng thái, expectedVersion và idempotency bằng DemandService/CooperationService hiện có.

## Kết nối, transaction và giao diện

`AiConnection.Feature.DEMAND_DRAFT` dùng cùng AiAdmission/AiUsage, quota, timeout tổng, dedupe, Gemini/Ollama và fallback của G2A; không có HTTP client riêng. Transaction đọc của DemandDraftAccess kết thúc trước HTTP. Kiểm tra lại sau thành công, lỗi, quota, duplicate và trước chuyển provider. Token chưa đo vẫn là unknown theo nền tảng.

State thuần `AiPreviewSession` được đưa lên `src/ai`; đường dẫn cũ re-export để giữ tương thích. Hook/AiDraftPreview cũ phụ thuộc lỗi và nội dung nghiệp vụ internship nên không nhập chéo vào cooperation. Bảng so sánh nhu cầu tái dùng session thuần; chỉ áp dụng trường hợp lệ, chưa bị người dùng sửa, sau xác minh context. Hủy/đổi phạm vi/phiên bản bỏ phản hồi muộn; validation hoặc AI lỗi giữ nguyên form. Việc áp dụng không gọi API lưu. Preview sắp theo thứ tự form, có tên ngành/kỹ năng, mở rộng văn bản dài, đếm trường đã áp dụng/đã khớp/cần xử lý; cảnh báo thiếu danh mục hiển thị trực tiếp. Nhãn “Đang sử dụng bộ xử lý nội bộ” phân biệt với nguồn Gemini/Ollama; fixture luôn ghi mô phỏng.

Không thêm API, client provider, dependency, biến môi trường hoặc migration trong G3A.2. `DemandDraftAccess.Snapshot` chỉ thêm metadata ngày kỳ từ nguồn đã xác minh; guard vẫn đọc lại quyền/phiên bản. Log adapter bổ sung mã hữu hạn `SCHEMA_INVALID`, `GROUNDING_FAILED`, `PHRASING_INVALID`, không log prompt hoặc response. Lỗi trước callback vẫn dùng status chung của AiConnection; không suy nguyên nhân con nếu chưa có bằng chứng.

AI-06 chỉ dùng Java và projection/guard của owner hiện hành. SUBMITTED phía doanh nghiệp là chờ; phía trường có quyền được mở đúng hồ sơ. APPROVED chỉ gợi ý tuyển chọn cho doanh nghiệp có SCREENING_MANAGE hiện hành, đúng trường, kỳ ACTIVE chưa qua ngày cuối tại Asia/Ho_Chi_Minh. Cờ tuyển chọn tắt hoặc thiếu quyền thì ẩn nút. Mỗi nút kiểm tra lại trước điều hướng; màn đích tiếp tục guard riêng. G3A chỉ mở chức năng tuyển chọn hiện có, không tạo nội dung hay nghiệp vụ AI của G3B.

Kiểm thử/ảnh G3A và G3A.1 giữ nguyên tại outputs tương ứng. Bằng chứng bổ sung: `outputs/ai-v3-g3a2-20261221-r1/` ngoài repo. Chỉ dùng dữ liệu giả và transport giả. Browser D01 sử dụng JSON do service Java thực xuất trong test, rồi kiểm payload và đọc lại bằng HTTP giả; không thay cho round-trip SQL/Flyway. Kết quả từng lượt, hash source thực, giới hạn provider thật và chẩn đoán metadata runtime có sẵn được ghi riêng, không suy PASS provider từ mock.
# Kiểm chứng local G3A.2-L — 21/12/2026

Ba GET next-steps của nhu cầu/hợp tác được xác thực tại security chain; owner service tiếp tục kiểm tổ chức, quyền hiện hành và version. Doanh nghiệp đã gửi chỉ nhận hướng dẫn chờ trường duyệt; không có lệnh tự duyệt. Khi hợp tác đã duyệt và kỳ còn hiệu lực, gợi ý tái dùng projection tuyển chọn: lập kế hoạch hoặc tiếp tục đúng kế hoạch DRAFT/PUBLISHED được phép. Deep link có thể chứa `cooperationId` và `planId`; frontend kiểm lại options/quan hệ/quyền trước khi mở, không chuyển sang bản ghi khác khi sai ID.

Preview/apply chỉ điền form. Ngưỡng kỹ năng chưa nêu giữ null; giá trị người dùng nhập vẫn đi qua writer/validation chuẩn. Khi hồ sơ cần bổ sung, phía trường có thể đang xem bản SUBMIT gần nhất trong khi doanh nghiệp đang sửa bản làm việc; đây là khác biệt snapshot hợp lệ.

G3A.2-L có bằng chứng HTTP/auth/CSRF/full Flyway/MySQL cách ly, dữ liệu mô phỏng và Gemini thật được kiểm soát. Không suy nghiệm thu VPS hoặc tải sáu người từ các kiểm chứng này. Xem `../../../../outputs/ai-v3-g3a2l-20261221-r1/RESULTS.md`, `GEMINI_CALL_LEDGER.json` và các receipt runtime riêng. Không đổi model, quota, token/timeout limit, provider dự phòng hay hợp đồng lưu nghiệp vụ trong giai đoạn này.

## G3A.3 — mô tả tự nhiên và đề xuất có xác nhận, 22/12/2026

Khoảng `thực tập từ 10/1/2027 9h00 - 4/4/2027 9h00` được đọc thành hai ngày dân sự. Giờ không có trường lưu riêng cho thời gian thực tập; nếu còn trong mô tả thì chỉ là văn bản đối chiếu. Hạn tuyển/hạn nộp hồ sơ có ngày và giờ rõ được preview theo Việt Nam, mapper chuẩn chuyển Instant +07:00. Không lấy năm/giờ máy chạy khi thiếu; ngày sai/chưa nhận diện/mâu thuẫn khác với chưa cung cấp. 10/01–04/04 là85ngày,12tuần là84ngày; cảnh báo không tự sửa ngày. 11/01–04/04 là đối chứng84ngày.

Các câu chỉ dẫn độc lập theo dòng `kỹ năng bạn tự gợi ý`, `gợi ý thêm kỹ năng phù hợp`, `gợi ý ngành phù hợp`, `chỉ dùng những kỹ năng tôi đã nêu`, `không gợi ý thêm` được tách khỏi nội dung nghiệp vụ. Phủ định thắng yêu cầu mở rộng. Không tuyên bố hiểu mọi câu chỉ dẫn nằm giữa văn xuôi; câu công việc có từ “gợi ý” vẫn giữ.

Response thêm metadata tùy chọn `suggestions[{kind,code,name,reason}]` tách khỏi dữ kiện đã nêu. Quy tắc Java hẹp cho vị trí Backend Java có thể đề xuất Java/Git và ngành Công nghệ thông tin nếu mục duy nhất thực sự có trong danh mục ACTIVE đúng phạm vi, và người dùng yêu cầu rõ loại gợi ý đó. Quy tắc không thay Spring Boot bằng Java hoặc MySQL bằng SQL; không tạo taxonomy/LLM client mới. Các lĩnh vực khác chưa có quy tắc dùng nhập tay, thông báo chưa có đề xuất có căn cứ. Danh mục chưa đọc đủ phải hiển thị giới hạn, không khẳng định mục không tồn tại.

Đề xuất bổ sung không có nhóm mặc định. Chọn Bắt buộc/Ưu tiên hoặc xác nhận ngành → Thêm vào gợi ý → Áp dụng có validate-context → Lưu bản nháp tường minh. Apply-all bỏ đề xuất chưa xác nhận. Không suy level/số năm, không chuyển nhóm/xóa ngưỡng thủ công. Summary phân biệt tạo gợi ý/chưa áp dụng, đã áp dụng N trường và đã khớp; không đếm tuần/tiền thành cột lưu. Diễn đạt vẫn theo evidence/mẫu đóng, không nối nhiều bản input vào mô tả. Bằng chứng mock và phạm vi thực kiểm: `../../../../outputs/ai-v3-g3a3-20261222-r1/RESULTS.md`; không cập nhật Docker8080 hoặc sử dụng ngân sách provider thật trong giai đoạn này.
