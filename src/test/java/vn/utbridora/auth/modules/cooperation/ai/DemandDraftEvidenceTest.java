package vn.utbridora.auth.modules.cooperation.ai;

import java.util.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import tools.jackson.databind.json.JsonMapper;
import vn.utbridora.auth.ai.AiTestConnections;
import static org.junit.jupiter.api.Assertions.*;

class DemandDraftEvidenceTest {
    private static final JsonMapper JSON=JsonMapper.builder().build();
    private static final String SAFE="Thực tập Kỹ thuật sản xuất tại Huế. Công việc: kiểm tra mẫu. Yêu cầu: biết Python.";
    private static final Map<String,String> FACTS=Map.of("title","Thực tập Kỹ thuật sản xuất");
    private final DemandDraftEvidence evidence=new DemandDraftEvidence(SAFE,FACTS,"scope-a");

    @Test void referencesReconstructExactEvidenceAndOptionalFieldsMayBeAbsentOrNull() {
        var reply=reply(evidence);
        reply.put("workContent","workContent-1");
        reply.putNull("description");
        var picked=evidence.resolve(reply);
        assertNull(picked.issue());
        assertEquals("Kỹ thuật sản xuất",picked.content().path("title").asString());
        assertEquals("kiểm tra mẫu",picked.content().path("workContent").asString());
        assertFalse(picked.content().has("description"));
        assertNull(DemandDraftService.validationFailure(picked.content(),SAFE,FACTS));
    }

    @ParameterizedTest @ValueSource(strings={"Giám sát mẫu","KIỂM TRA MẪU","kiểm  tra mẫu","kiểm tra mẫu!"})
    void validTitleCannotHideRephrasedOptionalEvidence(String bad) {
        var object=JSON.createObjectNode().put("title","Kỹ thuật sản xuất").put("workContent",bad);
        assertEquals("GROUNDING_FAILED",DemandDraftService.validationFailure(object,SAFE,FACTS));
        assertEquals(new DemandDraftService.GroundingIssue("workContent","EXCERPT_NOT_IN_SOURCE"),
            DemandDraftService.groundingIssue(object,SAFE));
        var wire=reply(evidence).put("workContent",bad);
        assertEquals("UNKNOWN_REFERENCE",evidence.resolve(wire).issue());
    }

    @Test void redactedEvidenceIsNeitherSelectableNorAllowedAfterResolution() {
        String text=SAFE+" Công việc: [ĐÃ ẨN].";
        var catalog=new DemandDraftEvidence(text,FACTS,"scope-a");
        assertFalse(JSON.valueToTree(catalog.schema(FACTS)).path("properties").has("description"));
        assertEquals("UNKNOWN_REFERENCE",catalog.resolve(reply(catalog).put("workContent","workContent-2")).issue());
        var node=JSON.createObjectNode().put("title","Kỹ thuật sản xuất").put("workContent","[ĐÃ ẨN]");
        assertEquals(new DemandDraftService.GroundingIssue("workContent","REDACTED_EXCERPT"),
            DemandDraftService.groundingIssue(node,text));
    }

    @Test void wrongFieldOutOfRangeAndRepeatedReferencesFail() {
        assertEquals("UNKNOWN_REFERENCE",evidence.resolve(reply(evidence).put("workContent","workContent-99")).issue());
        assertEquals("WRONG_FIELD",evidence.resolve(reply(evidence).put("workContent","candidateRequirements-1")).issue());
        assertEquals("DUPLICATE_REFERENCE",evidence.resolve(reply(evidence).put("workContent","title-1")).issue());
        assertEquals("UNEXPECTED_FIELD",evidence.resolve(reply(evidence).put("quantity","20")).issue());
    }

    @Test void sourceVersionBindsBothSourceAndContext() {
        var changedText=new DemandDraftEvidence(SAFE+" Hỗ trợ bữa trưa.",FACTS,"scope-a");
        var changedScope=new DemandDraftEvidence(SAFE,FACTS,"scope-b");
        assertEquals("SOURCE_VERSION_MISMATCH",changedText.resolve(reply(evidence)).issue());
        assertEquals("SOURCE_VERSION_MISMATCH",changedScope.resolve(reply(evidence)).issue());
        assertNull(new DemandDraftEvidence(SAFE,FACTS,"scope-a").resolve(reply(evidence)).issue());
    }

    @Test void missingEligibleTitleDoesNotSpendProviderBudget() {
        var scenario=new DemandDraftServiceTest();
        scenario.allowed();
        var service=scenario.service((request,max)->{throw new AssertionError("No evidence must not call provider");});
        var response=service.preview(scenario.auth,scenario.org,new DemandDraftModels.Request(scenario.scope,"Cần tuyển 2 sinh viên."));
        assertEquals("local-java",response.mode());
        assertEquals("NO_EVIDENCE",response.status());
        assertEquals("2",response.fields().get("quantity"));
    }

    @Test void providerUsesStructuredChoiceAndSharedDuplicateAndQuotaGuards() {
        var scenario=new DemandDraftServiceTest();
        scenario.allowed();
        var connection=AiTestConnections.create(AiTestConnections.environment().withProperty("app.ai.connection.project-rpm","1"),(request,max)->{
            scenario.calls.incrementAndGet();
            return DemandDraftServiceTest.wire(request,"{\"title\":\"Backend Java\",\"phrasing\":{\"title\":\"RECRUITMENT\"}}");
        });
        var service=new DemandDraftService(scenario.access,connection);
        var response=service.preview(scenario.auth,scenario.org,scenario.request);
        assertEquals("gemini",response.mode());
        assertEquals("SUCCESS",response.status());
        assertEquals("Tuyển dụng: Backend Java",response.fields().get("title"));
        assertEquals("20",response.fields().get("quantity"));
        assertEquals("DUPLICATE",service.preview(scenario.auth,scenario.org,scenario.request).status());
        var newer=new DemandDraftModels.Request(scenario.scope,scenario.request.description()+" Công việc: đọc log.");
        assertEquals("QUOTA",service.preview(scenario.auth,scenario.org,newer).status());
        assertEquals(1,scenario.calls.get());
    }

    private static tools.jackson.databind.node.ObjectNode reply(DemandDraftEvidence source) {
        var props=JSON.valueToTree(source.schema(FACTS)).path("properties");
        String version=props.path("sourceVersion").path("enum").get(0).asString();
        return JSON.createObjectNode().put("sourceVersion",version).put("title","title-1");
    }
}

