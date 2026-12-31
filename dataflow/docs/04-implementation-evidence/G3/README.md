# G3-FINAL — Tiếp tục nghiệm thu trên source hiện hành

Ngày 30/12/2026 (+07). **IN_PROGRESS; chưa chốt G3 hoặc Gate A.** Một Codex; quyền thực hiện theo chỉ thị G3-FINAL của chủ dự án. Dừng ở G3.

- [Báo cáo hiện hành](G3_FINAL_COMPLETION_REPORT.md).
- [Verification](VERIFICATION.md).
- [Checkpoint chuẩn bị runtime mới nhất](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/checkpoint-pre-runtime-003.json).
- [Ma trận 10 task và 54 biến thể hiệu chỉnh](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/ac-and-evidence-matrix.json).
- [Authorization và giới hạn tài nguyên](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/authorization.json).

Worktree `utbridora-dataflow`, branch `feature/utb-dataflow`, HEAD `472257eff07edcb3ea4bb2091a5106396665ad78`. Source G4/G5, native, frontend, migration, POM, SRS và kế hoạch được bảo vệ. Chưa tạo container mới tại checkpoint này; quyền tối đa một MySQL và một NiFi G3-FINAL chưa sử dụng.

Nếu chuyển phiên, đọc ba tài liệu G3 này, checkpoint mới nhất trong đúng run và ma trận AC. Không khởi tạo run khác để lấy thêm quyền cấp phát; không chạy lại entry point của run cũ. Kiểm resource claim và các target hiện có trước khi thực hiện bước tiếp theo. Những checkpoint chuẩn bị chỉ phản ánh thời điểm ghi; kết quả runtime/final xuất hiện sau sẽ có ưu tiên theo timestamp và bằng chứng, không xóa lịch sử.


## Checkpoint G3-FINAL ? 2026-12-30T14:27:52.043Z

- H?i quy SQL hi?n h?nh: **30/30 PASS** (migration 1, G3A 23 + ca ?m native 1, retention SQL 5); kh?ng c?ng retry. B?o to?n 1.514 d?ng tr??c l??t retention, th?m 20 d?ng fixture m?i, kh?ng m?t/s?a d?ng c?.
- Offline/model/TLS th?nh ph?n: **370 ca duy nh?t ???c ch?n**, t?ch kh?i SQL v? runtime NiFi; c?c l??t ??/setup l?i gi? nguy?n.
- NiFi source cu?i: A2/B2 strict 0 kh?c bi?t, semantic 0, kh?ng mutation tr??c B. C `nifi-c03` ??t 4 service ENABLED/18 processor VALID, m?i processor/port nghi?p v? STOPPED, queue 0.
- 16 opaque values v?n UNKNOWN: 7 nh?nh kh?ng ?p d?ng ?? ki?m selector/source; 9 projection thu?c 4 logical slots c?n c?n consumer proof. **Ch?a full persistence PASS ho?c producer E2E**.
- C?c l?i ?? s?a trong run ri?ng: BCrypt2a/strict2b; shutdown trap wait143; optional group Parameter Context name do helper t? th?m undefined. C?c l?i/143 l?ch s? kh?ng ??i th?nh PASS.
- Hai quy?n t?o container ?? d?ng h?t (1 DataFlow MySQL + 1 NiFi), kh?ng native m?i. Gi? nguy?n t?i nguy?n/ngu?n/evidence c?.

Ti?p nh?n t? [checkpoint-pre-runtime-006.json](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/checkpoint-pre-runtime-006.json). Ph?n k? ti?p l? JAR th?t, authority/catalog c? ch? k? v? ki?m pipeline; ch?a nghi?m thu G3.

## Tiếp nhận checkpoint 007 — 30/12/2026

Đã kiểm authority Java và provision catalog có chữ ký trong run mới. Giữ kết quả SQL 30/30; offline/model/component được chọn 386 ca. Backend HTTPS đang kiểm; pipeline/NFR chưa nghiệm thu. Đọc cập nhật mới nhất trong [báo cáo](G3_FINAL_COMPLETION_REPORT.md), [VERIFICATION](VERIFICATION.md) và [checkpoint 007](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/checkpoint-pre-runtime-007.json). Tiếp tục phần thiếu, không tái bootstrap hoặc tạo container mới.

## Tiếp nhận checkpoint 008 — S10 đã có bằng chứng thực

