# Đặc tả bàn giao trong bốn lượt

Thiết kế tích hợp review02 ngày29/11/2026. Giữ đúng bốn lượt; bổ sung luồng mời công bố trong lượt3 và sửa predicate hiển thị/nhận kết nối, không làm lại lượt1/2 hoặc tạo lượt5. Trạng thái code/QA giữ theo biên nhận riêng; review này không sửa ứng dụng.

## 1 Bốn lượt và ranh giới

| Lượt | Phạm vi hợp nhất | Hiện trạng | Cách xử lý yêu cầu mới |
| --- | --- | --- | --- |
| 1 — Đăng ký và gửi hồ sơ | Identity ACTIVE, email proof, application, minh chứng, MST, snapshot, lịch sử | Đã triển khai/kiểm tự động trong phạm vi biên nhận BATCH_01_RESULT | Giữ nền email proof. CTA sau proof vào khám phá là phần tích hợp thêm của lượt3; chưa có nghĩa lượt1 đã có discovery |
| 2 — Duyệt và vận hành tổ chức | Admin review, cấp quyền/mandate/membership nguyên tử, kỳ/catalog/cán bộ, thay đại diện/identity, suspend/restore, maker-checker, emergency | Đã triển khai/kiểm tự động trong phạm vi BATCH_02_RESULT | Kế thừa legal/current authority; nối ba predicate độc lập ở lượt3, không biến primary mất quyền thành publication bị ẩn hoặc ghi lại receipt lượt2 |
| 3 — Tệp nhiệm vụ và danh bạ | T5 evidence reader; URL hoặc bộ tệp và revisions; profile/media; preview, publish/unpublish; danh bạ đầy đủ và khám phá sớm email-proof | Chưa bắt đầu implementation | Thực hiện UX/guard/release và mọi trạng thái hoạt động ngay ở lượt này. Không yêu cầu application để khám phá; kết nối thật còn ở lượt4 |
| 4 — Kết nối và kiểm tổng thể | Request hai chiều, thông tin bổ sung, hạn/quota/nhắc việc, relation/T5; ReviewCase; projection/thông báo; nguồn hoạt động và hồi quy/upgrade/load/E2E | Chưa bắt đầu implementation | Nối lịch sử theo nguồn được chứng minh; chỉ bật metric đủ contract/privacy. Hoàn tất hành trình từ khám phá sớm tới hợp tác/nộp sản phẩm |

Lượt3 không quay lại sửa toàn bộ lượt1/2. Chỉ thêm port/guard/CTA cần thiết cho tính năng mới và chạy hồi quy phù hợp. Nếu phát hiện lỗi nền, sửa trong work package đang làm, ghi rõ regression; không dùng delta để reset DB, cấp quyền hoặc dựng proof.

## 2 Phần bổ sung nền ở đầu lượt3

| Work package | Đặc tả cần thực hiện | Owner | Bằng chứng đầu ra |
| --- | --- | --- | --- |
| B3-00 | Chốt delta DEC-01/02/NET-DIR và G1 schema/API/policy/ports/errors/retention; thêm release additive, reader allowlist và current visibility | T1/T5 | Contract delta version mới; manifest/diff; không sửa niêm phong v1 |
| B3-01 | Read-only discovery eligibility từ account/proof/restriction, không application; CTA từ xác thực/onboarding, chọn đối tác trước khi xin quyền | T1/FE | ACTIVE+proof/noapplication thành công; chưaproof và session cũ deny; không membership được cấp |
| B3-02 | Tách current profile management, receiver readiness và publication visibility; legal/source labels; SELF tách workspace | T1/T5 | Mất mandate chặn actor, thiếu receiver tạm ngừng nhận; snapshot/release hợp lệ không tự ẩn |

Đây là công việc nằm trong lượt3, không phải lượt triển khai thứ5. Các endpoint/port delta chưa có thì tính năng chưa bật; không dùng frontend giả quyền để đi trước.

## 3 Chi tiết lượt3

