# G9 — Nghĩa vụ nghiệm thu tài nguyên bắt buộc

Cập nhật 2027-01-01T14:56:11.542Z. **Đây là danh sách nghĩa vụ tương lai, không phải kết quả kiểm thử hoặc chỉ thị bắt đầu G9. G9 chưa được triển khai bởi lượt đóng hồ sơ này.**

| ID | Nội dung | Trạng thái / trách nhiệm |
|---|---|---|
| G9-RAM-OBLIGATION-001 | DF-NFR-009 RAM ≤ 80% trên combined isolated demo; đo ≥ 20 phút cùng DF-TC-083 | OPEN_MANDATORY; owner DF-G9-T002; chưa thực thi tại G9 |
| Nguồn phê duyệt | Chủ dự án duyệt CR-G3-R2-004 trong chat, chuyển điều kiện nghiệm thu khỏi G3/GateA sangG9 | USER_CONFIRMED; không miễn yêu cầu |
| Trạng thái yêu cầu | DF-NFR-009 NOT_MET; DF-TC-083 NOT_RUN | Giữ nguyên cho tới khi có proof G9 đạt |
| Historical RAM | Peak89,4301994094%; lượt scoped cuối87,5385702586%; min Available lượt cuối2.099.662.848 byte | Không sửa raw số đo, không đổi thànhPASS |
| Điều kiện G3 | G3/GateA PASS_CONDITIONAL theo CR003/004 | Không đồng nghĩa nghiệm thu toàn hệ thống |

## Checklist bắt buộc tại DF-G9-T002

- [ ] Có chỉ thị thực thi G9 và môi trường/source/build/workload được pin; không kế thừa quyền runtime G3 hoặc quyền thao tác AI/G4–G7.
- [ ] Đo TotalPhys/AvailablePhys theo byte (1GiB=1.073.741.824byte), host used≤80%; đủ≥ 20 phút; lưu timestamp,interval và sample gaps,không chọn bỏ mẫu fail.
- [ ] Ghi rõ combined isolated demo,phần mềm song song,CPU/RAM/disk/IO/swap/OOM/restart và queue trước/trong tải/restart/sau dừng theo test plan;không tự tắt phiên khác.
- [ ] Giữ tiêu chí không OOM, disk free ≥ 10 GiB, queue/dữ liệu không mất và các guard được duyệt;không suy Windows paging từ cgroup swap.
- [ ] Có kết quả DF-TC-083 và bản ghi chấp nhận DF-NFR-009; giữ kết quả NOT_MET/NOT_RUN nếu chưa đủ proof.
- [ ] DF-G9-T003 đối chiếu nghĩa vụ này đã đóng. **Không chốt nghiệm thu toàn hệ thống/GateE khi còn OPEN_MANDATORY.**

Không thêm task,không thay giờ/cạnh/registry baseline. P09 đã có owner DF-G9-T002 vàTC083;CR004thay thời điểm nghiệm thu điều kiện RAM,không tự cấp quyền chạy G9. GateB/G7/fullGateC giữ nguyên,không được tự nâng từ GateA có điều kiện.

## Tham chiếu

- [Quyết định CR004](../../../runtime/target/g3-final-r2-20270101T092319950Z-a7d9185e/CR-G3-R2-004.json).
- [Nghĩa vụ máy đọc](../../../runtime/target/g3-final-r2-20270101T092319950Z-a7d9185e/g9-mandatory-resource-obligation.json).
- [Hồ sơ G3/GateA](../G3/G3_FINAL_R2_REPORT.md).
- [Checkpoint hiện hành](../../../runtime/target/g3-final-r2-20270101T092319950Z-a7d9185e/checkpoint-final.json).
- [Backlog P09](../../03-implementation-plan/09_IMPLEMENTATION_BACKLOG_AND_DEPENDENCIES.md).
- [SRS baseline](../../02-specification/03_SOFTWARE_REQUIREMENTS_SPECIFICATION.md).
- [Plan kiểm thử P11](../../03-implementation-plan/11_TEST_EXECUTION_AND_ACCEPTANCE_PLAN.md).
