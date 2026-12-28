package vn.utbridora.auth;

import java.net.CookieManager;
import java.net.CookiePolicy;
import java.net.ServerSocket;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.Authentication;
import org.springframework.test.context.TestPropertySource;
import tools.jackson.databind.JsonNode;
import vn.utbridora.auth.operations.OperationLedger;
import vn.utbridora.auth.operations.WorkflowValues;
import vn.utbridora.auth.partner.PartnerProfiles;

import static org.junit.jupiter.api.Assertions.*;
import static vn.utbridora.auth.onboarding.OrganizationJson.*;

class Qa01DirectoryIT extends Qa01BrowserFixture {
    @Test void directoryBrowser() throws Exception {
        var viewers = new LinkedHashMap<String, String>();
        for (int i = 1; i <= 5; i++) viewers.put("viewerD0" + i, account());
        String actor = WorkflowValues.actor(administrator());
        String prefix = "Mạng lưới QA " + key().substring(0, 8);
        String payload = encode(draft());
        String hash = OperationLedger.payloadHash(draft());
        for (int i = 0; i < 28; i++) {
            String org = key();
            String profile = key();
            String label = prefix + " " + String.format(Locale.ROOT, "%02d", i);
            jdbc.update("INSERT INTO organizations(id,name,type,status,created_at,data_mode) VALUES(?,?,?,'VERIFIED',UTC_TIMESTAMP(6),'DEMO')",
                org, label, i < 14 ? "ENTERPRISE" : "UNIVERSITY");
            jdbc.update("INSERT INTO partner_profiles(id,organization_id,created_at,updated_at) VALUES(?,?,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))", profile, org);
            jdbc.update("INSERT INTO partner_publications VALUES(?,1,1,?,?,?,UTC_TIMESTAMP(6))", profile, payload, hash, actor);
            jdbc.update("INSERT INTO partner_audience_release_sets(profile_id,release_version,publication_version,actor_id,authority_sha256,policy_version,projection_version,provenance,occurred_at,original_granted_at) VALUES(?,1,1,?,?,?,?,'EXPLICIT_COMMAND',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))",
                profile, actor, hash, PartnerProfiles.POLICY, PartnerProfiles.PROJECTION);
            jdbc.update("INSERT INTO partner_audience_release_entries VALUES(?,1,?,'[\"CORE\"]',1,'[]','[]',?)", profile, PartnerProfiles.EARLY, hash);
            jdbc.update("UPDATE partner_profiles SET published_version=1,publication_sequence=1,current_release_version=1 WHERE id=?", profile);
        }
        viewers.put("prefix", prefix);
        runBrowser("directory", viewers);
    }
}
