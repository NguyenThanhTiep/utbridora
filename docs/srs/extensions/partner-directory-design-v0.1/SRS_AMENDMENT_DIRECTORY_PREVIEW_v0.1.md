# Amendment dự thảo cho khám phá đối tác trước xác minh

Trạng thái **PROPOSED_NOT_EFFECTIVE**. Định hướng khám phá sau xác thực email không cần application đã được người dùng yêu cầu; requirement/chi tiết kỹ thuật dưới đây là bản đề xuất để chốt delta trước implementation. Không sửa bytes hoặc hiệu lực của DEC/NET cũ trong tài liệu niêm phong.

## 1 Phần giữ nguyên và phần thay đổi

| Căn cứ | Giữ nguyên | Delta đề xuất |
| --- | --- | --- |
| DEC-01, NET-DIR-01 | Danh bạ đầy đủ cần account, membership, tổ chức VERIFIED, authority theo workspace; Admin không có global business bypass | Thêm audience đọc giới hạn EMAIL_VERIFIED_DISCOVERY dựa vào identity, không application/role/membership |
| DEC-02, NET-PRF-01/05/06 | Tự nguyện công bố, snapshot, nháp riêng, gỡ công bố và kiểm mỗi request | Thêm đồng ý riêng cho audience sớm, gắn policy/version/projection cụ thể; không mở rộng publication cũ |
| NET-DIR-02/03/04 | Tìm/lọc mapping chuẩn, paging 25/max100, thứ tự ổn định, card và hướng dẫn | Cùng UX tìm kiếm với projection/đếm đã lọc theo audience; filter không trở thành quyền |
| NET-DIR-05 | Không công khai full directory, PII, student/matching aggregates | Khách chưa đăng nhập vẫn không đọc danh bạ; tài khoản email-proof chỉ đọc allowlist opt-in |
| NET-CON-01..06 | Hai org đủ điều kiện, cả hai published, receiver nhận, current authority, quota và unique pair | Không đổi. Audience sớm không có senderOrgId, pair state hoặc mutation business |
| NET-PRF-02/03/07/08, DEC-10 | Nội dung tự khai, legal identity chỉ qua workflow chính thức; lịch sử có nguồn, không sao/điểm | Cụ thể hóa UI/provenance; metric mới, schema và quyền công bố cần delta contract trước khi bật |
| NET-GOV-06, NET-UX-02, NET-NFR | Current authorization, dirty guard, scope trước count, private files | Mở rộng kiểm tra tới endpoint/audience sớm; không sửa T5/consent/share/Placement |

### Câu chữ amendment đề xuất

**DEC-01 dự thảo:** “Danh bạ đầy đủ chỉ phục vụ workspace tổ chức VERIFIED có account, membership và authority hiện hành. Tài khoản ACTIVE đã xác thực email hiện hành được khám phá projection giới hạn của hồ sơ đã đồng ý riêng cho audience này, không cần application, membership hoặc tư cách đại diện. Quyền khám phá không cấp quyền kết nối hay quyền nghiệp vụ. Khách chưa đăng nhập không xem danh bạ.”

**DEC-02 dự thảo:** “Hồ sơ đối tác công bố tự nguyện theo snapshot. Công bố trong mạng lưới VERIFIED và chia sẻ cho tài khoản đã xác thực email là hai lựa chọn riêng. Mỗi release gắn đúng publication, projection và policy; hồ sơ cũ không tự mở rộng audience. Chủ thể đủ quyền có thể tắt chia sẻ sớm mà giữ bản nội bộ, hoặc gỡ công bố cả hai. Nội dung nháp, tài sản và lịch sử chỉ phục vụ theo current visibility.”

**NET-DIR-01 dự thảo:** tách guard FULL_WORKSPACE và EMAIL_VERIFIED_DISCOVERY như DPR-01..03; list/detail/media đều dùng guard đúng audience. **NET-DIR-03 dự thảo:** count/facet/paging chỉ trên projection đã lọc theo audience. **NET-DIR-05 dự thảo:** giữ cấm dữ liệu riêng/student/protected; thêm ngoại lệ đọc giới hạn có release riêng, không public full directory. Các khoản NET-DIR-02/04 giữ yêu cầu chức năng, cụ thể hóa theo UX và allowlist. Chỉ cập nhật bản hiệu lực sau khi chốt delta; DPR là ID truy vết dự thảo, không tự đánh số lại NET cũ.

## 2 Quyền xem và trạng thái

**DPR-01 — Điều kiện khám phá sớm, Must trong delta nếu được chốt.** Mỗi request cần phiên hợp lệ, account ACTIVE không khóa/hạn chế ACCOUNT và proof gắn đúng user + email hiện hành. Tái sử dụng kiểm proof của T1; ACTIVE, invitation, token chưa dùng hoặc claim pending không thay email proof. Không cần tạo application, nhập pháp danh, upload giấy tờ hay có membership. Không giới hạn ngầm ở role doanh nghiệp/trường: tài khoản hiện hữu đáp ứng cùng điều kiện được dùng chế độ này.

