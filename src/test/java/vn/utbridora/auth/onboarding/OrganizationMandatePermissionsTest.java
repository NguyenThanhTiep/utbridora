package vn.utbridora.auth.onboarding;

import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import vn.utbridora.auth.operations.OperationFailure;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static vn.utbridora.auth.onboarding.OrganizationJson.*;

class OrganizationMandatePermissionsTest {
    final JdbcTemplate jdbc=mock(JdbcTemplate.class);
    final OrganizationAuthority authority=mock(OrganizationAuthority.class);
    final OrganizationMandatePermissions service=new OrganizationMandatePermissions(jdbc,authority,new OrganizationMandateExecution(jdbc));
    Map<String,Object> mandate(boolean school) {
        var mandate=new HashMap<String,Object>();mandate.put("id","11111111-1111-4111-8111-111111111111");
        mandate.put("version",2L);mandate.put("kind",school?"SCHOOL_PRIMARY":"ENTERPRISE_PRIMARY");
        mandate.put("subject_user_id","22222222-2222-4222-8222-222222222222");
        mandate.put("organization_id","33333333-3333-4333-8333-333333333333");
        mandate.put("permission_ceiling_json",encode(school?List.of("student_profile:school:read","t3:grades:publish"):List.of("SCREENING_MANAGE","SCREENING_DELEGATE")));
        mandate.put("profile_field_ceiling_json",encode(school?List.of("displayName","studentCode"):List.of()));
        when(authority.effective(mandate)).thenReturn(true);
        when(jdbc.queryForObject(anyString(),eq(Long.class),any(),any())).thenReturn(1L);
        return mandate;
    }
    tools.jackson.databind.JsonNode payload(long version,List<String> codes,List<String> fields) {
        return input(encode(Map.of("expectedVersion",version,"permissionCodes",codes,"profileReadFields",fields,"decisionRef","SYNTHETIC-AMEND")),"NetPlanAmendMandatePermissions");
    }
    @Test void wholeSetCanRemoveAllCeilingsButCannotSilentlyKeepStudentFields() {
        var mandate=mandate(true);
        var none=service.validateAmendment(mandate,payload(2,List.of(),List.of()));
        assertTrue(none.permissions().isEmpty());assertTrue(none.profileFields().isEmpty());
        assertThrows(OperationFailure.class,()->service.validateAmendment(mandate,payload(2,List.of("t3:grades:publish"),List.of("displayName"))));
    }
    @Test void scopeCatalogRejectsAdminAndSchoolRightsOnEnterpriseAndUnknownRoleCodes() {
        var mandate=mandate(false);
        for(String code:List.of("membership:admin:write","t3:grades:publish","UNKNOWN"))
            assertThrows(OperationFailure.class,()->service.validateAmendment(mandate,payload(2,List.of(code),List.of())));
        assertEquals(Set.of("SCREENING_MANAGE"),service.validateAmendment(mandate,payload(2,List.of("SCREENING_MANAGE"),List.of())).permissions());
    }
    @Test void currentAuthorityCasAndRealDiffAreRequired() {
        var mandate=mandate(false);
        assertThrows(OperationFailure.class,()->service.validateAmendment(mandate,payload(1,List.of(),List.of())));
        assertThrows(OperationFailure.class,()->service.validateAmendment(mandate,payload(2,List.of("SCREENING_DELEGATE","SCREENING_MANAGE"),List.of())));
        when(authority.effective(mandate)).thenReturn(false);
        assertThrows(OperationFailure.class,()->service.validateAmendment(mandate,payload(2,List.of(),List.of())));
    }
    @Test void existingAddRemainsAdditiveAndDoesNotEraseUnselectedRights() {
        var mandate=mandate(false);
        var amended=service.validate(mandate,payload(2,List.of("FREELANCE_PROJECT_MANAGE"),List.of()));
        assertEquals(Set.of("SCREENING_MANAGE","SCREENING_DELEGATE","FREELANCE_PROJECT_MANAGE"),amended.permissions());
    }
}
