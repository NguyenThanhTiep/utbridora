# G3B.2B-FIX02A — Static Review 01

Ngày rà soát: 2026-12-29 13:45:17 +07:00. Phạm vi: artifact đã lọc của Cycle 1, Cycle 2 và Retry 01; mã so sánh đã thực thi; mô hình và kiểm thử thuần offline. Không có quyền runtime mới.

## 1. Kết luận và mức hoàn thành

**STATIC_REVIEW_COMPLETE** trong phạm vi bằng chứng hiện có và QA kèm theo. Đã tái lập đúng **9 path canonical**, truy vết **16 UNKNOWN**, lập ma trận quyết định và chạy **65 kiểm thử mới PASS; FAIL/ERROR/SKIP/NOT_RUN đều 0**. Hoàn thành rà soát tĩnh không nâng persistence lên PASS hoặc cấp quyền chụp C.

| Nội dung | Kết quả | Giới hạn |
|---|---|---|
| Tái lập phép so đã thực thi | PASS_SCOPED; 9 path và thứ tự khớp bản lưu | Chỉ replay snapshot đã chuẩn hóa; thiếu REST response nguyên bản |
| Mảng metadata | 4 path reader + 4 path hai TLS service; đa tập đầy đủ bằng nhau | Ý nghĩa thứ tự trong mã đúng release: UNRESOLVED |
| Wrapper | A ABSENT; B có ID mới; quan hệ UUID với runtime ID tái tính khớp | Chưa chứng minh đường gọi NiFi hoặc start nào làm xuất hiện |
| Giá trị nhạy cảm | 9 mask + 7 opaque null = 16 UNKNOWN; 0 secret equalities | 16/16 vẫn chặn theo guard cũ |
| Mô hình đề xuất trên A/B | Vẫn 9 effective paths; ngoại lệ NOT_APPLIED | Giả thuyết thứ tự chỉ thử trên synthetic fixture |
| Nguyên nhân implementation NiFi | PARTIAL_EVIDENCE | Chưa lấy được source đúng tag cần thiết |
| Sẵn sàng C/runtime | BLOCKED; startAllowed=false; enableAllowed=false | Cần chứng cứ, quyết định chính sách và quyền runtime riêng |

Không có path ngoài 9 path gốc trong cấu hình quan sát được. Có **3 lớp khác biệt tại 4 vị trí**: một wrapper, một mảng dependency và hai mảng API TLS. Đây không phải 9 lỗi độc lập hoặc 3 nguyên nhân NiFi đã được chứng minh. Chưa có chứng cứ binding thật đã đổi; cũng chưa đủ căn cứ bỏ qua các biến đổi.

## 2. Nguồn, danh tính và chuỗi xử lý

Workspace `D:\HKDN-TTTV-UTH\UTBridora_SourceCode\utbridora-dataflow`; branch `feature/utb-dataflow`; HEAD `e5b2cc25ab62a050882fee15291412c9a5ab6f0f`. Git chỉ đọc với `--no-optional-locks`. Baseline bảo vệ 1.169 input pins duy nhất, gồm 424 source/document pins hiện hành; không quét vùng secret. Xem [input manifest](../../../runtime/target/g3b2b-fix02a-static-review01-20261229T061305712Z-7c48c3ec/input-manifest.json), [provenance](../../../runtime/target/g3b2b-fix02a-static-review01-20261229T061305712Z-7c48c3ec/provenance.json), [QA](../../../runtime/target/g3b2b-fix02a-static-review01-20261229T061305712Z-7c48c3ec/final-qa.json).

Đã đối chiếu các phần liên quan của [G0.4C corrections](../../03-implementation-plan/01_G04B_FINAL_CORRECTIONS.md), [P05/P09–P11](../../03-implementation-plan/05_NIFI_IMPLEMENTATION_PLAN.md), [S09](../../02-specification/09_NIFI_PIPELINE_SPECIFICATION.md), [S14](../../02-specification/14_TEST_SPECIFICATION_AND_ACCEPTANCE.md) và ba tài liệu hiện hành. Không sửa tài liệu chuẩn hoặc owner/dependency task.

### 2.1. Evidence register

| ID | Nguồn đã pin | Phạm vi / giới hạn |
|---|---|---|
| E01 | [snapshot-A.json](../../../runtime/target/g3b2b-fix02a-continue-20261229T033502753Z-6716ce9a/nifi-20261229T034559382Z-5d2308/snapshot-A.json) | Saved normalized A |
| E02 | [snapshot-B.json](../../../runtime/target/g3b2b-fix02a-cycle2-retry01-20261229T052802732Z-041bcd41/snapshot-B.json) | Saved normalized B |
| E03 | [fix02a-retry01-core.mjs](../../../runtime/target/g3b2b-fix02a-cycle2-retry01-20261229T052802732Z-041bcd41/executed-sources/fix02a-retry01-core.mjs) | Executed fieldDiff/retryComparison |
| E04 | [fix02a-persistence.mjs](../../../nifi/integration/fix02a-persistence.mjs) | Unchanged extraction/normalization; not imported |
| E05 | [combined-flow.json](../../../nifi/combined-flow.json) | Sanitized import definitions, parameter reference names only |
| E06 | [final-assessment.json](../../../runtime/target/g3b2b-fix02a-cycle2-retry01-20261229T052802732Z-041bcd41/final-assessment.json) | Curated outcome vs immutable execution labels |

E04 chỉ được đọc để đối chiếu extractor; không import module runtime. Bản sao tối thiểu chứa 5 hàm thuần có nguồn, dòng và SHA trong [pure-extraction manifest](../../../runtime/target/g3b2b-fix02a-static-review01-20261229T061305712Z-7c48c3ec/pure-extraction-manifest.json): `assertSnapshotStopped` (nguồn dòng 79), `validateSnapshotA` (10), `compareResumeSnapshots` (47), `fieldDiff` (23), `retryComparison` (24). Hai hàm cuối lấy từ source đã thực thi Retry01, không lấy classifier sửa sau runtime.

