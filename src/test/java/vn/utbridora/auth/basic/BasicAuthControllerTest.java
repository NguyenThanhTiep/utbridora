package vn.utbridora.auth.basic;

import java.util.*;
import java.util.stream.Stream;
import org.junit.jupiter.api.*;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.*;
import org.springframework.http.MediaType;
import org.springframework.mail.MailSendException;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.authentication.*;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.session.SessionAuthenticationStrategy;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.*;
import org.springframework.test.web.servlet.*;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import tools.jackson.databind.json.JsonMapper;
import vn.utbridora.auth.api.*;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.authorization.EffectivePermissionService;
import vn.utbridora.auth.core.AccountService;
import vn.utbridora.auth.organization.*;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.tokens.AccountTokenService;
import vn.utbridora.auth.user.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;

/** Real MVC binding/validation/advice; dependencies are mocks. No security filter chain or DB. */
class BasicAuthControllerTest {
    private final AuthenticationManager manager = mock(AuthenticationManager.class);
    private final SecurityContextRepository contexts = mock(SecurityContextRepository.class);
    private final AccountService accounts = mock(AccountService.class);
    private final UserRepository users = mock(UserRepository.class);
    private final MembershipRepository memberships = mock(MembershipRepository.class);
    private final AccountTokenService tokens = mock(AccountTokenService.class);
    private final AuditService audit = mock(AuditService.class);
    private final EffectivePermissionService permissions = mock(EffectivePermissionService.class);
    private final SessionAuthenticationStrategy strategy = mock(SessionAuthenticationStrategy.class);
    private final AppPrincipal principal = new AppPrincipal("test-user", "tester@example.test", null, 7, List.of());
    private final Authentication auth = UsernamePasswordAuthenticationToken.authenticated(principal, null, List.of());
    private final JsonMapper json = JsonMapper.builder().build();
    private MockMvc mvc;

