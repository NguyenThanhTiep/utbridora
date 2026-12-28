# 08. Sẵn sàng triển khai

> Audit source ngày 20/12/2026, HEAD `c4468edfbfa7e43c49b0ef5207b03b2a94d6c8d2`. Chưa triển khai. Trạng thái runtime/DB/provider thật được ghi riêng là UNVERIFIED.


## Kết luận

UNVERIFIED cho runtime VPS hiện tại, credential presence, model access, quota, network egress, tài nguyên và sáu phiên đồng thời. Source có fallback local nên demo không bắt buộc cài Ollama; chưa chứng minh chất lượng/latency sáu người. Audit không SSH, chạy Docker, đọc .env/private config, truy vấn DB, gửi email hay gọi AI trả phí.

## Docker và Compose source

Backend Dockerfile multi-stage Maven/Temurin 21, runtime UID 10001, /data/files, health readiness; package skipTests nên cần gate test riêng. Frontend Node 24 build → nginx unprivileged, assets tĩnh/same-origin API. Image tag chưa đồng nghĩa image ID/revision đang chạy. Căn cứ `Dockerfile:1` — `backend Docker build`; `web-demo/Dockerfile:1` — `frontend Docker build`.


| Compose source | Services | Environment AI khai báo tường minh | env_file | Giới hạn kết luận |
| --- | --- | --- | --- | --- |
| ai-service/compose.isolated.yaml | semantic | semantic: AI_INTERNAL_TOKEN; semantic: AI_MODEL_PATH; semantic: AI_CPU_THREADS; semantic: AI_ENCODE_BATCH_SIZE; semantic: AI_TIMEOUT_SECONDS | Không khai báo | Chỉ parse YAML source; không nội suy hoặc đọc file env |
| compose.local.yaml | mysql, mailpit, backend, frontend | Không có trong environment được parse | Không khai báo | Chỉ parse YAML source; không nội suy hoặc đọc file env |
| compose.monitoring.yaml | backend, prometheus, grafana, node-exporter | Không có trong environment được parse | Không khai báo | Chỉ parse YAML source; không nội suy hoặc đọc file env |
| compose.onboarding.yaml | backend | Không có trong environment được parse | Không khai báo | Chỉ parse YAML source; không nội suy hoặc đọc file env |
| compose.partner-demo.yaml | mysql, mailpit, scanner | Không có trong environment được parse | Không khai báo | Chỉ parse YAML source; không nội suy hoặc đọc file env |
| compose.partner-docker.yaml | mysql, scanner, mailpit, ollama [profiles: assistant-experimental], dataset-init, backend, frontend | ollama: OLLAMA_KEEP_ALIVE; ollama: OLLAMA_NUM_PARALLEL; dataset-init: AI_ADVISORY_ENABLED; dataset-init: AI_ADVISORY_WORKER_ENABLED; dataset-init: AI_MATCHING_ENABLED; backend: AI_ADVISORY_ENABLED; backend: AI_ADVISORY_WORKER_ENABLED; backend: AI_MATCHING_ENABLED | Không khai báo | Chỉ parse YAML source; không nội suy hoặc đọc file env |
| compose.scanner.yaml | backend, clamav | Không có trong environment được parse | Không khai báo | Chỉ parse YAML source; không nội suy hoặc đọc file env |
| compose.staging.yaml | mysql, backend, frontend | Không có trong environment được parse | Không khai báo | Chỉ parse YAML source; không nội suy hoặc đọc file env |
| compose.yaml | mysql, mailpit | Không có trong environment được parse | Không khai báo | Chỉ parse YAML source; không nội suy hoặc đọc file env |


Không thay layout production bằng compose.staging.yaml: file staging chỉ là template source và không đại diện các dịch vụ hiện hữu. Cờ AI_ADVISORY cũ ở template không kích hoạt lại service đã retirement; cần tránh mang hiểu nhầm đó sang template phát hành mới (`src/main/java/vn/utbridora/auth/modules/matching/api/AdvisoryController.java:18` — `AdvisoryController.retired`). Ollama service ở partner-docker là một cấu hình riêng, không chứng minh đã cài trên VPS hoặc backend đã nhận provider/address.

## Tên biến và trạng thái cấu hình


