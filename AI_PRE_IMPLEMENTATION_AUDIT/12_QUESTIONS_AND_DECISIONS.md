# 12. Câu hỏi và quyết định còn mở

> Audit source ngày 20/12/2026, HEAD `c4468edfbfa7e43c49b0ef5207b03b2a94d6c8d2`. Chưa triển khai. Trạng thái runtime/DB/provider thật được ghi riêng là UNVERIFIED.


## Căn cứ đã chốt, không hỏi lại

Audit chỉ phân tích, không sửa business code/DB/Git hoặc gọi AI có phí. Nguồn yêu cầu chính là đúng file Markdown người dùng đã cung cấp sau khi làm rõ đường dẫn; không dùng DOCX làm nguồn thay thế âm thầm. AGENTS xác nhận SRS v1.2.4 và Contract Pack v1.1 đúng hash đã được duyệt; không coi nhãn Candidate lịch sử là chưa được duyệt. School matching advisory đã retirement; không mở lại. Sáu người, desktop và giữ màu chủ đạo là phạm vi kế hoạch/audit.

## Quyết định chưa được tự suy diễn


| Mã | Câu hỏi | Hiện trạng / mặc định thận trọng | Người cần chốt |
| --- | --- | --- | --- |
| Q01 | Bản thử 2–12 tuần / 9/9 test ở commit/path nào? | UNVERIFIED; chưa lấy code vào baseline | Dev sở hữu bản thử |
| Q02 | Tuần báo cáo: thứ Sáu là nhắc dự kiến hay deadline chính thức? | EXISTING dueAt là weekStart+8 ngày 23:59:59 VN; không đổi theo ví dụ kế hoạch | Product/nhà trường |
| Q03 | Roadmap/dependency/checklist cần lưu qua phiên và có enforcement hay chỉ preview? | Chưa chứng minh cần bảng; bắt đầu gợi ý tạm nếu được chốt | Product + kiến trúc |
| Q04 | Khoảng weeks chính thức là gì? | Nhắc 2–12 trong prototype không tự là constraint backend đã duyệt | Product/nhà trường |
| Q05 | Ai được tạo/đọc đáp án và dữ liệu kín lưu ở đâu? | Chưa có contract answer-key kín được chứng minh; trước đó chỉ sinh câu hỏi/tiêu chí | Người phụ trách tuyển chọn + security |
| Q06 | U thống kê theo mọi membership hay org/kỳ/context đang chọn? | Source hiện tổng hợp rộng hơn màn đang mở ở một số nhánh; phải hiện phạm vi | Product + policy owner |
| Q07 | Một Mentor nhận tối đa bao nhiêu nhóm? | Một Mentor/một nhóm là giả định demo, không tự trở thành rule | HR/product |
| Q08 | Audit event giao việc và lịch sử nộp/nhận xét có đầy đủ/được giữ đủ lâu không? | Source có TASK_ASSIGNED; chưa đọc DB để chứng minh completeness/retention lịch sử | DB/backend owner |
| Q09 | Thù lao Freelance có trạng thái thỏa thuận/chưa công bố không? | Contract hiện bắt buộc fee số; không tự thay thiếu bằng 0 | Freelance product owner |
| Q10 | weekStart mới bắt buộc hay có default cho client cũ? | Cần quyết định compatibility và actualWeekStart trong response | API owner |
| Q11 | Quota model/project và quota chatbot dùng chung là bao nhiêu? | UNVERIFIED; không chọn global limit bằng phỏng đoán | Leader vận hành/AI project owner |
| Q12 | Provider, model entitlement và đường nạp secret ở đúng VPS target? | UNVERIFIED; không đọc key/env trong audit | Leader vận hành |
| Q13 | Khóa đã xuất hiện trong trao đổi trước còn active không và đã thay chưa? | Không lưu/nhắc lại giá trị, không dùng thử; nếu còn active cần thu hồi/cấp lại | Secret owner |
| Q14 | Tài khoản/quyền và hồ sơ giả cho sáu người đã khớp cùng nguồn chưa? | UNVERIFIED; không đọc danh tính/tài khoản runtime | Đội demo/QA |
| Q15 | Ngưỡng latency/quality/fallback chấp nhận của từng feature? | 30 giây và 15–23 ngày công chỉ là mục tiêu/dự toán đề xuất trong kế hoạch | Product/QA/Leader |
| Q16 | Môi trường/cache Java riêng nào được dùng để hoàn tất baseline? | Lần audit bị AccessDeniedException ở dependency JAR; chưa sửa cache hoặc bỏ checks | Build owner |
| Q17 | Nhãn Mới giao có cần giữ khi user khác/reload không? | Hiện chỉ state trình duyệt; chưa tự thêm schema | Product/frontend owner |
| Q18 | Target revision và layout production mới nhất là gì khi phát hành? | Mốc lịch sử a744697/DB75/13 container không thay fresh inspection; không deploy trong audit | Leader vận hành |


Không coi danh sách này là yêu cầu xin phép triển khai hoặc cản trở việc hoàn tất audit. Báo cáo đã nêu rõ phần có thể kết luận từ source; các câu hỏi là đầu vào cho đợt thiết kế/triển khai tiếp theo. Không cần cung cấp secret trong câu trả lời.

## Phân biệt ngôn ngữ kết luận

EXISTING = có implementation/kết cấu source; PARTIAL = có nền nhưng chưa đủ yêu cầu hoặc có sai khác; MISSING = chưa thấy ở phạm vi controller/module đã rà; PROPOSED = thiết kế mới chưa thực hiện; UNVERIFIED = chưa có bằng chứng thực thi/runtime/đầu vào tương ứng. P0/P1/P2 là thứ tự xử lý, không phải số mức độ khai thác đã chứng minh.

Mọi finding F01–F18 trong FINDINGS.json đều chỉ rõ source/method/dòng, tác động và test còn cần. runtimeReproduced=false không phủ nhận lỗi đọc source; nó ngăn diễn giải audit tĩnh thành bằng chứng live breach hay provider thật.
