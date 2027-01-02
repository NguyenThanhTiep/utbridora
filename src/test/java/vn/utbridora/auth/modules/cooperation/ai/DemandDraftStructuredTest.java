package vn.utbridora.auth.modules.cooperation.ai;

import java.util.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import static org.junit.jupiter.api.Assertions.*;

class DemandDraftStructuredTest {
    static final String D01="""
        Công ty Cổ phần Tập đoàn Hóa chất Đức Giang cần tuyển 20 sinh viên thực tập vị trí Chuyên viên phân tích hóa chất và kiểm soát môi trường tại TP.HCM.

        Ngành học áp dụng: Công nghệ sinh học và Kỹ thuật môi trường.
        Thời gian thực tập: 12 tuần.
        Ngày bắt đầu thực tập: 11/01/2027.
        Ngày kết thúc thực tập: 04/04/2027.
        Hạn tuyển: 05/01/2027 lúc 17:00.

        Mô tả công việc:
        - Thực hiện phân tích và kiểm tra chất lượng mẫu hóa chất.
        - Tham gia lấy mẫu và đánh giá các chỉ tiêu môi trường.
        - Thực hiện chuẩn độ và xử lý số liệu thí nghiệm.
        - Sử dụng Python để phân tích dữ liệu và lập báo cáo.
        - Hỗ trợ kiểm soát chất lượng và lập kế hoạch sản xuất.

        Kỹ năng bắt buộc: Chuẩn độ, Python.
        Kỹ năng ưu tiên: Giao tiếp tiếng Anh, Lập kế hoạch sản xuất.

        Quyền lợi:
        - Hỗ trợ thực tập 3.000.000 đồng/tháng.
        - Hỗ trợ ăn trưa và chi phí gửi xe.
        - Được Mentor hướng dẫn trực tiếp.
        - Được cấp giấy xác nhận hoàn thành thực tập.
        - Có cơ hội trở thành nhân viên chính thức sau thực tập.
        """;
    static DemandDraftAccess.Snapshot catalog(){
        var skills=new ArrayList<DemandDraftAccess.Choice>();
        for(int i=0;i<54;i++)skills.add(new DemandDraftAccess.Choice("FIXTURE_"+i,"Kỹ năng thử nghiệm "+i));
        skills.add(1,new DemandDraftAccess.Choice("CHEM_2","Chuẩn độ"));skills.add(20,new DemandDraftAccess.Choice("SEC_4","Python"));
        skills.add(40,new DemandDraftAccess.Choice("ENG_4","Giao tiếp tiếng Anh"));skills.add(new DemandDraftAccess.Choice("IND_2","Lập kế hoạch sản xuất"));
        return new DemandDraftAccess.Snapshot("synthetic","context",skills,List.of(new DemandDraftAccess.Choice("BIO","Công nghệ sinh học"),new DemandDraftAccess.Choice("ENV","Kỹ thuật môi trường"),new DemandDraftAccess.Choice("FOOD","Công nghệ thực phẩm"),new DemandDraftAccess.Choice("AQUA","Nuôi trồng thủy sản")),true);
    }
    @Test void d01DatesAndDeadlineAreApplicable(){var r=DemandDraftFacts.extract(D01,catalog());assertAll(()->assertEquals("2027-01-11",r.fields().get("startDate")),()->assertEquals("2027-04-04",r.fields().get("endDate")),()->assertEquals("2027-01-05T17:00:00",r.fields().get("deadline")),()->assertFalse(r.missing().contains("startDate")));}
    @Test void d01BothMajorsAndFourSkillsAcrossPages(){var r=DemandDraftFacts.extract(D01,catalog());assertEquals(List.of("BIO","ENV"),r.majorCodes());assertEquals(List.of("CHEM_2","SEC_4"),r.required().stream().map(x->x.skillCode()).toList());assertEquals(List.of("ENG_4","IND_2"),r.preferred().stream().map(x->x.skillCode()).toList());}
    @Test void d01DescriptionContainsWorkNotTheWholeInput(){var r=DemandDraftFacts.extract(D01,catalog());var d=r.fields().get("description");assertTrue(d.contains("kiểm tra chất lượng mẫu hóa chất"));assertTrue(d.contains("Hỗ trợ kiểm soát chất lượng"));assertFalse(d.contains("Hạn tuyển:"));assertFalse(d.contains("Quyền lợi:"));assertFalse(d.contains("Ngành học áp dụng:"));}
    @Test void d01AllBenefitsAndNoDuplicateMoney(){var b=DemandDraftFacts.extract(D01,catalog()).fields().get("benefits");assertAll(()->assertTrue(b.contains("ăn trưa")),()->assertTrue(b.contains("gửi xe")),()->assertTrue(b.contains("Mentor")),()->assertTrue(b.contains("giấy xác nhận")),()->assertTrue(b.contains("Có cơ hội")),()->assertEquals(1,b.split("3.000.000",-1).length-1));}
    @Test void missingCatalogSkillsAreNamedNotInvented(){var r=DemandDraftFacts.extract(DemandDraftFactsTest.EXAMPLE,catalog());assertTrue(r.required().isEmpty());assertTrue(r.preferred().isEmpty());var n=String.join(" ",r.notices());for(var s:List.of("Spring Boot","MySQL","Docker"))assertTrue(n.contains(s),s);}
    @Test void explicitThresholdsArePreserved(){var r=DemandDraftFacts.extract("Yêu cầu Python cấp độ tối thiểu 3/5 và có ít nhất 1 năm kinh nghiệm. Ưu tiên Giao tiếp tiếng Anh cấp độ 3.",catalog());assertEquals(1,r.required().size());assertEquals(3,r.required().getFirst().minLevel());assertEquals(0,new java.math.BigDecimal("1").compareTo(r.required().getFirst().minYearsPractice()));assertEquals(3,r.preferred().getFirst().minLevel());assertNull(r.preferred().getFirst().minYearsPractice());}
    @Test void clearAssistantInstructionsDoNotBecomeJobContent(){var d=DemandDraftFacts.extract(D01+"\nHãy viết lại chuyên nghiệp.\nGợi ý thêm cho tôi.",catalog()).fields().get("description");assertFalse(d.contains("Hãy viết lại"));assertFalse(d.contains("Gợi ý thêm"));assertTrue(d.contains("mẫu hóa chất"));}
    @ParameterizedTest @ValueSource(strings={"11/01/2027","11/1/2027","11-01-2027","11-1-2027","2027-01-11","Ngày 11 tháng 1 năm 2027"})
    void explicitDateFormats(String date){var r=DemandDraftFacts.extract("Ngày bắt đầu thực tập: "+date+".\nNgày kết thúc thực tập: 04/04/2027.",catalog());assertEquals("2027-01-11",r.fields().get("startDate"));assertEquals("2027-04-04",r.fields().get("endDate"));}
    @ParameterizedTest @ValueSource(strings={"17:00","17h00","17 giờ","17 giờ 30","17h30","17:30:00"})
    void explicitTimes(String time){var r=DemandDraftFacts.extract("Hạn nhận hồ sơ: 05/01/2027 lúc "+time,catalog());assertTrue(r.fields().get("deadline").startsWith("2027-01-05T17:"));}
    @ParameterizedTest @CsvSource({"2028,2028-02-29","2027,invalid"})
    void leapYearsAreStrict(String year,String expected){var r=DemandDraftFacts.extract("Ngày bắt đầu: 29/02/"+year,catalog());if(expected.equals("invalid")){assertFalse(r.fields().containsKey("startDate"));assertFalse(r.conflicts().isEmpty());assertFalse(r.missing().contains("startDate"));}else assertEquals(expected,r.fields().get("startDate"));}
    @Test void missingHoursNeverBecomeMidnight(){var r=DemandDraftFacts.extract("Hạn ứng tuyển: 05/01/2027",catalog());assertFalse(r.fields().containsKey("deadline"));assertFalse(r.missing().contains("deadline"));assertFalse(r.conflicts().isEmpty());}
    @Test void reverseTimeAndDateAndCivilRange(){var r=DemandDraftFacts.extract("Nhận hồ sơ đến 17h ngày 25/01/2027. Từ 01/02/2027 đến 28/03/2027.",catalog());assertEquals("2027-01-25T17:00:00",r.fields().get("deadline"));assertEquals("2027-02-01",r.fields().get("startDate"));assertEquals("2027-03-28",r.fields().get("endDate"));}
    @Test void explicitDateOutsideTermStaysForManualReview(){var c=catalog();var r=DemandDraftFacts.extract(D01,new DemandDraftAccess.Snapshot(c.actor(),c.contextVersion(),c.skills(),c.majors(),true,java.time.LocalDate.of(2027,2,1),java.time.LocalDate.of(2027,6,30)));assertFalse(r.fields().containsKey("startDate"));assertTrue(String.join(" ",r.conflicts()).contains("ngoài kỳ"));assertFalse(r.missing().contains("startDate"));}
    @Test void skillMonthsAndDecimalYearsAndNoInferredLevel(){var r=DemandDraftFacts.extract("Kỹ năng bắt buộc: Chuẩn độ cấp độ 4, tối thiểu 6 tháng.\nKỹ năng ưu tiên: Lập kế hoạch sản xuất 0,5 năm kinh nghiệm.",catalog());assertEquals(4,r.required().getFirst().minLevel());assertEquals(0,new java.math.BigDecimal("0.5").compareTo(r.required().getFirst().minYearsPractice()));assertNull(r.preferred().getFirst().minLevel());assertEquals(0,new java.math.BigDecimal("0.5").compareTo(r.preferred().getFirst().minYearsPractice()));}
    @Test void vagueAbilityDoesNotInventNumericLevel(){var r=DemandDraftFacts.extract("Thành thạo Python",catalog());assertEquals(1,r.required().size());assertNull(r.required().getFirst().minLevel());assertNull(r.required().getFirst().minYearsPractice());}
    @Test void negativeContradictionCannotCreateRequirements(){var r=DemandDraftFacts.extract("Python bắt buộc nhưng không bắt buộc biết Python.",catalog());assertTrue(r.required().isEmpty());assertFalse(r.conflicts().isEmpty());}
    @Test void noExplicitFactsStayUnknown(){var r=DemandDraftFacts.extract("Tuyển sinh viên thực tập tại TP.HCM. Thời gian và mức hỗ trợ sẽ trao đổi sau.",catalog());assertFalse(r.fields().containsKey("quantity"));assertNull(r.supportVndPerMonth());assertTrue(r.required().isEmpty());assertTrue(r.majorCodes().isEmpty());}
    @Test void unknownMajorIsNotSubstituted(){var r=DemandDraftFacts.extract("Ngành học áp dụng: Ngành chưa có trong danh mục",catalog());assertTrue(r.majorCodes().isEmpty());assertTrue(String.join(" ",r.notices()).contains("chưa đối chiếu"));}
    @Test void uniqueFoldedMajorNameAndCodes(){var r=DemandDraftFacts.extract("Nganh hoc ap dung: Cong nghe sinh hoc va ENV",catalog());assertEquals(List.of("BIO","ENV"),r.majorCodes());}
    @Test void bulletinMajorListDoesNotStopAtFirstLine(){assertEquals(List.of("BIO","ENV"),DemandDraftFacts.extract("Ngành học áp dụng:\n- Công nghệ sinh học\n- Kỹ thuật môi trường\n\nKỹ năng ưu tiên: Python",catalog()).majorCodes());}
    @Test void invalidAndValidDatesTogetherCannotSilentlyPickOne(){var r=DemandDraftFacts.extract("Ngày bắt đầu: 31/02/2027.\nNgày bắt đầu: 11/01/2027.",catalog());assertFalse(r.fields().containsKey("startDate"));assertFalse(r.conflicts().isEmpty());}
    @Test void daysPerDayNegotiableAndNegativeBenefitsAreNotMonthlyAmounts(){for(String source:List.of("Hỗ trợ 150.000 đồng/ngày.","Hỗ trợ theo thỏa thuận.","Không hỗ trợ lương thực tập.")){var r=DemandDraftFacts.extract(source,catalog());assertNull(r.supportVndPerMonth());assertEquals(source,r.fields().get("benefits"));}}
    @Test void d06KeepsRangeAndRejectsAmbiguousQuantityAndSkills(){var r=DemandDraftFacts.extract("Tuyển 10 hoặc 20 sinh viên. Thời gian thực tập 12 tuần, từ 01/02/2027 đến 01/05/2027. Python bắt buộc nhưng không bắt buộc biết Python. Hỗ trợ từ 2 đến 3 triệu đồng mỗi tháng.",catalog());assertFalse(r.fields().containsKey("quantity"));assertNull(r.supportVndPerMonth());assertTrue(r.fields().get("benefits").contains("2 đến 3"));assertTrue(r.required().isEmpty());assertEquals("2027-02-01",r.fields().get("startDate"));}
    @Test void d03NaturalNarrativeRetainsAllUnclassifiedEvidence(){String source="Bên mình đang cần 10 bạn sinh viên ngành Công nghệ thực phẩm hoặc Công nghệ sinh học đến thực tập tại Cần Thơ từ ngày 01/02/2027 đến 28/03/2027. Các bạn sẽ hỗ trợ kiểm tra chất lượng nguyên liệu và tổng hợp số liệu. Yêu cầu biết Python, ưu tiên giao tiếp tiếng Anh. Công ty hỗ trợ 2,5 triệu mỗi tháng và ăn trưa. Nhận hồ sơ đến 17h ngày 25/01/2027.";var r=DemandDraftFacts.extract(source,catalog());assertEquals("10",r.fields().get("quantity"));assertEquals("Cần Thơ",r.fields().get("location"));assertEquals(2,r.majorCodes().size());assertEquals("2027-01-25T17:00:00",r.fields().get("deadline"));assertTrue(r.fields().get("description").contains("kiểm tra chất lượng nguyên liệu"));}
    @Test void diagnosticsNeverNeedTheProviderBodyToNameTheRejectedContract(){var json=tools.jackson.databind.json.JsonMapper.builder().build();assertEquals("SCHEMA_INVALID",DemandDraftService.validationFailure(json.readTree("{\"title\":7}"),"Python",Map.of()));assertEquals("GROUNDING_FAILED",DemandDraftService.validationFailure(json.readTree("{\"title\":\"Invented\"}"),"Python",Map.of()));assertEquals("PHRASING_INVALID",DemandDraftService.validationFailure(json.readTree("{\"title\":\"Python\",\"phrasing\":{\"title\":\"invent\"}}"),"Python",Map.of()));}
    @ParameterizedTest @ValueSource(strings={"gemini","ollama","java"})
    void structuredFactsSurviveAllFakeSources(String provider)throws Exception{
        var a=org.mockito.Mockito.mock(DemandDraftAccess.class);var actor=org.mockito.Mockito.mock(org.springframework.security.core.Authentication.class);
        var scope=new DemandDraftModels.Scope("school","term","v1","v1",null,null);org.mockito.Mockito.when(a.load(actor,"org",scope)).thenReturn(catalog());
        var env=vn.utbridora.auth.ai.AiTestConnections.environment().withProperty("app.ai.task-planner.provider",provider.equals("ollama")?"ollama":"gemini");
        if(provider.equals("ollama"))env.withProperty("app.ai.connection.ollama-enabled","true").withProperty("app.ai.connection.ollama-measured-ms","100");
        var connection=provider.equals("java")?vn.utbridora.auth.ai.AiTestConnections.disabled():vn.utbridora.auth.ai.AiTestConnections.create(env,(q,b)->{
            String content="{\"title\":\"Chuyên viên phân tích hóa chất và kiểm soát môi trường\",\"phrasing\":{\"description\":\"FORMAL\"}}";
            if(provider.equals("ollama"))return new vn.utbridora.auth.ai.AiConnection.WireResponse(200,tools.jackson.databind.json.JsonMapper.builder().build().writeValueAsString(Map.of("message",Map.of("content",DemandDraftServiceTest.referenceFixture(q,content)))));
            return DemandDraftServiceTest.wire(q,content);
        });
        var r=new DemandDraftService(a,connection).preview(actor,"org",new DemandDraftModels.Request(scope,D01));
        assertEquals(provider.equals("java")?"local-java":provider,r.mode());assertEquals("2027-01-11",r.fields().get("startDate"));assertEquals(2,r.majorCodes().size());assertEquals(2,r.required().size());assertEquals(2,r.preferred().size());assertTrue(r.fields().get("benefits").contains("ăn trưa"));assertFalse(r.fields().get("description").contains("Hạn tuyển:"));
        if(provider.equals("java")){var dir=java.nio.file.Path.of("target","g3a2-fixture");java.nio.file.Files.createDirectories(dir);java.nio.file.Files.writeString(dir.resolve("d01.json"),tools.jackson.databind.json.JsonMapper.builder().build().writeValueAsString(r));}
    }
}
