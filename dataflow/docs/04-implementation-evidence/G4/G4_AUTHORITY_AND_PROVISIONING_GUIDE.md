# G4 — Authority và provisioning có kiểm quyền

Ngày triển khai: 29/12/2026 (+07). Nguồn phê duyệt: chỉ thị chủ dự án **G4-FINAL**, G4-DEC-004/005/006. Đây là hướng dẫn mã đã bổ sung; kết quả chạy và giới hạn nghiệm thu nằm trong [VERIFICATION](VERIFICATION.md). Không tự bật G5 hoặc thay các quyết định DF-DEC cùng số.

## 1. Ba nguồn thẩm quyền và catalog

| Sự thật | Chủ sở hữu / source ID | Scope và phiên bản | Đường đọc được dùng |
|---|---|---|---|
| Actor hiện hành | Native user, JDBC session, case và placement | Student/self, school, enterprise, term, tuần; security/case/placement versions | `DataflowScopeAdapter.resolveProof`, repository và policy native thật; transaction kết thúc trước read port |
| Service được phép | Registry service, credential ID, ROOT/child ACTIVE | Operation, expiry, credential binding, exact subject/case/term/school/enterprise/week | `JdbcIngestionAuthority`; Gateway dùng `G4GatewayCurrentGrants` và grant native ký |
| Chủ tài khoản nguồn | Bên quản lý nguồn, evidence UUID, connection và alias | Public trust anchor được cấu hình độc lập, purpose SOURCE_OWNERSHIP, source/project, owner, UTC/version/revoke | `SignedSourceOwnership`, không lấy chủ sở hữu từ actor, credential hoặc CSV/JSON |
| Danh mục chuẩn / Journal project | Issuer CATALOG độc lập và operator có quyền | ROOT/case/subject/tuần, source project, workRef, version, hiệu lực và audit | `CatalogProvisioningService`, lệnh tường minh, không tự chạy khi ứng dụng khởi động |

Native Task có scope/workflow riêng; chưa có contract được phép cấp catalog theo đúng workRef/project/tuần DataFlow mà không thêm API hoặc kết nối chéo DB. G4 dùng nhánh operator provisioning đã được G4-DEC-006 phê duyệt. Việc tương đồng tên Task không trao quyền đọc toàn native DB. Operator quản lý catalog không được tự ký SOURCE_OWNERSHIP hoặc GATEWAY_GRANT.

## 2. Hợp đồng gói chỉ đọc

`SignedAuthorityDocuments` dùng JCA Ed25519 chuẩn của JDK 21. Mỗi purpose có public anchor, issuer, ROOT allowlist, version floor và thời hạn cấu hình ở phía dịch vụ. Gói không được cung cấp key để dịch vụ tự tin nó. Synthetic issuer trong integration test chỉ chứng minh đường ứng dụng với trust anchor thử nghiệm; chưa phải issuer vận hành được tổ chức bên ngoài cấp.

Envelope có bốn trường `issuer`, `purpose`, `payload`, `signature`; hai trường cuối là Base64. Chữ ký bao phủ **đúng byte payload**. Payload có `format=g4-authority-v1`, issuer/purpose trùng envelope, evidenceId UUID, version, scope, issuedAt/expiresAt UTC `Z`, revoked và body. Không đổi thứ tự/serialize lại payload sau khi ký. JSON duplicate/trailing fields, sai purpose/issuer/key/scope/thời gian hoặc gói không đọc được đều fail closed. Giới hạn envelope32KiB/payload16KiB. Metadata high-water do dịch vụ quản lý chống rollback và đổi nội dung cùng version qua tái tạo provider; không lưu trong raw/inbox.

Scope gồm `root, subject, caseId, term, school, enterprise, week`; week là ngày thứ Hai. Body SOURCE_OWNERSHIP gồm `accounts`, mỗi phần tử có `connectionId, alias, sourceSystem, project, ownerSubject, revoked`. Không có entry phù hợp sau tra cứu tin cậy thành công → UNKNOWN. Chỉ có entry hiện hành đúng scope xác nhận chủ khác mới → WRONG_SUBJECT; không đưa ID chủ khác vào lỗi/audit/projection. Mapping local ACTIVE đúng scope vẫn là điều kiện riêng cho MATCH. Lỗi/mâu thuẫn nguồn bắt buộc →503; thu hồi truy cập hợp lệ →403 ở access boundary. Receipt replay không phân loại lại kết quả đã commit.

Tên gói theo purpose + ROOT: `source_ownership-<root>.json`, `catalog-<root>.json`, `gateway_grant-<root>.json`. Native publisher quản lý sequence riêng, grant ngắn hạn và revoke khi current authority/drift thất bại. Không chuyển cookie browser cho DataFlow/NiFi; không suy Gateway từ quyền ingest. Shared native policy, writer/ledger và production port guards giữ nguyên.

## 3. Provisioning operator

