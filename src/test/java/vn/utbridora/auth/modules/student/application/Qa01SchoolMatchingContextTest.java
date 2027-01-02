package vn.utbridora.auth.modules.student.application;

import java.sql.ResultSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowCallbackHandler;
import org.springframework.security.core.Authentication;
import vn.utbridora.auth.authorization.SchoolDelegationAccess;
import vn.utbridora.auth.modules.student.port.SchoolMatchingStudentPort.Context;
import vn.utbridora.auth.modules.student.port.SchoolMatchingStudentPort.Identity;
import vn.utbridora.auth.operations.OperationFailure;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class Qa01SchoolMatchingContextTest {
    private static final String SCHOOL = "school-fixture";
    private static final String TERM = "term-fixture";
    private static final String DEMAND = "demand-fixture";
    private static final String REVIEW = "student:preference:school:review";
    private static final String APPROVE = "student:eligibility:school:approve";
    private final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    private final SchoolDelegationAccess access = mock(SchoolDelegationAccess.class);
    private final Authentication actor = mock(Authentication.class);
    private final SchoolMatchingStudents facts = new SchoolMatchingStudents(jdbc, access);

    @Test
    void MS01_codeOnlyProjectionDoesNotReadOrReturnName() throws Exception {
        when(access.profileFields(actor, SCHOOL, TERM)).thenReturn(Set.of("studentCode"));
        ResultSet row = identityRow();
        when(row.getString(3)).thenReturn("ST-7");

        var result = facts.context(actor, SCHOOL, TERM, DEMAND, true);

        assertEquals(Map.of("student-1", new Identity(null, "ST-7")), result.identities());
        assertFalse(result.canSearchNames());
        verify(row, never()).getString(2);
    }

    @Test
    void MS02_nameOnlyProjectionDoesNotReadOrReturnCode() throws Exception {
        when(access.profileFields(actor, SCHOOL, TERM)).thenReturn(Set.of("displayName"));
        ResultSet row = identityRow();
        when(row.getString(2)).thenReturn("Synthetic name");

        var result = facts.context(actor, SCHOOL, TERM, DEMAND, true);

        assertEquals(Map.of("student-1", new Identity("Synthetic name", null)), result.identities());
        assertTrue(result.canSearchNames());
        verify(row, never()).getString(3);
    }

    @Test
    void MS03_omittingIdentityLoadKeepsCapabilityAndOnlyReadsReviewedSubset() {
        when(access.profileFields(actor, SCHOOL, TERM)).thenReturn(Set.of("displayName", "studentCode"));
        when(jdbc.queryForList(contains("p.status='REVIEWED'"), eq(String.class), eq(DEMAND), eq(SCHOOL), eq(TERM)))
            .thenReturn(List.of("student-reviewed"));

        var result = facts.context(actor, SCHOOL, TERM, DEMAND, false);

        assertEquals(new Context(Map.of(), Set.of("student-reviewed"), true, true, true), result);
        verify(access).require(actor, SCHOOL, TERM, "matching:school:detail_read");
        verify(jdbc).queryForList(contains("p.status='REVIEWED'"), eq(String.class), eq(DEMAND), eq(SCHOOL), eq(TERM));
        verifyNoMoreInteractions(jdbc);
    }

    @Test
    void MS04_deniedReviewLeavesPermittedCodeAndAcademicPermission() throws Exception {
        when(access.profileFields(actor, SCHOOL, TERM)).thenReturn(Set.of("studentCode"));
        ResultSet row = identityRow();
        when(row.getString(3)).thenReturn("ST-7");
        doThrow(new OperationFailure(403, "FORBIDDEN", "Fixture", null))
            .when(access).require(actor, SCHOOL, TERM, REVIEW);

        var result = facts.context(actor, SCHOOL, TERM, DEMAND, true);

        assertEquals(new Context(Map.of("student-1", new Identity(null, "ST-7")), Set.of(), false, false, true), result);
        verify(access).require(actor, SCHOOL, TERM, APPROVE);
        verify(jdbc, never()).queryForList(contains("student_preferences"), eq(String.class), eq(DEMAND), eq(SCHOOL), eq(TERM));
    }

    @Test
    void MS05_unavailablePolicyStopsProjectionAndPropagatesFailure() {
        var failure = new OperationFailure(503, "SOURCE_UNAVAILABLE", "Fixture", null);
        when(access.profileFields(actor, SCHOOL, TERM)).thenThrow(failure);

        assertSame(failure, assertThrows(OperationFailure.class,
            () -> facts.context(actor, SCHOOL, TERM, DEMAND, true)));

        verifyNoInteractions(jdbc);
        verify(access, never()).require(actor, SCHOOL, TERM, REVIEW);
        verify(access, never()).require(actor, SCHOOL, TERM, APPROVE);
    }

    private ResultSet identityRow() throws Exception {
        ResultSet row = mock(ResultSet.class);
        when(row.getString(1)).thenReturn("student-1");
        doAnswer(call -> {
            call.<RowCallbackHandler>getArgument(1).processRow(row);
            return null;
        }).when(jdbc).query(contains("JOIN student_rosters"), any(RowCallbackHandler.class), eq(SCHOOL), eq(TERM));
        return row;
    }
}