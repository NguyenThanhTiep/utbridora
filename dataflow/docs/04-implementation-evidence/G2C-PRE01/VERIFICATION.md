# G2C-PRE01 — Verification

## Phương pháp và source pin

Đã dùng Git chỉ đọc, Node fs/crypto trong bộ nhớ; không build/test/runtime/HTTP/Docker/DB trong PRE01. Bộ quét loại comment bằng trạng thái string/char, cân bằng ngoặc annotation, ghép class prefix và method suffix, tách RequestMethod, gộp cặp method + template với tên biến chuẩn hóa. Không suy HEAD/OPTIONS. Mỗi source mapping được pin dưới đây để lặp lại trên đúng HEAD.

| Kiểm tra | Kết quả |
|---|---|
| HEAD | ae58d532959a95e89ec35d314553cec0256944ed |
| Java main / mapping source | 633 / 82 |
| Annotation / native declaration / unique N | 636 / 556 / 556 |
| Loại trừ / unresolved / functional candidate | 9 / 0 / 0 |
| D / P / W hiện tại / W dự kiến | 0 / 0 / 0 / 6 |
| D/P/(D ∪ W) tỷ lệ | 0/556 = 0,00%, cùng snapshot |
| Runtime / effective permissions | NOT_RUN / PARTIAL per service |
| G2-T006 / G5-T004 | PASS prerequisite / MET; giữ nghiệm thu lịch sử |
| Registry | 82 task, 100 cạnh; không đổi effort/dependency/gate |
| Phạm vi ghi | Hai Markdown PRE01 và append mục PRE01 P09; baseline G6 theo prompt mới |

## Source hashes và điều kiện