Email đổi làm proof email cũ không còn đủ điều kiện. Tài khoản cũ chưa có proof hợp lệ được dẫn qua xác thực email, không tạo user/mật khẩu mới. Đăng ký/xác thực tiếp tục quota và response nền; không thêm bước thu thập giấy tờ để mở danh bạ.

**DPR-02 — Tách audience, Must.** DISCOVERY dùng scope SELF; VERIFIED_PARTNER dùng workspace/grants hiện hành. Người có nhiều tổ chức chọn rõ workspace khi chuyển sang danh bạ đầy đủ. Chọn loại đối tác là filter/sở thích, không tự khai vai trò. Workspace bị đình chỉ không tự fallback âm thầm sang danh bạ sớm; người dùng có thể chủ động chọn chế độ giới hạn nếu identity vẫn đủ điều kiện. Hồ sơ application DRAFT/SUBMITTED/NEEDS_CHANGES/REJECTED/WITHDRAWN không tự cấp hoặc thu hồi quyền SELF; hạn chế account phải có căn cứ riêng. Không suy người bị từ chối hồ sơ là account bị cấm.

**DPR-03 — Điều kiện hồ sơ đích, Must.** Tổ chức đích VERIFIED, không có restriction làm mất khả năng phục vụ, có current publication hợp lệ, có release DISCOVERY còn hiệu lực cho chính publication và projection. Hết hạn/thu hồi quyền của người xem chặn quyền của người đó. Việc ẩn cả hồ sơ đích căn cứ eligibility của tổ chức, không dựa trên bất kỳ thành viên nào rời tổ chức.

Chi tiết đề xuất về đại diện: nếu không còn primary mandate hợp lệ thì ẩn publication với người ngoài; giữ snapshot/history nội bộ. Nếu thay đại diện và có primary mới hợp lệ, việc người cũ mất quyền không tự hủy tổ chức. Khi publication đã bị ẩn vì mất primary, đại diện mới cần rà và xác nhận/công bố lại trước khi xuất hiện; không tự hồi sinh release cũ. Quy tắc này phải được đưa vào eligibility port và ca migration/khôi phục, không chỉ frontend.

## 3 Công bố cho nhóm xem sớm

**DPR-04 — Đồng ý riêng, Must.** Mặc định DISCOVERY=false, kể cả profile đã published hoặc được migration từ cũ. Chỉ đại diện đủ quyền profile hiện hành được bật. Có bản xem trước đúng allowlist và lời giải thích: “Tài khoản đã xác thực email có thể xem phần này trước khi tổ chức của họ được duyệt. Việc xem không tạo quyền liên hệ hoặc hợp tác.” Không gọi nhóm này là các tổ chức đã xác minh.

Release đề xuất ghi organizationId, publicationId/version, audience, projection hash, policyVersion, actor, grantedAt và revokedAt. Không dùng email proof của publisher làm quyền đại diện. Việc đồng ý không mặc định là đồng ý của đối tác hoặc sinh viên cho lịch sử/metric.

**DPR-05 — Công bố nguyên tử, Must.** Công bố nội bộ và release sớm cùng transaction khi chọn cả hai. Mỗi bản công bố mới phải xác nhận lại phần sẽ hiện cho audience sớm. Nếu không xác nhận, bản mới chỉ nội bộ; dialog báo rõ bản mới sẽ dừng hiện ở chế độ sớm. Không giữ projection sớm của version cũ cùng profile mới một cách ngầm định. Draft tiếp tục độc lập. Request lặp cùng key/version không tạo hai release.

Tắt audience sớm không gỡ publication nội bộ; gỡ công bố toàn bộ vô hiệu phục vụ cả hai audience. Snapshot/historical release vẫn giữ theo retention nền. Khôi phục tổ chức hoặc bật lại tiếp nhận không tự khôi phục release bị thu hồi.

**DPR-06 — Projection tối thiểu, Must.** Allowlist nằm trong data governance; backend dựng projection riêng, không gửi full DTO rồi ẩn CSS. DISCOVERY không có contacts, raw giấy tờ, reviewer/representative identity, lịch sử cặp người xem, student data, số protected hoặc metric hoạt động trong phiên bản đầu. Media chỉ logo/cover CLEAN đã sanitize thuộc current released snapshot. Legal identity là thông tin tổ chức được phép chiếu, không raw nguồn pháp lý.

## 4 Tìm kiếm và CTA

**DPR-07 — Tìm kiếm, Must.** Cả list/search/detail/media đều kiểm scope hiện hành. Count/facets chỉ trên hồ sơ có quyền đọc; không trả tổng unpublished hoặc tổng mọi organization. Tên, loại counterpart, địa phương, ngành có namespace/mapping, khoảng thời gian và acceptingConnections là filter được phép. Sắp tên chuẩn hóa tăng dần + orgId để phân trang ổn định; không xếp theo tuổi đời, số hợp tác hoặc AI. Có thể chọn cả hai loại ở chế độ sớm, không buộc application để suy counterpart.

