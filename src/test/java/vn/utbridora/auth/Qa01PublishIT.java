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

class Qa01PublishIT extends Qa01WorkflowFixture {
    @Test void P05_twoCommandsForSameInvitationVersionHaveOneWinner() throws Exception {
        var partner = publisher(false);
        var operator = administrator();
        jdbc.update("INSERT INTO partner_campaign_operator_grants VALUES(?,'partner:publication-campaign:manage','PARTNER_DIRECTORY_VOLUNTARY_PUBLICATION','ACTIVE',1,?,'QA-OPERATOR',?,?)",
            WorkflowValues.actor(operator), WorkflowValues.actor(administrator()),
            WorkflowValues.utc(now.get().minusSeconds(1)), WorkflowValues.utc(now.get().plusSeconds(86400)));
        var campaign = as(operator, () -> campaigns.create(operator, key(), partner(Map.of(
            "purpose", "PARTNER_DIRECTORY_VOLUNTARY_PUBLICATION", "label", "QA concurrent responses"), "CampaignInput")));
        String campaignId = campaign.get("campaignId").toString();
        as(operator, () -> campaigns.command(operator, campaignId, key(), partner(Map.of("expectedVersion", 1, "action", "ACTIVATE"), "CampaignCommand")));
        as(operator, () -> campaigns.queue(operator, campaignId, key(), partner(Map.of("expectedVersion", 2,
            "organizationIds", List.of(partner.org())), "InvitationQueue")));
        String invitation = jdbc.queryForObject("SELECT id FROM partner_publication_invitations WHERE campaign_id=?", String.class, campaignId);
        var start = new CountDownLatch(1);
        try (var workers = Executors.newFixedThreadPool(2)) {
            var viewed = workers.submit(() -> respond(partner, invitation, start, "VIEW"));
            var declined = workers.submit(() -> respond(partner, invitation, start, "DECLINE_CAMPAIGN"));
            start.countDown();
            var results = List.of(viewed.get(15, TimeUnit.SECONDS), declined.get(15, TimeUnit.SECONDS));
            assertEquals(1L, results.stream().filter("VERSION_CONFLICT"::equals).count());
            var current = campaigns.read(partner.actor(), partner.org(), invitation);
            assertTrue(results.contains(current.get("state")));
            assertEquals(2L, ((Number) current.get("version")).longValue());
        }
    }

    @Test void PUBI02() throws Exception {
        var first=publisher(false);
        var second=publisher(false);
        var ids=queue(List.of(first,second));
        try (var pool=Executors.newFixedThreadPool(2)) {
            var a=pool.submit(() -> response(first,ids.getFirst(),1,"VIEW"));
            var b=pool.submit(() -> response(second,ids.getLast(),1,"LATER"));
            assertEquals("VIEWED",a.get(15,TimeUnit.SECONDS).get("state"));
            assertEquals("DEFERRED",b.get(15,TimeUnit.SECONDS).get("state"));
        }
    }

    @Test void PUBI03() throws Exception {
        var p=publisher(false);
        String id=queue(List.of(p)).getFirst();
        response(p,id,1,"VIEW");
        long events=invitationResponses(id);
        assertEquals(1,events);
        assertCode(409,"VERSION_CONFLICT",() -> response(p,id,1,"LATER"));
        assertEquals(events,invitationResponses(id));
    }

    @Test void PUBI04() throws Exception {
        var p=publisher(false);
        String id=queue(List.of(p)).getFirst();
        var updated=response(p,id,1,"LATER");
        assertEquals(updated,campaigns.read(p.actor(),p.org(),id));
        assertEquals(updated,entry(campaigns.own(p.actor(),p.org(),0,25),"items","invitationId",id));
    }

    @Test void PUBI05() throws Exception {
        var p=publisher(false);
        String id=queue(List.of(p)).getFirst();
        response(p,id,1,"VIEW");
        assertCode(409,"VERSION_CONFLICT",() -> response(p,id,1,"LATER"));
        var current=campaigns.read(p.actor(),p.org(),id);
        assertEquals("VIEWED",current.get("state"));
        assertEquals("DEFERRED",response(p,id,(int)number(current,"version"),"LATER").get("state"));
    }
}
