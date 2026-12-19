package vn.utbridora.auth.onboarding;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static vn.utbridora.auth.onboarding.OrganizationJson.*;

class OrganizationMandateExecutionTest {
    JdbcTemplate jdbc=mock(JdbcTemplate.class);
    OrganizationMandateExecution execution=new OrganizationMandateExecution(jdbc);
    tools.jackson.databind.JsonNode plan(List<String> codes,List<String> fields,String scope) {
        return stored(encode(Map.of("directPermissionCodes",codes,"directProfileReadFields",fields,"directScope",scope)));
    }
    @Test void absentFieldsNeverInferExecutionFromCeiling() {
        var previous=Map.<String,Object>of("permission_ceiling_json","[\"enterprise_verification:school:review\"]");
        assertTrue(execution.validate(true,stored("{}"),previous).permissions().isEmpty());
        assertFalse(execution.validate(true,stored("{}"),null).configured());
    }
    @Test void rejectsAdminDelegationAndWrongOrganizationKind() {
        for(String code:List.of("membership:admin:write","school:delegation:manage","SCREENING_MANAGE"))
            assertThrows(RuntimeException.class,()->execution.validate(true,plan(List.of(code),List.of(),"ACTIVE_TERMS"),null));
        assertThrows(RuntimeException.class,()->execution.validate(false,plan(List.of("enterprise_verification:school:review"),List.of(),"ORGANIZATION"),null));
        assertThrows(RuntimeException.class,()->execution.validate(false,plan(List.of("SCREENING_INTERVIEW"),List.of(),"ORGANIZATION"),null));
    }
    @Test void scopeAndProfileMaskMustBeExplicitAndConsistent() {
        when(jdbc.queryForObject(anyString(),eq(Integer.class),any(),any())).thenReturn(1);
        assertEquals(Set.of("enterprise_verification:school:review"),execution.validate(true,plan(List.of("enterprise_verification:school:review"),List.of(),"ACTIVE_TERMS"),null).permissions());
        assertThrows(RuntimeException.class,()->execution.validate(true,plan(List.of("student_profile:school:read"),List.of(),"ACTIVE_TERMS"),null));
        assertThrows(RuntimeException.class,()->execution.validate(true,plan(List.of("enterprise_verification:school:review"),List.of("email"),"ACTIVE_TERMS"),null));
        assertThrows(RuntimeException.class,()->execution.validate(true,plan(List.of("enterprise_verification:school:review"),List.of(),"NONE"),null));
        assertThrows(RuntimeException.class,()->execution.validate(true,stored("{\"directPermissionCodes\":[]}"),null));
    }
    @Test void enterpriseDirectManagementIsIndependentOfDelegationCeiling() {
        var m=Map.<String,Object>of("direct_configured",true,"direct_permissions_json","[\"SCREENING_MANAGE\"]","permission_ceiling_json","[\"SCREENING_DELEGATE\",\"SCREENING_ASSESS\"]");
        assertTrue(OrganizationMandateExecution.directCapability(m,"SCREENING_MANAGE"));
        assertTrue(OrganizationMandateExecution.directCapability(m,"SCREENING_DELEGATE"));
        assertFalse(OrganizationMandateExecution.directCapability(m,"SCREENING_ASSESS"));
        assertTrue(OrganizationMandateExecution.directCapability(Map.of("permission_ceiling_json","[\"SCREENING_MANAGE\"]"),"SCREENING_MANAGE"));
    }
}
