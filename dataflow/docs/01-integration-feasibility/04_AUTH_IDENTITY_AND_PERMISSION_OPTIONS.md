# G0.4A — Auth, identity và permission options

Ngày khảo sát 23/12/2026. Phiên bản 1.0. Thiết kế mới mang trạng thái PROPOSED / NEEDS_CONFIRMATION. RUNTIME_VERIFICATION = NOT_RUN. Bằng chứng nguồn tại [Source Audit](02_UTBRIDORA_SOURCE_INTEGRATION_AUDIT.md).

## So sánh bốn phương án

| Phương án | Login/accounts | Verify/revoke/expiry/logout | CSRF/CORS/trust/audit | Effort và 10ngày |
|---|---|---|---|---|
| A separate account+mapping |2login, DF account riêng |DF account/session/grant/authEpoch cần schema và admin flows, UTBrevoke cần live adapter |2trust domains, không map theo tên/email, 2logout |Thêm12–20 h so gateway, không ưu tiên |
| B delegated token/exchange |Có thể 1login |Chưa tìm hỗ trợ exchange hiện hữu, audience/scope/expiry/revocation phải thiết kế chuẩn |Không chia sẻ signing secret, không token URL, provider chuẩn |Thêm16–28 h, DEFER |
| C OIDC shared IdP |1SSOlogin, subject sub+issuer |IdP session/logout không thay current case guard |Authorization Code+PKCE qua established library, không tự chế auth |24–40 h setup/migration/test, đích dài hạn |
| D UTB gateway+session |1UTB login, không password DF |UTB current account/securityVersion/case guards, mỗi request. DF chỉ user refs/cache |Same-origin gateway, CSRF user mutation, service identity riêng nội bộ, audit actor cụ thể |Trong packages auth/integration20h Option 1, chưa runtime, PROPOSED |

D ưu tiên cho scope mới, đích dài hạn C khi có tổ chức quản lý IdP. Đây là lựa chọn thiết kế chờ duyệt.

## Identity và R15 storage

Canonical user=UTB user.id, student=studentUserId + schoolOrgId + termId và academic identity API, không studentCode đơn lẻ. Internship context=caseId/placementId/termId/school/enterprise/contextAssignmentId/version. Nhiều kỳ giữ tuple riêng. Thay Mentor làm lần kiểm current assignment mới, không giữ quyền Mentor cũ từ snapshot. GitHub repo/account immutable IDs, Jira cloud/accountId là mapping ngoài, SV chỉ xác nhận candidate trong scope được cấp. Hai tài khoản nguồn có thể map cùng SV với audit, không lấy email commit làm chứng nhận ownership.

| Loại | System sở hữu / nơi lưu đề xuất | Revocation |
|---|---|---|
| User/password/session |UTB account/session hiện hữu. DF không copy password/session database |AccountGuardFilter/securityVersion/idle/emergency theo G4A-EVD-068/019 |
| DF subject/context ref |Bảng subject_context_ref mới DF, không local login credential |Cache không authority, UTB offline thì deny protected action |
| Source mapping |source_identity DF, operator bind scoped refs, SV confirm |mappingVersion invalidate preview/confirmation |
| Integration client/grant |UTB integration_client mới, hash opaque service credential, allowed actions/case/student refs, expiry/revokedAt/version JSON schema |Current grants check mỗi service request, rotate không dùng admin chung |
| User intent |UTB integration_intent mới, one-use expiry60s đề xuất, actor+context/action/snapshot/report versions, receipt correlation |Recheck account+case+permission trước consume và trước ledger replay |
| DF/NiFi service secret |Cấu hình secret store được provision sau này, không business payload/source flow parameter plain text |Giới hạn audience/service+connection, expiry/rotate/revoke riêng |

DFdemo auth cũ và 10 table chưa đủ account/grant storage. Scope gateway bỏ account/password/session riêng DF. Model DF12+UTB2bảng mới trong[Ownership](08_ARCHITECTURE_AND_DATA_OWNERSHIP.md), không thay bảng quyền UTB để tiện tích hợp.

## Luồng xác thực đề xuất

```mermaid
sequenceDiagram
 participant S as Sinh viên
 participant U as UTB session gateway
 participant D as DataFlow backend
 S->>U: Login UTB và CSRF
 S->>U: Mở DataFlow cùng origin
 U->>U: Current account và case authorization
 U->>D: Service authenticated request + verified scoped actor
 D->>D: Recheck service boundary và tuple scope
 D-->>U: Data trong scope
 U-->>S: Giao diện DataFlow
 S->>U: Confirm/send cụ thể snapshot + action
 U->>U: Persist short-lived one-use intent
 U->>D: Deliver intent reference
 D->>U: Report delivery + service auth + intent
 U->>U: Recheck current authority, writer, consume intent atomic
 U-->>D: Receipt + version
```

Opaque credential dùng chuẩn thư viện Spring Security và constant-time credential verification của thư viện. Không thiết kế mật mã mới. Transport TLS/internal allowlist, service credential không chứng minh actor ownership, phải có grant/intent. Không truyền sessioncookie cho NiFi. G4A-API-028/029 scoped read chỉ trả minimal authorized projection, không giả Authentication của admin. Delivery adapter phải do owner UTB review cách dùng currentSubject và selected context hợp lệ để gọi canonical writer, không dựng principal từ payload. Đây là spike rủi ro auth trọng yếu.

Logout UTB chặn gateway requests sau đó. Intent pending có thể bị hủy khi logout qua integration hook, sẽ cần kiểm triển khai. Nếu hook chưa có, mỗi delivery vẫn kiểm current account/securityVersion và intent TTL, không hứa immediate logout cancel cho request đã giao. Proposed intent gắn session reference, backend kiểm session còn hiệu lực để submit. Không dùng CORS wildcard+credentials. Internal service routes không browser-cookie nên CSRF policy riêng phải giới hạn đúng matcher, mọi browserroute vẫn CSRF. Không tắt CSRF toàn ứng dụng.

