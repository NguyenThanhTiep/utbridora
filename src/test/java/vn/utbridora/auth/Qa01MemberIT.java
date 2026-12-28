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

class Qa01MemberIT extends Qa01WorkflowFixture {
    @Test void M06_resendInvalidatesOldInviteVersionAndRevocationPreventsMembership() throws Exception {
        var owner = auth(account());
        String org = activated(owner, administrator(), true).get("targetOrganizationId").toString();
        var currentOwner = auth(jdbc.queryForObject("SELECT email FROM users WHERE id=?", String.class, WorkflowValues.actor(owner)));
        String inviteeEmail = account();
        var invitee = auth(inviteeEmail);
        var mandate = (Map<?, ?>) ((List<?>) organizationAuthority.own(currentOwner, 0, 25).get("content")).getFirst();
        var invitation = members.invite(currentOwner, org, key(), input(encode(Map.of("email", inviteeEmail,
            "role", "SCHOOL_STAFF", "expectedMandateVersion", mandate.get("version"))), "InviteMemberInput"));
        String id = invitation.get("id").toString();
        now.set(now.get().plusSeconds(301));
        var resent = members.invitationAction(currentOwner, org, id, key(), version(1), true);
        assertEquals(2L, ((Number) resent.get("version")).longValue());
        assertCode(409, "VERSION_CONFLICT", () -> members.respond(invitee, id, memberAccept(1), true));
        var revoked = members.invitationAction(currentOwner, org, id, key(), version(2), false);
        assertEquals("REVOKED", revoked.get("state"));
        assertCode(409, "STATE_CONFLICT", () -> members.respond(invitee, id, memberAccept(3), true));
        assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM memberships WHERE user_id=? AND organization_id=?",
            Integer.class, WorkflowValues.actor(invitee), org));
    }

    @Test void MEM02() throws Exception {
        var i = invite();
        now.set(now.get().plusSeconds(301));
        var resent = change(i,1,true);
        var listed = entry(members.list(i.owner(),i.org(),0,25,true),"content","id",i.id());
        assertEquals("PENDING",listed.get("state"));
        assertEquals(2L,number(listed,"version"));
        assertEquals(resent.get("id"),listed.get("id"));
    }

    @Test void MEM03() throws Exception {
        var i = invite();
        var revoked = change(i,1,false);
        assertEquals("REVOKED",revoked.get("state"));
        assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM memberships WHERE user_id=? AND organization_id=?",
            Integer.class,WorkflowValues.actor(auth(i.email())),i.org()));
    }

    @Test void MEM04() throws Exception {
        var i = invite();
        change(i,1,false);
        var recipient = auth(i.email());
        var listed = entry(members.own(recipient,0,25),"content","id",i.id());
        assertEquals("REVOKED",listed.get("state"));
        assertEquals(2L, number(listed,"version"));
        var body = input("{\"expectedVersion\":2,\"token\":null}", "DeclineMemberInput");
        assertCode(409,"STATE_CONFLICT",() -> members.respond(recipient,i.id(),body,false));
    }

    @Test void MEM05() throws Exception {
        var i = invite();
        now.set(now.get().plusSeconds(301));
        change(i,1,true);
        assertCode(409,"VERSION_CONFLICT",() -> change(i,1,false));
        assertEquals("PENDING",entry(members.list(i.owner(),i.org(),0,25,true),"content","id",i.id()).get("state"));
    }
}
