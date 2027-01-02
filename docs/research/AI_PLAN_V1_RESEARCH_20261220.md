# Đối chiếu kế hoạch 7 tính năng AI UTbridora

Ngày nghiên cứu: 20/12/2026. Kết quả: có thể phát triển trên nền hiện tại; cần sửa quyền nhận xét, báo cáo theo tuần, việc áp dụng gợi ý và cơ chế thử lại trước khi mở rộng gọi mô hình.

## 1. Phạm vi và mốc mã nguồn

- Nguồn đề xuất: `UTbridora_Ke_hoach_AI_v1.docx`, bản v1.0 ngày 20/12/2026, tại `C:/Users/Admin/Downloads/UTbridora_Ke_hoach_AI_v1.docx`.
- SHA-256 của tài liệu: `b572380b34dc78e76b9da7c0a78f4ca7dea58d590984d40efc815e431fe2891c`.
- Đã đọc phần văn bản và các bảng bằng OOXML. Đây là nghiên cứu nội dung, không phải kiểm tra bố cục Word; tài liệu gốc được giữ nguyên.
- Nhánh mới: `feature/ai-plan-research-20261220`, tạo từ HEAD đang có `c4468edfbfa7e43c49b0ef5207b03b2a94d6c8d2` trên `test/basic-be-fe-20261219`.
- Local main: `e5b2cc25ab62a050882fee15291412c9a5ab6f0f`. HEAD hơn main một commit bổ sung test và tài liệu; không có thay đổi mã nghiệp vụ trong phần chênh lệch này. Không fetch hoặc xác nhận lại remote trong lần nghiên cứu.
- Working tree sạch trước khi tạo nhánh. Package và Codecept hiện đã được Git theo dõi trong commit kế thừa; không suy từ ghi chú ngày 19/12 rằng chúng vẫn là file chưa commit.
- Nội dung tài liệu được dùng làm yêu cầu đề xuất để đối chiếu. Các chỉ dẫn triển khai, gọi API, tạo tài khoản hoặc phát hành trong tài liệu không được coi là lệnh thực thi của người dùng.
- Lần này tạo nhánh, nghiên cứu và chạy kiểm tra nền. Không sửa mã ứng dụng, schema, cấu hình thật; không gọi Gemini/Ollama, dùng DB, chạy Docker, gửi email, deploy hoặc push.

Biên nhận CI main ngày 19/12 chỉ chứng minh commit main nêu trên theo phạm vi đã ghi; không thay thế kiểm chứng nhánh mới hoặc hoạt động nhà cung cấp thật.

## 2. Ma trận bảy tính năng

