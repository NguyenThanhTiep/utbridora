# G7 — Checklist dành cho chủ dự án

Ngày01/01/2027. Source G1–G6 đã publish tại `dbb2a25bc19566de1436e6234ac61e0c36734a6f`, nhánh `feature/utb-dataflow`. Phiên PRE01 chỉ tạo10 tài liệu; không chạy Git mutation hoặc Docker/DB.

## RAM máy Duy đã duyệt riêng — R2 ngày 01/01/2027

**USER_APPROVED: thiếu RAM vẫn chạy.** Máy Duy 16 GB, mốc 5% chỉ cảnh báo và giảm tải; không yêu cầu đủ dự toán/tổng cap hoặc hồi lên 5% mới thử. Tiếp tục dưới mốc khi máy/service còn đáp ứng; lỗi thật được xử lý theo đúng bước, không bỏ guard/test hay tự đổi heap/cap. Không hỏi duyệt ngoại lệ RAM từng lần.

Quyết định RAM độc lập với các quyền khác. Theo phê duyệt mới nhất, C01/phương án B đã USER_CONFIRMED; C02 DEFERRED_BY_OWNER, chưa cho mở rộng001/005; chủ dự án đã cho publish đúng mười tài liệu HANDOVER lên feature/utb-dataflow. Quyền đó không áp dụng cho source G7 tương lai của Duy hoặc chạy G7 trên máy owner. Không thay chính sách owner/AI/G3/G6. Xem chính sách đầy đủ trong [kế hoạch Docker](02_G7_DOCKER_HANDOVER_PLAN.md) và [prompt Duy](G7_CODEX_PROMPT_DEV_DUY.md).

## Phê duyệt đã có và giới hạn

| ID | Vấn đề / phương án | Khuyến nghị và ảnh hưởng | Trạng thái |
|---|---|---|---|
| G7-PRE-C01 | A:owner dựng Docker; B:Duy dựng Docker DEV mới, gồm launcher/datasource DEV cô lập | **B**. Giảm việc trên máy owner, tạo evidence trên máy đích. Cho Duy thêm DEV bootstrap có ownership/UUID/TLS guards tương đương, không sửa production loopback/security/ledger/schema. Packaging ước6–12 giờ cần profile, không sửa P09. | USER_CONFIRMED_OPTION_B |
| G7-PRE-C02 | S12 evidence drawer đòi filename/excerpt/link/decision history chưa có đầy đủ ở001 | Giữ backend hiện tại để làm core UI ngay; Duy lập CR read-only enrichment trên001/005 nếu cần nhận đủ AC. Không API11, không raw bypass. Chủ dự án duyệt diff/contract cụ thể sau; chưa cấp blanket backend modification. | DEFERRED_BY_OWNER; NO_BACKEND_ENRICHMENT_AUTHORIZED |

Không hỏi lại quyết định ARCH-B2/AUTH-D, G3 freeze, G4/G5 PASS, G6 Gate B, T007 deferred hoặc ưu tiên demo: đã xác nhận. C01/C02 ở đây là namespace G7-PRE, khác C01–C06 G6 và C01–C03 G0.4C. C01 đã chốt, không yêu cầu Duy/owner duyệt lại. Khi Duy nhận và giao thực hiện prompt trên máy mình, Codex tiến hành G7 theo phạm vi; không cấp quyền chạy tài nguyên máy chủ dự án. Quyền publish hiện tại chỉ đúng mười tài liệu; source G7/PR tương lai vẫn theo phần bàn giao ngược.

## Checklist ngắn