| Work package | Hành vi bàn giao | Ràng buộc hoàn thành |
| --- | --- | --- |
| B3-03 — Minh chứng T5 | Người trường đúng scope mở metadata/content/Range của đúng snapshot và CLEAN | Không dùng globalAdmin hoặc quyền application đọc hồ sơ T5; thiếu adapter503/deny có căn cứ |
| B3-04 — Nộp sản phẩm | Sinh viên chọn URL HTTPS hoặc1–20 PDF/ZIP20MiB đã CLEAN đúng assignment; submit/revision nguyên tử, giữ bộ/version cũ | Giữ guard Placement/Case/task/version và URL hiện hữu; một tệp lỗi từ chối cả bộ; history/reviewer tải đúng phiên bản |
| B3-05 — Hồ sơ và ảnh | Một profile/org, nội dung tự khai, legal read-only, ảnh PNG/JPEG2MiB sanitize/scan, placeholder, dirtyguard | Không tự VERIFIED/publish, không lấy PII làm contacts; no-logo vẫn xuất bản được khi đủ nội dung |
| B3-06 — Preview/publication | Preview theo hai audience, snapshot nguyên tử, audience release opt-in/versioned, tắt sớm khác gỡ toàn bộ | Nháp không lộ; dữ liệu cũ defaultfalse; cập nhật có xác nhận nội dung sớm; file/caches theo currentvisibility |
| B3-07 — Khám phá | ACTIVE+proof không application; mục đích tìm hiểu tự chọn, intro đầy đủ; website/số dự kiến/hoạt động theo nhóm release; full workspace giữ nền | Scope trước count/facets; audience copy thật, no EMAIL/PHONE/student/private data; nguồn hoạt động chưa đủ thì state |
| B3-08 — UX lịch sử | Cùng layout mới/lâu năm, cả bảy trạng thái nguồn, phần giải thích source/asOf; owner không sửa số | Chưa có adapter không trả số0 hoặc fixture; không sao/score/tuổi đời ưu tiên |
| B3-09 — Hồi quy lượt3 | Kiểm deny/deeplink/media/Range/withdrawrelease, session/mandate, publishrace, dirtyforms, mobile/keyboard và file submissions | Runtime thực có báo cáo; prototype không thay securitytest; cuối lượt ghi phạm vi đạt/chưa đạt rồi dừng |
| B3-10 — Nội dung ra mắt | Mời current manager tổ chức hiện có; preview/chọn nhóm/tự opt-in; từ chối/để sau, dedup/quota; empty-launch riêng filter-empty/lỗi | Không gửi thư trong công việc thiết kế; invitation không cấp quyền hoặc tự publish; không profile/card/số mẫu trong danh bạ thật |

**Đầu ra người dùng nhìn thấy cuối lượt3:** đăng ký và proof xong có thể khám phá; tổ chức đã duyệt có thể soạn/công bố hồ sơ; profile mới/lâu năm cùng hình thức; sản phẩm nhiệm vụ có URL hoặc tệp thật. Nút kết nối tại thời điểm chưa bàn giao lượt4 phải nói “Chức năng đề nghị trao đổi chưa khả dụng”, không tạo request hoặc thông báo thành công giả. Bản UX tổng thể đã thiết kế hành động cuối cùng, còn runtime theo gate.

## 4 Chi tiết lượt4

| Work package | Hành vi bàn giao | Ràng buộc hoàn thành |
| --- | --- | --- |
| B4-01 — ConnectionRequest | Hai chiều trường↔DN; inputkhôngPII/fileprivate; unique openpair, expectedVersion/idempotency, REQUEST_INFO/supplement/ACCEPT/DECLINE/withdraw/close | Giữ30ngày/7ngày/10requests24h/reminder7/21 theo policy gốc; không auto ACCEPT hoặc kéo dài hạn |
| B4-02 — Relation và T5 | CTA theo cặp được phép, phân biệt connection/schoolverification/Cooperation/Placement; request cũ và đối tác quen đi T5 trực tiếp | Không biến accepted thành hợp tác được duyệt, không chặn T5 hợp lệ vì thiếu connection |
| B4-03 — Hoạt động nguồn | Review từng metric trong dictionary; viết adapter/readmodel chỉ cho source/state/coverage/consent đủ; hiển thị giá trị/asOf/định nghĩa được phép | MembershipSince không lấy createdAt giả; approvedPartners không gọi đã hoàn thành; completion metric thiếu source thì chưa bật và ghi lý do bàn giao |
| B4-04 — ReviewCase và governance | Case/entries/evidence đúng purpose, independentreview, phản hồi/phân xử, notification; nối căn cứ vào governance đã có | Không lộ cáo buộc/PII; quyết định thay quyền vẫn hai người; không sửa authority qua một statuscase |
| B4-05 — Hoàn thiện UX liên module | Current names/projections, deep links/việc cần làm/readiness, nguyện vọng/báo cáo, timezone, no rawUUID; nguồn pháp lý/hoạt động tách | Không giả màn/menu/số liệu; lỗi nguồn giữ input và ranh giới quyền |
| B4-06 — Kiểm tổng thể | Clone/clean/mixedlineage upgrade, concurrent/deny/replay/worker/cache, scan/mail/DB/browser, list/importload và E2E | Thông số/coverage/log thực; LIVE tách kiểm được phép; không lấy fixture/ảnh thay QA/R31 |