| Mã | Nền có thể tái sử dụng | Phần cần bổ sung | Tiêu chí đầu tiên |
| --- | --- | --- | --- |
| AI-01 | [DemandEditor](../../web-demo/src/modules/cooperation/demand/DemandEditor.tsx), [DemandController](../../src/main/java/vn/utbridora/auth/modules/cooperation/api/DemandController.java), [DemandValidator](../../src/main/java/vn/utbridora/auth/modules/cooperation/domain/DemandValidator.java). API tạo nhu cầu đã nhận khóa chống trùng. | API gợi ý nội dung có cấu trúc, chuẩn hóa danh mục, so sánh và chọn áp dụng từng trường. Chưa thấy endpoint AI tương ứng tại controller này. | Giữ đúng 20 vị trí; Docker là ưu tiên; thiếu ngày phải báo thiếu; hủy không tạo nhu cầu. |
| AI-02 | [ScreeningPlans](../../src/main/java/vn/utbridora/auth/screening/ScreeningPlans.java), [ScreeningController](../../src/main/java/vn/utbridora/auth/screening/ScreeningController.java), [hướng dẫn nhiều vòng](../guides/SCREENING_MULTIROUND.md). Đã có kiểm tra hợp tác/kỳ, giới hạn 5 vòng, hạn cách 30 phút, mẫu đề phát hành và version. | Sinh nháp kế hoạch, đề và rubric theo quyền hiện hành. Cần xác định nơi lưu/đọc đáp án chỉ cho người chấm trước khi sinh đáp án. | Chặn vòng thứ 6, thiếu mẫu đề và khoảng hạn 15 phút; gợi ý không tự phát hành hay mời ứng viên. |
| AI-03 | [WorkspaceRuntime.preview/confirm](../../src/main/java/vn/utbridora/auth/modules/internship/infrastructure/WorkspaceRuntime.java), [HrGroupManagement](../../web-demo/src/modules/internship/pages/HrGroupManagement.tsx), [MentorInvitations](../../web-demo/src/modules/internship/pages/MentorInvitations.tsx). Xem trước nhóm lưu version hồ sơ và hết hạn sau 15 phút. | Tổng hợp hồ sơ đủ điều kiện, Mentor sẵn có/lời mời chờ, lịch dự kiến. Thuật toán hiện chia theo sĩ số và thứ tự case ID; chưa lưu phương án cân bằng kỹ năng tùy ý. | 20 hồ sơ xuất hiện đúng một lần trong 4 nhóm; thay dữ liệu sau preview phải tính lại. Không ngầm giới hạn mỗi Mentor một nhóm nếu đó chỉ là giả định demo. |
| AI-04 | [AiTaskPlannerClient](../../src/main/java/vn/utbridora/auth/modules/internship/ai/AiTaskPlannerClient.java), [AiTaskPlannerService](../../src/main/java/vn/utbridora/auth/modules/internship/ai/AiTaskPlannerService.java), [AiTaskPlanner](../../web-demo/src/modules/internship/pages/AiTaskPlanner.tsx). Đã có ẩn danh, tải việc, sửa/bỏ chọn, fallback, quyền commit và đường ghi nghiệp vụ chuẩn. | Khung lộ trình theo tuần, phân rã từng giai đoạn, sản phẩm/tiêu chí/phụ thuộc. DTO task hiện không có trường phụ thuộc có cấu trúc. Sửa retry ở F04 trước. | Mỗi lần sinh tối đa 20 việc, commit tối đa 30; HR chỉ chuyển đề xuất; Mentor xác nhận đúng hồ sơ; mất phản hồi không sinh trùng. |
| AI-05 | [AiWorkflowAssistService](../../src/main/java/vn/utbridora/auth/modules/internship/ai/AiWorkflowAssistService.java), [StudentWeeklyReports](../../web-demo/src/modules/internship/pages/StudentWeeklyReports.tsx), [SubmissionPolicy](../../src/main/java/vn/utbridora/auth/modules/internship/domain/SubmissionPolicy.java). Đã có bản nháp local và vòng nộp/nhận xét. | Truyền tuần đã chọn, dùng sự kiện có timestamp; tách tồn đọng khỏi hoàn thành trong tuần. Kế hoạch cá nhân/checklist không tự đổi trạng thái nghiệp vụ. | Hai tuần liền nhau cho hai tập sự kiện đúng; có ca sát nửa đêm Việt Nam, việc xuyên tuần và tuần trống. |
| AI-06 | [PortalAssistant](../../web-demo/src/components/PortalAssistant.tsx), [AssistantController](../../src/main/java/vn/utbridora/auth/partner/AssistantController.java), [AssistantLiveStatsService](../../src/main/java/vn/utbridora/auth/partner/AssistantLiveStatsService.java), thống kê nhóm trong AiTaskPlannerService. Có nền trợ lý và action điều hướng. | Bộ chọn hành động theo trạng thái lưu và quyền trên đúng đối tượng; trả lý do, điều kiện thiếu, phạm vi dữ liệu và liên kết. Không coi gợi ý theo vai trò/route là đủ bằng chứng cho trạng thái đối tượng. | Mở gợi ý không ghi dữ liệu; thu hồi quyền đóng dữ liệu cũ; kết luận cả nhóm dựa trên truy vấn toàn nhóm. |
| AI-07 | [FreelanceProjects](../../src/main/java/vn/utbridora/auth/freelance/FreelanceProjects.java), [FreelanceInputs](../../src/main/java/vn/utbridora/auth/freelance/FreelanceInputs.java), [FreelanceDeliveries](../../src/main/java/vn/utbridora/auth/freelance/FreelanceDeliveries.java), [FreelanceQualityInputs](../../src/main/java/vn/utbridora/auth/freelance/FreelanceQualityInputs.java), [FreelanceWorkspace](../../web-demo/src/modules/freelance/FreelanceWorkspace.tsx). Đã có revision điều khoản, duyệt, ứng tuyển, bàn giao và nghiệm thu theo mốc. | Trợ lý nội dung theo từng bên trên chính quy trình Freelance; không tạo ScreeningPlan thực tập. Phải giải quyết trường thù lao bắt buộc ở F08. | Tối đa 5 mốc, mốc cuối đúng hạn chung; rubric xét năng lực tổng 100; đổi điều khoản qua revision; sinh viên được nộp bản sửa trực tiếp. |

Các giới hạn trên đã đối chiếu tĩnh với mã. Chưa có xác nhận HTTP/E2E hoặc gọi mô hình thật cho cả bảy tính năng.

## 3. Phát hiện cần đưa vào backlog

### F01 — Quyền gợi ý nhận xét chưa tương đương quyền nghiệp vụ

Ưu tiên P0 trước khi mở rộng dữ liệu gửi mô hình. `AiWorkflowAssistService.submissionReviewDraft` lấy assignment Mentor đang chọn và so `group_id`, nhưng không dùng đủ kiểm tra quyền ghi, enterprise/school/term, case scope và bàn giao task như `CoreSubmissionAccess.requireReview`. Nhánh nhận xét báo cáo tuần cũng chỉ so nhóm thay vì dùng `WeeklyReportAccessAdapter`.

`authority.selected()` đã kiểm tra hiệu lực assignment và quyền đọc hiện hành; không nên kết luận hệ thống hoàn toàn không kiểm tra thu hồi quyền. Sai khác đã xác nhận nằm ở chính sách đối với hồ sơ/bản nộp đích. Endpoint gợi ý cũng chưa kiểm tra bản nộp hiện tại và trạng thái `SUBMITTED` như `SubmissionPolicy.requireReview`.

