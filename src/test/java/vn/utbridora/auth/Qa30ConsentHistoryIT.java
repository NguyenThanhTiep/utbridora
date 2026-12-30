package vn.utbridora.auth;

import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import vn.utbridora.auth.modules.student.port.StudentConsentPort.ConsentGrant;
import static org.junit.jupiter.api.Assertions.*;

class Qa30ConsentHistoryIT extends Qa30Fixture {
    private static final String ROUTE = "/students/me/consents";
    private static final Instant GRANTED = Instant.parse("2026-12-30T00:00:00Z");

    private String history(String student, int entries) {
        String lineage = id();
        f.jdbc.update("""
            INSERT INTO student_consent_lineages(id,student_user_id,school_org_id,term_id,recipient_org_id,purpose,version)
            VALUES(?,?,?,?,?,'ENTERPRISE_PROFILE',?)
            """, lineage, student, f.school, f.term, f.enterprise, entries);
        return lineage;
    }

    private void entry(String key, String lineage, String student, String replacedBy, Instant revokedAt) {
        var grant = new ConsentGrant(key, 1, 3, student, f.school, f.term, f.enterprise, id(),
            "ENTERPRISE_PROFILE", List.of("FULL_NAME"), GRANTED, GRANTED.plusSeconds(3600),
            revokedAt, "QA30", replacedBy);
        f.jdbc.update("INSERT INTO student_consents VALUES(?,?,?,?)", key, lineage, student, f.json.writeValueAsString(grant));
    }

    private JsonNode read(T3OperationsIT.Browser actor, int page, int size) throws Exception {
        return expect(get(actor, ROUTE + "?page=" + page + "&size=" + size, null), 200);
    }

    @Test void CH01_eachStudentReadsOnlyTheirOwnRows() throws Exception {
        String a = history(f.student.id, 2), b = history(f.otherStudent.id, 1);
        var aIds = List.of(id(), id()).stream().sorted().toList();
        var bId = id();
        for (var key : aIds) entry(key, a, f.student.id, null, null);
        entry(bId, b, f.otherStudent.id, null, null);
        assertEquals(aIds, values(read(f.login(f.student, null), 0, 25).get("content"), "consentId"));
        assertEquals(List.of(bId), values(read(f.login(f.otherStudent, null), 0, 25).get("content"), "consentId"));
    }

    @Test void CH02_pagesIncludeReplacedAndRevokedHistoryWithOriginalMarkers() throws Exception {
        var keys = List.of(id(), id(), id()).stream().sorted().toList();
        var lineage = history(f.student.id, 3);
        entry(keys.get(0), lineage, f.student.id, keys.get(2), null);
        entry(keys.get(1), lineage, f.student.id, null, GRANTED.plusSeconds(120));
        entry(keys.get(2), lineage, f.student.id, null, null);
        f.jdbc.update("UPDATE student_consent_lineages SET current_consent_id=? WHERE id=?", keys.get(2), lineage);
        var actor = f.login(f.student, null);
        var first = read(actor, 0, 2);
        var second = read(actor, 1, 2);
        assertEquals(keys.subList(0, 2), values(first.get("content"), "consentId"));
        assertEquals(List.of(keys.get(2)), values(second.get("content"), "consentId"));
        assertEquals(3, first.get("totalElements").asInt());
        assertEquals(3, second.get("totalElements").asInt());
        assertEquals(keys.get(2), first.get("content").get(0).get("replacedByConsentId").asString());
        assertEquals(GRANTED.plusSeconds(120), Instant.parse(first.get("content").get(1).get("revokedAt").asString()));
    }

    @Test void CH03_newPrincipalHasEmptyHistoryDespiteOtherRows() throws Exception {
        entry(id(), history(f.otherStudent.id, 1), f.otherStudent.id, null, null);
        var empty = read(f.login(f.student, null), 0, 25);
        assertTrue(empty.get("content").isEmpty());
        assertEquals(0, empty.get("totalElements").asInt());
    }

    @Test void CH04_invalidSizeAndPastLastPageBehaveDifferently() throws Exception {
        entry(id(), history(f.student.id, 1), f.student.id, null, null);
        var actor = f.login(f.student, null);
        expect(get(actor, ROUTE + "?size=0", null), 400);
        var empty = read(actor, 1, 1);
        assertTrue(empty.get("content").isEmpty());
        assertEquals(1, empty.get("totalElements").asInt());
    }

    @Test void CH05_membershipRevocationBlocksReadingExistingHistory() throws Exception {
        var key = id();
        entry(key, history(f.student.id, 1), f.student.id, null, null);
        var actor = f.login(f.student, null);
        assertEquals(List.of(key), values(read(actor, 0, 25).get("content"), "consentId"));
        f.jdbc.update("UPDATE memberships SET active=false WHERE user_id=? AND organization_id=?", f.student.id, f.school);
        rejection(get(actor, ROUTE, null), 403, "ACCESS_DENIED");
        assertEquals(1, f.count("student_consents", "id", key));
    }
}
