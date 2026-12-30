package vn.utbridora.auth;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import vn.utbridora.auth.freelance.FreelanceInputs.Terms;
import vn.utbridora.auth.user.UserAccount;
import static org.junit.jupiter.api.Assertions.*;

class Qa30StudentEvidenceIT extends Qa30Fixture {
    private static final String ROUTE = "/freelance/me/evidence";
    private String cooperation;

    @BeforeEach void seedEligibility() {
        cooperation = cooperation();
        enroll(f.student);
        enroll(f.otherStudent);
    }

    private void enroll(UserAccount user) {
        var roster = id();
        f.jdbc.update("""
            INSERT INTO student_rosters(id,school_org_id,student_code,user_id,full_name,email,major_code,term_code,created_at)
            SELECT ?,school_org_id,?,?,'Synthetic evidence student',?,'IT',term_code,UTC_TIMESTAMP(6) FROM terms WHERE id=?
            """, roster, "EV-" + roster.substring(0, 8), user.id, user.email, f.term);
        f.jdbc.update("""
            INSERT INTO student_term_eligibilities(
                id,student_roster_id,term_code,user_id,school_org_id,term_id,school_approved,approved_by,approved_at,created_at)
            SELECT ?,?,term_code,?,school_org_id,id,true,?,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6) FROM terms WHERE id=?
            """, id(), roster, user.id, f.staff.id, f.term);
    }

    private String agreement(UserAccount student, String title, String state) {
        var t = Instant.parse("2026-12-01T00:00:00Z");
        var terms = new Terms(UUID.fromString(f.school), title, "QA scope", "Synthetic result", "Acceptance criteria",
            List.of("IT"), 2, t, t.plusSeconds(60), t.plusSeconds(120), t.plusSeconds(240), "0", "VND");
        var json = f.json.writeValueAsString(terms);
        var project = id();
        var app = id();
        var offer = id();
        var key = id();
        f.jdbc.update("""
            INSERT INTO freelance_projects(id,enterprise_org_id,school_org_id,cooperation_id,term_id,created_by,published_revision,capacity)
            VALUES(?,?,?,?,?,?,1,2)
            """, project, f.enterprise, f.school, cooperation, f.term, f.hr.id);
        f.jdbc.update("INSERT INTO freelance_project_revisions(project_id,revision,state,terms_json) VALUES(?,1,'PUBLISHED',?)", project, json);
        f.jdbc.update("""
            INSERT INTO freelance_applications(id,project_id,project_revision,student_user_id,state,message,shared_fields_json,selected_snapshot_json)
            VALUES(?,?,1,?,'ACCEPTED','QA evidence',JSON_ARRAY(),JSON_OBJECT())
            """, app, project, student.id);
        f.jdbc.update("""
            INSERT INTO freelance_offers(id,application_id,offer_number,state,terms_json,confirm_by)
            VALUES(?,?,1,'ACCEPTED',?,UTC_TIMESTAMP(6))
            """, offer, app, json);
        f.jdbc.update("""
            INSERT INTO freelance_agreements(id,application_id,project_id,project_revision,offer_id,student_user_id,accepted_by,terms_json,milestone_json,state)
            VALUES(?,?,?,1,?,?,?,?,JSON_ARRAY(),?)
            """, key, app, project, offer, student.id, student.id, json, state);
        return key;
    }

    private void feedback(String agreement, String side, UserAccount author, boolean share) {
        f.jdbc.update("""
            INSERT INTO freelance_quality_feedback(id,agreement_id,side,scores_json,comment,created_by,share_evidence)
            VALUES(?,?,?,JSON_OBJECT('QUALITY',5,'TIMELINESS',4,'COMMUNICATION',3),'Synthetic feedback',?,?)
            """, id(), agreement, side, author.id, share);
    }

    private String shared(UserAccount student, String title) {
        var key = agreement(student, title, "CLOSED");
        feedback(key, "STUDENT", student, true);
        return key;
    }

    private JsonNode list(T3OperationsIT.Browser actor, String cursor) throws Exception {
        return expect(get(actor, cursor == null ? ROUTE : ROUTE + "?cursor=" + cursor, null), 200);
    }

    @Test void EV01_onlyClosedOptedInAgreementsAppear() throws Exception {
        String visible = shared(f.student, "Visible learner work");
        feedback(agreement(f.student, "Open control", "ACTIVE"), "STUDENT", f.student, true);
        feedback(agreement(f.student, "Private control", "CLOSED"), "STUDENT", f.student, false);
        var rows = list(f.login(f.student, null), null).get("content");
        assertEquals(List.of(visible), values(rows, "agreementId"));
        assertEquals("CLOSED", rows.get(0).get("state").asString());
    }

    @Test void EV02_enterpriseFlagDoesNotReplaceStudentOptIn() throws Exception {
        var omitted = agreement(f.student, "Enterprise only", "CLOSED");
        feedback(omitted, "ENTERPRISE", f.hr, true);
        var included = shared(f.student, "Student approved");
        var rows = list(f.login(f.student, null), null).get("content");
        assertEquals(List.of(included), values(rows, "agreementId"));
    }

    @Test void EV03_studentsSeeOnlyTheirOwnTitleAndAgreement() throws Exception {
        var own = shared(f.student, "Alpha unique QA evidence");
        var other = shared(f.otherStudent, "Beta unique QA evidence");
        var a = list(f.login(f.student, null), null).get("content");
        var b = list(f.login(f.otherStudent, null), null).get("content");
        assertEquals(List.of(own), values(a, "agreementId"));
        assertEquals(List.of("Alpha unique QA evidence"), values(a, "title"));
        assertEquals(List.of(other), values(b, "agreementId"));
        assertEquals(List.of("Beta unique QA evidence"), values(b, "title"));
    }

    private List<String> seedShared(int count) {
        var keys = new ArrayList<String>();
        for (int i = 0; i < count; i++) keys.add(shared(f.student, "Evidence entry " + i));
        return keys.stream().sorted().toList();
    }

    @Test void EV04_twentySixRowsReturnTwentyFiveThenOne() throws Exception {
        var keys = seedShared(26);
        var actor = f.login(f.student, null);
        var first = list(actor, null);
        assertEquals(keys.subList(0, 25), values(first.get("content"), "agreementId"));
        var second = list(actor, first.get("nextCursor").asString());
        assertEquals(List.of(keys.getLast()), values(second.get("content"), "agreementId"));
        assertTrue(second.get("nextCursor").isNull());
    }

    @Test void EV05_cursorFromAnotherStudentDoesNotChangeOwnView() throws Exception {
        seedShared(26);
        var own = shared(f.otherStudent, "Separate learner");
        var cursor = list(f.login(f.student, null), null).get("nextCursor").asString();
        var other = f.login(f.otherStudent, null);
        rejection(get(other, ROUTE + "?cursor=" + cursor, null), 400, "SCHEMA_VALIDATION");
        assertEquals(List.of(own), values(list(other, null).get("content"), "agreementId"));
    }
}
