# 07. Tích hợp frontend desktop

> Audit source ngày 20/12/2026, HEAD `c4468edfbfa7e43c49b0ef5207b03b2a94d6c8d2`. Chưa triển khai. Trạng thái runtime/DB/provider thật được ghi riêng là UNVERIFIED.


## Routes, navigation và layout

EXISTING: App cùng routing/routes.ts parse/serialize route, catalog/authority/navigation ở thư mục navigation và portal/module navigation. Có route tuyển chọn, Freelance, hồ sơ, nhu cầu, HR/Mentor/Student workspace và chi tiết; source parser kiểm UUID/query/return URL. Dùng canonical route serializer, không ghép URL từ model. Trạng thái được phép xem dựa capability/context, không chỉ ẩn nút theo role. `web-demo/src/routing/routes.ts:21` — `screenPaths`; `web-demo/src/navigation/catalog.ts:57` — `navigation catalog`.

Các entry chính cho AI: DemandEditor; ScreeningWorkspace form plan/template/round; CohortManagement/HrGroupManagement; TaskBoard/AiTaskPlanner; StudentWeeklyReports và drawer nhiệm vụ; detail/workspace từng object cho next-actions; FreelanceWorkspace/Details. Không cần menu AI tổng hoặc trang quản trị AI mới. Chi tiết file cần tạo/chỉnh ở 09 đều PROPOSED.

## Component dùng chung và form


| Nền hiện có | Tái sử dụng / lưu ý | Nguồn |
| --- | --- | --- |
| WorkflowDetailDialog | Dialog desktop có phần header/body/actions; thêm preview trong form hiện hành. Không mở stack modal mới nếu panel/drawer có sẵn phù hợp. | `web-demo/src/modules/cooperation/ui/WorkflowDetailDialog.tsx:9` — `WorkflowDetailDialog` |
| OperationToasts / operationFeedback | Thông báo ghi nghiệp vụ dùng store hiện tại; lỗi tạo gợi ý nên inline trong panel, phân biệt lỗi save. Không hiển thị raw provider exception. | `web-demo/src/ui/OperationToasts.tsx:32` — `OperationToasts` |
| api.ts / requestDeadline | Session/CSRF, lỗi envelope, request deadline và pause phiên; không đưa API key xuống browser. | `web-demo/src/api.ts:69` — `apiResponse`; `web-demo/src/requestDeadline.ts:1` — `withRequestDeadline` |
| useWorkflowCommand | Giữ attempt/body/key và retry khi kết quả chưa rõ; áp dụng mẫu này để sửa commit planner. | `web-demo/src/modules/internship/useWorkflowCommand.tsx:7` — `useWorkflowCommand` |
| useOperationDraft / FormDraftRecovery | Guard khi rời form, bảo toàn draft trong phạm vi hiện hành; không thêm localStorage lưu PII/key/case projection cho AI. | `web-demo/src/modules/internship/useOperationDraft.ts:4` — `useOperationDraft`; `web-demo/src/ui/FormDraftRecovery.tsx:7` — `FormDraftRecovery` |
| DateInput / FileDropzone / pager / workspace-ui | Dùng control và spacing hiện có; không thêm editor/upload AI bỏ qua scan, binding hay pagination. Các file nằm web-demo/src/ui và modules/workspace-ui. | `web-demo/src/style.css:3` — `root design tokens` |


Validation UI hỗ trợ người dùng, backend vẫn quyết định: quantity/date/catalog, template/version/round limits, case membership, task assignees, week Monday, Freelance terms/milestones/weights. Hiển thị lỗi từng trường và phần thiếu; draft có null hợp lệ khi chưa đủ dữ liệu nhưng không được gửi thẳng vào DTO lưu bắt buộc.

## Design system phải giữ

EXISTING source desktop: font Inter/Segoe UI/system; scale 12/13/14/15/16/17/18px; root --brand #087f8c, --brand-dark #056670, ink #183243, muted #5e7382, radius 16px. Workspace t5 override xanh #0b927c và dark #087b68; lấy token theo vùng, không thay bằng màu AI mới. Căn cứ `web-demo/src/style.css:3` — `root design tokens`; `web-demo/src/ui/portal-foundations.css:2` — `workspace-t5 tokens`. Spacing component có mẫu 8/10/12/16/24px; đây là mẫu source, không tuyên bố có một spacing scale thống nhất tuyệt đối.

PROPOSED desktop: hai cột “đang nhập / gợi ý” khi đủ rộng; preview theo trường, chọn áp dụng/hủy; chỉ một CTA ghi rõ bước tạo gợi ý hay lưu nghiệp vụ. Loading có trạng thái chờ và chống nhấp lặp; cancel không xóa nội dung. Hiện mode/provider/local và trường thiếu ở mức giúp người dùng quyết định, không đưa thông số kỹ thuật thừa vào flow.

## Rủi ro UI phải sửa

F03: callback nhận xét đang thay cả nội dung lẫn verdict; callback weekly cũng điền thẳng form. F04: planner mỗi lần nhấn tạo key mới. F12: badge task mới chỉ state trong phiên. Các callback AI cần source identity/version và bỏ response muộn khi case/group/week/context đổi; khi mất quyền đóng nội dung nhạy cảm. `web-demo/src/modules/internship/pages/SubmissionWorkspace.tsx:132` — `SubmissionWorkspace AI callback`; `web-demo/src/modules/internship/pages/StudentWeeklyReports.tsx:50` — `StudentWeeklyReports.loadWeeklyAutoDraft`; `web-demo/src/modules/internship/pages/AiTaskPlanner.tsx:247` — `AiTaskPlanner.commitPlan`; `web-demo/src/modules/internship/pages/TaskBoard.tsx:78` — `TaskBoard recent task state`.

Ca desktop cần bổ sung: 1280/1440/1920px, bàn phím/focus/dialog close, text dài, field thiếu/không khớp catalog, loading/error/fallback, hủy preview, sửa draft trong khi chờ, đổi tab/context/revoke, retry sau timeout. Chưa có screenshot review trực quan cho UI AI mới vì chưa triển khai. Browser fixture baseline nếu chạy chỉ chứng minh màn hiện tại với mock HTTP; không là nghiệm thu sáu vai trò hay provider thật.