| Tên biến | Trạng thái xác định từ source | Runtime |
| --- | --- | --- |
| AI_EXTERNAL_LLM_ENABLED | Có mapping; default source tắt nhánh Gemini | UNVERIFIED |
| AI_TASK_PLANNER_PROVIDER | Có mapping; chọn provider, không phải chuỗi failover Gemini → Ollama | UNVERIFIED |
| AI_GEMINI_MODEL | Có mapping/model ID mặc định trong source | Chưa thử quyền truy cập model của project |
| AI_GEMINI_API_KEY | Có mapping; không đọc hoặc xuất giá trị | Presence/validity UNVERIFIED |
| ASSISTANT_LOG_QUERY_TEXT | Có mapping; default không giữ nguyên văn câu hỏi trong learning log | Không phải tắt mọi log |
| AI_TASK_PLANNER_TIMEOUT_MS | Có mapping; deadline xuyên UI/proxy cần đồng bộ | UNVERIFIED |
| AI_OLLAMA_BASE_URL, AI_OLLAMA_MODEL | Có mapping; địa chỉ mặc định mang giả định host development | Không giả định hợp lệ trên Linux |
| AI_MATCHING_ENABLED, AI_MATCHING_BASE_URL, AI_MODEL_REVISION, AI_MATCHING_TIMEOUT_MS, AI_MATCHING_WORK_TIMEOUT_MS, AI_MATCHING_QUEUE_CAPACITY, AI_MATCHING_RETAINED_RUNS, AI_MATCHING_MAX_PROFILES, AI_MATCHING_RESULT_TTL_SECONDS | Semantic là luồng riêng, có cấu hình/revision/queue riêng; mapping tại application.yml và SemanticConfiguration | UNVERIFIED |
| AI_INTERNAL_TOKEN, AI_MODEL_PATH | ai-service internal token/model path, không thuộc Gemini | Presence/model mount UNVERIFIED |
| DB_*, SPRING_FLYWAY_LOCATIONS, MAIL_*, MANAGEMENT_ENDPOINTS_WEB_EXPOSURE_INCLUDE | Tồn tại các ranh giới cấu hình DB/schema/mail/metrics phải giữ khi phát hành | Không đọc giá trị trong audit |


Nguồn `src/main/resources/application.yml:122` — `app.ai configuration`; `src/main/java/vn/utbridora/auth/modules/matching/semantic/SemanticConfiguration.java:12` — `SemanticConfiguration.schoolSemanticObserver`; `compose.staging.yaml:19` — `staging backend environment`. Compose staging không forward nhóm generative AI. Biến shell/.env để nội suy chưa đủ nếu service không truyền vào JVM; file tên riêng phải được Spring import/additional-location hoặc secret integration thực sự nạp. Không tạo file .env mẫu chứa key để “sửa” trong audit. [Spring external config](https://docs.spring.io/spring-boot/4.1/reference/features/external-config.html), [Compose environment](https://docs.docker.com/compose/how-tos/environment-variables/set-environment-variables/) là tham chiếu cơ chế, không chứng minh runtime dự án.

## VPS Linux và mốc lịch sử

Đã đọc AGENTS.md cùng TONG_KET_DEPLOY_VA_LUU_Y_20261218_19.md và PROMPT_DEPLOY_LAN_SAU.md. Mốc user-run cuối: a744697/DB75 và layout 13 container sau monitoring; không chứng minh trạng thái live tại ngày audit. Main source e5b2cc25 đã có CI lịch sử xanh, khác code được xác nhận deploy. Không replay installer/Test Grafana.

Monitoring active Compose lịch sử là `/opt/utbridora-monitoring-r4-20261218/resume-network-v4/compose.monitoring.egress.private.json`; bản ROOT cũ internal-only không dùng cho future up. Đây là đường dẫn cấu hình được AGENTS cung cấp, không phải nội dung secret đã đọc. Lần phát hành riêng phải fresh inspect toàn bộ data/services/flags/binds và exact target CI, không áp ID hoặc Compose cũ bằng suy đoán.

Linux: backend/frontend container bases phù hợp kiến trúc Linux; Ollama nếu dùng chung mạng phải theo DNS service nội bộ và model mount, không public cổng. host.docker.internal không tự là host gateway trên mọi Docker Linux. Chưa benchmark CPU/RAM/context/model load. Với 13 dịch vụ lịch sử, không tự thêm model 7B hoặc nâng concurrency khi chưa đo tài nguyên.

## Sáu người và chế độ suy giảm

PROPOSED kiểm chứng: sáu tài khoản giả trên hồ sơ độc lập trong khoảng 10 giây; ghi latency p50/p95, outcome/provider mode, token nullable, 429/timeout, CPU/RAM/pool. Mục tiêu 30 giây là đề xuất trong kế hoạch, chưa đạt bằng đo. Quota là theo project và còn U; limiter 15/phút/người không thay global budget (F06). Không suy từ ai-service --limit-concurrency 4 rằng hệ generative đáp ứng sáu phiên.

Gemini thiếu key/429/timeout/mất mạng/JSON sai: giữ form, báo đúng mode/error, cho manual/local theo tính năng. Không retry vô hạn, không giả fallback là provider thành công. Không cài Ollama: giữ đường Gemini/local; không biến Ollama thành điều kiện bắt buộc. Yêu cầu mất phản hồi sau mutation phải dùng lại key/body và kiểm trạng thái.

Dự toán token kế hoạch 14.500 vào +14.800 ra =29.300/bộ; 3 bộ 87.900, 18 bộ 527.400 là tính toán trên giả định, chưa đo usage. Giá/quota/model entitlement của project chưa xác minh trong audit; không phát sinh chi phí để thử. Release còn cần Linux build sạch, DB/files backup và restore test trên bản sao được cấp phép, health/auth/consent/private-file regressions, paid-provider evidence bằng dữ liệu giả theo ủy quyền riêng.