    @BeforeEach void setup() {
        mvc = MockMvcBuilders.standaloneSetup(new AuthController(manager, contexts,
                new HttpSessionCsrfTokenRepository(), accounts, users, memberships, tokens, audit, permissions, strategy))
                .setControllerAdvice(new ApiErrorHandler()).build();
    }
    @AfterEach void cleanup() { SecurityContextHolder.clearContext(); }
    private MvcResult postJson(String path, Object body) throws Exception {
        return mvc.perform(post("/api/v1/auth" + path).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(body))).andReturn();
    }
    private void error(MvcResult result, int status, String code) throws Exception {
        assertEquals(status, result.getResponse().getStatus());
        assertEquals(code, json.readTree(result.getResponse().getContentAsString()).get("error").asString());
    }
    private void userView() {
        var user = new UserAccount(); user.id = principal.userId(); user.email = principal.getUsername();
        user.displayName = "Test User"; user.passwordHash = "must-never-be-returned";
        when(users.findById(user.id)).thenReturn(Optional.of(user));
        var member = new Membership(); member.userId = user.id; member.role = Role.STUDENT; member.organizationId = "school-test";
        when(memberships.findByUserIdAndActiveTrue(user.id)).thenReturn(List.of(member));
    }

    @Test void AUTH_LOGIN_05_validLoginNormalizesEmailSavesSessionAndReturnsOnlyPublicUserData() throws Exception {
        userView(); when(manager.authenticate(any())).thenReturn(auth);
        var result = postJson("/login", Map.of("email", "Tester@Example.Test", "password", "Test-Password-2026"));
        assertEquals(200, result.getResponse().getStatus());
        var body = json.readTree(result.getResponse().getContentAsString());
        assertEquals(Set.of("userId", "email", "displayName", "memberships"), body.propertyNames());
        assertEquals("school-test", body.get("memberships").get(0).get("organizationId").asString());
        verify(manager).authenticate(argThat(a -> a.getName().equals("tester@example.test")
                && a.getCredentials().equals("Test-Password-2026")));
        var order = inOrder(accounts, strategy, contexts);
        order.verify(accounts).successfulLogin(principal);
        order.verify(strategy).onAuthentication(eq(auth), any(), any());
        order.verify(contexts).saveContext(argThat(c -> c.getAuthentication() == auth), any(), any());
        assertNotNull(result.getRequest().getSession(false));
        assertNotNull(new HttpSessionCsrfTokenRepository().loadToken(result.getRequest()));
    }
    static Stream<Arguments> invalidLogin() {
        return Stream.of(Arguments.of("", "valid-password"), Arguments.of("invalid", "valid-password"),
                Arguments.of("tester@example.test", ""), Arguments.of("a".repeat(250) + "@example.test", "valid-password"));
    }
    @ParameterizedTest @MethodSource("invalidLogin")
    void AUTH_LOGIN_02_03_04_invalidFieldsDoNotAuthenticate(String email, String password) throws Exception {
        error(postJson("/login", Map.of("email", email, "password", password)), 400, "INVALID_REQUEST");
        verifyNoInteractions(manager, accounts, contexts);
    }
    @ParameterizedTest @ValueSource(strings = {"bad", "locked", "disabled"})
    void AUTH_LOGIN_06_07_unavailableAccountsUseSameGenericResponse(String reason) throws Exception {
        AuthenticationException failure = switch (reason) {
            case "locked" -> new LockedException("private lock detail");
            case "disabled" -> new DisabledException("private status detail");
            default -> new BadCredentialsException("private credential detail");
        };
        when(manager.authenticate(any())).thenThrow(failure);
        var result = postJson("/login", Map.of("email", "tester@example.test", "password", "wrong-password"));
        error(result, 401, "INVALID_CREDENTIALS");
        assertEquals("Invalid credentials or account unavailable", json.readTree(result.getResponse().getContentAsString()).get("message").asString());
        verify(accounts).failedLogin("tester@example.test");
        verify(audit).write(null, "LOGIN", "user", null, "FAILURE");
        verifyNoInteractions(contexts, strategy);
    }
    @Test void AUTH_LOGIN_longUtf8PasswordIsRejectedBeforeAuthentication() throws Exception {
        error(postJson("/login", Map.of("email", "tester@example.test", "password", "界".repeat(25))), 401, "INVALID_CREDENTIALS");
        verifyNoInteractions(manager, contexts);
    }
    @Test void AUTH_LOGIN_raceWithAccountRevocationCannotSaveSession() throws Exception {
        when(manager.authenticate(any())).thenReturn(auth);
        doThrow(new CredentialsExpiredException("revoked")).when(accounts).successfulLogin(principal);
        error(postJson("/login", Map.of("email", "tester@example.test", "password", "Test-Password-2026")), 401, "INVALID_CREDENTIALS");
        verifyNoInteractions(contexts, strategy);
    }
    @ParameterizedTest @ValueSource(strings = {"known@example.test", "unknown@example.test"})
    void AUTH_FORGOT_04_05_recoveryResponseDoesNotDiscloseAccountExistence(String email) throws Exception {
        var result = postJson("/password/forgot", Map.of("email", email));
        assertEquals(200, result.getResponse().getStatus());
        assertEquals("If the address exists, a reset email will be sent", json.readTree(result.getResponse().getContentAsString()).get("message").asString());
        verify(tokens).forgotPassword(email);
    }
    @Test void AUTH_FORGOT_mailFailurePreservesGenericResponse() throws Exception {
        doThrow(new MailSendException("synthetic unavailable")).when(tokens).forgotPassword(anyString());
        assertEquals(200, postJson("/password/forgot", Map.of("email", "tester@example.test")).getResponse().getStatus());
    }
    @ParameterizedTest @ValueSource(strings = {"", "not-email"})
    void AUTH_FORGOT_02_03_invalidEmailDoesNotInvokeRecovery(String email) throws Exception {
        error(postJson("/password/forgot", Map.of("email", email)), 400, "INVALID_REQUEST"); verifyNoInteractions(tokens);
    }
    @Test void AUTH_RESET_08_validResetForwardsExactTokenAndPassword() throws Exception {
        assertEquals(200, postJson("/password/reset", Map.of("token", "synthetic-reset-token", "newPassword", "Test-Password-2026")).getResponse().getStatus());
        verify(tokens).resetPassword("synthetic-reset-token", "Test-Password-2026");
        verifyNoInteractions(manager, contexts);
    }
    @ParameterizedTest @ValueSource(strings = {"", "xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"})
    void AUTH_RESET_01_missingOrOversizedTokenIsRejected(String token) throws Exception {
        error(postJson("/password/reset", Map.of("token", token, "newPassword", "Test-Password-2026")), 400, "INVALID_REQUEST"); verifyNoInteractions(tokens);
    }
    @Test void AUTH_RESET_09_expiredTokenReturns400() throws Exception {
        doThrow(new IllegalArgumentException("Invalid or expired token")).when(tokens).resetPassword(anyString(), anyString());
        error(postJson("/password/reset", Map.of("token", "expired-fixture", "newPassword", "Test-Password-2026")), 400, "INVALID_REQUEST");
    }
    @Test void AUTH_ACTIVATE_07_legacyInvitationForwardsExactFields() throws Exception {
        assertEquals(200, postJson("/invitations/accept", Map.of("token", "invitation-fixture", "displayName", "Test User", "password", "Test-Password-2026")).getResponse().getStatus());
        verify(tokens).acceptInvitation("invitation-fixture", "Test User", "Test-Password-2026");
    }
    @ParameterizedTest @ValueSource(strings = {"", "   "})
    void AUTH_ACTIVATE_03_04_blankNameDoesNotActivate(String name) throws Exception {
        error(postJson("/invitations/accept", Map.of("token", "fixture", "displayName", name, "password", "Test-Password-2026")), 400, "INVALID_REQUEST"); verifyNoInteractions(tokens);
    }
    @Test void AUTH_ACTIVATE_08_expiredInvitationReturns400() throws Exception {
        doThrow(new IllegalArgumentException("Invalid or expired token")).when(tokens).acceptInvitation(anyString(), anyString(), anyString());
        error(postJson("/invitations/accept", Map.of("token", "expired-fixture", "displayName", "Test User", "password", "Test-Password-2026")), 400, "INVALID_REQUEST");
    }
    @Test void AUTH_SESSION_01_meReturnsAuthenticatedUser() throws Exception {
        userView(); var result = mvc.perform(get("/api/v1/auth/me").principal(auth)).andReturn();
        assertEquals(200, result.getResponse().getStatus());
        assertEquals(principal.userId(), json.readTree(result.getResponse().getContentAsString()).get("userId").asString());
    }
    @Test void AUTH_SESSION_02_logoutInvalidatesSessionAndClearsContext() throws Exception {
        var session = new MockHttpSession(); SecurityContextHolder.getContext().setAuthentication(auth);
        assertEquals(200, mvc.perform(post("/api/v1/auth/logout").principal(auth).session(session)).andReturn().getResponse().getStatus());
        assertTrue(session.isInvalid()); assertNull(SecurityContextHolder.getContext().getAuthentication());
        verify(audit).write(principal.userId(), "LOGOUT", "user", principal.userId(), "SUCCESS");
    }
    @Test void AUTH_SESSION_activityWithoutSessionReturnsExpired() throws Exception {
        error(mvc.perform(get("/api/v1/auth/activity").principal(auth)).andReturn(), 401, "SESSION_EXPIRED");
    }
    @Test void csrfExposesConfiguredHeaderAndToken() throws Exception {
        var result = mvc.perform(get("/api/v1/auth/csrf").requestAttr("_csrf", new DefaultCsrfToken("X-CSRF-TOKEN", "_csrf", "fixture"))).andReturn();
        assertEquals(200, result.getResponse().getStatus());
        assertEquals("fixture", json.readTree(result.getResponse().getContentAsString()).get("token").asString());
    }
    @Test void malformedJsonReturnsSafe400() throws Exception {
        error(mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON).content("{broken")).andReturn(), 400, "INVALID_REQUEST");
        verifyNoInteractions(manager, tokens);
    }
}