**Gate metric trong lượt4:** mỗi metric nhận một kết luận READY_TO_IMPLEMENT hoặc WITHHELD_WITH_REASON cùng sourceowner/definition/privacy. Chỉ kết luận READY và testpass mới phát hành số. Metric chưa đủ căn cứ được giữ trạng thái UI thiết kế sẵn và ghi limitation; không tự thêm nguồn/định nghĩa để đủ bảng, không gọi tất cả metric là xong. Quyết định này không tạo lượt5 bắt buộc.

## 5 Tiêu chí đóng từng lượt với delta mới

- **Lượt1/2:** biên nhận cũ giữ nguyên; lỗi mới do tích hợp có regressionreceipt riêng. Chưa đủ căn cứ gọi tất cả ORG/NET đã QAaccepted chỉ vì có unit/integration.
- **Lượt3:** các package B3-00..10 có source/contract/tests đúng phạm vi; discovery đủ hữu ích và audience copy rõ; từ chối lời mời không thành release; opt-in/media không rò, profile/revisions/scan giữ dữ liệu cũ. Hoạt động UI không đòi số chưa có nguồn. G3/G4 theo evidence, không gộp hoàn tất G5/G6.
- **Lượt4:** hoàn tất connection và điểm nối theoNET-CON, ReviewCase, sourcegate hoạt động, regression/upgrade/load và handoff. Thiếu dữ liệu vận hành/metric/LIVE hoặc QA phải ghi rõ, không tự tuyên bố đạt.
- Dừng và báo sau mỗi lượt theo kế hoạch người dùng đã yêu cầu; không tự chuyển lượt hoặc deploy.

## 6 Hành trình E2E cuối bốn lượt

1. Chưa account → đăng ký/xác thực → ACTIVE khôngrole, khôngapplication → khám phá được chỉ hồ sơ opt-in; không gửi request được.
2. Bắt đầu application có chủ đích → upload/scan/MST → Adminđộc lậpduyệt → đăng nhập lại → mandate/membership đúng phạm vi.
3. Trường thiết lập kỳ/catalog/cán bộ; hai bên soạn/preview/publication, chọn audience rõ. Bên chưa publish vẫn có thể đọc fullscope, chưa gửirequest.
4. Hai bên đủ guard → request → bổ sung/phản hồi/accepted → schoolverification và Cooperation theoT5 → nomination/invitation/consent/share → PlacementACTIVE.
5. Sinh viên nhiệm vụ → nộp bộ tệp → review/revision → giữ bộ cũ; người reviewer đọc file đúngcurrentrights.
6. Nguồn hoạt động đủ định nghĩa ghi event/readmodel → số/timeline theo release đúng audience. Rút release/unpublish/hạn chế tổ chức hoặc nội dung chặn theo scope; một người mất mandate không tự ẩn snapshot/release hợp lệ. Không current receiver thì tạm ngừng nhận, không tự hủy hợp tác/Placement.
7. Mời tổ chức cũ → người có quyền xem và tự đồng ý → có hồ sơ thật trong discovery. Từ chối/không phản hồi thì không hiện; empty-launch không trộn dữ liệu mẫu. Bookmark và AI vẫn ngoài delta, không là điều kiện đóng lượt.

Đường đối tác quen đi T5 không connection vẫn được kiểm riêng. Một application bị reject không tự cấm SELF discovery; account restricted thì deny dù đang mở tab. Các tình huống có trong64 ca delta và ca kế thừa; tất cả ca mới NOT_RUN.

## 7 Cách đọc ma trận phân bổ

`FOUR_BATCH_TRACEABILITY.json` map65 NET,36 ORG và12 DPR delta;64 ca mới vẫn NOT_RUN, ca AI chỉ áp dụng nếu contract tương lai được chốt và không là ca bắt buộc hiện tại. Đây là phân công phạm vi, không runtime signoff. Yêu cầu cắt ngang kiểm lại ở nơi dùng và lượt4; backlog bookmark/AI không được lồng vào work package hiện tại.
