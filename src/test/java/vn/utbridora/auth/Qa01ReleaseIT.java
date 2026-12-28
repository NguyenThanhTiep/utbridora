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

class Qa01ReleaseIT extends Qa01WorkflowFixture {
    @Test void R04_removingEarlyActivityPreservesBothCoreReleases() throws Exception {
        var publisher = publisher(false);
        var fullReader = publisher(true);
        var earlyReader = auth(account());
        createDraft(publisher, draft());
        partners.confirm(publisher.actor(), publisher.org(), key(), confirmation(preview(publisher, true)), true);
        var before = partners.own(publisher.actor(), publisher.org(), false);
        partners.withdraw(publisher.actor(), publisher.org(), key(), partner(PartnerJson.obj(
            "expectedVersion", before.get("draftVersion"), "expectedPublicationVersion", before.get("publishedVersion"),
            "expectedReleaseVersion", before.get("releaseVersion"), "audience", PartnerProfiles.EARLY,
            "groups", List.of("ACTIVITY")), "WithdrawInput"), false);
        var limited = partners.detail(earlyReader, null, publisher.org(), true, true);
        var full = partners.detail(fullReader.actor(), fullReader.org(), publisher.org(), false, true);
        assertEquals(publisher.org(), limited.get("organizationId"));
        assertEquals(publisher.org(), full.get("organizationId"));
        assertEquals("https://organization.synthetic.test", full.get("website"));
        var own = partners.own(publisher.actor(), publisher.org(), false);
        assertEquals(before.get("publishedVersion"), own.get("publishedVersion"));
        assertNotEquals(before.get("releaseVersion"), own.get("releaseVersion"));
        assertFalse(jdbc.queryForObject("""
            SELECT CAST(e.groups_json AS CHAR) FROM partner_audience_release_entries e
            JOIN partner_profiles p ON p.id=e.profile_id AND p.current_release_version=e.release_version
            WHERE p.organization_id=? AND e.audience=?
            """, String.class, publisher.org(), PartnerProfiles.EARLY).contains("ACTIVITY"));
    }

    @Test void REL02() throws Exception {
        var p = publication();
        var reader = publisher(true);
        var before = partners.detail(reader.actor(), reader.org(), p.org(), false, false);
        removeActivity(p, partners.own(p.actor(), p.org(), false));
        var after = partners.detail(reader.actor(), reader.org(), p.org(), false, false);
        assertEquals(before.get("website"), after.get("website"));
        assertEquals(before.get("activity"), after.get("activity"));
        assertNotNull(after.get("website"));
    }

    @Test void REL03() throws Exception {
        var p = publication();
        String email = account();
        var original = partners.detail(auth(email), null, p.org(), true, false);
        removeActivity(p, partners.own(p.actor(), p.org(), false));
        var first = partners.detail(auth(email), null, p.org(), true, false);
        var second = partners.detail(auth(email), null, p.org(), true, false);
        assertEquals(first, second);
        assertEquals(original.get("core"), second.get("core"));
        assertEquals("NOT_PUBLISHED", ((Map<?,?>) second.get("activity")).get("state"));
    }

    @Test void REL04() throws Exception {
        var p = publication();
        var old = partners.own(p.actor(), p.org(), false);
        removeActivity(p, old);
        var latest = partners.own(p.actor(), p.org(), false);
        assertCode(409, "VERSION_CONFLICT", () -> removeActivity(p, old));
        assertEquals(latest, partners.own(p.actor(), p.org(), false));
    }

    @Test void REL05() throws Exception {
        var p = publication();
        var before = partners.own(p.actor(), p.org(), false);
        removeActivity(p, before);
        var after = partners.own(p.actor(), p.org(), false);
        assertEquals(number(before,"releaseVersion")+1, number(after,"releaseVersion"));
        assertEquals(before.get("publishedVersion"), after.get("publishedVersion"));
        assertTrue(groupsFor(p, before.get("releaseVersion")).contains("ACTIVITY"));
        assertFalse(groupsFor(p, after.get("releaseVersion")).contains("ACTIVITY"));
    }
}