S10 đạt tổng 20 occurrence, 12/4/4, 16 result, 4 receipt qua producer/NiFi/JAR/MySQL. Đã kiểm lại Unicode lưu thật và sửa cleanup tunnel, giữ mọi attempt đỏ. G3 vẫn chưa hoàn tất; ACK matrix, các fault/restart và 5×200 còn thiếu. Bắt đầu từ [checkpoint 008](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/checkpoint-pre-runtime-008.json) và các cập nhật cuối trong [báo cáo](G3_FINAL_COMPLETION_REPORT.md), [VERIFICATION](VERIFICATION.md). Không chạy lại S10 từ đầu hoặc sửa dữ liệu cũ; trước mutation mới phải tạo fingerprint binary-safe.

## Tiếp nhận checkpoint 009 — Giảm overhead helper, chưa nghiệm thu G3

Đã chứng minh bảo toàn lại 1.838 dòng sau resource stop; chưa phát case CSV/JSON 21. Giữ toàn bộ attempt đỏ và các UNKNOWN về exit helper cũ. Relay NiFi ít RAM đang được kiểm chứng độc lập; không tạo container mới, không thay source ứng dụng hoặc hạ guard. Tiếp tục từ [checkpoint 009](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/checkpoint-pre-runtime-009.json), [báo cáo](G3_FINAL_COMPLETION_REPORT.md) và [VERIFICATION](VERIFICATION.md). Không chạy lại S10 từ đầu.


## Checkpoint 010

[Checkpoint 010](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/checkpoint-pre-runtime-010.json): Engine start/relay proofs and nine API/SQL groups completed; boundary-pipelines07 in progress. See appended report/VERIFICATION before resume. G3 not yet accepted.


## Checkpoint 011 ? Ti?p t?c G3

??c [checkpoint 011](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/checkpoint-pre-runtime-011.json), b?o c?o v? VERIFICATION m?i nh?t. Full-stack b? guard RAM ch?n, c?a s? ch? th?m ?? h?t. ACK lab05 ?ang ki?m ??c l?p, kh?ng s?a ngu?n ?? pin khi c?n ch?y. Ch?a nghi?m thu G3 ho?c chuy?n G6. ?o?n ti?ng Anh t?i checkpoint010 l? t?m t?t l?ch s?; c?c c?p nh?t ti?ng Vi?t sau ??y c? ?u ti?n theo b?ng ch?ng v? timestamp.


## Kết luận cuối G3-FINAL — 2026-12-30T20:31:51.467Z

**G3_STATUS = PARTIAL_RUNTIME_BLOCKED. DỪNG TẠI G3.** Các checkpoint phía trên là lịch sử tại thời điểm ghi; phần kết luận này và [checkpoint-final.json](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/checkpoint-final.json) là điểm bàn giao mới nhất. Không tự triển khai G6 hoặc tạo môi trường mới.

- T001–T004 PASS theo AC backend; T005–T008 và T010 PARTIAL; T009 BLOCKED.
- Full Gate A chưa được nghiệm thu. Gate 0 PARTIAL; Gate B–E giữ NOT_RUN.
- Đã tạo đúng một MySQL và một NiFi G3-FINAL; quyền tạo mới còn 0, không có native. Hai container đã dừng, exit0; volume/schema/raw/queue/evidence giữ lại.
- [Báo cáo tổng hợp](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/checkpoint-final.json) dẫn tới report/ledger/điểm resume; đọc [báo cáo](G3_FINAL_COMPLETION_REPORT.md) và [verification](VERIFICATION.md) trước thao tác.
- [Ma trận task và AC cuối](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/final-task-ac-review.json); [ledger từng tầng](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/final-runtime-case-ledger.json); [20 kịch bản producer](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/final-producer-20-case-ledger.json); [RAM và lịch sử start](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/final-resource-supplement.json).
- Chờ RAM bổ sung đã hết: elapsed thực 902.632,2169 ms, cộng dồn làm tròn bảo thủ 902.634 ms. Không mở lại cửa sổ 15 phút.
- Không sửa source ứng dụng/G4/G5/AI. Chỉ ba tài liệu G3 và một thư mục run ignored của nhiệm vụ có nội dung mới.

Muốn tiếp tục phải có chỉ thị mới giải quyết blocker RAM, giữ đúng run/owner/ID và mọi fixture đã có. Không chạy lại từ đầu, không đổi generation hoặc xóa ERROR để có PASS.
