package vn.utbridora.auth.onboarding;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import jakarta.servlet.FilterChain;
import jakarta.servlet.http.HttpServletRequest;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.tokens.TokenCodec;

class CatalogBodyLimitAndRatesQaTest {

    private static final String CATALOG_PATH = "/api/v1/school/terms/11111111-1111-4111-8111-111111111111/academic-catalog";

    @Test
    void catalogBodyLimitSkipsNonPutAndNonCatalogRoutes() throws Exception {
        CatalogBodyLimit filter = new CatalogBodyLimit();
        MockHttpServletRequest getReq = new MockHttpServletRequest("GET", CATALOG_PATH);
        getReq.setServletPath(CATALOG_PATH);
        MockHttpServletResponse res = new MockHttpServletResponse();
        FilterChain chain = mock(FilterChain.class);

        filter.doFilter(getReq, res, chain);
        verify(chain).doFilter(same(getReq), same(res));

        MockHttpServletRequest otherPut = new MockHttpServletRequest("PUT", "/api/v1/school/terms/not-a-uuid/academic-catalog");
        otherPut.setServletPath("/api/v1/school/terms/not-a-uuid/academic-catalog");
        FilterChain chain2 = mock(FilterChain.class);
        filter.doFilter(otherPut, new MockHttpServletResponse(), chain2);
        verify(chain2).doFilter(same(otherPut), any());
    }

    @Test
    void catalogBodyLimitAllowsExactTwoMiBAndWrapsReadableBody() throws Exception {
        CatalogBodyLimit filter = new CatalogBodyLimit();
        byte[] payload = new byte[2 * 1024 * 1024];
        payload[0] = '{';
        payload[payload.length - 1] = '}';

        MockHttpServletRequest req = new MockHttpServletRequest("PUT", CATALOG_PATH);
        req.setServletPath(CATALOG_PATH);
        req.setContent(payload);
        MockHttpServletResponse res = new MockHttpServletResponse();
        AtomicReference<byte[]> seen = new AtomicReference<>();

        filter.doFilter(req, res, (wrappedReq, wrappedRes) -> {
            assertNotSame(req, wrappedReq);
            seen.set(((HttpServletRequest) wrappedReq).getInputStream().readAllBytes());
        });

        assertEquals(200, res.getStatus());
        assertNotNull(seen.get());
        assertEquals(payload.length, seen.get().length);
        assertEquals('{', seen.get()[0]);
        assertEquals('}', seen.get()[payload.length - 1]);
    }

    @Test
    void catalogBodyLimitRejectsPayloadOverTwoMiBWith413AndPreservedRequestId() throws Exception {
        CatalogBodyLimit filter = new CatalogBodyLimit();
        byte[] oversized = new byte[2 * 1024 * 1024 + 1];
        MockHttpServletRequest req = new MockHttpServletRequest("PUT", CATALOG_PATH);
        req.setServletPath(CATALOG_PATH);
        req.setAttribute("bridora.request_id", "req-catalog-413");
        req.setContent(oversized);
        MockHttpServletResponse res = new MockHttpServletResponse();
        FilterChain chain = mock(FilterChain.class);

        filter.doFilter(req, res, chain);

        verifyNoInteractions(chain);
        assertEquals(413, res.getStatus());
        assertEquals("req-catalog-413", res.getHeader("X-Request-ID"));
        assertTrue(res.getContentAsString(StandardCharsets.UTF_8).contains("REQUEST_TOO_LARGE"));
    }

    @Test
    void onboardingLimitsConsumesInSortedHashOrderAndPrunesExpiredEntries() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        Instant now = Instant.parse("2026-12-30T10:00:00Z");
        OnboardingLimits limits = new OnboardingLimits(jdbc, Clock.fixed(now, ZoneOffset.UTC));

        List<String> lockOrder = new ArrayList<>();
        when(jdbc.queryForObject(contains("org_limit_fences"), eq(String.class), anyString())).thenAnswer(inv -> {
            String h = inv.getArgument(2);
            lockOrder.add(h);
            return h;
        });
        when(jdbc.query(contains("org_request_limits"), any(RowMapper.class), anyString(), any()))
                .thenReturn(List.of(now.minusSeconds(10)));

        limits.consume(List.of(
                new OnboardingLimits.Limit("scope-z", 3, 60),
                new OnboardingLimits.Limit("scope-a", 3, 60)));

        String h1 = TokenCodec.hash("scope-z");
        String h2 = TokenCodec.hash("scope-a");
        List<String> expectedSorted = List.of(h1, h2).stream().sorted().toList();
        assertEquals(expectedSorted, lockOrder);
        verify(jdbc, times(2)).update(contains("DELETE FROM org_request_limits"), anyString(), any());
        verify(jdbc, times(2)).update(contains("INSERT INTO org_request_limits"), anyString(), anyString(), any());
    }

    @Test
    void onboardingLimitsThrows429WithRetryAfterWhenWindowAtMaximumAndSkipsInserts() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        Instant now = Instant.parse("2026-12-30T10:00:00Z");
        OnboardingLimits limits = new OnboardingLimits(jdbc, Clock.fixed(now, ZoneOffset.UTC));

        when(jdbc.queryForObject(contains("org_limit_fences"), eq(String.class), anyString())).thenReturn("h");
        when(jdbc.query(contains("org_request_limits"), any(RowMapper.class), anyString(), any()))
                .thenReturn(List.of(now.minusSeconds(45), now.minusSeconds(10)));

        OperationFailure ex = assertThrows(OperationFailure.class,
                () -> limits.consume(List.of(new OnboardingLimits.Limit("verify-email", 2, 60))));

        assertEquals(429, ex.status);
        assertEquals("RATE_LIMITED", ex.code);
        assertEquals(15, ex.retryAfterSeconds);
        verify(jdbc, never()).update(contains("INSERT INTO org_request_limits"), any(), any(), any());
    }
}
