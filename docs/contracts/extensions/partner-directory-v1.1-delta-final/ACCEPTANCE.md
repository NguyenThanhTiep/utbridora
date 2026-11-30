# Acceptance và traceability của Contract delta

Toàn bộ ca ở [acceptance.json](acceptance.json) là **NOT_RUN**. Kế thừa63 ca hiện tại của REVIEW02 (DP-AC-01..64 trừ DP-AC-45 tương lai AI) và bổ sung ca contract CD-AC. Ca AI giữ ngoài nghiệm thu, bookmark cũng không dependency. Kiểm JSON/hash/link/render thiết kế không đổi trạng thái ca.

RC2 có96 ca dự kiến:63 DP +24 CD +9 FR cho bốn điểm rà cuối. Không ca nào đã thực thi. FR bổ sung effective receiving/filter/source error, shared rate/query, UUID/common error, grant/bootstrap và projection preview; không đổi quyết định nghiệp vụ hoặc bắt đầu lượt3.

[TRACEABILITY.json](TRACEABILITY.json) nối QD-01–07 → DPR/NET → operations/ports/model → ca và work package.65 NET+36 ORG+12 DPR vẫn giữ đủ trong ma trận requirement REVIEW02; không coi receipt lượt1/2 là acceptance delta mới.

| Quyết định | Ca cần chú ý khi triển khai |
| --- | --- |
| QD-01 | Proof/email change, student/explorer, intent không authority, connection direct API denied, không fallback full |
| QD-02 | Preview đầy đủ hai audience, CAS/hash/expiry, opt-in off legacy, groups per audience, atomic/replay/withdraw |
| QD-03 | Đủ description/conditions/work/time/media; website/places riêng; không EMAIL/PHONE/source private refs early |
| QD-04 | Target mất mandate vẫn visible, actor bị chặn, receiver không còn thì pause, org/content restriction vẫn deny; legacy file gates |
| QD-05 | Trường/DN mới/lâu năm cùng layout320/390/1366, keyboard/dialog; không sort tuổi/số liệu hoặc0 từ nguồn thiếu |
| QD-06 | Activation proof/legacy, unavailable/stale/correction, no numeric deferred, accepted≠approved≠completed; không leak hasHistory |
| QD-07 | Invite dedupe/current recipient/decline/noresponse/expiry, true empty, bốn lượt và bookmark/AI excluded |

## Gate bàn giao

1. Review và phê duyệt Contract RC2 trước code. Phê duyệt phải gắn phiên bản/hash cuối, không suy từ QD sản phẩm thành phê duyệt toàn bộ schema mới.
2. Lượt3: B3-00 delta; B3-01 eligibility/CTA; B3-02 predicates; B3-03 T5 evidence; B3-04 task files/revisions; B3-05 profiles/media; B3-06 preview/releases; B3-07 directory; B3-08 activity UI/state; B3-09 regression; B3-10 invitation/empty-launch. Kế hoạch trước vẫn giữ T5/T3.
3. Lượt4: B4-01 connections;02 relation/T5;03 READY source/metrics hoặc withheld có lý do;04 ReviewCase;05 liên module;06 clean/upgrade/concurrency/load/E2E. Không mở protocol privacy mới để “làm xong” count hoãn.
4. Khi thực hiện mới cập nhật execution receipt riêng với environment/source/data/log và limitations. Independent QA acceptance tách developer checks; render không tính ca QA. Dừng/báo sau mỗi lượt; không tự deploy.

## Bản cuối 1.1.0

Gate 1 áp dụng gói 1.1.0 tại MANIFEST.json/APPROVAL.md thay cho tên RC2 lịch sử; 96 ca và mọi expected result giữ nguyên NOT_RUN. BATCH_03_SCOPE.md/BATCH_03_ACCEPTANCE_SCOPE.json ghi phạm vi lượt 3; không tự sửa kết quả ca từ bằng chứng render/validator.
