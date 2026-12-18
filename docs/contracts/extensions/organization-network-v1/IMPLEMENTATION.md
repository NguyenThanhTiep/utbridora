# Phân công triển khai và kiểm chứng

G1 bàn giao contract SPECIFIED; các công việc dưới đây chưa có runtime evidence. Thực hiện trên `feature/organization-onboarding-partners`, nền `86c029285d1364bdf444f1edff2c0547ad6c8300`. Không sửa source nhánh dev khác hoặc copy file môi trường vào bundle.

| Mã việc | Owner | Phạm vi và đầu ra | Ca kiểm chính |
| --- | --- | --- | --- |
| IM-01 | T1/T2/T5 | Implement ORG-01..36: identity/email claims, application/mandate, terms/catalog/delegation/member/recovery; giữ policy1 và baseline role semantics | E2E-01, ORG acceptance, NET-ONB-01..06 |
| IM-02 | T1/T5 | Application check context và policy2; source-qualified adapter, LIVE fail unavailable, durable generation/attempt/result, history projection T5 | CT-NET-CTX01..04, VER-01..07/09..10 |
| IM-03 | T1/T5 | File resource adapters, reviewer shared-reader policy và snapshot binding; register enum/purpose mới; media sanitization | CT-NET-CTX05..06, PRF03, VER-08 |
| IM-04 | T1 | Maker/checker plan/hash/authority, internal service gate và direct route compatibility; mandate/suspend/restore cannot bypass | CT-NET-GOV01..04, NET-GOV-02/03/06 |
| IM-05 | T1 | Emergency deny ancestors, securityVersion, 24h review/escalation/outbox, dual lift; no grant/restore from exception | CT-NET-GOV05..07, E2E-07, NET-GOV-08 |
| IM-06 | T3/T1/FE | Same submission API/DTO, bind-all CLEAN, persist/read ordered refs in existing table, revisions and downloads | CT-NET-SUB01..03, E2E-04, NET-SUB-01..05 |
| IM-07 | T5/T1/FE | Profile draft/publication, sanitized media, directory query/projection/current visibility | CT-NET-PRF01..03, NET-PRF/DIR |
| IM-08 | T5/T1/FE | Pair unique/cooldown/shared quota/snapshots/state/expiry/reminders/relationship CTA to T5 | CT-NET-CON01..06, E2E-02/03, NET-CON |
| IM-09 | T1/FE | Concern draft/evidence/visibility/grants/independent reviewer and notifications through common dispatcher | CT-NET-GOV08, NET-GOV-04/05 |
| IM-10 | FE/T1–T5 | Dirty forms, exact action routes, readiness/names/selectors/preference/report/timezones/responsive accessibility | NET-UX-01..08 positive/negative cases |
| IM-11 | T1–T5/QA | Clean/upgrade rehearsals, race/deny/replay/cache regression and dependency failure; permission/error/audit registry tests | CT-NET-NFR01..04, all NET-NFR |
| IM-12 | QA/Lead | MySQL/scanner/mail/browser E2E, provider LIVE separately authorized and scoped, evidence and acceptance decision | 130 SRS cases,30 contract cases,7 E2E; NOT_RUN until actual evidence |

## Migration theo thứ tự phụ thuộc

| Bước | Thiết kế thay đổi | Điều kiện |
| --- | --- | --- |
| MG-A | Vòng đời tổ chức theo DDL kế thừa, enum/claim/token/catalog/mandate/organization version | Inventory `base`, `main`, `legacy/t5` và convergence theo cấu hình Flyway thực tế; không chạy hai script cùng version |
| MG-B | network policies/profile/publication/file registries và file access adapters | Snapshot old policy giữ nguyên; catalog mới không tự grant mọi Admin hoặc công bố mọi org |
| MG-C | Check contexts/jobs/attempts/results, bridge V45 | Giữ bảng/checksum V45. Copy result cũ với provenance có thật, thiếu nguồn LEGACY_UNKNOWN; không suy attempt history hoặc checkedAt. Re-run backfill idempotent bằng unique legacy source mapping |
| MG-D | Sensitive/emergency/concern/notification tables và guard/purpose catalog | Schema trước flags; code old effect route bị chặn theo contract khi writers mới enabled; thiếu adapter phải deny |
| MG-E | Connection pairs/request/quota/history/outbox | Build indexes trước bật sends; không dựng ConnectionRequest cho T5 relations cũ; shared counters/fences sẵn sàng |
| MG-F | T3 persistence/ports cho nhánh file | Dùng bảng V29/convergence hiện hữu; schema probes xác nhận cột/FK/ordinal; không tạo bản sao hoặc đổi checksum |

Tên MG-A..F là nhóm thiết kế, không phải Flyway version. Khi code, đọc lịch sử và inventory tất cả nhánh đang tích hợp, phân bổ số mới sau migration lớn nhất thực có. Chụp scripts/checksums/config locations cho từng lineage; phát hiện số trùng thì dừng release để chọn số mới. Không gán cứng V46 trước khi inventory đã đủ.

Rehearsal trên DB clone và clean schema, không dùng DB người dùng làm fixture. Đối chiếu trước/sau IDs, credential hashes, memberships, consent/share, Placement/Case, artifacts/reviews và legacy roots; pending org không được bulk VERIFIED. Kiểm FK/collation/index lengths/generated columns/JSON CHECK trên đúng MySQL version. SQL target chưa chạy không được đánh migration PASS.

Bật theo thứ tự schema→ports/guards/catalog→worker readiness→route/UI flags. Mặc định tính năng mới tắt khi thiếu schema/scanner/authority adapter. Demo/mock nhãn riêng, không copy credential vào test fixture. Auth/CSRF không mở rộng permitAll prefix. Live provider smoke cần môi trường/nguồn/quyền khai thác và request budget riêng; `.env.local` hoặc enabled=true không là bằng chứng provider đã chạy.

Suspend/deny có thể ảnh hưởng Placement: T3 owner port xác định danh sách đang hoạt động theo scope và tạo việc xử lý cho cán bộ đủ authority hiện hành; Admin quản trị chỉ nhận số lượng/references tối thiểu. Nếu không còn người hợp lệ, chuyển cấp vận hành để làm quy trình bổ nhiệm/khôi phục đúng quyền; không tự cấp quyền PII hoặc mở Case đã kết thúc để giải quyết sự cố.

Rollback dừng writers mới bằng flag trước, giữ schema additive và audit/history. Không DROP bảng hoặc reset seed để quay code cũ. Nếu code cũ có thể bỏ qua emergency/dual guards, không quay traffic về nó khi còn restriction/effect mới; dùng bản tương thích hoặc restore vào stack cô lập đã rehearsal. Backup/restore/deploy là công việc vận hành riêng, không được thực hiện bởi bước viết contract.

Evidence của implementation cần commit, runId, config đã lọc, actors/scopes, dữ liệu/version trước/sau, request/response và ảnh browser phù hợp. Phân biệt unit/local provider mock, fixture UI, actual DB/E2E, LIVE smoke, VPS proof và QA acceptance; không thay nhau. Không thay Plan hoặc gán QA_ACCEPTED từ checker tài liệu.

Đo list API trên dữ liệu tổng 10.000 bản ghi, page 25, concurrency 10, 20 lượt warmup và 100 lượt đo; p95 dưới 800 ms theo SRS. Ghi cấu hình và dữ liệu trong scope thực sự; provider I/O báo riêng. Mục tiêu này chưa được đo trong công việc contract và không thay R31 hoặc chất lượng AI.
