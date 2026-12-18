package vn.utbridora.auth.security;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import org.springframework.mock.web.*;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import vn.utbridora.auth.user.*;

class SessionActivityTest {
    @AfterEach void clear(){SecurityContextHolder.clearContext();}
    @Test void backgroundReadsDoNotMoveInteractionTime() {
        var session=new MockHttpSession();session.setMaxInactiveInterval(1800);
        var start=Instant.parse("2026-12-09T01:00:00Z");
        SessionActivity.mark(session,start);
        assertFalse(SessionActivity.expired(session,start.plusSeconds(1799)));
        assertEquals(start.toEpochMilli(),SessionActivity.last(session,start.plusSeconds(1799)));
        assertTrue(SessionActivity.expired(session,start.plusSeconds(1800)));
        SessionActivity.mark(session,start.plusSeconds(1800));
        assertFalse(SessionActivity.expired(session,start.plusSeconds(1801)));
    }
    @Test void olderAuthenticatedSessionsInitializeOnce() {
        var session=new MockHttpSession();session.setMaxInactiveInterval(60);
        var start=Instant.now();assertFalse(SessionActivity.expired(session,start));
        assertTrue(SessionActivity.expired(session,start.plusSeconds(60)));
    }
    @Test void expiredSessionCannotBeRevivedByActivityRequest() throws Exception {
        var users=mock(UserRepository.class);var user=new UserAccount();user.id="viewer";user.status=AccountStatus.ACTIVE;
        when(users.findById(user.id)).thenReturn(Optional.of(user));
        var p=new AppPrincipal(user.id,"viewer@example.test",null,0,List.of());
        SecurityContextHolder.getContext().setAuthentication(UsernamePasswordAuthenticationToken.authenticated(p,null,List.of()));
        var session=new MockHttpSession();session.setMaxInactiveInterval(60);SessionActivity.mark(session,Instant.now().minusSeconds(61));
        var request=new MockHttpServletRequest("POST","/api/v1/auth/activity");request.setSession(session);
        var response=new MockHttpServletResponse();var chain=new MockFilterChain();
        new AccountGuardFilter(users).doFilter(request,response,chain);
        assertEquals(401,response.getStatus());assertTrue(session.isInvalid());assertNull(chain.getRequest());
    }
}