1. Đọc [báo cáo](G7_PRE01_FINAL_REPORT.md), nắm C01 đã duyệt, C02 tạm hoãn và giới hạn Gate C. Không cần setup Docker trên máy owner.
2. Publish đúng mười Markdown theo quyền đã được cấp trong đợt này; kiểm index rỗng/không lẫn file khác và secret trước commit/push thường, không cần xin duyệt lại C01 hoặc RAM.
3. Bảo đảm Duy clone/đọc repository được; nếu cần quyền collaborator/PR, chủ dự án cấp qua GitHub. Không gửi account/password/token/cookie/DB dump/volume.
4. Sau publish, gửi URL repository, nhánh nguồn, **SHA commit chứa bộ HANDOVER**, quick-start và prompt. Duy đọc tài liệu từ Git, không copy link local ChatGPT.
5. Duy xác nhận commit/tree/10 file/source quan trọng đầy đủ. Rà báo cáo readiness đầu tiên của Duy, sau đó theo dõi mốc demo; không đòi mang G6 runtime sang.

## Quy trình publish mười tài liệu — đã được chủ dự án duyệt

Chủ dự án đã yêu cầu commit/push đúng mười tài liệu trong HANDOVER lên feature/utb-dataflow. Kiểm đúng worktree/branch, diff, secret và index trước stage. Nếu có staged changes không liên quan hoặc xung đột, giữ nguyên và báo; không đưa vào commit. Commit bàn giao là descendant của dbb2, push thường, không force/merge main. Các ứng dụng/runtime không thuộc quyền publication này.

```powershell
# Quy trình đợt publish tài liệu đã được chủ dự án duyệt; xác minh đúng mười file trước stage.
git --no-optional-locks status --short
git --no-optional-locks diff --check
git add -- dataflow/docs/04-implementation-evidence/G7/HANDOVER/
git --no-optional-locks diff --cached --check
git --no-optional-locks diff --cached --stat
git commit -m "docs(dataflow): prepare G7 development handover for Duy"
git push origin HEAD:refs/heads/feature/utb-dataflow
git --no-optional-locks rev-parse HEAD
git --no-optional-locks ls-remote --heads origin refs/heads/feature/utb-dataflow
```

Không ghi SHA tương lai giả vào tài liệu để giải vòng commit tự tham chiếu. Source tối thiểu đã có là dbb2; SHA HANDOVER là commit sau đó chứa prompt. Cách tự tìm chính xác trên Duy nằm trong [quick-start](08_G7_DUY_QUICK_START.md); phải đối chiếu SHA owner gửi nếu có. Nếu branch đã thay sau publish, pin commit bàn giao thực tế, không lấy main hoặc AI branch.

## Xác minh người nhận đủ

- Có10 file HANDOVER, P06/P09/P10/P11/SRS/RTM, native+DF source/test/resources và web-demo lockfile.
- `git merge-base --is-ancestor dbb2a25bc19566de1436e6234ac61e0c36734a6f HANDOVER_COMMIT` thành công; prompt nằm trong đúng commit.
- Native migration66 base+3 main+2 week4-t3 SQL và3 Java cùng convergence/legacy resources; DF V1–V3. Không chuyển target/classes/JAR/cache.
- Runtime của Duy mới hoàn toàn, không reference drive/UUID/container/volume/secret owner. Hai proxy không8080; preserve session/CSRF/TLS.
- Báo cáo Duy tách SOURCE_COMPLETE,DEV_RUNTIME_VERIFIED,UI_API_DEMO_READY,G7_TASK_STATUS,GATE_C. Không nhận ảnh fixture thành proof integration.

Nhánh Duy dự kiến `feature/utb-dataflow-g7-duy`; PR **base feature/utb-dataflow**, không main. Tránh conflict bằng module DataFlow/DEV files riêng; shared edits có lý do/hash/regression và duyệt cần thiết. Không rebase/merge tự động source owner đang làm; chủ dự án thông báo commit cập nhật, Duy kiểm diff và đồng bộ có kiểm soát trên máy mình.

Danh sách chuyển/không chuyển: [manifest](03_G7_TRANSFER_MANIFEST.md). SHA bàn giao và kết quả remote phải được kiểm sau push rồi ghi trong tin nhắn giao Duy; không nhúng SHA tương lai hoặc nhận runtime PASS từ publication tài liệu.
