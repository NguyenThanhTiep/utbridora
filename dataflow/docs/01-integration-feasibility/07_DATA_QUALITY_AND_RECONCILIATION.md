# G0.4A — Data quality và evidence reconciliation

Ngày khảo sát 23/12/2026. Phiên bản 1.0. Thiết kế mới mang trạng thái PROPOSED / NEEDS_CONFIRMATION. RUNTIME_VERIFICATION = NOT_RUN. Bằng chứng nguồn tại [Source Audit](02_UTBRIDORA_SOURCE_INTEGRATION_AUDIT.md).

## Quy tắc quyết định cố định

G4A-GAP-001 là khoảng trống normalized external evidence có source lineage chưa có trong canonical report DTO. G4A-GAP-002 là thiếu integration grants/delivery receipts. G4A-GAP-003 là thiếu freshness/coverage đa nguồn trong quy trình đã khảo sát. Các gaps này có bằng chứng G4A-EVD-001–008/054 và chưa là user pain đã đo.

| Tình huống | Kết quả đề xuất | Rule / cách xử lý |
|---|---|---|
| Excel DONE, Jira In Progress | CONFLICT/WARNING | So timestamp/window trước, kể chuyện tiến triển không tự conflict; unresolved selected value chặn confirm |
| Commit không issue key | UNMATCHED | SV manual link scoped hoặc exclude có reason |
| Hai dòng cùng ID/revision/hash | DUPLICATE | Reuse result, giữ occurrence locators |
| Jira ticket thiếu evidence | WARNING | Missing evidence không đồng nghĩa chưa làm |
| Nhiều commits một work | VALID | Một work nhiều evidence, không cộng số công việc |
| Một commit nhiều work | NEEDS_CONFIRMATION | Many-to-many có lý do, không nhân duration |
| Commit người khác | EXCLUDED | Mapping ownership deny hoặc scope contributor review rõ |
| Bot commit | EXCLUDED/WARNING | Không tự gán SV, giữ provenance |
| Ngoài tuần | EXCLUDED | Half-open Monday00→nextMonday00 giờVN, giữ raw |
| Sai work key | INVALID/UNMATCHED | Không sửa nguồn DN, SV cung cấp correction version |
| SV hai source accounts | NEEDS_CONFIRMATION | Hai mapping được operator cấp và SV xác nhận |
| Ticket nhiều contributor | NEEDS_CONFIRMATION | Không suy assignee sở hữu toàn bộ output |
| Excel upload lại | DUPLICATE hoặc version mới | Source ID/revision/payload hash phân biệt, không file hash đơn thuần |
| Jira đổi sau confirm | WARNING | Candidate mới, snapshot cũ immutable |
| GitHub thiếu trang | WARNING/BLOCK | Coverage chưa terminal block confirm, failed source exclude phải explicit reason |
| Report REVIEWED, source đổi | WARNING | Không overwrite report, lần sửa cần SV new revision intent |
| Cùng title khác việc | UNMATCHED | Không auto-merge theo title |
| SV revoked | INVALID/DENIED | Current authority kiểm trước read/confirm/delivery/replay |

Exact shared reference phải cùng case/tenant/time context. Title giống chỉ là candidate. Identity match dựa immutable account mapping được cấp. Source priority khai báo theo field, ví dụ duration self-declared journal không cộng mirror Jira. Không auto-convert quantity khác unit. Source DONE/commit không tự thành UTB assignment COMPLETED. Conflict là flag chồng, không bucket cộng vào input total. newAccepted/duplicateAccepted/rejected partition theo processing key, physical source/result inserts và distinct work/week đếm riêng.

## Confirm, snapshot và ground truth

Raw/source_record bất biến, processing_result có schema/transform/validation signature riêng, confirmed snapshot chọn explicit result IDs+values+versions. submitted report reference giữ UTB reportId/revision/version/receipt. Confirm kiểm auth, current case, grant, mappingVersion, linkVersion, candidateVersion, coveragePlanVersion, selected source heads và rule versions. Missing ID/date/type invalid giữ lỗi từng row/field và original locator. Pending pages/batches chặn confirm. Terminal failed source chỉ cho subset khi SV exclude có reason và warning hiển thị trong report. Không lặng lẽ drop invalid records.

Dataset synthetic đề xuất gồm20occurrences từ journalCSV và task-systemJSON, ground truth12source versions hợp lệ liên quan6work, 4duplicate occurrences, 4invalid occurrences. Thêm2conflict flags trong12source hợp lệ, không cộng thành22input. Những work unresolved bị exclude hoặc block selected confirm. Casebot/foreignauthor/outsideweek là các biến thể test riêng có nhãn, không bịa đã đạt accuracy. Two-week work giữ cùng work ID, weeklyactivity theo event time, duration không copy toàn bộ sang cả 2tuần.

```mermaid
flowchart TD
 R[Raw + original locator] --> P{Parse được ranh giới?}
 P -->|Không| Q[Whole file quarantine]
 P -->|Có| V{Schema và identity hợp lệ?}
 V -->|Không| E[Durable row errors]
 V -->|Có| M{Exact scoped reference?}
 M -->|Không| H[Manual resolve hoặc excluded reason]
 M -->|Có| W[Work và nhiều evidence]
 H --> W
 W --> C{Current versions và coverage terminal?}
 C -->|Không| B[Block confirm]
 C -->|Có| S[Student confirmed immutable snapshot]
```

Rule tests tương lai gồm18tình huống trên, 3same-version replay, new-rule reprocess, same revision different payload, revoked actor và stale confirm. Lợi ích đo bằng fixed dataset, task time trước/sau, gộp sai/bỏ sót/trace success. Số người thử hiện tại0. Không ROI hoặc năng suất theo số commit.