| Snapshot | Thời điểm lưu UTC / +07 | SHA-256 bytes file | SHA-256 cấu hình |
|---|---|---|---|
| A | 2026-12-29T03:47:47.576Z / 10:47:47.576+07:00 | `bd83bfc379d2bcb361a1b9b88311eb4bb2dd0d0cdd361c050d06089dfac4072b` | `c6be64f61a6f47dfe42d0014e6787c1f3f347a50d2bc58c89350ff36aa93e00e` |
| B | 2026-12-29T05:48:03.778Z / 12:48:03.778+07:00 | `41bd13acade6eb51f972b7b43b7cbfbcc74266cceece899c0a605108267d039a` | `dca60728d5c6ba329cce7af9a922961c4622c9744e6b870dcb13daa0dac85365` |

Hai loại hash được tái tính riêng. Hash cấu hình dùng `SHA256(JSON.stringify(ordered(configuration)))`, không phải hash bytes toàn snapshot.

Chuỗi đã đối chiếu: REST capture trước đây → extractor/omit diagnostic fields → normalizer processor/service/context → sắp khóa object và những danh sách normalizer cũ chỉ định → lưu configuration/hash → `fieldDiff` → `retryComparison` → coordinator guard → mapper/final assessment. Normalizer cũ có xử lý allowableValues, references và danh sách riêng; không chuẩn hóa mọi array. Review giữ nguyên chuỗi này.

Thiếu REST body nguyên bản nên chỉ kết luận đến snapshot và code trích xuất đã lưu. `versionedComponentId` không nằm trong omit list của group; explicit null sẽ được giữ. `fieldDiff` cũ ghi missing expected thành null và gộp array khác chiều dài thành count; bảng typed dưới đây phân biệt ABSENT thực trong A với null.

### 2.2. Danh tính lịch sử và topology

Container đã lưu `4b8786d6cbb8552de30a98a8558496bf8cdd14a906f7a4e7143207ceed0c2861`; project `utb-df-np-28bc5ac3-1d793f71`; FinishedAt Retry01 `2026-12-29T05:48:13.771151224Z`, exit0/PID0. Đây là metadata lịch sử; live state **NOT_INSPECTED**.

| Thành phần A/B | Đã kiểm offline | Giới hạn |
|---|---|---|
| 3 group | Wrapper + 2 PG; runtime ID/parent/context tương ứng khớp | Không miễn khác biệt versionedComponentId |
| 18 processor / 10 type | ID, parent, type, bundle, config, relationships | Không phải business execution proof |
| 24 port / 60 connection | Endpoint ID/parent/type, selected relationships và graph binding | Không chứng minh producer/provenance |
| 4 controller service | Config quan sát và references; B DISABLED/VALID | VALID không chứng minh password đúng |
| 2 Parameter Context | Context binding và consumer IDs khớp | Không chứng minh giá trị ẩn |
| Trạng thái đã lưu B | Processor/port STOPPED, active0, queues0 | Không phải trạng thái sống hiện tại |

Binding audit độc lập có 0 issue trên A/B; kiểm 9 service references, 11 literal parameter references không nhạy cảm và 16 parameter-consumer links trong cấu trúc lưu. Không cộng thành số secret/test. Xem [models](../../../runtime/target/g3b2b-fix02a-static-review01-20261229T061305712Z-7c48c3ec/models.json).

## 3. D01–D09: đúng đơn vị đếm canonical

Mỗi hàng là JSON Pointer thực. HIGH chỉ áp dụng cho quan sát path/membership, không mở rộng sang nguyên nhân implementation.

| ID / nguồn | JSON Pointer | Component / loại | A | B | Kết luận / tin cậy / test |
|---|---|---|---|---|---|
| D01 / E01?E04 | `/configuration/groups/1/versionedComponentId` | `bfe92510-01a2-1000-c542-d1c96214e15e`<br>FIX02A STOPPED isolated graph<br>VERSION_IDENTITY_ASSOCIATION | `ABSENT` | `string: "e40ae123-a29b-33ed-88a2-f4cc9c228748"` | Identity mới, nguyên nhân chưa khép; chặn. HIGH observation; T-WRAPPER-01–14 |
| D02 / E01?E04 | `/configuration/services/0/descriptors/Schema Application Strategy/dependencies/0/dependentValues` | `230092db-0168-3926-bced-b58ef3755701`<br>LEXICAL_READER<br>DEPENDENCIES | `ARRAY: ["schema-reference-reader","schema-name","schema-text-property"]` | `ARRAY: ["NESTED_FIELD"]` | Đa tập khớp; order UNRESOLVED; strict. HIGH membership; T-ARRAY-01–19 |
| D03 / E01?E04 | `/configuration/services/0/descriptors/Schema Application Strategy/dependencies/0/propertyName` | `230092db-0168-3926-bced-b58ef3755701`<br>LEXICAL_READER<br>DEPENDENCIES | `string: "Schema Access Strategy"` | `string: "Starting Field Strategy"` | Đa tập khớp; order UNRESOLVED; strict. HIGH membership; T-ARRAY-01–19 |
| D04 / E01?E04 | `/configuration/services/0/descriptors/Schema Application Strategy/dependencies/1/dependentValues` | `230092db-0168-3926-bced-b58ef3755701`<br>LEXICAL_READER<br>DEPENDENCIES | `ARRAY: ["NESTED_FIELD"]` | `ARRAY: ["schema-reference-reader","schema-name","schema-text-property"]` | Đa tập khớp; order UNRESOLVED; strict. HIGH membership; T-ARRAY-01–19 |
| D05 / E01?E04 | `/configuration/services/0/descriptors/Schema Application Strategy/dependencies/1/propertyName` | `230092db-0168-3926-bced-b58ef3755701`<br>LEXICAL_READER<br>DEPENDENCIES | `string: "Starting Field Strategy"` | `string: "Schema Access Strategy"` | Đa tập khớp; order UNRESOLVED; strict. HIGH membership; T-ARRAY-01–19 |
| D06 / E01?E04 | `/configuration/services/2/controllerServiceApis/0/type` | `8b99ed70-0412-3333-83ea-26d9ccc722c7`<br>PG02_PRIVATE_TLS<br>SERVICE_APIS | `string: "org.apache.nifi.ssl.SSLContextProvider"` | `string: "org.apache.nifi.ssl.SSLContextService"` | Đa tập khớp; order UNRESOLVED; strict. HIGH membership; T-ARRAY-01–19 |
| D07 / E01?E04 | `/configuration/services/2/controllerServiceApis/1/type` | `8b99ed70-0412-3333-83ea-26d9ccc722c7`<br>PG02_PRIVATE_TLS<br>SERVICE_APIS | `string: "org.apache.nifi.ssl.SSLContextService"` | `string: "org.apache.nifi.ssl.SSLContextProvider"` | Đa tập khớp; order UNRESOLVED; strict. HIGH membership; T-ARRAY-01–19 |
| D08 / E01?E04 | `/configuration/services/3/controllerServiceApis/0/type` | `9705d0f1-ab85-364f-c5b5-aedc96192a7b`<br>PRIVATE_TLS<br>SERVICE_APIS | `string: "org.apache.nifi.ssl.SSLContextProvider"` | `string: "org.apache.nifi.ssl.SSLContextService"` | Đa tập khớp; order UNRESOLVED; strict. HIGH membership; T-ARRAY-01–19 |
| D09 / E01?E04 | `/configuration/services/3/controllerServiceApis/1/type` | `9705d0f1-ab85-364f-c5b5-aedc96192a7b`<br>PRIVATE_TLS<br>SERVICE_APIS | `string: "org.apache.nifi.ssl.SSLContextService"` | `string: "org.apache.nifi.ssl.SSLContextProvider"` | Đa tập khớp; order UNRESOLVED; strict. HIGH membership; T-ARRAY-01–19 |

