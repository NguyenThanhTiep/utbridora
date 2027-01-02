package vn.utbridora.auth.freelance;
import java.time.Instant;import java.util.*;import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
import static vn.utbridora.auth.operations.WorkflowValues.JSON;
class FreelanceFeeTest {
 static FreelanceInputs.Terms terms(String fee){return new FreelanceInputs.Terms(UUID.randomUUID(),"Website bán quần áo","Danh mục,giỏ hàng,đặt hàng","Website và hướng dẫn","Kiểm tra kịch bản đặt hàng",List.of("Thiết kế web"),4,Instant.parse("2027-01-01T00:00:00Z"),Instant.parse("2027-01-02T00:00:00Z"),Instant.parse("2027-01-03T00:00:00Z"),Instant.parse("2027-02-14T00:00:00Z"),fee,"VND");}
 @Test void zeroNeedsExplicitConfirmationBeforeNewWrite(){assertThrows(vn.utbridora.auth.operations.OperationFailure.class,()->new FreelanceInputs.Project(UUID.randomUUID(),terms("0"),UUID.randomUUID()));}
 @Test void positiveFeeKeepsEveryDigit(){var p=new FreelanceInputs.Project(UUID.randomUUID(),terms("9999999999999999.25"),UUID.randomUUID());assertEquals("9999999999999999.25",p.terms().referenceFee());}
 @Test void missingAndNegotiatedFeesCannotBecomeZero(){for(String fee:Arrays.asList(null,"","Thỏa thuận","3 triệu","-1","01"))assertThrows(vn.utbridora.auth.operations.OperationFailure.class,()->terms(fee));}
 @Test void historicalTermsStillReadZero(){assertEquals("0",JSON.readValue(JSON.writeValueAsString(terms("0")),FreelanceInputs.Terms.class).referenceFee());}
 @Test void zeroConfirmationKeepsSpecificHttpValidationFailure(){var raw=JSON.writeValueAsString(Map.of("enterpriseOrgId",UUID.randomUUID(),"terms",terms("0")));var failure=assertThrows(vn.utbridora.auth.operations.OperationFailure.class,()->FreelanceInputs.parse(raw,FreelanceInputs.Project.class));assertEquals(422,failure.status);assertEquals("ZERO_FEE_CONFIRMATION_REQUIRED",failure.code);}
 @Test void positiveLegacyCommandHashUnchangedForRetry(){var org=UUID.randomUUID();var coop=UUID.randomUUID();var t=terms("1200000.25");assertEquals(vn.utbridora.auth.operations.OperationLedger.payloadHash(Map.of("enterpriseOrgId",org,"cooperationId",coop,"terms",t)),vn.utbridora.auth.operations.OperationLedger.payloadHash(new FreelanceInputs.Project(org,t,coop)));assertEquals(vn.utbridora.auth.operations.OperationLedger.payloadHash(Map.of("expectedVersion",1,"terms",t)),vn.utbridora.auth.operations.OperationLedger.payloadHash(new FreelanceInputs.Revision(1L,t)));}
}
