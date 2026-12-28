package vn.utbridora.auth.modules.cooperation.ai;

import java.util.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import static org.junit.jupiter.api.Assertions.*;

class DemandDraftNaturalTest {
    static final String NATURAL=DemandDraftFactsTest.EXAMPLE+"\nhạn tuyển 5/1/2027 9h00\nthực tập từ 10/1/2027 9h00 - 4/4/2027 9h00\nkỹ năng bạn tự gợi ý";
    @Test void naturalDatesAndInstructions(){var r=DemandDraftFacts.extract(NATURAL,DemandDraftFactsTest.catalog());
        assertAll(()->assertEquals("2027-01-10",r.fields().get("startDate")),()->assertEquals("2027-04-04",r.fields().get("endDate")),
            ()->assertEquals("2027-01-05T09:00:00",r.fields().get("deadline")),()->assertFalse(r.missing().contains("startDate")),
            ()->assertFalse(r.fields().get("description").contains("bạn tự gợi ý")),()->assertTrue(String.join(" ",r.notices()).contains("chỉ lưu ngày")));}
    @ParameterizedTest @ValueSource(strings={"9h","9h00","09:00","17 giờ 30"})
    void rangeAcceptsExplicitTimeWithoutStoringIt(String time){var r=DemandDraftFacts.extract("Thực tập từ 11/1/2027 "+time+" đến 4/4/2027 "+time,DemandDraftFactsTest.catalog());assertEquals("2027-01-11",r.fields().get("startDate"));assertEquals("2027-04-04",r.fields().get("endDate"));}
    @Test void unrecognizedRangeIsProvidedNotMissing(){var r=DemandDraftFacts.extract("Thực tập từ 10/1 9h - 4/4 9h",DemandDraftFactsTest.catalog());assertFalse(r.fields().containsKey("startDate"));assertFalse(r.missing().contains("startDate"));assertFalse(r.missing().contains("endDate"));assertFalse(r.conflicts().isEmpty());}
    @Test void negativeRequirementCannotCreateMandatorySkill(){var r=DemandDraftFacts.extract("Không yêu cầu Spring Boot, không ưu tiên Docker.",DemandDraftFactsTest.catalog());assertTrue(r.required().isEmpty());assertTrue(r.preferred().isEmpty());}
    static DemandDraftAccess.Snapshot catalog(){return new DemandDraftAccess.Snapshot("synthetic-user","natural-context",List.of(new DemandDraftAccess.Choice("JAVA","Java"),new DemandDraftAccess.Choice("GIT","Git")),List.of(new DemandDraftAccess.Choice("IT","Công nghệ thông tin")),true);}
    @ParameterizedTest @ValueSource(strings={"Thực tập từ 11/1/2027 - 4/4/2027","Thực tập từ 2027-01-11 đến 2027-04-04","Ngày bắt đầu thực tập 11/1/2027 9h\nNgày kết thúc thực tập 4/4/2027 9h00"})
    void civilVariants(String source){var r=DemandDraftFacts.extract(source,catalog());assertEquals("2027-01-11",r.fields().get("startDate"));assertEquals("2027-04-04",r.fields().get("endDate"));}
    @ParameterizedTest @ValueSource(strings={"Thực tập từ 31/2/2027 đến 4/4/2027","Thực tập từ 11/1/2027 đến 4/4/2027; từ 12/1/2027 đến 5/4/2027","Thực tập từ 11/1/2027 đến 4/4/2027. Từ 12/1/2027 đến 5/4/2027","Ngày bắt đầu 11/1\nNgày bắt đầu 12/1/2027","Thực tập từ tháng sau đến tháng tư"})
    void invalidUnsupportedOrConflictingDatesAreNotAbsent(String source){var r=DemandDraftFacts.extract(source,catalog());assertFalse(r.fields().containsKey("startDate"));assertFalse(r.missing().contains("startDate"));assertFalse(r.conflicts().isEmpty());}
    @ParameterizedTest @ValueSource(strings={"hạn tuyển 5/1/2027","hạn nộp hồ sơ 5/1 9h","hạn tuyển 31/2/2027 9h","hạn tuyển 5/1/2027 25h","hạn tuyển 5/1/2027 9h hoặc 10h"})
    void invalidOrIncompleteDeadlineIsNeverGuessed(String source){var r=DemandDraftFacts.extract(source,catalog());assertFalse(r.fields().containsKey("deadline"));assertFalse(r.missing().contains("deadline"));assertFalse(r.conflicts().isEmpty());}
    @Test void requestSuggestionsDoesNotChangeExplicitGroupsOrInventThresholds(){var c=DemandDraftFactsTest.catalog();var skills=new ArrayList<>(c.skills());skills.addAll(catalog().skills());var r=DemandDraftFacts.extract(NATURAL,new DemandDraftAccess.Snapshot(c.actor(),c.contextVersion(),skills,c.majors(),true));assertEquals(List.of("SPRING_BOOT","MYSQL"),r.required().stream().map(s->s.skillCode()).toList());assertEquals(List.of("DOCKER"),r.preferred().stream().map(s->s.skillCode()).toList());assertEquals(List.of("JAVA","GIT"),r.suggestions().stream().map(s->s.code()).toList());assertTrue(r.required().stream().allMatch(s->s.minLevel()==null&&s.minYearsPractice()==null));}
    @ParameterizedTest @ValueSource(strings={"","chỉ dùng những kỹ năng tôi đã nêu","không gợi ý thêm"})
    void noRequestOrExplicitOptOutProducesNoSupplements(String command){String prefix=command.isEmpty()?"":"\nkỹ năng bạn tự gợi ý";var r=DemandDraftFacts.extract(DemandDraftFactsTest.EXAMPLE+prefix+"\n"+command,catalog());assertTrue(r.suggestions().isEmpty());assertFalse(r.fields().get("description").contains("tự gợi ý"));}
    @Test void majorAndSkillIntentAreSeparateAndNeedConfirmation(){var r=DemandDraftFacts.extract(DemandDraftFactsTest.EXAMPLE+"\ngợi ý ngành phù hợp",catalog());assertEquals(1,r.suggestions().size());assertEquals("MAJOR",r.suggestions().getFirst().kind());assertTrue(r.majorCodes().isEmpty());assertTrue(r.required().isEmpty());}
    @Test void noRandomRecommendationOrSynonymSubstitution(){var r=DemandDraftFacts.extract("Thực tập kiểm tra mẫu nước\nkỹ năng bạn tự gợi ý\ngợi ý ngành phù hợp",catalog());assertTrue(r.suggestions().isEmpty());assertTrue(r.notices().stream().anyMatch(n->n.contains("Chưa có đề xuất")));assertTrue(DemandDraftFacts.extract(NATURAL,catalog()).required().isEmpty());}
    @Test void duplicateCatalogNamesCannotProduceSupplement(){var c=catalog();var r=DemandDraftFacts.extract(NATURAL,new DemandDraftAccess.Snapshot(c.actor(),c.contextVersion(),List.of(new DemandDraftAccess.Choice("J1","Java"),new DemandDraftAccess.Choice("J2","Java")),c.majors(),false));assertTrue(r.suggestions().isEmpty());assertTrue(r.notices().stream().anyMatch(n->n.contains("1.000")));assertTrue(r.notices().stream().anyMatch(n->n.contains("phần danh mục đã đọc")));}
    @Test void statementAboutSuggestingWorkRemainsBusinessContent(){String source="Công việc: xây dựng công cụ gợi ý thêm kỹ năng phù hợp cho sinh viên.";assertEquals(source,DemandDraftText.split(source).clean());assertTrue(DemandDraftText.split(source).description().contains("xây dựng công cụ"));}
    @Test void explicitCodeUsesCatalogAndDoesNotInferLevel(){var r=DemandDraftFacts.extract("Yêu cầu SPRING_BOOT, ưu tiên DOCKER",DemandDraftFactsTest.catalog());assertEquals("SPRING_BOOT",r.required().getFirst().skillCode());assertEquals("DOCKER",r.preferred().getFirst().skillCode());assertNull(r.required().getFirst().minLevel());assertFalse(r.notices().stream().anyMatch(n->n.startsWith("Chưa tìm thấy")));}
    @ParameterizedTest @ValueSource(strings={"gemini","ollama","java"})
    void allFakeSourcesKeepFactsAndExcludeCatalogFromPrompt(String provider)throws Exception{
        var access=org.mockito.Mockito.mock(DemandDraftAccess.class);var actor=org.mockito.Mockito.mock(org.springframework.security.core.Authentication.class);var scope=new DemandDraftModels.Scope("synthetic-school","synthetic-term","v1","v1",null,null);org.mockito.Mockito.when(access.load(actor,"synthetic-org",scope)).thenReturn(catalog());
        var env=vn.utbridora.auth.ai.AiTestConnections.environment().withProperty("app.ai.task-planner.provider",provider.equals("ollama")?"ollama":"gemini");
        if(provider.equals("ollama"))env.withProperty("app.ai.connection.ollama-enabled","true").withProperty("app.ai.connection.ollama-measured-ms","100");
        var calls=new java.util.concurrent.atomic.AtomicInteger();
        var connection=provider.equals("java")?vn.utbridora.auth.ai.AiTestConnections.disabled():vn.utbridora.auth.ai.AiTestConnections.create(env,(request,budget)->{
            calls.incrementAndGet();var data=new StringBuilder();request.bodyPublisher().orElseThrow().subscribe(new java.util.concurrent.Flow.Subscriber<java.nio.ByteBuffer>(){public void onSubscribe(java.util.concurrent.Flow.Subscription s){s.request(Long.MAX_VALUE);}public void onNext(java.nio.ByteBuffer b){data.append(java.nio.charset.StandardCharsets.UTF_8.decode(b));}public void onError(Throwable e){throw new AssertionError(e);}public void onComplete(){}});
            assertFalse(data.toString().contains("synthetic-school"));assertFalse(data.toString().contains("natural-context"));assertFalse(data.toString().contains("Công nghệ thông tin"));assertFalse(data.toString().contains("tự gợi ý"));
            String content="{\"title\":\"Backend Java\",\"phrasing\":{\"description\":\"FORMAL\"}}";
            return provider.equals("ollama")?new vn.utbridora.auth.ai.AiConnection.WireResponse(200,tools.jackson.databind.json.JsonMapper.builder().build().writeValueAsString(Map.of("message",Map.of("content",DemandDraftServiceTest.referenceFixture(request,content))))):DemandDraftServiceTest.wire(request,content);
        });
        var response=new DemandDraftService(access,connection).preview(actor,"synthetic-org",new DemandDraftModels.Request(scope,NATURAL));
        assertEquals(provider.equals("java")?"local-java":provider,response.mode());assertEquals(provider.equals("java")?0:1,calls.get());assertEquals("2027-01-10",response.fields().get("startDate"));assertEquals(2,response.suggestions().size());assertFalse(response.fields().get("description").contains("tự gợi ý"));assertEquals(1,response.fields().get("description").split("12 tuần",-1).length-1);
    }
    @Test void exportActualJavaSamplesForBrowser()throws Exception{
        var access=org.mockito.Mockito.mock(DemandDraftAccess.class);var actor=org.mockito.Mockito.mock(org.springframework.security.core.Authentication.class);var scope=new DemandDraftModels.Scope("s","t","v1","v1",null,null);org.mockito.Mockito.when(access.load(actor,"o",scope)).thenReturn(catalog());var service=new DemandDraftService(access,vn.utbridora.auth.ai.AiTestConnections.disabled());
        var samples=new LinkedHashMap<String,DemandDraftModels.Response>();samples.put("natural",service.preview(actor,"o",new DemandDraftModels.Request(scope,NATURAL)));samples.put("both",service.preview(actor,"o",new DemandDraftModels.Request(scope,NATURAL+"\ngợi ý ngành phù hợp")));samples.put("empty",service.preview(actor,"o",new DemandDraftModels.Request(scope,"Tuyển thực tập sinh")));samples.put("invalid",service.preview(actor,"o",new DemandDraftModels.Request(scope,NATURAL.replace("10/1/2027","31/2/2027"))));
        var dir=java.nio.file.Path.of("target","g3a3-fixture");java.nio.file.Files.createDirectories(dir);java.nio.file.Files.writeString(dir.resolve("samples.json"),tools.jackson.databind.json.JsonMapper.builder().build().writeValueAsString(samples));
    }
}
