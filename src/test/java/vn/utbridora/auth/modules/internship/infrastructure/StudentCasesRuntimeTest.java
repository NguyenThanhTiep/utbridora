package vn.utbridora.auth.modules.internship.infrastructure;

import java.sql.ResultSet;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.user.Role;
import vn.utbridora.auth.modules.internship.domain.WorkspaceRuleException;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class StudentCasesRuntimeTest {
    private final String user=UUID.randomUUID().toString(),school=UUID.randomUUID().toString();
    private final AuthorizationPolicy core=mock(AuthorizationPolicy.class);
    private final Authentication actor=UsernamePasswordAuthenticationToken.authenticated(new AppPrincipal(user,"student@example.test",null,0,List.of()),null,List.of());
    private final List<Map<String,String>> rows=new ArrayList<>();
    private boolean queried;
    private final JdbcTemplate jdbc=new JdbcTemplate() {
        @Override public <T> List<T> query(String sql,RowMapper<T> mapper,Object... args) {
            queried=true;
            assertTrue(sql.contains("WHERE c.student_user_id=?"));
            assertFalse(sql.contains("internship_task"));
            assertArrayEquals(new Object[]{user},args);
            try {
                List<T> result=new ArrayList<>();
                for(var row:rows) {
                    var rs=mock(ResultSet.class);
                    when(rs.getString(anyString())).thenAnswer(call->row.get(call.getArgument(0)));
                    when(rs.getLong("version")).thenReturn(1L);
                    result.add(mapper.mapRow(rs,result.size()));
                }
                return result;
            } catch(java.sql.SQLException e) {throw new AssertionError(e);}
        }
    };
    private StudentCasesRuntime runtime() {return new StudentCasesRuntime(jdbc,core);}
    private Map<String,String> row(String student,String scope) {
        return Map.of("id",UUID.randomUUID().toString(),"student_user_id",student,"school_org_id",scope,
            "school_name","School","enterprise_org_id",UUID.randomUUID().toString(),"enterprise_name","Enterprise",
            "term_id",UUID.randomUUID().toString(),"term_code","TERM","state","WAITING_START");
    }
    private void grant() {
        when(core.isSelf(actor,user)).thenReturn(true);
        when(core.hasOrganization(actor,school,Role.STUDENT,"t3:workspace:read")).thenReturn(true);
    }
    @Test void ownCaseWithoutAnyTasksIsDiscoverable() {
        grant();rows.add(row(user,school));
        var result=runtime().list(actor,0,25);
        assertEquals(1,result.totalElements());assertEquals("WAITING_START",result.content().getFirst().state());
        assertEquals(user,result.content().getFirst().studentUserId().toString());
    }
    @Test void foreignOwnershipNeverSurvivesEvenAnUnexpectedRepositoryRow() {
        grant();rows.add(row(UUID.randomUUID().toString(),school));
        assertEquals(0,runtime().list(actor,0,25).totalElements());
        verify(core,never()).hasOrganization(any(),anyString(),any(),anyString());
    }
    @Test void revokedSchoolScopeDoesNotLeakRowsOrCountsAndFilteringPrecedesPaging() {
        grant();rows.add(row(user,UUID.randomUUID().toString()));rows.add(row(user,school));rows.add(row(user,school));
        var first=runtime().list(actor,0,1);var second=runtime().list(actor,1,1);var beyond=runtime().list(actor,2,1);
        assertEquals(2,first.totalElements());assertEquals(2,first.totalPages());
        assertEquals(UUID.fromString(school),first.content().getFirst().schoolOrgId());
        assertEquals(1,second.content().size());assertTrue(beyond.content().isEmpty());
    }
    @Test void selfIdentityWithoutStudentWorkspacePermissionGetsNoCases() {
        when(core.isSelf(actor,user)).thenReturn(true);rows.add(row(user,school));
        assertTrue(runtime().list(actor,0,25).content().isEmpty());
    }
    @Test void staleOrDisabledIdentityFailsBeforeQuery() {
        assertThrows(WorkspaceRuleException.class,()->runtime().list(actor,0,25));assertFalse(queried);
    }
    @Test void unauthenticatedIdentityFailsBeforeQuery() {
        assertThrows(WorkspaceRuleException.class,()->runtime().list(null,0,25));assertFalse(queried);
    }
    @ParameterizedTest @CsvSource({"-1,25","10001,25","0,0","0,101"})
    void invalidPaginationFailsBeforeQuery(int page,int size) {
        assertThrows(IllegalArgumentException.class,()->runtime().list(actor,page,size));assertFalse(queried);
    }
}
