package vn.utbridora.auth.screening;

import jakarta.servlet.ServletException;
import java.io.IOException;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import vn.utbridora.auth.modules.matching.api.AdvisoryNoStoreFilter;
import vn.utbridora.auth.onboarding.OrganizationNoStoreFilter;

import static org.junit.jupiter.api.Assertions.*;

class NoStoreSecurityFiltersQaTest {

    @Test
    void screeningNoStoreFilterSetsNoStoreAndNoCacheOnScreeningPrefixAndInvokesChain() throws ServletException, IOException {
        ScreeningNoStoreFilter filter = new ScreeningNoStoreFilter();
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/v1/screening/plans/123");
        request.setServletPath("/api/v1/screening/plans/123");
        MockHttpServletResponse response = new MockHttpServletResponse();
        MockFilterChain chain = new MockFilterChain();

        filter.doFilter(request, response, chain);

        assertEquals("no-store", response.getHeader("Cache-Control"));
        assertEquals("no-cache", response.getHeader("Pragma"));
        assertSame(request, chain.getRequest());
        assertSame(response, chain.getResponse());
    }

    @Test
    void screeningNoStoreFilterLeavesNonMatchingPathsUntouched() throws ServletException, IOException {
        ScreeningNoStoreFilter filter = new ScreeningNoStoreFilter();
        for (String path : List.of("/api/v1/screening", "/api/v1/public/health", "/api/v1/organizations/1")) {
            MockHttpServletRequest request = new MockHttpServletRequest("GET", path);
            request.setServletPath(path);
            MockHttpServletResponse response = new MockHttpServletResponse();
            MockFilterChain chain = new MockFilterChain();

            filter.doFilter(request, response, chain);

            assertNull(response.getHeader("Cache-Control"), "Unexpected Cache-Control for " + path);
            assertNull(response.getHeader("Pragma"), "Unexpected Pragma for " + path);
            assertSame(request, chain.getRequest());
        }
    }

    @Test
    void organizationNoStoreFilterAppliesPrivateNoStoreHeadersAcrossAllTenSensitivePrefixes() throws ServletException, IOException {
        OrganizationNoStoreFilter filter = new OrganizationNoStoreFilter();
        List<String> protectedPaths = List.of(
            "/api/v1/onboarding/applications",
            "/api/v1/organization-applications/1",
            "/api/v1/organizations/org-1/members",
            "/api/v1/admin/users",
            "/api/v1/school/terms/term-1",
            "/api/v1/partner-profiles/me",
            "/api/v1/files/file-1/content",
            "/api/v1/connections/conn-1",
            "/api/v1/review-cases/case-1",
            "/api/v1/network-notifications/inbox"
        );

        for (String path : protectedPaths) {
            MockHttpServletRequest request = new MockHttpServletRequest("GET", path);
            request.setServletPath(path);
            MockHttpServletResponse response = new MockHttpServletResponse();
            MockFilterChain chain = new MockFilterChain();

            filter.doFilter(request, response, chain);

            assertEquals("private, no-store", response.getHeader("Cache-Control"), "Cache-Control mismatch on " + path);
            assertEquals("nosniff", response.getHeader("X-Content-Type-Options"), "X-Content-Type-Options mismatch on " + path);
            assertEquals("Cookie, X-Organization-Id", response.getHeader("Vary"), "Vary mismatch on " + path);
            assertSame(request, chain.getRequest());
        }
    }

    @Test
    void organizationNoStoreFilterLeavesUnrelatedPathsUntouched() throws ServletException, IOException {
        OrganizationNoStoreFilter filter = new OrganizationNoStoreFilter();
        for (String path : List.of("/api/v1/onboarding", "/api/v1/organizations", "/api/v1/admin", "/api/v1/public/articles", "/actuator/health")) {
            MockHttpServletRequest request = new MockHttpServletRequest("GET", path);
            request.setServletPath(path);
            MockHttpServletResponse response = new MockHttpServletResponse();
            MockFilterChain chain = new MockFilterChain();

            filter.doFilter(request, response, chain);

            assertNull(response.getHeader("Cache-Control"), "Unexpected Cache-Control on " + path);
            assertNull(response.getHeader("X-Content-Type-Options"), "Unexpected nosniff on " + path);
            assertNull(response.getHeader("Vary"), "Unexpected Vary on " + path);
            assertSame(request, chain.getRequest());
        }
    }

    @Test
    void advisoryNoStoreFilterMatchesDirectPrefixAndRunAdvisoriesRegex() throws ServletException, IOException {
        AdvisoryNoStoreFilter filter = new AdvisoryNoStoreFilter();
        for (String path : List.of(
            "/api/v1/matching/advisories/",
            "/api/v1/matching/advisories/adv-001/detail",
            "/api/v1/matching/runs/run-2026-01/advisories"
        )) {
            MockHttpServletRequest request = new MockHttpServletRequest("GET", path);
            request.setServletPath(path);
            MockHttpServletResponse response = new MockHttpServletResponse();
            MockFilterChain chain = new MockFilterChain();

            filter.doFilter(request, response, chain);

            assertEquals("no-store", response.getHeader("Cache-Control"), "Expected no-store on " + path);
            assertSame(request, chain.getRequest());
        }
    }

    @Test
    void advisoryNoStoreFilterSkipsNestedOrUnrelatedMatchingPaths() throws ServletException, IOException {
        AdvisoryNoStoreFilter filter = new AdvisoryNoStoreFilter();
        for (String path : List.of(
            "/api/v1/matching/advisories",
            "/api/v1/matching/runs//advisories",
            "/api/v1/matching/runs/run-1/sub/advisories",
            "/api/v1/matching/runs/run-1/advisories/extra",
            "/api/v1/matching/runs/run-1"
        )) {
            MockHttpServletRequest request = new MockHttpServletRequest("GET", path);
            request.setServletPath(path);
            MockHttpServletResponse response = new MockHttpServletResponse();
            MockFilterChain chain = new MockFilterChain();

            filter.doFilter(request, response, chain);

            assertNull(response.getHeader("Cache-Control"), "Unexpected Cache-Control on " + path);
            assertSame(request, chain.getRequest());
        }
    }
}
