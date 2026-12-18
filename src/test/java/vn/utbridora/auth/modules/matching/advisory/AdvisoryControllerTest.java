package vn.utbridora.auth.modules.matching.advisory;

import org.junit.jupiter.api.*;
import org.springframework.test.web.servlet.*;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.operations.OperationErrors;
import vn.utbridora.auth.modules.matching.api.AdvisoryController;
import vn.utbridora.auth.modules.matching.api.AdvisoryNoStoreFilter;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class AdvisoryControllerTest {
    final String id="a17e2026-1121-4000-8000-000000000001";MockMvc mvc;
    @BeforeEach void setup() {mvc=MockMvcBuilders.standaloneSetup(new AdvisoryController())
        .addFilters(new AdvisoryNoStoreFilter()).setControllerAdvice(new OperationErrors(mock(AuditService.class))).build();}
    @Test void oldCreateRequestIsTerminalWithoutJobOrLocation() throws Exception {
        mvc.perform(post("/api/v1/matching/runs/"+id+"/advisories").servletPath("/api/v1/matching/runs/"+id+"/advisories").header("Idempotency-Key",id).contentType("application/json").content("{\"expectedDemandVersion\":1,\"expectedCriteriaVersion\":1,\"expectedProfileSnapshotVersion\":\""+"a".repeat(64)+"\"}"))
            .andExpect(status().isGone()).andExpect(header().doesNotExist("Location"))
            .andExpect(header().string("Cache-Control","no-store")).andExpect(jsonPath("$.errorCode").value("AI_ADVISORY_RETIRED"))
            .andExpect(jsonPath("$.advisoryId").doesNotExist()).andExpect(jsonPath("$.requestId").isNotEmpty());
    }
    @Test void legacyPayloadCannotReactivateRetiredFeature() throws Exception {
        mvc.perform(post("/api/v1/matching/runs/"+id+"/advisories").header("Idempotency-Key",id).contentType("application/json").content("{\"expectedDemandVersion\":1,\"expectedCriteriaVersion\":1,\"expectedProfileSnapshotVersion\":\"hash\",\"actorId\":\"attacker\"}"))
            .andExpect(status().isGone()).andExpect(jsonPath("$.errorCode").value("AI_ADVISORY_RETIRED"));
    }
    @Test void oldItemsDoNotExposeStoredScoresOrCandidates() throws Exception {
        mvc.perform(get("/api/v1/matching/advisories/"+id+"/items").servletPath("/api/v1/matching/advisories/"+id+"/items").param("page","0","1").param("sort","semanticScore"))
            .andExpect(status().isGone()).andExpect(header().string("Cache-Control","no-store"))
            .andExpect(jsonPath("$.errorCode").value("AI_ADVISORY_RETIRED")).andExpect(jsonPath("$.content").doesNotExist());
    }
    @Test void malformedBodyDoesNotReachOldRequestParser() throws Exception {
        mvc.perform(post("/api/v1/matching/runs/"+id+"/advisories").header("Idempotency-Key",id).contentType("application/json").content("{invalid-json"))
            .andExpect(status().isGone()).andExpect(jsonPath("$.errorCode").value("AI_ADVISORY_RETIRED"));
    }
    @Test void metadataReturnsRetirementWithoutAnyDataDependency() throws Exception {
        mvc.perform(get("/api/v1/matching/advisories/"+id).servletPath("/api/v1/matching/advisories/"+id)).andExpect(status().isGone())
            .andExpect(jsonPath("$.errorCode").value("AI_ADVISORY_RETIRED"))
            .andExpect(header().string("Cache-Control","no-store")).andExpect(jsonPath("$.versions").doesNotExist());
    }
}
