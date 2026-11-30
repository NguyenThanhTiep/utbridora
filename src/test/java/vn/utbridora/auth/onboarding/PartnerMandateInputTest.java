package vn.utbridora.auth.onboarding;
import java.util.*;import org.junit.jupiter.api.Test;import vn.utbridora.auth.operations.OperationFailure;
import static vn.utbridora.auth.onboarding.OrganizationJson.*;import static org.junit.jupiter.api.Assertions.*;
class PartnerMandateInputTest {
    Map<String,Object> plan(){return new LinkedHashMap<>(Map.of("validFrom","2026-11-29T00:00:00Z","validUntil","2027-01-01T00:00:00Z","schoolPermissionCeiling",List.of(),"profileFieldCeiling",List.of(),"revokePreviousMembership",false));}
    @Test void optionalGrantPreservesOldPayloadAndRequiresExactUniqueSubset(){
        var p=plan();assertFalse(input(encode(p),"MandatePlan").has("partnerPermissionCeiling"));
        p.put("partnerPermissionCeiling",List.of());assertTrue(input(encode(p),"MandatePlan").get("partnerPermissionCeiling").isEmpty());
        p.put("partnerPermissionCeiling",List.of("partner:profile:manage","partner:directory:read"));assertEquals(2,input(encode(p),"MandatePlan").get("partnerPermissionCeiling").size());
        for(var codes:List.of(List.of("partner:profile:manage","partner:profile:manage"),List.of("partner:publication-campaign:manage"),List.of("account:admin:status"),List.of("partner:connection:manage","partner:directory:read","partner:profile:manage","unknown"))){p.put("partnerPermissionCeiling",codes);assertThrows(OperationFailure.class,()->input(encode(p),"MandatePlan"));}
        p.put("partnerPermissionCeiling",null);assertThrows(OperationFailure.class,()->input(encode(p),"MandatePlan"));
    }
    @Test void makerCheckerHashIncludesTheNewExplicitCeilingAndSortsItsSet(){
        var one=plan();one.put("partnerPermissionCeiling",List.of("partner:profile:manage","partner:directory:read"));var two=plan();two.put("partnerPermissionCeiling",List.of("partner:directory:read","partner:profile:manage"));
        assertEquals(OrganizationGovernance.canonical(one),OrganizationGovernance.canonical(two));two.put("partnerPermissionCeiling",List.of("partner:profile:manage"));assertNotEquals(OrganizationGovernance.canonical(one),OrganizationGovernance.canonical(two));
    }
}
