package vn.utbridora.auth;

import java.net.http.HttpResponse;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.convention.TestBean;
import tools.jackson.databind.JsonNode;
import vn.utbridora.auth.organization.Organization;
import vn.utbridora.auth.user.Role;
import static org.junit.jupiter.api.Assertions.*;

@TestPropertySource(properties="app.partner-directory.enabled=true")
class Qa30CampaignQueueIT extends Qa30Fixture {
    private static final String ROUTE="/admin/partner-publication-campaigns";
    private static final Instant NOW=Instant.parse("2026-12-30T04:00:00Z");
    private static final LocalDateTime TIME=LocalDateTime.ofInstant(NOW,ZoneOffset.UTC);
    @TestBean(name="onboardingClock",methodName="campaignClock") Clock clock;
    static Clock campaignClock(){return Clock.fixed(NOW,ZoneOffset.UTC);}
    private T3OperationsIT.Browser operator;

    @BeforeEach void grantOperator() throws Exception {
        f.jdbc.update("""
            INSERT INTO partner_campaign_operator_grants(user_id,permission_code,purpose,state,granted_by,decision_ref,valid_from,valid_until)
            VALUES(?,'partner:publication-campaign:manage','PARTNER_DIRECTORY_VOLUNTARY_PUBLICATION','ACTIVE',?,'QA30 synthetic operator',?,?)
            """,f.admin.id,f.admin.id,TIME.minusDays(1),TIME.plusDays(1));
        operator=f.login(f.admin,null);
    }

    private String campaign() {
        var id=id();
        f.jdbc.update("""
            INSERT INTO partner_publication_campaigns(id,version,state,purpose,label,created_by,created_at,expires_at)
            VALUES(?,2,'ACTIVE','PARTNER_DIRECTORY_VOLUNTARY_PUBLICATION','QA30 synthetic',?,?,?)
            """,id,f.admin.id,TIME.minusHours(2),TIME.plusDays(7));
        return id;
    }

    private String org(boolean currentManager) {
        var org=f.org(Organization.Type.ENTERPRISE);
        var manager=f.user(Role.ENTERPRISE,org);
        var application=id();
        var policy=f.jdbc.queryForObject("SELECT policy_version FROM org_verification_policies ORDER BY policy_version LIMIT 1",String.class);
        f.jdbc.update("""
            INSERT INTO organization_applications(id,owner_user_id,purpose,organization_type,target_organization_id,state,version,submission_no,identity_fingerprint,data_json,policy_version,missing_fields_json,created_at,updated_at)
            VALUES(?,?,'JOIN_REPRESENTATIVE','ENTERPRISE',?,'APPROVED',3,1,?,'{}',?,'[]',?,?)
            """,application,manager.id,org,"5".repeat(64),policy,TIME.minusDays(2),TIME.minusDays(2));
        f.jdbc.update("""
            INSERT INTO org_application_submissions(application_id,submission_no,application_version,snapshot_json,snapshot_sha256,submitted_by,submitted_at)
            VALUES(?,1,2,'{}',?,?,?)
            """,application,"5".repeat(64),manager.id,TIME.minusDays(2));
        f.jdbc.update("""
            INSERT INTO organization_mandates(id,organization_id,subject_user_id,kind,state,source_application_id,source_submission_no,granted_by,decision_ref,valid_from,valid_until,permission_ceiling_json,profile_field_ceiling_json)
            VALUES(?,?,?,'ENTERPRISE_PRIMARY','ACTIVE',?,1,?,'QA30 synthetic manager',?,?,JSON_ARRAY('partner:profile:manage'),'[]')
            """,id(),org,manager.id,application,f.admin.id,TIME.minusDays(2),currentManager?TIME.plusDays(1):TIME.minusSeconds(1));
        return org;
    }

    private void released(String org) {
        var profile=id();
        f.jdbc.update("""
            INSERT INTO partner_profiles(id,organization_id,published_version,publication_sequence,created_at,updated_at)
            VALUES(?,?,NULL,0,?,?)
            """,profile,org,TIME,TIME);
        f.jdbc.update("""
            INSERT INTO partner_publications(profile_id,version,organization_version,data_json,snapshot_sha256,published_by,published_at)
            VALUES(?,1,1,'{}',?,?,?)
            """,profile,"2".repeat(64),f.admin.id,TIME);
        f.jdbc.update("""
            INSERT INTO partner_audience_release_sets(profile_id,release_version,publication_version,actor_id,authority_sha256,
                policy_version,projection_version,provenance,occurred_at)
            VALUES(?,1,1,?,?,'qa30','qa30','EXPLICIT_COMMAND',?)
            """,profile,f.admin.id,"3".repeat(64),TIME);
        f.jdbc.update("INSERT INTO partner_audience_release_entries VALUES(?,1,'EMAIL_VERIFIED_DISCOVERY','[]',1,'[]','[]',?)",profile,"4".repeat(64));
        f.jdbc.update("UPDATE partner_profiles SET current_release_version=1,published_version=1,publication_sequence=1 WHERE id=?",profile);
    }

    private String invitation(String campaign,String org,String state,LocalDateTime expiry) {
        var id=id();
        f.jdbc.update("""
            INSERT INTO partner_publication_invitations(id,campaign_id,organization_id,audience,state,created_by,created_at,expires_at,last_action_at)
            VALUES(?,?,?,'EMAIL_VERIFIED_DISCOVERY',?,?,?,?,?)
            """,id,campaign,org,state,f.admin.id,TIME.minusHours(1),expiry,TIME);
        return id;
    }

