package vn.utbridora.auth.freelance;
import java.time.Instant;import java.util.*;import org.junit.jupiter.api.Test;import vn.utbridora.auth.organization.Organization;import vn.utbridora.auth.user.Role;
import static org.junit.jupiter.api.Assertions.*;import static vn.utbridora.auth.freelance.FreelanceStore.object;

/** Current root/assignment expiry and read-only school authority on the owned native schema. */
class G5AuthorityLocalTest extends G5LocalWorkflowTest {
 @Test void expiredAssignmentRootWrongOrganizationAndUnsubmittedReviewNeverBypassGuards()throws Exception{
  var m=new Session(manager);var schoolReader=new Session(reviewer);var outsider=new Session(user(Role.ENTERPRISE,org(Organization.Type.ENTERPRISE)));var employee=user(Role.ENTERPRISE,enterprise);
  String project=m.run("POST","/projects",object("enterpriseOrgId",enterprise,"cooperationId",coop,"terms",terms()),id(),201).path("id").asString();
  var grant=m.run("POST","/projects/"+project+"/assignments",object("userId",employee.id,"effectiveFrom",Instant.now().minusSeconds(10),"effectiveUntil",Instant.now().plusSeconds(3600),"decisionRef","G5 synthetic scoped assignment"),id(),201);var delegated=new Session(employee);
  delegated.run("POST","/ai/draft",ai("PROJECT",project,1L,1L),null,200);int usageBefore=usage.recent().size();var before=counts();
  outsider.run("POST","/ai/draft",ai("PROJECT",project,1L,1L),null,404);var deniedReview=schoolReader.run("POST","/ai/draft",ai("REVIEW",project,1L,1L),null,409);assertFalse(deniedReview.has("summary"));assertEquals(before,counts());assertEquals(usageBefore,usage.recent().size());
  jdbc.update("UPDATE freelance_project_assignments SET effective_until=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 SECOND) WHERE id=?",grant.path("id").asString());before=counts();delegated.run("POST","/ai/draft",ai("PROJECT",project,1L,1L),null,404);delegated.run("GET","/next-actions?kind=PROJECT&id="+project,null,null,404);assertEquals(before,counts());assertEquals(usageBefore,usage.recent().size());
  jdbc.update("UPDATE organization_mandates SET valid_until=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 SECOND) WHERE id=?",root);before=counts();m.run("POST","/ai/draft",ai("PROJECT",project,1L,1L),null,404);m.run("GET","/next-actions?kind=PROJECT&id="+project,null,null,404);assertEquals(before,counts());assertEquals(usageBefore,usage.recent().size());assertTrue(usage.recent().stream().noneMatch(e->e.attempted()));org.mockito.Mockito.verifyNoInteractions(mail);
 }
}
