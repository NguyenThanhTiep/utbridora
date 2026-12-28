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

class Qa01CatalogIT extends Qa01BrowserFixture {
    @Test void catalogBrowser() throws Exception {
        School school = school();
        String draftTerm = createTerm(school, "2029-ONE");
        String emptyTerm = createTerm(school, "2030-ONE");
        String first = createTerm(school, "2027-ONE");
        String second = createTerm(school, "2028-ONE");
        JsonNode firstCatalog = replace(school, first, null, List.of(major("FIRST")), 200);
        JsonNode secondCatalog = replace(school, second, null, List.of(major("SECOND")), 200);
        termManagement.update(school.actor(), first, key(), version(1), "ACTIVATE");
        termManagement.update(school.actor(), second, key(), version(1), "ACTIVATE");
        String student = account();
        String user = WorkflowValues.actor(auth(student));
        String roster = key();
        String studentCode = roster.substring(0, 12);
        jdbc.update("INSERT INTO memberships(id,user_id,organization_id,role,active,created_at,updated_at) VALUES(?,?,?,'STUDENT',true,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))",
            key(), user, school.org());
        jdbc.update("INSERT INTO student_rosters(id,school_org_id,student_code,user_id,full_name,email,major_code,term_code,created_at) VALUES(?,?,?,?,?,?,'FIRST','2027-ONE',UTC_TIMESTAMP(6))",
            roster, school.org(), studentCode, user, "Synthetic learner", student);
        linkStudent(school, roster, user, first, "2027-ONE", "FIRST", firstCatalog);
        linkStudent(school, roster, user, second, "2028-ONE", "SECOND", secondCatalog);
        runBrowser("catalog", Map.of("owner", school.email(), "draftTerm", draftTerm,
            "student", student, "emptyTerm", emptyTerm, "firstTerm", first, "secondTerm", second));
        JsonNode saved = readCatalog(school, draftTerm);
        assertEquals("QA-BROWSER", saved.get("entries").get(0).get("code").asString());
        assertEquals(saved.get("catalogVersion").asString(), jdbc.queryForObject(
            "SELECT catalog_version FROM academic_catalogs WHERE term_id=?", String.class, draftTerm));
    }

    @Test void C03_duplicateCodeDoesNotPartiallyReplace() throws Exception {
        School school = school();
        String term = createTerm(school, "2027-ONE");
        JsonNode saved = replace(school, term, null, List.of(major("GOOD")), 200);
        JsonNode failure = replace(school, term, saved.get("catalogVersion").asString(),
            List.of(major("NEW"), major("NEW")), 422);
        assertEquals("CATALOG_INVALID", failure.get("errorCode").asString());
        assertEquals(saved, readCatalog(school, term));
    }

    @Test void C04_staleCatalogWritePreservesWinningVersion() throws Exception {
        School school = school();
        String term = createTerm(school, "2027-ONE");
        JsonNode original = replace(school, term, null, List.of(major("ORIGINAL")), 200);
        String oldVersion = original.get("catalogVersion").asString();
        JsonNode winner = replace(school, term, oldVersion, List.of(major("WINNER")), 200);
        School secondSession = new School(school.actor(), school.org(), school.mandate(), login(school.email()), school.email());
        JsonNode failure = replace(secondSession, term, oldVersion, List.of(major("STALE")), 409);
        assertEquals("CATALOG_CHANGED", failure.get("errorCode").asString());
        assertEquals(winner, readCatalog(secondSession, term));
    }
}