Hướng sửa: tạo ranh giới đọc ngữ cảnh được phép dùng lại từ chính policy hiện hành, kiểm tra quyền và phiên bản trước khi dựng prompt. Không giữ transaction/khóa DB trong lúc chờ HTTP. Khi ghi nhận xét vẫn phải kiểm tra lại. Test bắt buộc gồm Mentor cùng nhóm nhưng chỉ được phân công case khác, khác kỳ, bị thu hồi, bản nộp cũ và trạng thái không hợp lệ; các ca bị từ chối không được gọi provider.

### F02 — Báo cáo tuần thực tế lấy toàn bộ trạng thái hiện tại

Ưu tiên P1. `weeklyReportDraft(auth, caseId)` không nhận tuần; SQL lấy mọi assignment của case, chỉ đọc `title`, `due_at`, `state`. Controller không có tham số tuần; hai nơi gọi trong StudentWeeklyReports cũng không gửi tuần. `suggestedWeekStart` luôn là thứ Hai tuần hiện tại.

Do đó trạng thái `COMPLETED` hiện tại không chứng minh đã hoàn thành trong tuần được chọn. Trường hợp không có dữ liệu vẫn sinh câu đã tìm hiểu/trao đổi Mentor; đây là khẳng định không có chứng cứ trong truy vấn.

Hướng sửa: nhận `weekStart` là thứ Hai, tính khoảng nửa mở `[thứ Hai 00:00, thứ Hai kế tiếp 00:00)` theo `Asia/Ho_Chi_Minh`, chuyển sang UTC khi truy vấn. Dùng timestamp của submission/review và nguồn sự kiện giao việc đáng tin cậy. V21 không có timestamp giao trên task/assignment; phải rà nguồn audit/sự kiện và các migration sau trước khi quyết định thêm schema. `due_at` chỉ là hạn, không thay cho thời điểm giao hoặc hoàn thành. Dữ liệu lịch sử thiếu bằng chứng phải báo thiếu; không tự suy diễn hoặc backfill ngày giả.

### F03 — Gợi ý có thể đổi lựa chọn kết quả và ghi đè nội dung đang soạn

Ưu tiên P1. [SubmissionWorkspace](../../web-demo/src/modules/internship/pages/SubmissionWorkspace.tsx) tại callback nhận gợi ý gọi cả `setReviewText(res.comment)` và `setVerdict(res.suggestedVerdict)`. Các callback tổng hợp báo cáo cũng gán thẳng các trường nội dung.

Hướng sửa: vùng xem trước riêng và hành động áp dụng do người dùng chọn; nội dung AI không đổi verdict. Giữ draft khi lỗi. Kết quả trả muộn phải khớp request/context/source version trước khi hiển thị hoặc áp dụng. Cần kiểm thử đổi hồ sơ/nhóm, sửa nội dung trong khi chờ và thu hồi quyền; nghiên cứu tĩnh chưa tái hiện tác động trả muộn trên UI thật.

### F04 — Giao việc tạo khóa mới khi người dùng thử lại

Ưu tiên P1. `AiTaskPlannerService.commit` nhận một khóa gốc và sinh khóa con ổn định theo chỉ số task; mỗi task đi qua `runtime.createTask`. Tuy nhiên `AiTaskPlanner.commitPlan` gọi `crypto.randomUUID()` mỗi lần gửi. Nếu máy chủ ghi thành công nhưng phản hồi bị mất, lần nhấn lại có khóa mới nên cơ chế chống trùng hiện có không nhận ra cùng thao tác.

Hướng sửa: lưu bộ `{context, body đã đóng băng, key}` cho một lần xác nhận, dùng lại khi kết quả chưa rõ; chỉ tạo thao tác mới khi đã giải quyết lần trước. [useWorkflowCommand](../../web-demo/src/modules/internship/useWorkflowCommand.tsx), [HrCohortActions](../../web-demo/src/modules/internship/pages/HrCohortActions.tsx) và test `internship-workflow.spec.ts` là mẫu cần đối chiếu. Ca nghiệm thu: hai lần nhấn, timeout sau ghi, retry cùng key/body và thay payload khi đang pending. Đây là rủi ro xác nhận từ luồng mã; chưa tạo dữ liệu thật để tái hiện.

### F05 — Kết nối AI đang có ba nơi triển khai riêng

Ưu tiên P1 cho đợt nền tảng. `AiTaskPlannerClient`, `AiWorkflowAssistService`, `AssistantLlmResponder` tự giữ HttpClient, thông tin provider và xử lý JSON/fallback. Chưa có lớp provider chung cho bảy tính năng. Các luồng đã đọc chưa thu thập `usageMetadata` để ghi token theo tính năng.

