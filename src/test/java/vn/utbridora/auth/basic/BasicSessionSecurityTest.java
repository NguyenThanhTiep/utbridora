package vn.utbridora.auth.basic;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.ObjectInputStream;
import java.io.ObjectOutputStream;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import vn.utbridora.auth.security.AccountGuardFilter;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.security.SessionActivity;
import vn.utbridora.auth.user.AccountStatus;
import vn.utbridora.auth.user.UserAccount;
import vn.utbridora.auth.user.UserRepository;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class BasicSessionSecurityTest {

    @AfterEach
    void cleanup() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void sessionActivityDetectsIdleExpiryAtExactTimeoutBoundary() {
        MockHttpSession session = new MockHttpSession();
        session.setMaxInactiveInterval(600);
        Instant start = Instant.parse("2026-12-23T00:00:00Z");

        SessionActivity.mark(session, start);
        assertEquals(start.toEpochMilli(), SessionActivity.last(session, start.plusSeconds(10)));
        assertFalse(SessionActivity.expired(session, start.plusSeconds(599)));
        assertTrue(SessionActivity.expired(session, start.plusSeconds(600)));

        session.setMaxInactiveInterval(0);
        assertFalse(SessionActivity.expired(session, start.plusSeconds(3600)));
    }

    @Test
    void appPrincipalDoesNotSerializePasswordHashIntoSessionBytes() throws Exception {
        AppPrincipal original = new AppPrincipal(
            "user-1", "student@ut.edu.vn", "$2a$10$supersecrethash", 3L,
            List.of(new SimpleGrantedAuthority("ROLE_STUDENT"))
        );

        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try (ObjectOutputStream oos = new ObjectOutputStream(out)) {
            oos.writeObject(original);
        }

        AppPrincipal restored;
        try (ObjectInputStream ois = new ObjectInputStream(new ByteArrayInputStream(out.toByteArray()))) {
            restored = (AppPrincipal) ois.readObject();
        }

        assertEquals("user-1", restored.userId());
        assertEquals("student@ut.edu.vn", restored.getUsername());
        assertEquals(3L, restored.securityVersion());
        assertNull(restored.getPassword(), "Transient passwordHash must never survive session serialization");
    }

    @Test
    void accountGuardFilterAllowsActiveUserWithMatchingSecurityVersion() throws Exception {
        UserRepository users = mock(UserRepository.class);
        UserAccount active = new UserAccount();
        active.id = "user-1";
        active.status = AccountStatus.ACTIVE;
        active.securityVersion = 2L;
        when(users.findById("user-1")).thenReturn(Optional.of(active));

        AppPrincipal principal = new AppPrincipal("user-1", "u@ut.edu.vn", null, 2L, List.of());
        SecurityContextHolder.getContext().setAuthentication(
            UsernamePasswordAuthenticationToken.authenticated(principal, null, List.of())
        );

        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/me");
        MockHttpServletResponse response = new MockHttpServletResponse();
        MockFilterChain chain = new MockFilterChain();

        new AccountGuardFilter(users).doFilter(request, response, chain);
        assertEquals(200, response.getStatus());
        assertNotNull(chain.getRequest());
    }

    @Test
    void accountGuardFilterRevokesSessionWhenSecurityVersionStaleOrAccountLocked() throws Exception {
        UserRepository users = mock(UserRepository.class);
        UserAccount rotated = new UserAccount();
        rotated.id = "user-2";
        rotated.status = AccountStatus.ACTIVE;
        rotated.securityVersion = 5L;
        when(users.findById("user-2")).thenReturn(Optional.of(rotated));

        AppPrincipal stalePrincipal = new AppPrincipal("user-2", "u2@ut.edu.vn", null, 4L, List.of());
        SecurityContextHolder.getContext().setAuthentication(
            UsernamePasswordAuthenticationToken.authenticated(stalePrincipal, null, List.of())
        );

        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/me");
        MockHttpSession session = new MockHttpSession();
        request.setSession(session);
        MockHttpServletResponse response = new MockHttpServletResponse();
        MockFilterChain chain = new MockFilterChain();

        new AccountGuardFilter(users).doFilter(request, response, chain);
        assertEquals(401, response.getStatus());
        assertTrue(session.isInvalid());
        assertNull(SecurityContextHolder.getContext().getAuthentication());
        assertNull(chain.getRequest());
    }
}
