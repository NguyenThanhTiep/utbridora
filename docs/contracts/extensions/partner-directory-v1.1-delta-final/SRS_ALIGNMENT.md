# Đối chiếu giới hạn đọc với SRS REVIEW03

SRS REVIEW03 giữ nguyên bytes/hash; QD-01–07 không thay. RC2 sửa mô tả kỹ thuật trước phê duyệt, không tự sửa quyết định sản phẩm hoặc runtime. References đến RC1 trong SRS là lịch sử phiên bản; RC2 là bản sửa kế tiếp, chưa được phê duyệt.

| Nội dung | Nguồn REVIEW03/nền | RC2 | Khác biệt và lý do |
| --- | --- | --- | --- |
| Rate discovery | DPR-07 §18: đề xuất60 reads/identity/60s, shared store,429/Retry-After |60 JSON/metadata requests/userId/rolling60s, mọi session/instance/workspace/mode | Không đổi con số. RC1 đã gộp full/discovery/references/media metadata; RC2 liệt kê endpoint/alias để không bypass bằng route cũ. Binary bytes không tiêu JSON token như phạm vi metadata của RC1 |
| Rolling window | Shared store và server clock nền | `(now-60s,now]`, ceil Retry-After≥1, mỗi request một token | Cụ thể hóa thuật toán, không rate limit riêng theo instance hoặc account role |
| Media | QD-03/09 và File Service | JSON published-media metadata cùng budget; binary GET/HEAD/Range kiểm file/visibility theo nền | Không thêm trần byte/rate binary tự đặt; không hứa chống mọi scraping. Ảnh2MiB là giới hạn file,21MiB là upload transport |
| Page/size | NET-DIR-03/DPR-07, network contract §2 | page0,size25,max100 | Giữ nguyên; pageMax1.000.000 đã có RC1 để chặn parse/offset không giới hạn, không là quota tổ chức hoặc cam kết hiệu năng |
| Search | NET-DIR-02, network contract §2 | name≤200, code≤64, namespace+sectorCode cùng có; ISO date bound đúng thứ tự, overlap/AND | Giữ giới hạn schema RC1 và nền; unknown/repeated query400, không numeric/AI/tenure sort |
| Tiếp nhận | DPR-03 §18 và NET-CON-01 | Effective readiness trước count/facets/paging | Làm rõ bắt buộc receiver readiness, không đọc draft flag làm kết quả thực. Unknown readiness không true; filter cần nguồn lỗi503 |
| Count/phân trang | NET-DIR-03/DPR-07 | Visibility trước filters/count/page, bộ lọc tiếp nhận từ cùng nguồn | Không hidden totals; hết trang với total>0 có items[] và emptyReason=null, không gọi cả directory rỗng |
| Query scalar | NET-NFR-01 và network contract §2 | Boolean HTTP true/false, integer decimal canonical, chặn repeated/unknown | Cụ thể hóa chặn dữ liệu sai; JSON Schema không thay parser kiểm lexeme1.0/1e0 |
| Body/ảnh | SRS §9 và network contract §2/6 | JSON64KiB, ảnh2MiB, upload21MiB/request | Không đổi hoặc trộn giới hạn tệp với request |
| Thời hạn connection | DEC-05..07 |30 ngày/cooldown7 ngày/quota10 org/ngày/mốc nhắc7 và21 như nền | Không đổi bởi policy preview/campaign; RC2 không triển khai connection trước lượt4 |

Các giá trị preview15 phút, campaign/invitation30 ngày và queue100/operator/day100 đã có RC1; không thay trong RC2. Chúng là thông số Contract chờ phê duyệt, không cấu hình runtime được áp dụng. Load target10.000 records/concurrency10/page25/p95<800ms của §13 giữ nguyên, chưa đo trong rà soát tài liệu.

## Bản cuối 1.1.0

Giữ nguyên mọi đối chiếu REVIEW03/RC2 ở trên. REVIEW03 và các đường dẫn RC1 trong bản niêm phong là lịch sử; bản 1.1.0 này cụ thể hóa cùng QD-01–07, không sửa SRS hoặc quyết định v1.0. Phê duyệt chính thức theo APPROVAL.md, manifest của thư mục cuối. Không điều chỉnh quota, audience, quyền hoặc metric so với RC2.