Giới hạn đề xuất `DISCOVERY-POLICY-1`: page25/max100; query1–100 ký tự nếu có; 60 read requests/identity/60s dùng store chung và 429/Retry-After. Theo dõi lạm dụng thêm ở ingress; không khẳng định rate limit ngăn được mọi sao chép hoặc dùng IP để suy một người. Không có bulk export trong delta này. Ngưỡng là lựa chọn thiết kế, chưa được kiểm tải/chứng minh tối ưu.

**DPR-08 — Hành động, Must.** Người xem sớm thấy “Hoàn tất xác minh để kết nối”, không tạo ConnectionRequest nháp/ẩn, không gửi notification tới đối tác. Nếu chưa có application: mở màn chọn trường/doanh nghiệp để bắt đầu. Nếu có đúng một hồ sơ đang xử lý: mở hồ sơ đó. Nếu có nhiều: mở danh sách cho chọn; không tự chọn hồ sơ đầu. Trạng thái SUBMITTED hướng tới theo dõi, không thúc nộp lại; NEEDS_CHANGES mở đúng phần cần bổ sung. Từ chối/hết quyền có hướng dẫn theo hồ sơ, không bypass bằng hồ sơ mới.

Actor có VERIFIED workspace nhưng chưa publish profile của mình vẫn xem danh bạ đầy đủ theo nền; CTA tạo đề nghị chỉ khi tất cả NET-CON guards đạt. Lý do CTA chỉ nói điều kiện người xem được phép biết; target ẩn trả404 chung, không tiết lộ “đối tác bị điều tra”. T5 trực tiếp vẫn hợp lệ khi đủ guard dù không có ConnectionRequest.

## 5 Hợp đồng cần bổ sung trước code

| Thành phần | Đề xuất thiết kế, chưa phải API hiệu lực |
| --- | --- |
| Eligibility | T1 port read-only trả canDiscoverLimited và reason an toàn; dùng current identity/proof/restriction. Không cấp business role/grant |
| Read | `GET /partner-discovery`, `GET /partner-discovery/{organizationId}`; API riêng với allowlist, projection version và action safe |
| Media | Route đọc media của đúng org/publication/audience qua File Service port typed; session proof và release kiểm từng fetch/Range, không mở global `/files` |
| Owner preview | Bổ sung audience vào preview có enum/oneOf; DISCOVERY và VERIFIED_PARTNER cùng reader projection nhưng owner có thể preview nháp chưa phát hành |
| Publication | Expected profile/org version, policyVersion, projection hash được server tạo; owner xác nhận audience và version; schema/DDL additive cho release, audit theo allowlist |
| Readiness | Tách discovery eligibility cá nhân và business readiness workspace, không trả UUID để người dùng tự nhập |
| Activity | Source-qualified owner port + DTO state/value/asOf/definition/visibility; thiếu adapter không trả0 hoặc số mẫu |

Không tái dùng query `audience` làm quyền; client chọn audience phải được server authorize. Field/source versions, API errors và permission catalog phải được chốt G1 delta. Endpoints trên là candidate, không chạy generator hoặc thay OpenAPI đã niêm phong trong lượt thiết kế.

## 6 Thu hồi, cache và tương thích

**DPR-09 — Thu hồi, Must.** Tái kiểm account/proof/org/primary/release/current publication ở mỗi request metadata/content/Range. Private/no-store; đổi audience/workspace, logout hoặc mất quyền thì xóa projection/cache ứng dụng và revoke object URLs. Không tạo signed URL sống lâu vượt current policy. Người đã xem có thể chụp/lưu nội dung; hệ thống chỉ ngăn phục vụ tiếp, không hứa thu hồi bytes đã tới thiết bị.

**DPR-10 — Tương thích, Must.** Không auto-opt-in dữ liệu cũ; không sửa published snapshot cũ, không tạo proof/mandate hàng loạt, không reset DB, không đổi quyền T5/consent/share. Feature flag cho audience sớm mặc định off cho đến khi delta contract, migration và acceptance được kiểm. Rollback tắt reader/release mới, giữ history và endpoint đầy đủ theo nền. Thiết kế này không cho phép deploy.

**DPR-11 — Hoạt động và AI, Must nếu triển khai các phần đó.** Cùng một layout cho mọi tuổi đời tổ chức. Chỉ số chưa đủ định nghĩa/nguồn/quyền chưa có implementation; UI vẫn có trạng thái thiếu, không công bố, lỗi nguồn và chưa có lịch sử đúng nghĩa. AI chỉ gợi ý từ dữ liệu đã cho phép, cần người áp dụng; không tự ghi thành tích, chọn uy tín hoặc công bố. Chưa thêm AI vào runtime hay đổi matching/model hiện hữu.