Mã thực thi ngoài test: `CatalogProvisioningCli.main`, `CatalogProvisioningCommand`, `CatalogProvisioningService`, `CatalogProvisionerDataSource`. Mặc định **dry-run**; không phải fixture seed. Native publisher và DataFlow authority đều opt-in tắt mặc định.

| Đầu vào triển khai quản trị | Quy tắc |
|---|---|
| `DATAFLOW_G4_PROVISIONING_CONFIG` | Đường dẫn tuyệt đối đến properties do service account quản lý, `enabled=true` tường minh |
| `host,port,schema,serverUuid` | Guard production hiện hữu: loopback DataFlow13308/13318, đúng UUID/schema; không dùng test factory trong JAR |
| `databaseCredentialFile` | File bảo vệ ngoài inbox/issuer documents; tài khoản cố định `df_provisioner`; không password argv/log |
| `documents,state,archive,operators,inputRoot` | Các đường dẫn tuyệt đối, tách vùng tin cậy và raw/inbox; không symlink/reparse tới vùng khác |
| `anchors` và `anchor.<id>.*` | issuer/publicKey CATALOG, ROOTs, minimumVersion, notBefore/expiresAt; public key độc lập với gói nhập |
| `scope.<root>.*` | subject/caseId/term/school/enterprise/week lấy từ quản trị server; không nhận scope từ raw |
| Operator policy | format `g4-operators-v1`, version, operatorIds, enabled/roots/expiresAt/verifier BCrypt; đọc lại trước SQL và trước commit |

Trong classpath ứng dụng đã cấu hình, truyền `--operator=<UUID> --root=<UUID>` cho `CatalogProvisioningCli` để kiểm trước. Chỉ thêm `--apply --expected-root-version=<N>` sau khi kiểm bản dry-run và ROOT version hiện hành. Password operator đọc từ stdin; CLI không chấp nhận credential trên argv. Không dùng lệnh trên để tự khởi động runtime trong phiên review.

Body CATALOG gồm operatorId, project, works (`workRef,title`) và journalBindings (`connectionId,project`). Catalog phải độc lập file ingest. Tối đa200 work và1 Journal binding; exact project TASK hiện hành; không mượn project từ TASK cho Journal. Scope/ROOT/version/operator/issuer/revoke được kiểm trước và trong transaction, ROOT lock trước child/effect. Additive trong G4: không xóa hoặc đổi title work đã cấp, không rút binding đã duyệt, không rebind Journal đã có raw.

[Mẫu payload catalog tổng hợp](G4_SYNTHETIC_CATALOG_PAYLOAD.json) dùng toàn bộ UUID giả, sáu workRef mẫu và thời gian UTC cố định để minh họa cấu trúc. Đây là **payload chưa ký**, không phải envelope được ứng dụng chấp nhận và không được copy vào issuer directory để cấp quyền. Bên quản lý nguồn thử nghiệm phải cấp đúng scope/version/thời hạn mới, ký bằng private key riêng và phân phối public anchor độc lập trước khi dry-run. Không nhúng key vào mẫu hoặc JAR.

`df_provisioner` chỉ SELECT cần thiết, INSERT work/audit và UPDATE các cột ROOT/Journal được duyệt trong DB DataFlow. Không DDL/GRANT/global/native DB. `df_app` không có quyền cấp work_item mới. Audit `CATALOG_PROVISIONED` ghi operator, issuer/evidence ID, version/hash và correlation; không password/raw/chủ tài khoản khác. Archive giữ nguyên signed envelope. Rollback có thể để file archive không tham chiếu nhưng không để effect DB dở dang. Không tự xóa archive để ép replay.

`selected_status=OPEN` chỉ là giá trị kỹ thuật bắt buộc của schema khi tạo work chưa có quyết định: **selected=false, decision_version=0, resolution_state=NONE**. Không coi đó là sinh viên chọn status, không tự thắng conflict hoặc resolve. Binding/catalog hiện hành được đọc lại khi link và khi đọc projection. Replay cùng version/hash không nhân effect; stale/CAS conflict bị chặn; high-water chặn đổi nội dung/rollback gói.

## 4. Ranh giới và vận hành tiếp

Hai ứng dụng không đọc chéo database. Native read port chỉ mang context đã xác minh và grant có chữ ký; DataFlow tự kiểm credential/current ROOT/child/expiry và grant trước SQL, trong transaction, cuối read. `WORK_PREVIEW` chỉ là operation tag hiện hữu; G4 không tạo endpoint PREVIEW. Mock servlet/in-process integration phải ghi rõ tầng, không gọi là HTTPS/UI E2E.

Giữ nguyên ownership của official reports/submit/revision/Mentor ở UTBridora. DataFlow chỉ giữ raw/evidence/quality/link/projection. G4 không chọn evidence, CONFIRM, snapshot hoặc đồng bộ báo cáo. Trước vận hành thật còn phải cấp trust anchors/operator policy/private signer ngoài JAR theo phân quyền tổ chức, kiểm isolation và budget, cùng các gate tương ứng; synthetic integration không tự cấp các quyền đó.