Hướng sửa: chia transport/provider dùng chung khỏi service nghiệp vụ; dùng DTO prompt tối thiểu, timeout, giới hạn output, mã lỗi lọc và usage rõ ràng. Giữ nguyên policy riêng từng nghiệp vụ. Chỉ dùng `responseMimeType=application/json` chưa phải schema nghiệp vụ; structured output vẫn cần kiểm tra giá trị ở backend theo [tài liệu Google](https://aistudio.google.com/docs/structured-output#best-practices).

Cờ `AI_EXTERNAL_LLM_ENABLED=false` hiện chặn Gemini; cả ba nơi vẫn cho phép provider Ollama độc lập. Không mô tả cờ này là công tắc tắt mọi lời gọi mô hình. Gemini lỗi hiện chuyển về local, không tự chuyển qua Ollama.

### F06 — Quota chung chưa được bảo vệ bởi giới hạn theo người dùng

Ưu tiên P1 trước diễn tập đồng thời. AiTaskPlannerController có giới hạn 15 yêu cầu/phút/người dùng, dùng chung cho các endpoint sinh nháp trong controller. Sáu người có thể tạo đến 90 yêu cầu/phút ở đó, chưa cộng chatbot và chưa kiểm tra token/phút.

Google áp quota theo project, với các chiều RPM/TPM/RPD; nhiều key hay nhiều tài khoản ứng dụng không tạo quota riêng. Cần lấy hạn mức thực tế trong AI Studio, giới hạn tổng lời gọi/độ đồng thời và tính cả chatbot. Một backend demo có thể bắt đầu bằng bộ điều phối có giới hạn trong tiến trình, không cần thêm hàng đợi phân tán. Cấu hình phải phản ánh số replica khi mở rộng. Nguồn: [Google rate limits](https://aistudio.google.com/docs/rate-limits).

### F07 — Nhận xét dự phòng đang khẳng định chất lượng sản phẩm chưa đọc

Ưu tiên P1. Luồng AI review dùng tiêu đề, mô tả, note và version; không đọc nội dung file sản phẩm. Khi không có verdict do Mentor chọn, fallback có thể gợi ý `ACCEPT` dựa trên note dài hoặc version >= 2. Mẫu nhận xét có câu đã kiểm tra và sản phẩm đáp ứng yêu cầu.

Hướng sửa: fallback chỉ hỗ trợ câu chữ từ dữ liệu có thật, không tự suy ra đạt/chưa đạt hay nói đã kiểm tra tệp. Nếu Mentor chưa đánh giá sản phẩm, hiện checklist để Mentor tự xác nhận. Tránh coi tên lớp/chú thích “Zero-PII” là bằng chứng không thể lọt thông tin: redaction hiện chủ yếu dựa regex và alias; cần DTO allowlist, dữ liệu giả khi demo và test rò dữ liệu trong cả prompt/log.

### F08 — Thiếu thù lao trong đề xuất Freelance chưa tương thích đầu vào lưu

Ưu tiên P2 khi làm AI-07. Tài liệu yêu cầu chỉ hiển thị thù lao khi có dữ liệu. `FreelanceInputs.Terms` hiện bắt buộc `referenceFee` là chuỗi số không âm và `currency=VND`.

Hướng xử lý: bản gợi ý được phép trả trường thiếu; trước khi lưu, yêu cầu người dùng nhập/xác nhận thù lao. Không tự dùng `0` để thay “chưa biết”. Nếu sản phẩm muốn hỗ trợ “thỏa thuận/chưa công bố”, cần quyết định contract và migration riêng thay vì chỉ sửa prompt.

## 4. Kiến trúc đề xuất

Đây là thiết kế để triển khai tiếp, chưa phải API đã tồn tại.

```mermaid
flowchart TD
    UI[Biểu mẫu hiện hành] --> A[Backend xác minh phiên và phạm vi]
    A --> S[Đọc dữ liệu và phiên bản nguồn]
    S --> R{Loại hỗ trợ}
    R -->|Trạng thái, lịch, phép tính| D[Quy tắc Java]
    R -->|Soạn nội dung| P[DTO tối thiểu và lớp provider chung]
    P --> V[Kiểm tra cấu trúc và giá trị]
    D --> W[Xem trước theo từng trường]
    V --> W
    W --> H[Người dùng sửa và xác nhận]
    H --> B[API nghiệp vụ kiểm tra lại quyền và version]
    B --> DB[(Bảng nghiệp vụ và ledger hiện hành)]
```

Hợp đồng phản hồi gợi ý nên có `requestId`, `feature`, `mode`, `suggestions`, `missingFields`, `warnings`, `sourceVersions`, và usage tùy chọn. Không trả bí mật, đáp án vào payload cho sinh viên hoặc quyền do mô hình tự suy ra. `mode` phân biệt provider thật, local và fallback; thiếu token phải biểu diễn “không có số liệu”, không giả thành 0.

Hành động AI-06 do Java chọn từ dữ liệu lưu; mô hình chỉ hỗ trợ diễn đạt nếu cần. Không để mô hình tự chọn URL ngoài allowlist hoặc tự gọi lệnh ghi. Chỉ giữ một nguồn trạng thái nghiệp vụ.

Bước đầu chưa cần schema cho bản gợi ý tạm thời. Riêng mốc lộ trình, phụ thuộc task, bằng chứng sự kiện lịch sử và thù lao chưa xác định cần phân tích contract trước khi hứa có thể lưu; không nhồi chúng vào một trạng thái quy trình song song.

## 5. Cấu hình, ngân sách và điều kiện môi trường

`application.yml` hiện đã khai báo default:

| Biến | Giá trị mặc định trong source |
| --- | --- |
| `AI_EXTERNAL_LLM_ENABLED` | `false` |
| `AI_TASK_PLANNER_PROVIDER` | `gemini` |
| `AI_GEMINI_MODEL` | `gemini-3.5-flash-lite` |
| `AI_GEMINI_API_KEY` | Rỗng |
| `AI_TASK_PLANNER_TIMEOUT_MS` | `20000` |
| `AI_OLLAMA_BASE_URL` | `http://host.docker.internal:11434` |
| `AI_OLLAMA_MODEL` | `qwen2.5:7b` |

[compose.staging.yaml](../../compose.staging.yaml) chưa forward các biến AI này vào backend. Đây là kết luận về file trong repo, không chứng minh cấu hình VPS hiện tại. Cần khai báo ở đúng Compose/runtime đang hoạt động trong đợt triển khai riêng. `host.docker.internal` không mặc nhiên là tên Ollama hợp lệ trên VPS Linux; nếu dùng dịch vụ cùng mạng phải chọn địa chỉ nội bộ phù hợp.

Frontend có deadline chung 30 giây trong [requestDeadline.ts](../../web-demo/src/requestDeadline.ts); default provider 20 giây chừa một phần thời gian cho xác thực và trả dữ liệu. Các lớp hiện còn clamp timeout khác nhau (planner tối đa 45 giây, assist/chatbot 25 giây). Vì vậy tăng một biến timeout không đảm bảo hoạt động xuyên suốt; phải đồng bộ và đo cả proxy.

Đã đối chiếu model và giá qua nguồn chính thức ngày 20/12/2026: `gemini-3.5-flash-lite` có tài liệu; giá Standard là 0,30 USD/triệu token vào và 2,50 USD/triệu token ra, gồm thinking trong output. Nguồn: [Google pricing](https://aistudio.google.com/docs/pricing#gemini-3.5-flash-lite), [Google model guide](https://docs.cloud.google.com/gemini/platform/models/guides/gemini-3-5-flash-lite?hl=en). Tài liệu công khai không chứng minh project của người dùng đã có quyền gọi model.

Tính lại theo chính giả định token trong DOCX:

| Kịch bản giả định | Token vào | Token ra | Tổng token | Phí tính được, USD |
| --- | ---: | ---: | ---: | ---: |
| Một bộ 7 chức năng | 14.500 | 14.800 | 29.300 | 0,04135 |
| Ba bộ | 43.500 | 44.400 | 87.900 | 0,12405 |
| Mười tám bộ | 261.000 | 266.400 | 527.400 | 0,74430 |

Công thức: `(token_vào × 0,30 + token_ra × 2,50) / 1.000.000`. Các phép cộng và làm tròn trong DOCX phù hợp. Đây không phải chi phí đã đo, mức trần hay kết quả load test. Đếm thêm request phân rã/tạo lại/retry và phần thinking chưa nằm trong giả định; không gộp token local thành token trả phí. Bản báo cáo tuần hiện chạy local 0 token, trong khi hàng AI-05 của dự toán bao gồm phạm vi hỗ trợ dự kiến rộng hơn.

Theo [điều khoản Gemini về dữ liệu](https://aistudio.google.com/docs/terms#data-use-unpaid), không gửi dữ liệu nhạy cảm/cá nhân/bí mật vào dịch vụ unpaid. Dịch vụ paid có cách sử dụng dữ liệu khác và vẫn có lưu giữ giới hạn cho mục đích bảo vệ dịch vụ; không đồng nghĩa với không lưu dữ liệu. Kế hoạch demo nên dùng dữ liệu giả và xác định đúng loại dịch vụ trước khi thử thật. Đây là đối chiếu điều khoản nhà cung cấp, không phải kết luận pháp lý về dữ liệu dự án.

## 6. Trình tự triển khai có thể rà soát

Giữ ước lượng 15–23 ngày công của DOCX làm dự toán ban đầu, chưa phải cam kết. Cập nhật sau đợt nền tảng vì còn thiếu bản thử và phép đo provider/VPS.

| Đợt | Đầu ra | Điều kiện chuyển đợt |
| --- | --- | --- |
| 0, nghiên cứu | Báo cáo này, mốc branch/HEAD, ma trận tái sử dụng và lỗi nền. | Bổ sung vị trí/commit của bản thử “2–12 tuần, 9/9 test” trước khi lấy code; nội dung DOCX hiện chưa đủ để kiểm chứng bản thử đó. Quyền 6 tài khoản, quota và runtime VPS vẫn cần xác minh ở đợt có phạm vi phù hợp. |
| 1, nền tảng | Sửa F01–F04/F07; tách provider, usage và hạn mức ở F05–F06; khung action AI-06. Có thể chia thành các commit sửa quyền, báo cáo, draft/retry và transport. | Test sai quyền trước provider; tuần đúng; giữ draft/verdict; retry không trùng; AI tắt vẫn thao tác được. |
| 2, nhu cầu và tuyển chọn | AI-01 rồi AI-02 trong biểu mẫu hiện có; phân tách câu hỏi/đáp án theo quyền. | Trường thiếu, chuẩn hóa, hủy, duplicate, 5 vòng, 30 phút và published template đúng. |
| 3, thực tập | AI-03/04/05 và action theo từng trạng thái. | Preview/version, thiếu Mentor, task limit, nộp–sửa–nộp lại–duyệt, biên tuần và quyền theo case. |
| 4, Freelance | AI-07, xác định F08 và action riêng cho project/agreement. | Revision duyệt lại; 1–5 mốc; sửa nộp trực tiếp; đúng thứ tự nghiệm thu; không tạo screening thực tập. |
| 5, phát hành riêng | Build Linux, tài khoản/dữ liệu giả, gọi thật, số liệu token/latency và diễn tập 6 phiên. | Đủ 7 tính năng, 6 phiên tiếp tục được; từng tính năng dùng provider có bằng chứng gọi thật; phân biệt fallback. Hồ sơ rollback phù hợp bản dữ liệu đang chạy. |

Các ca hồi quy cần giữ trong mỗi thay đổi: khác tổ chức/kỳ, sai case, revoke khi đang chờ, request cũ trả muộn, nhấn hai lần, ghi xong mất phản hồi, lỗi provider 429/timeout/JSON sai, và dữ liệu mẫu chứa định danh/bí mật phải bị loại khỏi prompt/log. Dùng provider giả cho ca lỗi; dùng request thật với dữ liệu giả để xác minh tích hợp, ghi rõ hai loại bằng chứng.

Khi triển khai thật mới chạy bộ Java liên quan, `npm run build`, `npm run test:internship` và Playwright screening/Freelance phù hợp; cần xác định harness trước để không vô tình dùng DB hay dịch vụ đang chia sẻ.

## 7. Kiểm chứng trong lần nghiên cứu

| Kiểm tra | Kết quả | Phạm vi bằng chứng |
| --- | --- | --- |
| Đọc DOCX, hash, Git branch và diff với local main | Đạt | Tài liệu có 163 dòng trích xuất gồm đoạn/bảng; nhánh mới tại đúng HEAD; phần hơn main là 1 commit test/tài liệu. |
| `npm.cmd run build` trong `web-demo` | Đạt, exit 0 | TypeScript ứng dụng, typecheck tests và Vite production build. Có cảnh báo chunk > 500 kB; không phải lỗi build. |
| `npm.cmd run test:unit -- internship-workflow.spec.ts internship-evaluation.spec.ts` | 12/12 đạt | Logic thuần của workflow/evaluation; không phải test HTTP, browser nghiệp vụ hoặc provider thật. |
| Maven offline, `-Dtest=AiWorkflowAssistServiceTest,TaskPlanAnonymizerTest test` | Chưa chạy được test | Cache mặc định không resolve parent Spring Boot 4.1.2. Thử chỉ định cache sẵn có `C:/Users/Admin/.m2/repository` đi xa hơn nhưng không resolve được Micrometer Prometheus 1.17.2 từ repository ID đang dùng. Đây là lỗi dependency resolution, không phải assertion Java thất bại. |
| Kiểm chứng bản thử “9/9”, toàn bộ E2E, 6 phiên, Gemini/Ollama và VPS | Chưa thực hiện | Không có đủ bằng chứng để kết luận đạt. Không suy build thành nghiệm thu AI. |

Biên nhận, bản trích xuất và log nằm tại `D:/HKDN-TTTV-UTH/outputs/ai-plan-research-20261220/`. Chúng phục vụ truy vết nghiên cứu; không chứa khóa API hay dữ liệu tài khoản thật. Báo cáo này là thay đổi tài liệu để rà soát; chưa commit hoặc push.

## 8. Bổ sung đối chiếu cấu hình và kịch bản do dev khác gửi

Người dùng cung cấp thêm một block cấu hình và kịch bản HR–Mentor–Sinh viên khoảng 5 phút, cho biết nguồn là dev khác. Đối chiếu dưới đây vẫn trên HEAD `c4468ed`; không có log chạy thật, runtime commit hoặc kết quả API kèm theo để xác nhận câu “đang chạy ổn”. Đây là mô tả phần thực tập/trợ lý hiện có, chưa phải bằng chứng hoàn tất bảy tính năng của kế hoạch.

Giá trị khóa API trong tin nhắn đã được loại hoàn toàn khỏi báo cáo và biên nhận. Nếu khóa thật, cần thu hồi/cấp lại trước khi tiếp tục dùng hoặc chia sẻ; chưa có thao tác quản lý khóa hay gọi thử trong lần đối chiếu này.

### 8.1. Cấu hình khớp tên biến, còn thiếu bằng chứng được nạp vào runtime

| Tên biến được gửi | Spring property hiện có | Kết luận tĩnh |
| --- | --- | --- |
| `AI_EXTERNAL_LLM_ENABLED` | `app.ai.external-llm-enabled` | Đặt true cho phép nhánh Gemini khi có key; không chứng minh request đã gọi thành công. |
| `ASSISTANT_LOG_QUERY_TEXT` | `app.ai.assistant.log-query-text` | Có mapping; false khiến phần ghi learning log của AssistantController lưu dấu đã che thay cho nguyên văn câu hỏi. Không phải công tắc tắt mọi log hay chặn gửi prompt. |
| `AI_TASK_PLANNER_PROVIDER` | `app.ai.task-planner.provider` | Có provider `gemini`, dùng ở cả planner, gợi ý nhận xét và trợ lý U. |
| `AI_GEMINI_MODEL` | `app.ai.task-planner.gemini-model` | Model ID được gửi trùng default của source. |
| `AI_GEMINI_API_KEY` | `app.ai.task-planner.gemini-api-key` | Có mapping; không lưu, in hoặc thử giá trị key đã gửi. |
| `AI_TASK_PLANNER_TIMEOUT_MS` | `app.ai.task-planner.timeout-ms` | 20000 trùng default YAML; vẫn chịu deadline và clamp từng lớp như mục 5. |

Hai cách env/properties mô tả cùng nhóm tham số. Đây là cấu hình tính năng AI; để chạy được trên server, container/JVM phải thực sự nhận chúng và gọi được provider.

File mang tên riêng `ai-planner.private.properties` không mặc nhiên được Spring Boot đọc chỉ vì file tồn tại; phải nằm trong cơ chế nạp cấu hình đã xác định, chẳng hạn `spring.config.import` hoặc `spring.config.additional-location`. Thêm vị trí phải giữ các nguồn cấu hình hiện hành; `spring.config.location` có thể thay thế vị trí mặc định. Nguồn: [Spring Boot 4.1 externalized configuration](https://docs.spring.io/spring-boot/4.1/reference/features/external-config.html).

Với Compose, môi trường container cần khai báo qua service `environment`/`env_file` hoặc cơ chế secret đã nối vào ứng dụng; chỉ có file `.env` dùng nội suy chưa đủ. `compose.staging.yaml` hiện không forward nhóm AI. Nguồn: [Docker Compose environment](https://docs.docker.com/compose/how-tos/environment-variables/set-environment-variables/). Không suy cấu hình VPS từ file staging này.

### 8.2. Đối chiếu từng điểm trình diễn

| Nội dung dev mô tả | Kết luận từ source | Cách trình bày phù hợp |
| --- | --- | --- |
| `@chatbot mời mentor ...`, `@chatbot luồng mentor` | Có parser trong [GroupChat](../../web-demo/src/modules/collaboration/GroupChat.tsx) và biểu mẫu [ChatMentorInvitation](../../web-demo/src/modules/collaboration/ChatMentorInvitation.tsx). Gửi lời mời còn yêu cầu HR đúng scope, email và căn cứ phân công. | Lệnh mở biểu mẫu/ngữ cảnh; HR xem lại rồi tự xác nhận gửi. Việc mời có thể dẫn đến email nghiệp vụ nên diễn tập phải chuẩn bị người nhận phù hợp. |
| U trả “bao nhiêu nhu cầu và đợt thực tập” | Nhánh enterprise của AssistantLiveStatsService đếm hợp tác, hồ sơ chia sẻ, đợt và case đang thực hiện; không đếm bảng `demands`. Scope tổng hợp theo các membership doanh nghiệp active của người dùng, không nhận enterprise/term đang chọn trong câu hỏi. | Đổi câu hỏi thành “Doanh nghiệp tôi đang có bao nhiêu đợt thực tập và hồ sơ đang thực hiện?”. Không giới thiệu kết quả là số nhu cầu hoặc số riêng kỳ đang mở. |
| Điểm tải Cao=3, Bình thường=2, Thấp=1 | Đúng; Java tính tải việc mở, cộng 1 cho `REVISION_REQUIRED`, cộng 2 cho quá hạn. Việc `SUBMITTED`/`COMPLETED` không tính tải mở. | Nói backend tính tải; AI hỗ trợ tách và đề xuất nội dung. Không gọi phép tính tải là suy luận của mô hình. |
| Lần sinh đầu tiên luôn giao cho người nhẹ tải nhất | Chế độ BALANCED có thể giữ phân công LLM khi chưa bị coi là lệch đáng kể, và còn bảo toàn chỉ định người nhận trong mô tả. | Không cam kết mọi lần sinh đều đạt phân công nhẹ tải nhất. Dùng nút cân bằng lại nếu muốn chứng minh thuật toán xác định. |
| Nút Cân bằng tải/Chia xoay vòng không tốn token | Đúng với `rebalanceDrafts`: tính lại trên draft/member hiện có tại trình duyệt, không gọi API. Xoay vòng ưu tiên đều số việc mới; không đảm bảo ai cũng có việc khi số việc ít hơn số người. | Phân biệt lần “Gợi ý chia việc” có thể gọi provider với thao tác cân bằng lại local. |
| `@chatbot tiến độ`, `nhắc hạn`, `chờ duyệt` là nội bộ | Đúng với các lệnh được nhận diện, gọi `readGroupAiProgress` và truy vấn DB; mốc nhắc là quá hạn hoặc trong 48 giờ tới. Nút đưa nhắc hạn chỉ điền ô chat. | Người dùng vẫn quyết định gửi tin. Không suy mọi câu `@chatbot` đều 0 token: lệnh khác có thể mở planner và tự tạo gợi ý. |
| “Mới giao”, việc mới nổi đầu bảng | TaskBoard giữ `recentTaskIds` trong React state, cập nhật từ callback và DOM event trong phiên trình duyệt hiện tại. Không có dấu “mới” theo người dùng được lưu bền ở đoạn mã này. | Có cơ sở cho thao tác Mentor vừa giao trong cùng phiên. Chưa thể hứa sinh viên đăng nhập ở cửa sổ khác/reload cũng có nhãn và thứ tự đó; cần test nhiều phiên hoặc bổ sung cơ chế phù hợp. |
| Gợi ý nhận xét bám sát bài nộp | Đầu vào hiện là metadata/note/version, không đọc nội dung tệp hay URL sản phẩm. Còn các vấn đề F01, F03 và F07. | Nói “gợi ý câu chữ từ thông tin được phép đọc”; Mentor tự kiểm tra sản phẩm và quyết định kết quả. |
| Báo cáo tuần đọc nhiệm vụ thật trong tuần | Đúng ở phần local 0 token; sai ở bảo đảm lọc tuần: truy vấn hiện lấy trạng thái mọi nhiệm vụ của case, không nhận khoảng tuần. | Trước khi sửa F02 chỉ giới thiệu là nháp từ trạng thái công việc hiện tại, cần sinh viên rà soát; chưa nhận là tổng hợp đúng tuần. |
| U tìm kỹ năng còn thiếu, 0 token | Có nhánh local so sánh mã kỹ năng hồ sơ với tối đa 40 dòng nhu cầu có hợp tác APPROVED tại trường của membership sinh viên; ưu tiên required gấp đôi preferred và lấy tối đa 5 mã thiếu. | Đây là đối chiếu mã kỹ năng trên tập giới hạn, không phải đánh giá năng lực thực tế hoặc toàn bộ nhu cầu. Truy vấn hiện chưa lọc riêng kỳ ACTIVE/hạn tuyển, và `LIMIT 40` chưa có `ORDER BY`; cần rà trước khi dùng làm khuyến nghị chính thức. |
| “Mọi dữ liệu đều Zero-PII” | Có alias SV_k và redaction theo pattern; không đủ bằng chứng để bảo đảm tuyệt đối mọi dữ liệu tự do/đầu ra/log đều sạch. | Dùng diễn đạt “có bước ẩn danh và che thông tin trước khi gửi mô hình; demo dùng dữ liệu giả”. Thêm ca kiểm tra dữ liệu trước khi gọi thật. |
| Các câu U thống kê/kỹ năng chắc chắn không gọi mô hình | Khi `tryAnswer` nhận diện và thành công sẽ trả `mode=local-db` trước LLM. Không khớp intent hoặc lookup lỗi có thể đi tiếp sang bộ trả lời thông thường. | Kiểm tra `mode` của đúng response, không chỉ dựa câu hỏi mẫu hoặc việc có câu trả lời. |

Nguồn chính cho số liệu/kỹ năng và thứ tự chọn nhánh: [AssistantLiveStatsService](../../src/main/java/vn/utbridora/auth/partner/AssistantLiveStatsService.java), [AssistantController](../../src/main/java/vn/utbridora/auth/partner/AssistantController.java). Nguồn điểm tải và phân bổ: AiTaskPlannerService/Client/TSX đã liên kết ở mục 2. Nội dung này là đọc source; không tạo lời mời, giao task, đăng nhập tài khoản demo hay xác minh dữ liệu các tài khoản được dev nêu.

### 8.3. Phần bổ sung làm thay đổi nghiên cứu thế nào

Kịch bản giúp xác định phần hiện có để tái sử dụng ở AI-03/04/05/06. Nó không phủ AI-01 tạo nhu cầu bằng AI, AI-02 sinh nội dung tuyển chọn hoặc AI-07 Freelance, và không giải quyết các lỗi nền đã ghi.

Bổ sung hai ca nghiệm thu: nhiều membership/kỳ khi hỏi U và nhiều phiên trình duyệt khi kiểm tra việc mới giao. Với Gemini thật, cần bằng chứng đúng commit/cấu hình được nạp, response mode/model và kết quả có cấu trúc từ dữ liệu giả; fallback không tính là Gemini thành công. Cần cập nhật lời thuyết minh theo bảng trước khi dùng kịch bản làm biên bản nghiệm thu.

Lần bổ sung chỉ sửa tài liệu; không đổi cờ AI, cấu hình riêng, code, DB hoặc runtime. Các kết quả build/test ở mục 7 thuộc lần nghiên cứu trước, không chạy lại cho thay đổi tài liệu này.
