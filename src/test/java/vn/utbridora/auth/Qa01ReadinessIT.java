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

class Qa01ReadinessIT extends Qa01WorkflowFixture {
    @Test void A03_readinessReflectsCurrentMandateAndHidesOtherOrganizations() throws Exception {
        String email = account();
        String org = activated(auth(email), administrator(), true).get("targetOrganizationId").toString();
        var outsider = auth(account());
        var owner = auth(email);
        var current = readiness.read(owner, org);
        assertEquals(org, current.get("organizationId"));
        assertFalse(((List<?>) current.get("missing")).contains("MANDATE_EXPIRED"));
        jdbc.update("UPDATE organization_mandates SET valid_until=? WHERE organization_id=? AND subject_user_id=?",
            WorkflowValues.utc(now.get().minusSeconds(1)), org, WorkflowValues.actor(owner));
        var expired = readiness.read(owner, org);
        assertEquals(false, expired.get("operational"));
        assertTrue(((List<?>) expired.get("missing")).contains("MANDATE_EXPIRED"));
        assertCode(404, "RESOURCE_NOT_FOUND", () -> readiness.read(outsider, org));
    }

    @Test void RD02() throws Exception {
        var org=org();
        var before=readiness.read(org.owner(),org.id());
        expire(org);
        var after=readiness.read(org.owner(),org.id());
        assertNotEquals(before.get("missing"),after.get("missing"));
        assertEquals(false,after.get("operational"));
        assertTrue(((List<?>)after.get("missing")).contains("MANDATE_EXPIRED"));
        assertEquals(after,readiness.read(org.owner(),org.id()));
    }

    @Test void RD03() throws Exception {
        var first=org();
        var second=org();
        var unaffected=readiness.read(second.owner(),second.id());
        expire(first);
        assertTrue(((List<?>)readiness.read(first.owner(),first.id()).get("missing")).contains("MANDATE_EXPIRED"));
        assertEquals(unaffected,readiness.read(second.owner(),second.id()));
    }

    @Test void RD04() throws Exception {
        var org=org();
        var version=jdbc.queryForObject("SELECT version FROM organizations WHERE id=?",Long.class,org.id());
        var first=readiness.read(org.owner(),org.id());
        assertEquals(first,readiness.read(org.owner(),org.id()));
        assertEquals(version,jdbc.queryForObject("SELECT version FROM organizations WHERE id=?",Long.class,org.id()));
    }

    @Test void RD05() throws Exception {
        var org=org();
        String memberEmail=account();
        var member=auth(memberEmail);
        jdbc.update("INSERT INTO memberships(id,user_id,organization_id,role,active,created_at,updated_at) VALUES(?,?,?,'SCHOOL_STAFF',true,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))",
            key(),WorkflowValues.actor(member),org.id());
        expire(org);
        var missing=(List<?>)readiness.read(auth(memberEmail),org.id()).get("missing");
        assertTrue(missing.contains("REPRESENTATIVE_MISSING"));
        assertFalse(missing.contains("MANDATE_EXPIRED"));
        assertTrue(((List<?>)readiness.read(org.owner(),org.id()).get("missing")).contains("MANDATE_EXPIRED"));
    }
}
