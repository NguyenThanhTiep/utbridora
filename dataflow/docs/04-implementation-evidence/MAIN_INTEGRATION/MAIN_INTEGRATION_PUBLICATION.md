# Tích hợp main vào nhánh DataFlow — 02/01/2027

## Nguồn và phạm vi

- Nhánh nhận: `feature/utb-dataflow`, kế thừa `31f129e69e739f1483acba1eeb09f8f86215aa06`.
- Nguồn main: `c357157e096c96f44451e86e37a8e908df26f105`, chứa ancestry AI `437d74356f01bfc2fe96dc74259bd4787496f3ee` cùng các sửa UI Phát/Duy đã vào main.
- DataFlow: source candidate G7 cuối, bao gồm gateway, read metadata CR002, recovery và flow NiFi đã duyệt. Không tự nhập các commit nhánh phụ chưa nằm trong main.

Giữ Native UI chính thức: StudentWeeklyReports, WeeklyReports và CSS báo cáo đúng source main; không lấy form AI cũ ghi đè AI V3 preview/manual-apply và card/DetailDialog mới. Thêm module/route/menu DataFlow theo current authority. Backend DataFlow vẫn độc lập; canonical writer/security/AI policy và migrations Native không bị thay để né kiểm tra.

Maven build-helper nối source/fixture DataFlow vào **test scope** của Native cho bộ kiểm thử cross-service hiện có, không đưa class DataFlow vào artifact production Native. Test inventory menu kiểm nguyên 28 child Native và thêm đúng một child DataFlow; giữ 49 screen, quyền và điều hướng cũ.

## Bằng chứng kiểm thử candidate được xuất bản

| Nhóm | Kết quả | Phạm vi |
|---|---:|---|
| Native unit/contract | 83 PASS | 0 failure/error/skip; không MySQL runtime |
| DataFlow backend unit/contract | 107 PASS | 0 failure/error/skip; không NiFi/DB runtime |
| Frontend DataFlow | 39 PASS | Routing, quyền, recovery, metadata; unit/contract |
| AI draft và navigation Native | 82 PASS | Latest result từng ca; giữ attempt lỗi, không cộng retry |
| TypeScript app/tests | PASS | Test typecheck chạy lại sau sửa inventory |
| Vite production build | PASS | Warning chunk >500 kB được giữ |

Đầu vào source trong worktree nhận đã đối chiếu hash với candidate đã kiểm. Các raw XML/JSON/log và source manifests được giữ local ở máy owner, không đưa runtime/private materials vào Git.

## Giới hạn và điều kiện tiếp tục

- `SOURCE_INTEGRATION=STATIC_VERIFIED`.
- `NEW_MAIN_RUNTIME_E2E=NOT_RUN`: chưa có proof runtime/E2E cho main mới; không dùng kết quả G7 cũ thay bằng chứng mới.
- AI V3 là source hiện có trên main, không đồng nghĩa mọi mục roadmap hoặc provider thật đã nghiệm thu. Giữ các tồn đọng trong tài liệu research AI.
- G7-T004/T005 và manual QA/rehearsal vẫn còn giới hạn; không tự nâng FULL_G7_ACCEPTANCE.
- Gate A có điều kiện và nghĩa vụ RAM G9 giữ nguyên: DF-NFR-009 NOT_MET, DF-TC-083 NOT_RUN, G9_RAM_OBLIGATION OPEN_MANDATORY.
- Không triển khai G8–G10; không chạy hoặc cập nhật Docker8080/AI, DB hay volume cũ trong tác vụ Git này. Không deployment hoặc cập nhật GitHub main.

Trước demo nguồn mới cần kiểm môi trường cách ly, migrations, TLS/UUID/current grants và browser wiring. Không khởi động runtime G7 cũ với source/image mới khi chưa đối chiếu binding. Không sao chép credential hoặc DB thật vào Git.