    private HttpResponse<String> queue(T3OperationsIT.Browser b,String campaign,String... orgs) throws Exception {
        return b.call("POST",ROUTE+"/"+campaign+"/invitations",Map.of("expectedVersion",2,"organizationIds",List.of(orgs)),id(),true);
    }

    private Map<String,String> candidates(String id) throws Exception {
        var result=new HashMap<String,String>();
        for(int n=0;n<20;n++){
            var page=expect(get(operator,ROUTE+"/"+id+"/candidates?size=100&page="+n,null),200);
            for(var row:page.get("items"))result.put(row.get("organizationId").asString(),row.get("state").asString());
            if(result.size()>=page.get("totalElements").asInt())return result;
        }
        throw new AssertionError("Candidate fixture exceeded expected pages");
    }

    private int count(String campaign,String org) {
        return f.jdbc.queryForObject("SELECT COUNT(*) FROM partner_publication_invitations WHERE campaign_id=? AND organization_id=?",Integer.class,campaign,org);
    }

    @Test void CQ01_alreadyReleasedOrganizationIsNotQueued() throws Exception {
        var a=org(true);var b=org(true);var campaign=campaign();released(a);
        var states=candidates(campaign);
        assertEquals("ALREADY_SHARED",states.get(a));
        assertEquals("ELIGIBLE",states.get(b));
        var batch=expect(queue(operator,campaign,a,b),202);
        assertEquals(1,batch.get("blocked").asInt());
        assertEquals(1,batch.get("queued").asInt());
        assertEquals(0,count(campaign,a));
        assertEquals(1,count(campaign,b));
        assertEquals(1,expect(get(operator,ROUTE+"/"+campaign+"/summary",null),200).get("queuedInvitations").asInt());
    }

    @Test void CQ02_expiredManagerMandateBlocksInvitation() throws Exception {
        var a=org(false);var b=org(true);var campaign=campaign();
        assertEquals("NO_CURRENT_MANAGER",candidates(campaign).get(a));
        var batch=expect(queue(operator,campaign,a,b),202);
        assertEquals(1,batch.get("blocked").asInt());
        assertEquals(1,batch.get("queued").asInt());
        assertEquals(0,count(campaign,a));
        assertEquals(1,count(campaign,b));
    }

    @Test void CQ03_distinguishesExistingOptedOutAndFreshInOneBatch() throws Exception {
        var a=org(true);var b=org(true);var c=org(true);var campaign=campaign();
        invitation(campaign,a,"QUEUED",TIME.plusHours(2));
        f.jdbc.update("INSERT INTO partner_campaign_optouts VALUES(?,?,'EMAIL_VERIFIED_DISCOVERY',?,?)",campaign,b,f.admin.id,TIME);
        var batch=expect(queue(operator,campaign,a,b,c),202);
        assertEquals(1,batch.get("alreadyExists").asInt());
        assertEquals(1,batch.get("blocked").asInt());
        assertEquals(1,batch.get("queued").asInt());
        assertEquals(List.of(1,0,1),List.of(count(campaign,a),count(campaign,b),count(campaign,c)));
    }

    @Test void CQ04_twoCampaignsShareTheOperatorsRollingBudget() throws Exception {
        var previous=campaign();
        for(int i=0;i<99;i++)invitation(previous,f.org(Organization.Type.ENTERPRISE),"QUEUED",TIME.plusHours(3));
        var a=org(true);var b=org(true);var one=campaign();var two=campaign();
        var second=f.login(f.admin,null);
        var answers=parallel(()->queue(operator,one,a),()->queue(second,two,b));
        assertEquals(List.of(202,429),answers.stream().map(HttpResponse::statusCode).sorted().toList());
        rejection(answers.stream().filter(r->r.statusCode()==429).findFirst().orElseThrow(),429,"RATE_LIMITED");
        assertEquals(1,count(one,a)+count(two,b));
        assertEquals(100,f.jdbc.queryForObject("SELECT COUNT(*) FROM partner_publication_invitations WHERE created_by=? AND created_at>?",Integer.class,f.admin.id,TIME.minusDays(1)));
    }

    @Test void CQ05_summaryExcludesExpiredAndOtherCampaignRows() throws Exception {
        var a=campaign();var b=campaign();
        invitation(a,f.enterprise,"QUEUED",TIME.plusHours(1));
        invitation(a,f.school,"QUEUED",TIME.minusSeconds(1));
        var analyzed=invitation(a,f.org(Organization.Type.ENTERPRISE),"VIEWED",TIME.plusHours(1));
        invitation(b,f.enterprise,"QUEUED",TIME.plusHours(1));
        var notice=id();
        f.jdbc.update("""
            INSERT INTO org_notification_outbox(id,event_id,recipient_user_id,recipient_email,template_code,state,created_at)
            VALUES(?,?,?,?,'QA30','FAILED',?)
            """,notice,id(),f.hr.id,f.hr.email,TIME);
        f.jdbc.update("INSERT INTO partner_invitation_recipients VALUES(?,?,'EMAIL',?)",analyzed,f.hr.id,notice);
        JsonNode summary=expect(get(operator,ROUTE+"/"+a+"/summary",null),200);
        assertEquals(1,summary.get("queuedInvitations").asInt());
        assertEquals(1,summary.get("pendingInvitations").asInt());
        assertEquals(1,summary.get("failedDeliveries").asInt());
    }
}