D02/D04 có array đầy đủ trong [diffs.json](../../../runtime/target/g3b2b-fix02a-static-review01-20261229T061305712Z-7c48c3ec/diffs.json); comparator cũ ghi expectedCount/actualCount tại cùng path. Không đếm thêm phần tử để tăng số diff.

### 3.1. Bốn path dependency

Owner thực là **LEXICAL_READER / org.apache.nifi.json.JsonTreeReader**, ID `230092db-0168-3926-bced-b58ef3755701`, bundle `org.apache.nifi:nifi-record-serialization-services-nar:2.13.0`. Mô tả “CSV reader” dự kiến không khớp owner A/B; chỉ hiệu chỉnh nhận định tại đây, giữ nguyên lịch sử.

Hai object đầy đủ đổi chỗ: `Schema Access Strategy` với dependentValues `[schema-reference-reader,schema-name,schema-text-property]`, và `Starting Field Strategy` với `[NESTED_FIELD]`. Kiểu, chiều dài, khóa, nội dung lồng nhau, nested order và multiplicity khớp khi so **đa tập toàn object**. Không dùng Set loại trùng.

[JsonTreeReader 2.13.0](https://nifi.apache.org/components/org.apache.nifi.json.JsonTreeReader/) mô tả hai điều kiện tại Schema Application Strategy (locator bản tra cứu: dòng838–860). Trang component chưa chứng minh DTO serialization/evaluation xử lý thứ tự ra sao. **Cùng phần tử khác thứ tự đã chứng minh; vô hại về ngữ nghĩa chưa chứng minh.**

### 3.2. Bốn path API TLS

D06–D07: `PG02_PRIVATE_TLS` / `8b99ed70-0412-3333-83ea-26d9ccc722c7`; D08–D09: `PRIVATE_TLS` / `9705d0f1-ab85-364f-c5b5-aedc96192a7b`. Cả hai type `org.apache.nifi.ssl.StandardSSLContextService`, bundle `org.apache.nifi:nifi-ssl-context-service-nar:2.13.0`.

Hai object API `org.apache.nifi.ssl.SSLContextProvider` và `org.apache.nifi.ssl.SSLContextService` đổi chỗ; API bundle `org.apache.nifi:nifi-standard-services-api-nar:2.13.0` giữ nguyên. Đã so đủ object/bundle/version/multiplicity ở cả hai service. Đây là một kiểu biểu hiện lặp tại hai instance. Chưa có implementation interface lookup/DTO đúng release để miễn thứ tự: UNRESOLVED.

### 3.3. Bảo vệ giả thuyết thứ tự

Synthetic model chỉ xét đúng outer arrays `JsonTreeReader.descriptors[Schema Application Strategy].dependencies` và `StandardSSLContextService.controllerServiceApis` với type/bundle/version2.13.0 chính xác, schema đã biết. Giữ nested dependentValues, array nghiệp vụ, record order, duplicates và thuộc tính lạ; schema lạ bị từ chối. Mọi mutation add/remove/type/bundle/version/dependency/nested value đều bị phát hiện. **Không áp dụng lên A/B**: vẫn9path.

## 4. D01: định danh phiên bản wrapper

| Trường | A | B | Kết luận |
|---|---|---|---|
| group.id | `bfe92510-01a2-1000-c542-d1c96214e15e` | Giữ nguyên | Cùng runtime group theo cấu trúc lưu |
| parentGroupId | `bfe8f387-01a2-1000-fffd-6a68d55bc017` | Giữ nguyên | Không quan sát đổi parent |
| versionedComponentId | ABSENT, không phải explicit null | `e40ae123-a29b-33ed-88a2-f4cc9c228748` | Quan hệ version identity mới trong snapshot |
| versionControlInformation | ABSENT | ABSENT | Không quan sát association ở trường này |
| Parameter Context | Cùng biểu diễn/binding | Giữ nguyên | Không quan sát context đổi |
| Uniqueness/reference | Chưa có ID mới | ID xuất hiện1lần, mapping group1–1 | Chưa thấy duplicate/nhầm group |

Tái tính name-based UUID v3 từ UTF-8(runtime group ID) cho đúng B versioned ID. Đây là kiểm quan hệ hàm trên định danh không bí mật; không đọc key/secret. Nó củng cố giả thuyết định danh dẫn xuất, **không chứng minh** NiFi gọi hàm nào, khi serialize/save/load/export nào hoặc restart nào.

[Wrapper trace](../../../runtime/target/g3b2b-fix02a-static-review01-20261229T061305712Z-7c48c3ec/wrapper-trace.json) và [facts](../../../runtime/target/g3b2b-fix02a-static-review01-20261229T061305712Z-7c48c3ec/wrapper.json) ghi:

- Combined root identifier `cfaeeec5-7a0b-36ea-a880-d43c6b14f417`, instanceIdentifier `bc1f79d9-01a2-1000-315d-8425fba504ff`, khác B versioned ID.
- Core/PG02 root identifiers `0d2b0598-e778-3e34-bc28-a44f12fc20ee` và `ec9d4027-eeda-3e9a-a852-26a3ad4c3087`. Không tìm thấy B versioned ID trong3flow đã lọc, graph-cycle1 hoặc definition-cycle1 được phép đọc.
- definition-cycle1 chỉ là semantic/hash summary, không phải full raw export; không tái dựng A/B.
- Khoảng xuất hiện quan sát được: sau A03:47:47.576Z đến B05:48:03.778Z. Cycle2 trung gian không có B: **thời điểm materialization UNKNOWN**, không gán cho một start cụ thể.
- Flow HEAD20.419→20.429→20.423byte không chứng minh mất dữ liệu hoặc semantic equivalence. Không đọc Docker repository/state.

Không quan sát đổi runtime ID/parent/topology/PC/service refs; có thêm version identity chưa đủ căn cứ miễn trừ. Không blanket-ignore versionedComponentId. Thiếu source mapper/persistence đúng release thì D01 tiếp tục chặn. Runtime mới không thể hồi tố bù quan sát B trung gian.

## 5. U01–U16: UNKNOWN và chặn là hai trạng thái riêng

M = API_OPAQUE_MASK ở cả A/B; N = API_OPAQUE_NULL ở cả A/B. Đây là **loại biểu diễn**, không phải plaintext/null đã xác minh. Kiểu dữ liệu của cả16hàng là opaque sensitive string hoặc giá trị null không quan sát được; không khẳng định kiểu plaintext phía sau mask. Cả16hàng có valueState UNKNOWN và blockingCurrent=true. [Bảng JSON đầy đủ](../../../runtime/target/g3b2b-fix02a-static-review01-20261229T061305712Z-7c48c3ec/unknown.json) và [CSV](../../../runtime/target/g3b2b-fix02a-static-review01-20261229T061305712Z-7c48c3ec/unknown.csv) lưu riêng required flag, evidence, risk, phép kiểm thiếu và quyền theo từng hàng.

| Nhãn binding | Phạm vi |
|---|---|
| DIRECT | Context parameter→consumer IDs/bound PGs khớp A/B:4hàng |
| CORROBORATED | Import source identifier/type + parameter reference + PC consumer metadata khớp:5hàng; không nhìn thấy property expression thực qua mask |
| NO_ACTIVE_BINDING_PROVEN | Chưa chứng minh active value binding:7hàng; selector không nhạy cảm hỗ trợ ứng viên N/A |
| optional / parameter | required=false trong descriptor / schema parameter không có required flag; không tự miễn chặn |

### 5.1. Đường dẫn, owner và quan sát

| ID | JSON Pointer | Owner / ID | Field; A/B; required | Nguồn / consumer / binding |
|---|---|---|---|---|
| U01 | `/configuration/contexts/0/parameters/7/parameter/value` | FIX02A_PRIVATE_4736ccfe-7c08-428c-8917-605742d8c02a<br>`bfe93117-01a2-1000-7d57-8f9a9802cb99` | DF_SERVICE_AUTH_HEADER; M/M; parameter; required flag absent | `DF_SERVICE_AUTH_HEADER`<br>`32c087fc-ffd2-3046-d6b5-2796b98bbfa5`<br>DIRECT; E01/E02/E04/E05 |
| U02 | `/configuration/contexts/0/parameters/10/parameter/value` | FIX02A_PRIVATE_4736ccfe-7c08-428c-8917-605742d8c02a<br>`bfe93117-01a2-1000-7d57-8f9a9802cb99` | DF_TRUSTSTORE_PASSWORD; M/M; parameter; required flag absent | `DF_TRUSTSTORE_PASSWORD`<br>`9705d0f1-ab85-364f-c5b5-aedc96192a7b`<br>DIRECT; E01/E02/E04/E05 |
| U03 | `/configuration/contexts/1/parameters/1/parameter/value` | FIX02A_PRIVATE_157eb93b-bb4a-497c-9c19-adeb1e4d99e8<br>`bfe93691-01a2-1000-4513-8699d201e5fa` | DF_SERVICE_AUTH_HEADER; M/M; parameter; required flag absent | `DF_SERVICE_AUTH_HEADER`<br>`898f0255-77ca-33c8-b115-9643c7df6612`<br>`9445d4c4-df21-3530-9520-e917891944da`<br>DIRECT; E01/E02/E04/E05 |
| U04 | `/configuration/contexts/1/parameters/2/parameter/value` | FIX02A_PRIVATE_157eb93b-bb4a-497c-9c19-adeb1e4d99e8<br>`bfe93691-01a2-1000-4513-8699d201e5fa` | DF_TRUSTSTORE_PASSWORD; M/M; parameter; required flag absent | `DF_TRUSTSTORE_PASSWORD`<br>`8b99ed70-0412-3333-83ea-26d9ccc722c7`<br>DIRECT; E01/E02/E04/E05 |
| U05 | `/configuration/processors/3/config/properties/Authorization` | DF-PROC-005 InvokeHTTP<br>`32c087fc-ffd2-3046-d6b5-2796b98bbfa5` | Authorization; M/M; optional | `DF_SERVICE_AUTH_HEADER`<br>`32c087fc-ffd2-3046-d6b5-2796b98bbfa5`<br>CORROBORATED; E01/E02/E04/E05 |
| U06 | `/configuration/processors/3/config/properties/Request Password` | DF-PROC-005 InvokeHTTP<br>`32c087fc-ffd2-3046-d6b5-2796b98bbfa5` | Request Password; N/N; optional | NONE_PROVEN<br><br>NO_ACTIVE_BINDING_PROVEN; E01/E02/E04/E05 |
| U07 | `/configuration/processors/9/config/properties/Authorization` | DF-PROC-011 InvokeHTTP<br>`898f0255-77ca-33c8-b115-9643c7df6612` | Authorization; M/M; optional | `DF_SERVICE_AUTH_HEADER`<br>`898f0255-77ca-33c8-b115-9643c7df6612`<br>CORROBORATED; E01/E02/E04/E05 |
| U08 | `/configuration/processors/9/config/properties/Request Password` | DF-PROC-011 InvokeHTTP<br>`898f0255-77ca-33c8-b115-9643c7df6612` | Request Password; N/N; optional | NONE_PROVEN<br><br>NO_ACTIVE_BINDING_PROVEN; E01/E02/E04/E05 |
| U09 | `/configuration/processors/10/config/properties/Authorization` | DF-PROC-007 InvokeHTTP<br>`9445d4c4-df21-3530-9520-e917891944da` | Authorization; M/M; optional | `DF_SERVICE_AUTH_HEADER`<br>`9445d4c4-df21-3530-9520-e917891944da`<br>CORROBORATED; E01/E02/E04/E05 |
| U10 | `/configuration/processors/10/config/properties/Request Password` | DF-PROC-007 InvokeHTTP<br>`9445d4c4-df21-3530-9520-e917891944da` | Request Password; N/N; optional | NONE_PROVEN<br><br>NO_ACTIVE_BINDING_PROVEN; E01/E02/E04/E05 |
| U11 | `/configuration/services/2/properties/Key Password` | PG02_PRIVATE_TLS<br>`8b99ed70-0412-3333-83ea-26d9ccc722c7` | Key Password; N/N; optional | NONE_PROVEN<br><br>NO_ACTIVE_BINDING_PROVEN; E01/E02/E04/E05 |
| U12 | `/configuration/services/2/properties/Keystore Password` | PG02_PRIVATE_TLS<br>`8b99ed70-0412-3333-83ea-26d9ccc722c7` | Keystore Password; N/N; optional | NONE_PROVEN<br><br>NO_ACTIVE_BINDING_PROVEN; E01/E02/E04/E05 |
| U13 | `/configuration/services/2/properties/Truststore Password` | PG02_PRIVATE_TLS<br>`8b99ed70-0412-3333-83ea-26d9ccc722c7` | Truststore Password; M/M; optional | `DF_TRUSTSTORE_PASSWORD`<br>`8b99ed70-0412-3333-83ea-26d9ccc722c7`<br>CORROBORATED; E01/E02/E04/E05 |
| U14 | `/configuration/services/3/properties/Key Password` | PRIVATE_TLS<br>`9705d0f1-ab85-364f-c5b5-aedc96192a7b` | Key Password; N/N; optional | NONE_PROVEN<br><br>NO_ACTIVE_BINDING_PROVEN; E01/E02/E04/E05 |
| U15 | `/configuration/services/3/properties/Keystore Password` | PRIVATE_TLS<br>`9705d0f1-ab85-364f-c5b5-aedc96192a7b` | Keystore Password; N/N; optional | NONE_PROVEN<br><br>NO_ACTIVE_BINDING_PROVEN; E01/E02/E04/E05 |
| U16 | `/configuration/services/3/properties/Truststore Password` | PRIVATE_TLS<br>`9705d0f1-ab85-364f-c5b5-aedc96192a7b` | Truststore Password; M/M; optional | `DF_TRUSTSTORE_PASSWORD`<br>`9705d0f1-ab85-364f-c5b5-aedc96192a7b`<br>CORROBORATED; E01/E02/E04/E05 |

### 5.2. Điều kiện, rủi ro và phép kiểm thiếu từng hàng

K1: cần quyết định tiêu chí continuity thay vì equality với A, metadata binding an toàn và functional check riêng theo consumer; phép kiểm chỉ chứng minh dùng được. Không secret disclosure/decrypt/fingerprint. K2: kiểm exact-release applicability/default và duyệt N/A cho nhánh username/password khi non-sensitive Request Username literal null/no default quan sát. K3: kiểm exact-release client-keystore applicability/default và duyệt N/A khi Keystore Filename/Type literal null/no default; truststore vẫn hoạt động.

Q1 = **quyết định tiêu chí + cấp riêng runtime/probe** nếu cần; chưa có. Q2 = **duyệt policy và applicability proof**, có thể xét offline, không gồm runtime. Không điều kiện đề xuất nào đã được áp dụng.

| ID | Điều kiện sử dụng | Giá trị / chặn hiện tại | Đề xuất chưa duyệt | Rủi ro / kiểm thiếu / quyền |
|---|---|---|---|---|
| U01 | Auth/truststore có consumer; ảnh hưởng hiện hành hoặc chưa khép | UNKNOWN / BLOCKING | BLOCKING | Sai auth/TLS/binding; K1 / Q1 |
| U02 | Auth/truststore có consumer; ảnh hưởng hiện hành hoặc chưa khép | UNKNOWN / BLOCKING | BLOCKING | Sai auth/TLS/binding; K1 / Q1 |
| U03 | Auth/truststore có consumer; ảnh hưởng hiện hành hoặc chưa khép | UNKNOWN / BLOCKING | BLOCKING | Sai auth/TLS/binding; K1 / Q1 |
| U04 | Auth/truststore có consumer; ảnh hưởng hiện hành hoặc chưa khép | UNKNOWN / BLOCKING | BLOCKING | Sai auth/TLS/binding; K1 / Q1 |
| U05 | Auth/truststore có consumer; ảnh hưởng hiện hành hoặc chưa khép | UNKNOWN / BLOCKING | BLOCKING | Sai auth/TLS/binding; K1 / Q1 |
| U06 | Username literal null/no-default; InvokeHTTP2.13.0 | UNKNOWN / BLOCKING | N/A ứng viên nhánh; value UNKNOWN | Selector đổi kích hoạt credential chưa biết; K2 / Q2 |
| U07 | Auth/truststore có consumer; ảnh hưởng hiện hành hoặc chưa khép | UNKNOWN / BLOCKING | BLOCKING | Sai auth/TLS/binding; K1 / Q1 |
| U08 | Username literal null/no-default; InvokeHTTP2.13.0 | UNKNOWN / BLOCKING | N/A ứng viên nhánh; value UNKNOWN | Selector đổi kích hoạt credential chưa biết; K2 / Q2 |
| U09 | Auth/truststore có consumer; ảnh hưởng hiện hành hoặc chưa khép | UNKNOWN / BLOCKING | BLOCKING | Sai auth/TLS/binding; K1 / Q1 |
| U10 | Username literal null/no-default; InvokeHTTP2.13.0 | UNKNOWN / BLOCKING | N/A ứng viên nhánh; value UNKNOWN | Selector đổi kích hoạt credential chưa biết; K2 / Q2 |
| U11 | Keystore filename/type literal null/no-default; TLS2.13.0 | UNKNOWN / BLOCKING | N/A ứng viên nhánh; value UNKNOWN | Selector đổi kích hoạt credential chưa biết; K3 / Q2 |
| U12 | Keystore filename/type literal null/no-default; TLS2.13.0 | UNKNOWN / BLOCKING | N/A ứng viên nhánh; value UNKNOWN | Selector đổi kích hoạt credential chưa biết; K3 / Q2 |
| U13 | Auth/truststore có consumer; ảnh hưởng hiện hành hoặc chưa khép | UNKNOWN / BLOCKING | BLOCKING | Sai auth/TLS/binding; K1 / Q1 |
| U14 | Keystore filename/type literal null/no-default; TLS2.13.0 | UNKNOWN / BLOCKING | N/A ứng viên nhánh; value UNKNOWN | Selector đổi kích hoạt credential chưa biết; K3 / Q2 |
| U15 | Keystore filename/type literal null/no-default; TLS2.13.0 | UNKNOWN / BLOCKING | N/A ứng viên nhánh; value UNKNOWN | Selector đổi kích hoạt credential chưa biết; K3 / Q2 |
| U16 | Auth/truststore có consumer; ảnh hưởng hiện hành hoặc chưa khép | UNKNOWN / BLOCKING | BLOCKING | Sai auth/TLS/binding; K1 / Q1 |

U01/U02 là PC0 `bfe93117-01a2-1000-7d57-8f9a9802cb99` gắn PG01; U03/U04 là PC1 `bfe93691-01a2-1000-4513-8699d201e5fa` gắn PG02. Tên parameter là metadata, không phải giá trị. Source expression chỉ nhận dạng parameter reference đã lọc, không nhận literal secret.

[InvokeHTTP 2.13.0](https://nifi.apache.org/components/org.apache.nifi.processors.standard.InvokeHTTP/) liệt kê Request Username/Password optional và điều kiện username cho Digest: căn cứ nhánh sử dụng, không chứng minh giá trị ẩn. [StandardSSLContextService 2.13.0](https://nifi.apache.org/components/org.apache.nifi.ssl.StandardSSLContextService/) mô tả client-keystore optional, fallback Key Password và truststore riêng. Optional có thể ảnh hưởng khi nhánh sử dụng được bật.

### 5.3. Số lượng và giới hạn

| Chỉ số | Số thực | Ý nghĩa |
|---|---:|---|
| UNKNOWN |16|9M+7N; tách với9diff paths |
| Liên kết binding trực tiếp |4hàng|Parameter→consumer, không phải secret equalities |
| Binding corroborated |5hàng|Import+context, không quan sát literal thực |
| Chưa chứng minh active value binding |7hàng|Ứng viên N/A, không suy unset |
| Secret equality đã xác minh |0|A/A mask vẫn UNKNOWN |
| Hiện chặn theo guard cũ |16hàng|Quan trọng hoặc ảnh hưởng chưa khép |
| Ứng viên usage-specific N/A |7hàng|U06/U08/U10/U11/U12/U14/U15; NEEDS_APPROVAL |
| Còn chặn nếu đủ căn cứ duyệt7ứng viên |9hàng|U01–U05/U07/U09/U13/U16; vẫn16giá trị UNKNOWN |

9mask rows gồm4logical parameter slots+5consumer projections, không phải9secret độc lập. Thêm7nullable property slots; không suy số distinct secret. Matching mask/null, keystore/key fingerprints, login, VALID/DISABLED hoặc không lỗi log không chứng minh16giá trị bằng nhau. Không so HMAC khác cơ sở; test từ chối cả HMAC khớp mà không có common basis. Không tạo fingerprint secret.

Nếu acceptance vẫn bắt buộc **exact secret equality với A**, artifact đã che không thể đáp ứng. Cần quyết định tiêu chí và nguồn audit phù hợp, không khôi phục giá trị từ placeholder. TLS/auth functional proof chỉ chứng minh sử dụng được tại thời điểm probe, không hồi tố equality với A.

## 6. Source Apache và giới hạn nguyên nhân

Tra cứu web độc lập, chỉ tên lớp/trường chung; không gửi ID/hash/log/dữ liệu dự án. Không HTTP từ máy dự án, clone, dependency download hoặc chạy code Internet.

| Nguồn | Version/locator | Chứng minh | Giới hạn |
|---|---|---|---|
| [Apache release](https://github.com/apache/nifi/releases/tag/rel%2Fnifi-2.13.0) | rel/nifi-2.13.0; commit link `cb93491d465ebf77c5256a483149bd240d9f421e` | Mốc pin source | Không chứng minh implementation |
| JsonTreeReader | Component2.13.0, Schema Application Strategy838–860 | Hai điều kiện dependency | Không order semantics |
| StandardSSLContextService | Component2.13.0, Key/Keystore529–609 | Optional/fallback metadata | Không hidden values |
| InvokeHTTP | Component2.13.0, Request fields902–948; Digest778–798 | Authentication applicability metadata | Không miễn guard cũ |
| [REST reference](https://nifi.apache.org/nifi-docs/rest-api.html) | Current, không pin commit | DTO vocabulary supplementary | Không quyết định cho2.13.0 |
| DtoFactory / NiFiRegistryFlowMapper | Exact-release implementation chưa lấy được | NOT_RETRIEVED | Method/line/order/assignment call path UNKNOWN |

[Official references](../../../runtime/target/g3b2b-fix02a-static-review01-20261229T061305712Z-7c48c3ec/official-references.json) ghi URL code tìm, version/scope/status. Không coi lỗi công cụ là HTTP404 hoặc file không tồn tại. Không tìm được source Apache thích hợp trong local pins. Không bịa method/dòng Set semantics hoặc automatic ID generation của NiFi. Có thể khép order/derivation bằng đọc source chính thức được pin offline; không cần runtime chỉ để kiểm đa tập/UUID. Thời điểm lịch sử thiếu không thể khép bằng source hay run mới.

## 7. Chính sách tối thiểu — CHƯA ÁP DỤNG

| ID | Đề xuất | Bảo vệ bắt buộc | Quyền/trạng thái | Rủi ro nếu bỏ qua |
|---|---|---|---|---|
| POL01 | Chỉ outer-array multiset tại3vị trí metadata đã xét | Đúng type/bundle/version/path/context; exact-source proof; full object/duplicates/nested order/unknown fields; ngoài scope strict | DESIGN_V1; source+user approval | Che dependency/API thay đổi |
| POL02 | Chỉ xem xét alias transition wrapper cụ thể ABSENT→đúng derived ID | RuntimeID/parent/PC/topology giữ; unique1–1; không association quan sát; mapper/persistence source proof; không global ignore | DESIGN_V1; source+user approval | Nhầm group/version binding thật |
| POL03 | N/A chỉ7nhánh không dùng username-password/client-keystore | Literal non-sensitive selectors/no-default đúng release; recheck mỗi lần; đổi selector/type/version chặn lại; values UNKNOWN | NEEDS_USER_APPROVAL_AND_APPLICABILITY_PROOF | Kích hoạt credential chưa kiểm |
| POL04 | Tách binding/functional continuity khỏi secret equality |4active logical slots/5projections; audit đã lọc nếu đủ hoặc functional scope được duyệt; không secret read/fingerprint/decrypt | NEEDS_USER_DECISION_ON_ACCEPTANCE_CRITERION | TLS/auth hỏng dù mask khớp |
| POL05 | Runtime/C cần cấp quyền riêng | Resolve POL01–04; fresh guards/target identity; enable/probe đúng scope; monitor/supervisor/cleanup; không business scheduling | NOT_AUTHORIZED; không Retry02 rights | Vượt quyền/ảnh hưởng tài nguyên |

Xem [decision matrix](../../../runtime/target/g3b2b-fix02a-static-review01-20261229T061305712Z-7c48c3ec/decision-matrix.json). Guard/runner cũ giữ nguyên. Mô hình mới luôn trả enableAllowed=false, startAllowed=false, policyApplied=false kể cả synthetic thuận lợi. Khuyến nghị không phải phê duyệt.

### 7.1. Điều kiện trước Snapshot C tương lai

1. Khép/duyệt có căn cứ POL01/POL02; sai khác chưa giải thích vẫn chặn. Không đổi A/expected hash.
2. Quyết định POL03/POL04, phân biệt equality/binding/usability; đủ evidence đúng loại theo consumer.9masked rows không tự miễn.
3. Cấp quyền runtime riêng; Retry01 start SPENT. Review này không tạo claim/start-intent.
4. Fresh workspace/ownership/image/last-saved storage/public fingerprints/resource checks trong quyền được cấp; không reuse RAM cũ. Full-stack guard **8.201.696.871byte** giữ nguyên.
5. Nếu được duyệt chụp B mới: processor/port STOPPED, active0/queues0; áp policy sau duyệt với đủ assertions. Không enable khi còn blocker.
6. Sau đó mới enable service đúng quyền và chụp C; không import/property replay/reset/clear/rebaseline A/business scheduling; monitor tới stop, audit helpers, cleanup đúng target.

Đây là điều kiện thiết kế, không phải lệnh thực thi. Không cần chạy lại để “sửa” thời điểm lịch sử đã thiếu.

## 8. Mô hình và kiểm thử thuần offline

| Mô hình | Đầu vào | Kết quả | Quyền |
|---|---|---|---|
| Historical pure extraction | Saved A/B + A config hash gốc |9path; FAIL_OBSERVABLE_CONFIGURATION_DRIFT;16UNKNOWN |Không start/enable |
| Diagnostic typed review |Cùng A/B bất biến |ABSENT≠null; topology/binding;9effective paths; không ngoại lệ |Không start/enable/policy |
| Synthetic order hypothesis |Fixture SYNTHETIC trong memory |Chỉ outer reorder đúng scope được xét tương đương; mutations khác bị phát hiện |Không áp lên A/B/runner |

Lệnh đã chạy: `node --test --test-reporter=tap dataflow/nifi/integration/fix02a-static-review01.test.mjs`; biến môi trường chỉ trỏ output review mới. Không package install, old runtime imports, TLS/socket, child service hoặc suite62/64lịch sử. Node assert/crypto/fs/path/url chỉ xử lý artifact đã pin và memory fixtures.

| Nhóm test mới | Số ca | Nội dung | Actual |
|---|---:|---|---|
| T-BASE-01–09 |9|A/A,B/B,A/B,B/A; exact paths; stable immutable/hash/topology |PASS |
| T-ARRAY-01–19 |19|Scope/version/type; full multiset/duplicates; add/remove/nested mutations |PASS |
| T-WRAPPER-01–14 |14|ABSENT/null/empty; derived/wrong/missing/duplicateID; parent/PC/service/relationship/endpoint/timing |PASS |
| T-UNKNOWN-01–16 |16|Mask/null/missing/type/HMAC; usage/required; schema downgrade; no leaked synthetic value |PASS |
| T-FAIL-01–07 |7|Bad hash/input/schema/file; tenth path; no authority; imports/side effects; pointer escape |PASS |
| Tổng unique bản cuối |**65**|Exit0; FAIL0/ERROR0/SKIP0/NOT_RUN0/cancelled0 |**PASS_OFFLINE** |

Full comparator pin expected A nên B/B và B/A full replay từ chối B-as-A; pairwise fieldDiff vẫn kiểm B/B=0, B/A=9. Không đổi expected để ép đối xứng. A/A có16UNKNOWN; zero diff không phải secret equality.

[Final TAP](../../../runtime/target/g3b2b-fix02a-static-review01-20261229T061305712Z-7c48c3ec/tests-final-pinned.tap), [test expected/actual summary](../../../runtime/target/g3b2b-fix02a-static-review01-20261229T061305712Z-7c48c3ec/test-summary.json), [final test source pin](../../../runtime/target/g3b2b-fix02a-static-review01-20261229T061305712Z-7c48c3ec/static-execution-pin-final.json). Các lượt64ca trước giữ riêng, không cộng rerun. Ca65thêm bảo vệ sensitive flag/descriptor downgrade và no-leak exception. Không có runtime test mới; tất cả runtime NOT_RUN theo quyền.

Bốn source mới: [historical](../../../nifi/integration/fix02a-static-review01-historical.mjs), [model](../../../nifi/integration/fix02a-static-review01-model.mjs), [audit](../../../nifi/integration/fix02a-static-review01-audit.mjs), [tests](../../../nifi/integration/fix02a-static-review01.test.mjs). Không sửa runner/test cũ.

## 9. Mã FAIL lịch sử và audit limits

Executed retryComparison trả FAIL_OBSERVABLE_CONFIGURATION_DRIFT khi có diff. Coordinator dùng FAIL_CONFIGURATION_OR_KEY_IDENTITY_DRIFT nếu config fail **hoặc** key/keystore mismatch. Fingerprints lưu khớp A/B; nhánh này do config, không có chứng cứ key đổi.

Raw execution mapper có nhãn Retry PASS cũ dù persistence FAIL; [final assessment Retry01](../../../runtime/target/g3b2b-fix02a-cycle2-retry01-20261229T052802732Z-041bcd41/final-assessment.json) đã hiệu chỉnh PARTIAL. Classifier sửa sau runtime chỉ offline; không hồi tố sửa executed source/result.

Giữ giới hạn chuẩn bị:4worker DLL thử nghiệm thiếu metadata không hồi tố PASS; DLL bị Application Control chặn không né policy; compiler/descendant của thí nghiệm bỏ dở có giới hạn audit. Runtime relay natural exit1, nguyên nhân cụ thể UNKNOWN; không chuyển exit0/SEALED. Review không inspect helper/process/container/data/metadata sống.

## 10. QA, phạm vi file và an toàn

[Final QA](../../../runtime/target/g3b2b-fix02a-static-review01-20261229T061305712Z-7c48c3ec/final-qa.json), [final safety](../../../runtime/target/g3b2b-fix02a-static-review01-20261229T061305712Z-7c48c3ec/final-safety.json), [bounded secret scan](../../../runtime/target/g3b2b-fix02a-static-review01-20261229T061305712Z-7c48c3ec/secret-scan.json), [output manifest](../../../runtime/target/g3b2b-fix02a-static-review01-20261229T061305712Z-7c48c3ec/output-manifest.json) ghi actual/limits. Kiểm cú pháp4source; UTF-8; table/link; hashes; prefix3doc; Git status/diff/cached/check; scope/output ignored. Scan chỉ output mới và doc thêm mới, không old secret/backup. Không khẳng định database-content equality.

| Thay đổi | Phạm vi |
|---|---|
|4tool/test mới |dataflow/nifi/integration/fix02a-static-review01* |
|1report mới |Tài liệu này; tạo mới, không ghi đè file kế thừa |
|Append3doc |Integration README; report mục18; VERIFICATION mục15; prefix cũ giữ |
|Artifacts ignored mới |Một thư mục g3b2b-fix02a-static-review01-20261229T061305712Z-7c48c3ec; manifests/JSON/CSV/TAP/source archives |
|Nội dung khác |Không runner/guard/normalizer/classifier/test cũ, app/schema/Compose/HTML/plan/SRS/3flow/old-evidence/claim/A/B changes |

Không tạo lease/claim/start-intent/checkpoint runtime mới. Không Docker/Compose/WSL kể cả inventory; không RAM/port/HTTP local; không Maven/JDBC/MySQL/Spring/NiFi/producer/relay/stub. Không secret/DPAPI/key/keystore/env read, AIworktree/8080, Git mutation hoặc deploy. Public web dùng công cụ độc lập. **Runtime/Docker/DB/AI/8080 calls do lượt này đều0; live state NOT_INSPECTED.** Không tuyên bố đã kiểm nội dung dữ liệu hay metadata hiện tại.

## 11. Bàn giao giữ nguyên trạng thái

| Hạng mục | Trạng thái |
|---|---|
|Static Review01 |STATIC_REVIEW_COMPLETE; cause evidence PARTIAL; runtime blocked |
|Retry01 |PARTIAL_WITH_PERSISTENCE_FAILURE |
|Persistence theo phép so cũ |FAIL_OBSERVABLE_CONFIGURATION_DRIFT |
|HTTPS/AUTH lịch sử |PASS_SCOPED |
|B / C lịch sử |RUNTIME_CAPTURED / NOT_RUN_GUARD_REJECTED |
|FIX02A / G3B.2B / T005–T008 / Gate0 |PARTIAL |
|Full Gate A–E |NOT_RUN |
|FIX02B |NOT_STARTED |
|Runtime mới / Retry02 rights |NOT_AUTHORIZED; không thực hiện |
|Full-stack guard |8.201.696.871byte; không thay |

Dừng sau Static Review01. Có thể bổ sung source Apache được pin và review POL01–04 offline; mọi áp dụng policy hoặc runtime sau cần người dùng duyệt riêng.
