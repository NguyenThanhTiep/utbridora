package vn.utbridora.auth;

import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.core.Authentication;
import static org.junit.jupiter.api.Assertions.*;
import static vn.utbridora.auth.onboarding.OrganizationJson.*;
import vn.utbridora.auth.onboarding.OrganizationReadiness;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.operations.WorkflowValues;
import vn.utbridora.auth.partner.PartnerJson;
import vn.utbridora.auth.partner.PartnerProfiles;

abstract class Qa01WorkflowFixture extends PartnerDirectoryFixture {
    @Autowired protected OrganizationReadiness readiness;

    protected Publisher publication() throws Exception {
        var p = publisher(false);
        createDraft(p, draft());
        partners.confirm(p.actor(), p.org(), key(), confirmation(preview(p, true)), true);
        return p;
    }

    protected void removeActivity(Publisher p, Map<String,Object> versions) {
        partners.withdraw(p.actor(), p.org(), key(), partner(PartnerJson.obj(
            "expectedVersion", versions.get("draftVersion"), "expectedPublicationVersion", versions.get("publishedVersion"),
            "expectedReleaseVersion", versions.get("releaseVersion"), "audience", PartnerProfiles.EARLY,
            "groups", List.of("ACTIVITY")), "WithdrawInput"), false);
    }





    protected String groupsFor(Publisher p, Object version) {
        return jdbc.queryForObject("""
            SELECT CAST(e.groups_json AS CHAR) FROM partner_audience_release_entries e
            JOIN partner_profiles p ON p.id=e.profile_id
            WHERE p.organization_id=? AND e.audience=? AND e.release_version=?
            """, String.class, p.org(), PartnerProfiles.EARLY, version);
    }

    protected record Invite(Authentication owner, String org, String id, String email) {}

    protected Invite invite() throws Exception {
        String ownerEmail = account();
        String org = activated(auth(ownerEmail), administrator(), true).get("targetOrganizationId").toString();
        var owner = auth(ownerEmail);
        String recipient = account();
        var invitation = members.invite(owner, org, key(), input(encode(Map.of(
            "email", recipient, "role", "SCHOOL_STAFF", "expectedMandateVersion", 1)), "InviteMemberInput"));
        return new Invite(owner,org,invitation.get("id").toString(),recipient);
    }

    protected Map<String,Object> change(Invite i, int version, boolean resend) {
        return members.invitationAction(i.owner(),i.org(),i.id(),key(),version(version),resend);
    }





    protected List<String> queue(List<Publisher> publishers) {
        var operator = administrator();
        jdbc.update("INSERT INTO partner_campaign_operator_grants VALUES(?,'partner:publication-campaign:manage','PARTNER_DIRECTORY_VOLUNTARY_PUBLICATION','ACTIVE',1,?,'QA-OPERATOR',?,?)",
            WorkflowValues.actor(operator),WorkflowValues.actor(administrator()),WorkflowValues.utc(now.get().minusSeconds(1)),
            WorkflowValues.utc(now.get().plusSeconds(86400)));
        var campaign = as(operator, () -> campaigns.create(operator,key(),partner(Map.of(
            "purpose","PARTNER_DIRECTORY_VOLUNTARY_PUBLICATION","label","QA independent responses"),"CampaignInput")));
        String id=campaign.get("campaignId").toString();
        as(operator, () -> campaigns.command(operator,id,key(),partner(Map.of("expectedVersion",1,"action","ACTIVATE"),"CampaignCommand")));
        as(operator, () -> campaigns.queue(operator,id,key(),partner(Map.of("expectedVersion",2,
            "organizationIds",publishers.stream().map(Publisher::org).toList()),"InvitationQueue")));
        return publishers.stream().map(p -> jdbc.queryForObject(
            "SELECT id FROM partner_publication_invitations WHERE campaign_id=? AND organization_id=?",String.class,id,p.org())).toList();
    }

    protected Map<String,Object> response(Publisher p,String id,int version,String action) {
        return campaigns.respond(p.actor(),p.org(),id,key(),partner(Map.of("expectedVersion",version,"action",action),"InvitationResponse"));
    }



    protected long invitationResponses(String id) {
        return jdbc.queryForObject("SELECT COUNT(*) FROM audit_logs WHERE resource_id=? AND action IN ('PUBLICATION_INVITATION_VIEWED','PUBLICATION_INVITATION_DEFERRED','PUBLICATION_INVITATION_DECLINED')",Long.class,id);
    }



    protected record Org(Authentication owner,String id) {}

    protected Org org() throws Exception {
        String email=account();
        var result=activated(auth(email),administrator(),true);
        return new Org(auth(email),result.get("targetOrganizationId").toString());
    }

    protected void expire(Org org) {
        jdbc.update("UPDATE organization_mandates SET valid_until=? WHERE organization_id=? AND subject_user_id=?",
            WorkflowValues.utc(now.get().minusSeconds(1)),org.id(),WorkflowValues.actor(org.owner()));
    }





    protected static long number(Map<?,?> object,String key) {
        return ((Number)object.get(key)).longValue();
    }

    protected static Map<?,?> entry(Map<String,Object> result,String collection,String key,String id) {
        return ((List<?>)result.get(collection)).stream().map(v -> (Map<?,?>)v)
            .filter(v -> id.equals(v.get(key))).findFirst().orElseThrow();
    }

    protected static tools.jackson.databind.JsonNode memberAccept(int expectedVersion) {
        var data = new java.util.LinkedHashMap<String, Object>();
        data.put("expectedVersion", expectedVersion);
        data.put("token", null);
        data.put("displayName", null);
        data.put("newPassword", null);
        return input(encode(data), "AcceptMemberInput");
    }

    protected String respond(Publisher publisher, String invitation, CountDownLatch start, String action) throws InterruptedException {
        if (!start.await(5, TimeUnit.SECONDS)) throw new AssertionError("Concurrent test could not start both commands");
        try {
            return campaigns.respond(publisher.actor(), publisher.org(), invitation, key(), partner(
                Map.of("expectedVersion", 1, "action", action), "InvitationResponse")).get("state").toString();
        } catch (OperationFailure failure) {
            if (failure.status != 409) throw failure;
            return failure.code;
        }
    }
}
