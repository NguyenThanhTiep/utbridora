package vn.utbridora.auth.dataflow;

import jakarta.servlet.http.HttpServletResponse;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextImpl;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.csrf.CsrfFilter;
import org.springframework.security.web.csrf.HttpSessionCsrfTokenRepository;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.contracts.placement.PlacementReadPort;
import vn.utbridora.auth.modules.internship.infrastructure.CaseRuntime;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.security.SessionActivity;
import vn.utbridora.auth.user.AccountStatus;
import vn.utbridora.auth.user.Role;
import vn.utbridora.auth.user.UserAccount;
import vn.utbridora.auth.user.UserRepository;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class DataflowScopeAdapterTest {
    private static final Instant NOW = Instant.parse("2026-12-24T14:00:00Z");
    private static final UUID A = id(1), B = id(2), CASE = id(3), SCHOOL = id(4);
    private static final UUID ENTERPRISE = id(5), TERM = id(6), PLACEMENT = id(7);
    private static final LocalDate WEEK = LocalDate.parse("2026-12-21");
    private static final String READ = "t3:workspace:read";

    private final UserRepository users = mock(UserRepository.class);
    private final AuthorizationPolicy authority = mock(AuthorizationPolicy.class);
    private final CaseRuntime cases = mock(CaseRuntime.class);
    private final PlacementReadPort placements = mock(PlacementReadPort.class);
    private final DataflowScopeAdapter adapter = new DataflowScopeAdapter(new HttpSessionSecurityContextRepository(),
            users, authority, cases, placements, Clock.fixed(NOW, ZoneOffset.UTC));
    private final AppPrincipal principal = new AppPrincipal(A.toString(), "synthetic@example.invalid", null, 7, List.of());
    private final UsernamePasswordAuthenticationToken actor = UsernamePasswordAuthenticationToken.authenticated(principal, null, List.of());
    private final UserAccount account = new UserAccount();
    private final MockHttpSession session = new MockHttpSession();

    @BeforeEach
    void seedCurrentScope() {
        account.id = A.toString();
        account.email = "synthetic@example.invalid";
        account.displayName = "same-synthetic-name";
        account.status = AccountStatus.ACTIVE;
        account.securityVersion = 7;
        session.setMaxInactiveInterval(300);
        SessionActivity.mark(session, NOW);
        session.setAttribute(HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY,
                new SecurityContextImpl(actor));
        when(users.findById(A.toString())).thenReturn(Optional.of(account));
        when(authority.isSelf(actor, A.toString())).thenReturn(true);
        when(authority.holdOrganization(actor, SCHOOL.toString(), Role.STUDENT, READ))
                .thenReturn(true);
        when(cases.read(CASE)).thenReturn(caseFor(A));
        when(placements.readCurrentForGuard(PLACEMENT.toString()))
                .thenReturn(Optional.of(placementFor(A, SCHOOL, ENTERPRISE, TERM, "ACTIVE")));
    }

    @Test
    void usesOnlySessionActorAndServerScopeDespiteSpoofedHeaders() {
        var request = request("GET");
        request.addHeader("X-Subject-Id", B.toString());
        request.addHeader("X-Role", "ADMIN");
        request.addHeader("X-School-Id", id(100).toString());
        request.addHeader("X-Enterprise-Id", id(101).toString());
        request.addHeader("Authorization", "Bearer synthetic-service");
        var scope = adapter.resolve(request, requested());
        assertEquals(new DataflowScopeAdapter.VerifiedScope(A, CASE, TERM, SCHOOL, ENTERPRISE, WEEK, NOW), scope);
        verify(users).findById(A.toString());
        verify(users, never()).findById(B.toString());
    }

    @Test
    void readPermissionDoesNotImplySubmissionWrite() {
        var denied = assertThrows(OperationFailure.class,
                () -> adapter.resolveSubmissionProof(request("POST"), requested()));
        assertEquals(404, denied.status);
        verify(authority).holdOrganization(actor, SCHOOL.toString(), Role.STUDENT,
                "internship:student:submission_write");
    }

    @Test
    void explicitCurrentSubmissionPermissionProducesWriteProof() {
        when(authority.holdOrganization(actor, SCHOOL.toString(), Role.STUDENT,
                "internship:student:submission_write")).thenReturn(true);
        assertEquals(A, adapter.resolveSubmissionProof(request("POST"), requested()).scope().subjectId());
        verify(authority).holdOrganization(actor, SCHOOL.toString(), Role.STUDENT,
                "internship:student:submission_write");
    }



    @Test
    void hidesOtherStudentsCaseRegardlessOfSharedDisplayIdentity() {
        when(cases.read(CASE)).thenReturn(caseFor(B));
        var request = request("GET");
        request.addHeader("X-Student-Name", account.displayName);
        request.addHeader("X-Subject-Id", B.toString());
        assertDenied(404, request, requested());
        verifyNoInteractions(placements);
        verify(users, never()).findById(B.toString());
    }

    @ParameterizedTest
    @ValueSource(strings = {"school", "enterprise", "term", "unknown-student", "revoked", "absent", "failure"})
    void failsClosedWhenPlacementAuthorityCannotBeVerified(String kind) {
        if (kind.equals("failure")) {
            when(placements.readCurrentForGuard(PLACEMENT.toString())).thenThrow(new IllegalStateException("synthetic internal detail"));
        } else {
            var placement = placementFor(kind.equals("unknown-student") ? B : A,
                    kind.equals("school") ? id(20) : SCHOOL, kind.equals("enterprise") ? id(21) : ENTERPRISE,
                    kind.equals("term") ? id(22) : TERM, kind.equals("revoked") ? "CANCELLED" : "ACTIVE");
            when(placements.readCurrentForGuard(PLACEMENT.toString()))
                    .thenReturn(kind.equals("absent") ? Optional.empty() : Optional.of(placement));
        }
        assertDenied(List.of("absent", "failure").contains(kind) ? 503 : 404, request("GET"), requested());
        verify(placements).readCurrentForGuard(PLACEMENT.toString());
    }

    @ParameterizedTest
    @ValueSource(strings = {"locked", "disabled", "version", "no-session", "no-auth", "idle", "unknown-account"})
    void rejectsUnavailableOrRevokedSessionBeforeCaseLookup(String reason) {
        var request = request("GET");
        switch (reason) {
            case "locked" -> account.lockedUntil = NOW.plusSeconds(10);
            case "disabled" -> account.status = AccountStatus.SUSPENDED;
            case "version" -> account.securityVersion++;
            case "no-session" -> request.setSession(null);
            case "no-auth" -> session.removeAttribute(HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY);
            case "idle" -> SessionActivity.mark(session, NOW.minusSeconds(301));
            case "unknown-account" -> when(users.findById(A.toString())).thenReturn(Optional.empty());
        }
        assertDenied(401, request, requested());
        verifyNoInteractions(cases, placements);
    }

    @Test
    void resolvesAgainAfterGrantRevocationAndRejectsWrongBusinessWeek() {
        var request = request("GET");
        assertEquals(A, adapter.resolve(request, requested()).subjectId());
        assertDenied(422, request, new DataflowScopeAdapter.RequestedScope(CASE, WEEK.plusDays(1)));
        assertDenied(422, request, new DataflowScopeAdapter.RequestedScope(CASE, WEEK.plusWeeks(5)));
        when(authority.holdOrganization(actor, SCHOOL.toString(), Role.STUDENT, READ))
                .thenReturn(false);
        assertDenied(404, request, requested());
        verify(placements, times(3)).readCurrentForGuard(PLACEMENT.toString());
    }

    @ParameterizedTest
    @ValueSource(strings = {"missing", "wrong"})
    void nativeSessionCsrfFilterStopsPostBeforeAdapter(String reason) throws Exception {
        var tokenStore = new HttpSessionCsrfTokenRepository();
        var request = request("POST");
        var response = new MockHttpServletResponse();
        var token = tokenStore.generateToken(request);
        tokenStore.saveToken(token, request, response);
        if (reason.equals("wrong")) request.addHeader(token.getHeaderName(), "invalid");
        new CsrfFilter(tokenStore).doFilter(request, response, (req, res) -> fail("scope adapter was reached"));
        assertEquals(HttpServletResponse.SC_FORBIDDEN, response.getStatus());
        verifyNoInteractions(cases, placements);
    }

    private MockHttpServletRequest request(String method) {
        var request = new MockHttpServletRequest(method, "/api/v1/dataflow");
        request.setSession(session);
        return request;
    }

    private void assertDenied(int status, MockHttpServletRequest request, DataflowScopeAdapter.RequestedScope scope) {
        var denied = assertThrows(OperationFailure.class, () -> adapter.resolve(request, scope));
        assertEquals(status, denied.status);
        assertFalse(denied.getMessage().contains("synthetic internal detail"));
        assertFalse(denied.getMessage().contains(B.toString()));
    }

    private static DataflowScopeAdapter.RequestedScope requested() {
        return new DataflowScopeAdapter.RequestedScope(CASE, WEEK);
    }

    private static CaseRuntime.CaseRef caseFor(UUID student) {
        return new CaseRuntime.CaseRef(CASE, PLACEMENT, student, SCHOOL, ENTERPRISE, TERM, "IN_PROGRESS", 4);
    }

    private static PlacementReadPort.PlacementView placementFor(UUID student, UUID school, UUID enterprise,
                                                                UUID term, String state) {
        return new PlacementReadPort.PlacementView(PLACEMENT.toString(), student.toString(), school.toString(),
                enterprise.toString(), term.toString(), null, null, null, state, 4, NOW.minusSeconds(60),
                WEEK, WEEK.plusDays(14), NOW.minusSeconds(120), null, null, null);
    }

    private static UUID id(long tail) {
        return new UUID(0, tail);
    }
}
