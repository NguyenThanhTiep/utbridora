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

class Qa01GovernanceIT extends Qa01WorkflowFixture {
    @Test void governanceBrowser() throws Exception {
        var maker = administrator();
        var checker = administrator();
        String checkerEmail = jdbc.queryForObject("SELECT email FROM users WHERE id=?", String.class, WorkflowValues.actor(checker));
        String org = activated(auth(account()), maker, false).get("targetOrganizationId").toString();
        String proposal = suspendProposal(maker, org).get("id").toString();
        jdbc.update("UPDATE organizations SET version=version+1 WHERE id=?", org);
        String additional = activated(auth(account()), maker, false).get("targetOrganizationId").toString();
        var stale = suspendProposal(maker, additional);
        jdbc.update("UPDATE organizations SET version=version+1 WHERE id=?", additional);
        assertEquals("STALE", confirm(checker, stale).get("state"));
        var fresh = suspendProposal(maker, additional);
        Qa01BrowserFixture.runBrowser(port, "governance", Map.of("checker", checkerEmail, "proposal", proposal,
            "stale", stale.get("id").toString(), "fresh", fresh.get("id").toString()));
        assertEquals("VERIFIED", jdbc.queryForObject("SELECT status FROM organizations WHERE id=?", String.class, org));
    }
}
