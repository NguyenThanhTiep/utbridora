package vn.utbridora.auth.modules.cooperation.integration;

import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import vn.utbridora.auth.authorization.SchoolDelegationAccess;
import vn.utbridora.auth.modules.student.application.AcademicCatalogManagement;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class Qa31OrganizationSetupSourcesTest {
    private final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    private final AcademicCatalogManagement catalog = mock(AcademicCatalogManagement.class);
    private final SchoolDelegationAccess delegations = mock(SchoolDelegationAccess.class);
    private final OrganizationSetupReadAdapter source = new OrganizationSetupReadAdapter(jdbc, catalog, delegations);

    @Test
    void OS01_enterpriseWithoutApprovalReportsVerificationBlocker() {
        approvals(0L);
        assertEquals(List.of("SCHOOL_VERIFICATION_MISSING"), source.missing("org", "ENTERPRISE"));
        verifyNoInteractions(catalog, delegations);
    }

    @Test
    void OS02_enterpriseWithApprovalDoesNotRequireSchoolSetup() {
        approvals(1L);
        assertEquals(List.of(), source.missing("org", "ENTERPRISE"));
        verifyNoInteractions(catalog, delegations);
    }

    @Test
    void OS03_schoolWithoutActiveTermReportsAllThreeBlockers() {
        activeTerms(List.of());
        assertEquals(List.of("TERM_MISSING","CATALOG_MISSING","DELEGATION_MISSING"),
                     source.missing("org", "UNIVERSITY"));
        verifyNoInteractions(catalog, delegations);
    }

    @Test
    void OS04_activeTermDoesNotImplyCatalogOrDelegation() {
        activeTerms(List.of("term"));
        delegationRows();
        when(catalog.activatable("term")).thenReturn(false);
        when(delegations.currentAssignment("d","user","org","term","manage")).thenReturn(false);
        assertEquals(List.of("CATALOG_MISSING","DELEGATION_MISSING"), source.missing("org", "UNIVERSITY"));

        when(catalog.activatable("term")).thenReturn(true);
        assertEquals(List.of("DELEGATION_MISSING"), source.missing("org", "UNIVERSITY"));

        when(catalog.activatable("term")).thenReturn(false);
        when(delegations.currentAssignment("d","user","org","term","manage")).thenReturn(true);
        assertEquals(List.of("CATALOG_MISSING"), source.missing("org", "UNIVERSITY"));
    }

    @Test
    void OS05_usesCurrentDelegationAndActivatableCatalog() {
        activeTerms(List.of("term"));
        delegationRows();
        when(catalog.activatable("term")).thenReturn(true);
        when(delegations.currentAssignment("d","user","org","term","manage")).thenReturn(true);
        assertEquals(List.of(), source.missing("org", "UNIVERSITY"));
    }

    private void approvals(long count) {
        when(jdbc.queryForObject(contains("state='APPROVED'"), eq(Long.class), eq("org"))).thenReturn(count);
    }

    private void activeTerms(List<String> terms) {
        when(jdbc.queryForList(contains("status='ACTIVE'"), eq(String.class), eq("org"))).thenReturn(terms);
    }

    private void delegationRows() {
        when(jdbc.queryForList(contains("school_delegations"), eq("org")))
            .thenReturn(List.of(Map.of("id","d","user_id","user","term_id","term","permission_code","manage")));
    }
}
