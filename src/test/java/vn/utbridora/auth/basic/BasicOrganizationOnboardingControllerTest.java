package vn.utbridora.auth.basic;

import java.util.*;
import org.junit.jupiter.api.*;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.test.web.servlet.*;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import tools.jackson.databind.json.JsonMapper;
import vn.utbridora.auth.api.ApiErrorHandler;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.onboarding.*;
import vn.utbridora.auth.operations.*;
import vn.utbridora.auth.security.AppPrincipal;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;

/** HTTP schema/normalization/limits mapping with mocked application services, without DB or mail. */
class BasicOrganizationOnboardingControllerTest {
    private final OnboardingIdentity identities = mock(OnboardingIdentity.class);
    private final OnboardingLimits limits = mock(OnboardingLimits.class);
    private final JsonMapper json = JsonMapper.builder().build();
    private MockMvc mvc;
    @BeforeEach void setup() {
        mvc = MockMvcBuilders.standaloneSetup(new OrganizationOnboardingController(identities, limits,
                mock(OrganizationApplications.class), mock(OrganizationChecks.class)))
                .setControllerAdvice(new OperationErrors(mock(AuditService.class)), new ApiErrorHandler()).build();
    }
    private MvcResult postJson(String path, String body) throws Exception {
        return mvc.perform(post("/api/v1/onboarding" + path).contentType(MediaType.APPLICATION_JSON).content(body)).andReturn();
    }
    @Test void ORG_REGISTER_05_normalizesEmailAndAppliesIpAndEmailLimits() throws Exception {
        when(identities.issue("tester@example.test", null, false)).thenReturn(OnboardingIdentity.ACCEPTED);
        var result = postJson("/registrations", "{\"email\":\" Tester@Example.Test \"}");
        assertEquals(202, result.getResponse().getStatus());
        assertEquals(OnboardingIdentity.ACCEPTED.get("message"), json.readTree(result.getResponse().getContentAsString()).get("message").asString());
        var order = inOrder(limits, identities);
        order.verify(limits).consume(argThat(ls -> ls.size() == 2 && ls.contains(new OnboardingLimits.Limit("org-register-email:tester@example.test", 3, 86400))));
        order.verify(identities).issue("tester@example.test", null, false);
    }
    @ParameterizedTest @ValueSource(strings = {"{}", "{\"email\":\"\"}", "{\"email\":\"invalid\"}",
            "{\"email\":1}", "{\"email\":null}", "{\"email\":\"a@example.test\",\"role\":\"ADMIN\"}", "{broken"})
    void ORG_REGISTER_03_04_invalidSchemaDoesNotIssueMail(String body) throws Exception {
        var result = postJson("/registrations", body); assertEquals(400, result.getResponse().getStatus());
        assertEquals("SCHEMA_VALIDATION", json.readTree(result.getResponse().getContentAsString()).get("errorCode").asString());
        verifyNoInteractions(identities, limits);
    }
    @Test void ORG_REGISTER_06_rateLimitReturnsRetryAfterWithoutIssuing() throws Exception {
        doThrow(new OperationFailure(429, "RATE_LIMITED", "Wait", 10)).when(limits).consume(anyList());
        var result = postJson("/registrations", "{\"email\":\"tester@example.test\"}");
        assertEquals(429, result.getResponse().getStatus()); assertEquals("10", result.getResponse().getHeader("Retry-After"));
        verifyNoInteractions(identities);
    }
    @Test void resendUsesSameAcceptedContractAndResendFlag() throws Exception {
        when(identities.issue("tester@example.test", null, true)).thenReturn(OnboardingIdentity.ACCEPTED);
        assertEquals(202, postJson("/email-verifications/resend", "{\"email\":\"tester@example.test\"}").getResponse().getStatus());
        verify(identities).issue("tester@example.test", null, true);
    }
    @Test void ORG_VERIFY_02_newAccountPreservesPasswordAndNormalizesDisplayName() throws Exception {
        String password = "  Test-Password-2026  ";
        String body = json.writeValueAsString(Map.of("token", "v".repeat(43), "displayName", " Test User ", "newPassword", password));
        when(identities.accept(any(), isNull())).thenReturn(Map.of("message", "Email verified"));
        assertEquals(200, postJson("/email-verifications/accept", body).getResponse().getStatus());
        verify(identities).accept(argThat(in -> in.get("token").asString().equals("v".repeat(43))
                && in.get("displayName").asString().equals("Test User") && in.get("newPassword").asString().equals(password)), isNull());
    }
    @Test void ORG_VERIFY_05_existingAccountPassesAuthenticatedPrincipalAndNullCredentials() throws Exception {
        var auth = UsernamePasswordAuthenticationToken.authenticated(new AppPrincipal("test-user", "tester@example.test", null, 1, List.of()), null, List.of());
        var result = mvc.perform(post("/api/v1/onboarding/email-verifications/accept").principal(auth).contentType(MediaType.APPLICATION_JSON)
                .content("{\"token\":\"" + "v".repeat(43) + "\",\"displayName\":null,\"newPassword\":null}")).andReturn();
        assertEquals(200, result.getResponse().getStatus());
        verify(identities).accept(argThat(in -> in.get("displayName").isNull() && in.get("newPassword").isNull()), eq(auth));
    }
    @ParameterizedTest @ValueSource(strings = {"{}", "{\"token\":\"short\",\"displayName\":null,\"newPassword\":null}",
            "{\"token\":null,\"displayName\":null,\"newPassword\":null}"})
    void ORG_VERIFY_01_missingOrMalformedTokenCannotReachIdentityService(String body) throws Exception {
        assertEquals(400, postJson("/email-verifications/accept", body).getResponse().getStatus()); verifyNoInteractions(identities, limits);
    }
    @Test void ORG_VERIFY_07_expiredTokenRetainsBusinessErrorStatus() throws Exception {
        when(identities.accept(any(), any())).thenThrow(new OperationFailure(422, "TOKEN_INVALID", "Invalid token", null));
        var result = postJson("/email-verifications/accept", "{\"token\":\"" + "v".repeat(43) + "\",\"displayName\":null,\"newPassword\":null}");
        assertEquals(422, result.getResponse().getStatus());
        assertEquals("TOKEN_INVALID", json.readTree(result.getResponse().getContentAsString()).get("errorCode").asString());
    }
}