| Path | SHA-256 | Mappings / điều kiện / class |
|---|---|---|
| src/main/java/vn/utbridora/auth/api/AdminController.java | fb2515d6222ab8848976c34427835ea09259ca4b8793b83646179c6c94d0cb51 | 9 / Không có ConditionalOnProperty cấp class / class AdminController  |
| src/main/java/vn/utbridora/auth/api/AdminReadController.java | a50edf17d31f5585917982505298e896ff741ad18b36e52a7512aafcc4556852 | 4 / Không có ConditionalOnProperty cấp class / class AdminReadController  |
| src/main/java/vn/utbridora/auth/api/AuthController.java | 7e7dedd7a820bc50d7c77a41875efeeb171962776f6931104a58cf4f2a37190a | 12 / Không có ConditionalOnProperty cấp class / class AuthController  |
| src/main/java/vn/utbridora/auth/api/DemoOrganizationVerificationController.java | ab2530fe3e428417ffe0ab4b44b8ba863d4ddbc7c6291b04f2bc93adddb47328 | 2 / prefix="app.demo", name="allow-org-verification", havingValue="true" / class DemoOrganizationVerificationController  |
| src/main/java/vn/utbridora/auth/api/DemoScopeController.java | 4a3627010d0f1ab77b7958b6912e244d9b9cd25380479d7a7793fd64decbba2a | 2 / Không có ConditionalOnProperty cấp class / class DemoScopeController  |
| src/main/java/vn/utbridora/auth/api/NavigationScopeController.java | a67fc362f769c7c040e6e39eb798825973f6f2c9339b5a65750f9d86318b31c6 | 2 / Không có ConditionalOnProperty cấp class / class NavigationScopeController  |
| src/main/java/vn/utbridora/auth/authorization/SchoolDelegationController.java | c4c6826d295ac9bc133c4c4cf648fa4a9bdcea96dd2d18cf7649ff71f0b9ec7e | 5 / Không có ConditionalOnProperty cấp class / class SchoolDelegationController  |
| src/main/java/vn/utbridora/auth/authorization/SchoolDelegationReadController.java | eeff4a2c103648554d3c9a3cfc695e68d2bf94683a456fc2587f22a35aeab320 | 6 / Không có ConditionalOnProperty cấp class / class SchoolDelegationReadController  |
| src/main/java/vn/utbridora/auth/collaboration/CollaborationController.java | cd818fd726357d8d5de0b222cb9c103a717afca231f4ae5bb213f1ac24d67c9a | 16 / name="app.collaboration.enabled",havingValue="true" / class CollaborationController  |
| src/main/java/vn/utbridora/auth/collaboration/CollaborationStatusController.java | 4785f8ac9d5f7cf2335ac9193748e3ce17884a8b9d01795e1608166a3a72d177 | 1 / Không có ConditionalOnProperty cấp class / class CollaborationStatusController  |
| src/main/java/vn/utbridora/auth/collaboration/CollaborationStreamController.java | a1fa37a4624f58c2724102a12ebc1100df9f0d6f366630e5c2a1e3f635be5fa9 | 1 / name="app.collaboration.enabled",havingValue="true" / class CollaborationStreamController  |
| src/main/java/vn/utbridora/auth/dataflow/DataflowG5GatewayController.java | 12b6395e15fffa01d4aa1672fdc0553ed4c4f076aea1918bf22bb6ff7a1b19f9 | 2 / name="app.dataflow.g5.enabled",havingValue="true" / class DataflowG5GatewayController  |
| src/main/java/vn/utbridora/auth/files/FileController.java | 4850002551cda7103e492296c7ad92aa29a2884479a39a8bbe941633202acbe1 | 4 / Không có ConditionalOnProperty cấp class / class FileController  |
| src/main/java/vn/utbridora/auth/freelance/FreelanceController.java | cd6d0b31da63af92a3be08ba6ed8794459bd9e2b80474032e9e60034eb9b1104 | 38 / name="app.freelance.enabled",havingValue="true" / class FreelanceController  |
| src/main/java/vn/utbridora/auth/freelance/FreelanceDeliveryController.java | 3eef43b9da6b564706b9c5a9367f02d760ab886f450ca9b956d6962c0a93311f | 13 / name="app.freelance.enabled",havingValue="true" / class FreelanceDeliveryController  |
| src/main/java/vn/utbridora/auth/freelance/FreelanceQualityController.java | ca718099a771bf066c8410e0d73e8e42c17064502d3d916a069e2ce8a26a8018 | 10 / name="app.freelance.enabled",havingValue="true" / class FreelanceQualityController  |
| src/main/java/vn/utbridora/auth/freelance/FreelanceStatus.java | 685a1509358c531045d00b3967f6a345733ef4879e79aaa7da62b4c58996e610 | 1 / Không có ConditionalOnProperty cấp class / class FreelanceStatus  |
| src/main/java/vn/utbridora/auth/freelance/WorkspaceMailController.java | e09acc660a3c6aa4ce1fac6c7041ed671a336c5612254d10cc971c85f4fd2d80 | 3 / name="app.freelance.enabled",havingValue="true" / class WorkspaceMailController  |
| src/main/java/vn/utbridora/auth/meetings/MeetingMediaController.java | 98aae3c2aab2a3dedf7f1a7a11fbaa0d901a576eaf2b79476958abb226626886 | 14 / name="app.meetings.media-enabled",havingValue="true" / class MeetingMediaController  |
| src/main/java/vn/utbridora/auth/meetings/MeetingScheduleController.java | 8894d0e730a990c9553eaefe3d98205717d07ee47fd1d6df6013010566a6d2e5 | 8 / name="app.meetings.enabled",havingValue="true" / class MeetingScheduleController  |
| src/main/java/vn/utbridora/auth/meetings/MeetingStatusController.java | 850d12353858c0ad904a6bf4ee2536223070b227ee629a091766617e89dbf45a | 1 / Không có ConditionalOnProperty cấp class / class MeetingStatusController  |
| src/main/java/vn/utbridora/auth/meetings/MeetingWebhookController.java | f1987d4e4226a389a7fbc6df2d1086ccc59a5bad16757c28c1a4571de2b44045 | 1 / name="app.meetings.media-enabled",havingValue="true" / class MeetingWebhookController  |
| src/main/java/vn/utbridora/auth/modules/cooperation/api/CooperationController.java | 619c8bde0a8fdb81a8ec4b06de05dac266fcb1364fc7135cdd776f65ad712f06 | 14 / Không có ConditionalOnProperty cấp class / class CooperationController  |
| src/main/java/vn/utbridora/auth/modules/cooperation/api/DemandController.java | db5775c994138238eb69ca7f54d8a09c708aadbde68aeecae61dddb29529d8d3 | 7 / Không có ConditionalOnProperty cấp class / class DemandController  |
| src/main/java/vn/utbridora/auth/modules/cooperation/api/DemandReferenceController.java | c5b8e97d128120ccec84d539e98ef7abfa9841652550ce368511de1b0130d4ef | 5 / Không có ConditionalOnProperty cấp class / class DemandReferenceController  |
| src/main/java/vn/utbridora/auth/modules/cooperation/api/PlacementController.java | 1eab7ede101360de573ba60c7220f3c11ac6ec4f9490fa885d458a4081192a17 | 19 / Không có ConditionalOnProperty cấp class / class PlacementController  |
| src/main/java/vn/utbridora/auth/modules/cooperation/api/PortalOrganizationController.java | 070e84789297f06979e98aafb8b246d2518b06c35d8839a3ed9ab94c2529fa27 | 2 / Không có ConditionalOnProperty cấp class / class PortalOrganizationController  |
| src/main/java/vn/utbridora/auth/modules/cooperation/api/ProfileShareController.java | 0c44d7610b43c82564c606a03ea8ac4903ff1efa093faa871960315c97c8bbaa | 4 / Không có ConditionalOnProperty cấp class / class ProfileShareController  |
| src/main/java/vn/utbridora/auth/modules/cooperation/api/ProposalController.java | e532038b021e5d6c9e590b9d6a8f3e08d8bb03784fbb4d454b70b6a46b4c4abf | 14 / Không có ConditionalOnProperty cấp class / class ProposalController  |
| src/main/java/vn/utbridora/auth/modules/cooperation/api/ReferenceTermController.java | bab2852dcb3a2732d379cbf65ad85aaba378347582b6365ef15e13b0191154d0 | 3 / Không có ConditionalOnProperty cấp class / class ReferenceTermController  |
| src/main/java/vn/utbridora/auth/modules/cooperation/api/SchoolMajorController.java | a3a68e1a4455ffc0cb5e76723b892e3d716f35083396d1332fc1ebc7264371b7 | 2 / Không có ConditionalOnProperty cấp class / class SchoolMajorController  |
| src/main/java/vn/utbridora/auth/modules/cooperation/api/SchoolSharingPolicyController.java | 8814d90dbde67e43fb21e9b5663def9785342ba3fbb41024039f02c34b4047a8 | 3 / Không có ConditionalOnProperty cấp class / class SchoolSharingPolicyController  |
| src/main/java/vn/utbridora/auth/modules/cooperation/api/SignatureAttestationController.java | b03eb559f5d51a3c5d75a932ab82f87164f9ac2574b612401ad017854c9dc638 | 5 / Không có ConditionalOnProperty cấp class / class SignatureAttestationController  |
| src/main/java/vn/utbridora/auth/modules/cooperation/api/VerificationController.java | 35c27efb2c508ef8eaca59cbb798aa3a09d66ed6a47db03a098868e975e96a81 | 9 / Không có ConditionalOnProperty cấp class / class VerificationController  |
| src/main/java/vn/utbridora/auth/modules/cooperation/api/VerificationTaxController.java | ff4dffb349d54b77817d983b80308e7f7d10d93bd26c14e4b205b6bf8e861217 | 5 / Không có ConditionalOnProperty cấp class / class VerificationTaxController  |
| src/main/java/vn/utbridora/auth/modules/internship/ai/AiTaskPlannerController.java | 47b3fe9586a71d68a33ae4cc886b46d0d440d5999125276039730d9ff1907a02 | 7 / Không có ConditionalOnProperty cấp class / class AiTaskPlannerController  |
| src/main/java/vn/utbridora/auth/modules/internship/api/AssignmentManagementReadController.java | 2370630e67167f6e4e30ffd8317482b7999f891ac4dcaa6d3637a20429458c31 | 9 / Không có ConditionalOnProperty cấp class / class AssignmentManagementReadController  |
| src/main/java/vn/utbridora/auth/modules/internship/api/CaseClosureController.java | 1c9b3f3104ee09c013341d0f79608b47256b8726e1750098ceeb078e33051a8e | 3 / Không có ConditionalOnProperty cấp class / class CaseClosureController  |
| src/main/java/vn/utbridora/auth/modules/internship/api/CaseDirectoryController.java | faa29d94964520891b5d0f02ac13a9dc0ea3641ae69254727fefde7ad62efd00 | 3 / Không có ConditionalOnProperty cấp class / class CaseDirectoryController  |
| src/main/java/vn/utbridora/auth/modules/internship/api/CaseLabelController.java | 00bb3047c8f9f377c096d3c8ce729e56c244525d852a795db0d041f687553619 | 2 / Không có ConditionalOnProperty cấp class / class CaseLabelController  |
| src/main/java/vn/utbridora/auth/modules/internship/api/EvaluationController.java | fdc8a4200dd45a584892039de25f916094c925448c9885cd27e9158a6eba3206 | 8 / Không có ConditionalOnProperty cấp class / class EvaluationController  |
| src/main/java/vn/utbridora/auth/modules/internship/api/GradeController.java | 71a24124b455a6a3da5f89a04cc51830650b44e718e9862b50b87ca298ba215e | 9 / Không có ConditionalOnProperty cấp class / class GradeController  |
| src/main/java/vn/utbridora/auth/modules/internship/api/InternshipNameSharingController.java | e34f1ec3f124a04a949f22ae30c7868681426b255723a17f884fb1afae1c1278 | 3 / Không có ConditionalOnProperty cấp class / class InternshipNameSharingController  |
| src/main/java/vn/utbridora/auth/modules/internship/api/InternshipOperationsController.java | 31ac8855cf460f093ebef431cc8d29d64ea9cda7415ff237d583c1179bf6d67f | 12 / Không có ConditionalOnProperty cấp class / class InternshipOperationsController  |
| src/main/java/vn/utbridora/auth/modules/internship/api/MentorTemplateController.java | 78f57cb0154f2fd0b3ce07221147f73baf79ff2486be2edda07cdf2945ad3292 | 4 / Không có ConditionalOnProperty cấp class / class MentorTemplateController  |
| src/main/java/vn/utbridora/auth/modules/internship/api/PlacementCandidateController.java | daf396e7cab6873d42c05432bc612c65d48d3014bc4f62907dfa3a493a9802d4 | 2 / Không có ConditionalOnProperty cấp class / class PlacementCandidateController  |
| src/main/java/vn/utbridora/auth/modules/internship/api/PlacementIntakeController.java | 1c7eb86844aa8d9a04f2a59e5ab7a8bbac550a2964434ab0fd0a0f728a0de799 | 3 / Không có ConditionalOnProperty cấp class / class PlacementIntakeController  |
| src/main/java/vn/utbridora/auth/modules/internship/api/StudentCasesController.java | 67a3f2a4b0143227c8b21b3641cf6d4899702ccb66fc9aad6612830076f72618 | 2 / Không có ConditionalOnProperty cấp class / class StudentCasesController  |
| src/main/java/vn/utbridora/auth/modules/internship/api/SubmissionController.java | 28716139ba698a5396b450972be352d082d29f15e9b392d81177b819f666ec42 | 3 / Không có ConditionalOnProperty cấp class / class SubmissionController  |
| src/main/java/vn/utbridora/auth/modules/internship/api/SubmissionReviewController.java | 63b20ef2e6dd6ecdb80ffb0a7b530bcaecb00028a5dcb770de69943dd4486d2f | 3 / Không có ConditionalOnProperty cấp class / class SubmissionReviewController  |
| src/main/java/vn/utbridora/auth/modules/internship/api/TaskCommentController.java | b1e14f3c132f97a01f4a3185482fcfe82b5306bfca0577f8e49df21e939294e1 | 3 / name = HTTP_ENABLED, havingValue = "true" / class TaskCommentController  |
| src/main/java/vn/utbridora/auth/modules/internship/api/WeeklyReportController.java | c78891fa6099f34c35c0c18eccd764e3f111c8a35be59180505f48f698ec23ff | 9 / name = HTTP_ENABLED, havingValue = "true" / class WeeklyReportController  |
| src/main/java/vn/utbridora/auth/modules/internship/api/WorkspaceAssignmentController.java | 484c4247e01c00ddfab81e84312cc80d84ee77f6e365f78ea283b987e39cdc73 | 13 / Không có ConditionalOnProperty cấp class / class WorkspaceAssignmentController  |
| src/main/java/vn/utbridora/auth/modules/internship/api/WorkspaceController.java | d8c047da6b7cfb511c4ad2c95168fb659ef523a7396a5d5d363b2d5a5e617ad7 | 16 / Không có ConditionalOnProperty cấp class / class WorkspaceController  |
| src/main/java/vn/utbridora/auth/modules/internship/api/WorkspaceTaskController.java | f5113ef1874315f3a1b8773d0e971aae5a040136a49bca19eae247417a0ef0fe | 2 / Không có ConditionalOnProperty cấp class / class WorkspaceTaskController  |
| src/main/java/vn/utbridora/auth/modules/matching/api/AdvisoryController.java | c8609c70806fcfefadff9266f750babf4e2683dfefb4814998386bf0cb8541de | 4 / Không có ConditionalOnProperty cấp class / class AdvisoryController  |
| src/main/java/vn/utbridora/auth/modules/matching/api/MatchingController.java | 758d0e0485078d7f66fee618bb1fbbc0b24d802d518b1b1b87e771c566b40a94 | 6 / Không có ConditionalOnProperty cấp class / class MatchingController  |
| src/main/java/vn/utbridora/auth/modules/matching/api/SchoolMatchingController.java | 23ad31620e6e7fd6a8170aee2845df1150f1b66dc505af28194837d30f515498 | 3 / Không có ConditionalOnProperty cấp class / class SchoolMatchingController  |
| src/main/java/vn/utbridora/auth/modules/matching/api/SchoolMatchingReportController.java | 91e253b66a5e45229e7551c3278ffae8d4cd84cd80b176bc600bd9d42de02bf1 | 3 / Không có ConditionalOnProperty cấp class / class SchoolMatchingReportController  |
| src/main/java/vn/utbridora/auth/modules/student/api/AcademicCatalogController.java | 67f0311e6d7289e73fc66408700d931253471b909b648ccd1f5b33c8131dc7e9 | 2 / Không có ConditionalOnProperty cấp class / class AcademicCatalogController  |
| src/main/java/vn/utbridora/auth/modules/student/api/StudentConsentController.java | 200fa5697ef71122540fbd625c61473fbb9f354e899cc35ffe3cdef043dd347d | 4 / Không có ConditionalOnProperty cấp class / class StudentConsentController  |
| src/main/java/vn/utbridora/auth/modules/student/api/StudentEligibilityController.java | 6807815236a9f24903db8aea1d4b1a344dbe00e4274d939e4a744ca4b919f42c | 2 / Không có ConditionalOnProperty cấp class / class StudentEligibilityController  |
| src/main/java/vn/utbridora/auth/modules/student/api/StudentPreferenceController.java | e68f0e69d26ac200768a769848f655a4b067dfcaa3d2358fecba738b01615a35 | 7 / Không có ConditionalOnProperty cấp class / class StudentPreferenceController  |
| src/main/java/vn/utbridora/auth/modules/student/api/StudentProfileController.java | fc4c97dcf4f42b3f6ff9f0da8c5dca559b09c91f6270da93c5bcaebaabcd5beb | 4 / Không có ConditionalOnProperty cấp class / class StudentProfileController  |
| src/main/java/vn/utbridora/auth/modules/taxonomy/api/SkillTaxonomyController.java | b674672b4e88c6d452310e9b72487121bf2b3fe417a09498214f02d07b22346a | 12 / Không có ConditionalOnProperty cấp class / class SkillTaxonomyController  |
| src/main/java/vn/utbridora/auth/notifications/NotificationController.java | 97885f87bc6215584acd2a84391eeb614405d8da98004b2df4e6c18556741a1e | 10 / name="app.notification-center.enabled",havingValue="true" / class NotificationController  |
| src/main/java/vn/utbridora/auth/notifications/NotificationStatusController.java | 9af5d54ab71468c738d208d1d7831eb91a43e15b030048f1bd40c52653ec039c | 1 / Không có ConditionalOnProperty cấp class / class NotificationStatusController  |
| src/main/java/vn/utbridora/auth/onboarding/OrganizationOnboardingController.java | 638c0dfb99853e79099bc6d7b84f7a9f0a9121f5d0b0030f33f61feb82281439 | 18 / Không có ConditionalOnProperty cấp class / class OrganizationOnboardingController  |
| src/main/java/vn/utbridora/auth/onboarding/OrganizationOperationsController.java | 10c66d6c1077c1aad9137c3aab800cac255f0b59896ac0cb1e3f6f35a4eca19e | 43 / Không có ConditionalOnProperty cấp class / class OrganizationOperationsController  |
| src/main/java/vn/utbridora/auth/onboarding/OrganizationSignatureController.java | 40d4727fe706c414102fadd1ee2944e158e2c30f5291ac3c48ed340cca76a75a | 5 / Không có ConditionalOnProperty cấp class / class OrganizationSignatureController  |
| src/main/java/vn/utbridora/auth/onboarding/StudentImportController.java | b9fae33fc22dbb3f494a7d2fb6e1a64f4f97f2ec2743c720db686bad0f0c2aad | 9 / Không có ConditionalOnProperty cấp class / class StudentImportController  |
| src/main/java/vn/utbridora/auth/partner/AssistantController.java | 2bd0460032398f99290bb92d59a5c27e27fe4a3ccc676b91d2dc23c2bcbb9d18 | 6 / Không có ConditionalOnProperty cấp class / class AssistantController  |
| src/main/java/vn/utbridora/auth/partner/CommunityReviewController.java | 152fb7a99f644fc4b81f6c00743a6a6fe096aeaf95c18dd14c2aa95c4aa347f0 | 6 / Không có ConditionalOnProperty cấp class / class CommunityReviewController  |
| src/main/java/vn/utbridora/auth/partner/PartnerController.java | 204ed43859cf4bd52498f55119ee6dbc2574dc3088ebdcc98fa7f68475b29c9b | 24 / Không có ConditionalOnProperty cấp class / class PartnerController  |
| src/main/java/vn/utbridora/auth/partner/PartnerNetworkController.java | aa97d19cd955ab6415ce3a2396cf36262cc86ec483352d824d3663d878ce52aa | 27 / Không có ConditionalOnProperty cấp class / class PartnerNetworkController  |
| src/main/java/vn/utbridora/auth/partner/PublicArticleController.java | a3269d79f799b79e1b816f6d856716a066a41eaebd515bac74c658f980267424 | 10 / Không có ConditionalOnProperty cấp class / class PublicArticleController  |
| src/main/java/vn/utbridora/auth/partner/PublicationCampaignController.java | ba2fb822dd9b6ecb8de71aadddf49dfc65303e2f2db5d9ad597496541bd0f6cd | 9 / Không có ConditionalOnProperty cấp class / class PublicationCampaignController  |
| src/main/java/vn/utbridora/auth/permissions/PermissionManagementController.java | 52ee11aa293891a41e2acc9f45258052e20364157b3a5b23f9c5da28ae241565 | 5 / Không có ConditionalOnProperty cấp class / class PermissionManagementController  |
| src/main/java/vn/utbridora/auth/screening/ScreeningController.java | b8e2033dbc304a420ef56c3e90a910d51dd15d368fbf32074815618b82e13d9f | 39 / name="app.screening.enabled",havingValue="true" / class ScreeningController  |
| src/main/java/vn/utbridora/auth/screening/ScreeningOptionsController.java | 4672a9edd1829eabadc5ea7775bc6e471e97a3e1ab6961356fc2b60f8103fe11 | 11 / name="app.screening.enabled",havingValue="true" / class ScreeningOptionsController  |
| src/main/java/vn/utbridora/auth/screening/ScreeningStatusController.java | b39b16cceb8365d32dcf0a458db37f8434270a16c72205b2020db770b0b80732 | 1 / Không có ConditionalOnProperty cấp class / class ScreeningStatusController  |
| src/main/java/vn/utbridora/auth/student/StudentRosterController.java | ef3fd8d3c81505371ec06e382a267d08a4755ca744a724cd1ad569d3f09d94ea | 2 / Không có ConditionalOnProperty cấp class / class StudentRosterController  |

## Đối chiếu độc lập và giới hạn

Token scan rg trước parse: 633 main Java, 82 source mapping, 636 annotation; đối chiếu lại số parser, raw colon routes và WeeklyReportController 8 methods. Caller HTTP DataflowG5HttpPort chỉ gửi private 005/006/007; dataflow/backend và NiFi không có native REST caller. Không xem Java calls là HTTP. Các lỗi runtime/permission không được kết luận từ source. Khi G6 thay source, số PRE01 vẫn là baseline trước T001, không sửa lịch sử để giả có caller từ trước.

Hai file dùng UTF-8, bảng/ID/số học/source cần kiểm lại trước chốt PRE01. Không tạo script/CSV/JSON inventory riêng. Private runtime/AI contents NOT_INSPECTED. G6 được phép tiếp tục do prompt mới, khác điểm dừng PRE01 lịch sử.
