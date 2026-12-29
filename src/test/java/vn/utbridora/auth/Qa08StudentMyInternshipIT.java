package vn.utbridora.auth;

import java.util.List;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class Qa08StudentMyInternshipIT extends Qa08IntegrationFixture {

    private static final String BASE = "/t3/me/cases";

    // MI01: Kiem tra trang thai ho so voi database that.
    @Test
    void MI01_caseStateMatchesRealDatabase() throws Exception {

        f.consume(f.approved);

        String caseId = f.caseId(f.placement);

        var actor = f.login(f.student, null);

        var before = expect(
                actor.call("GET", BASE, null, null, false),
                200
        );

        assertEquals(1, before.get("totalElements").asInt());

        var initial = before.get("content").get(0);

        assertEquals(caseId, initial.get("caseId").asString());

        assertEquals(
                "WAITING_START",
                initial.get("state").asString()
        );

        f.activate(f.placement);

        f.consume(f.publish(f.placement));

        var after = expect(
                actor.call("GET", BASE, null, null, false),
                200
        );

        var row = after.get("content").get(0);

        assertEquals(caseId, row.get("caseId").asString());

        assertEquals(
                "IN_PROGRESS",
                row.get("state").asString()
        );

        var database = f.jdbc.queryForMap("""
                SELECT state, version, student_user_id,
                       school_org_id, enterprise_org_id, term_id
                FROM internship_cases
                WHERE id=?
                """, caseId);

        assertEquals(
                database.get("state"),
                row.get("state").asString()
        );

        assertEquals(
                ((Number) database.get("version")).longValue(),
                row.get("version").asLong()
        );

        assertEquals(
                f.student.id,
                row.get("studentUserId").asString()
        );

        assertEquals(
                f.school,
                row.get("schoolOrgId").asString()
        );

        assertEquals(
                f.enterprise,
                row.get("enterpriseOrgId").asString()
        );

        assertEquals(
                f.term,
                row.get("termId").asString()
        );

        // Ho so phai hien thi du chua co nhiem vu.
        assertEquals(
                0L,
                f.count(
                        "internship_task_assignments",
                        "case_id",
                        caseId
                )
        );
    }


    // MI02: Sinh vien chi duoc xem ho so cua minh.
    @Test
    void MI02_studentCannotReadAnotherStudentsCases()
            throws Exception {

        String ownCase = f.readyCase();

        var otherActor = f.login(f.otherStudent, null);

        var empty = expect(
                otherActor.call(
                        "GET", BASE, null, null, false
                ),
                200
        );

        assertEquals(0, empty.get("totalElements").asInt());

        assertEquals(0, empty.get("content").size());

        String otherPlacement =
                f.placement(f.otherStudent.id);

        f.activate(otherPlacement);

        f.consume(f.publish(otherPlacement));

        String foreignCase =
                f.caseId(otherPlacement);

        assertNotEquals(ownCase, foreignCase);

        var actor = f.login(f.student, null);

        var own = expect(
                actor.call(
                        "GET",
                        BASE + "?studentUserId="
                                + f.otherStudent.id,
                        null,
                        null,
                        false
                ),
                200
        );

        assertEquals(1, own.get("totalElements").asInt());

        assertEquals(
                List.of(ownCase),
                values(own.get("content"), "caseId")
        );

        var foreign = expect(
                otherActor.call(
                        "GET", BASE, null, null, false
                ),
                200
        );

        assertEquals(
                List.of(foreignCase),
                values(foreign.get("content"), "caseId")
        );
    }


    // MI03: Phan trang khong trung lap hoac mat du lieu.
    @Test
    void MI03_paginationReturnsDistinctCasesInStableOrder()
            throws Exception {

        String first = f.readyCase();

        String secondPlacement =
                f.placement(f.student.id);

        f.activate(secondPlacement);

        f.consume(f.publish(secondPlacement));

        String second =
                f.caseId(secondPlacement);

        var expected = List.of(first, second)
                .stream()
                .sorted()
                .toList();

        var actor = f.login(f.student, null);

        for (int page = 0; page < 2; page++) {

            var data = expect(
                    actor.call(
                            "GET",
                            BASE + "?page=" + page + "&size=1",
                            null,
                            null,
                            false
                    ),
                    200
            );

            assertEquals(
                    2,
                    data.get("totalElements").asInt()
            );

            assertEquals(
                    2,
                    data.get("totalPages").asInt()
            );

            assertEquals(
                    1,
                    data.get("content").size()
            );

            assertEquals(
                    List.of(expected.get(page)),
                    values(data.get("content"), "caseId")
            );
        }

        var empty = expect(
                actor.call(
                        "GET",
                        BASE + "?page=2&size=1",
                        null,
                        null,
                        false
                ),
                200
        );

        assertEquals(
                2,
                empty.get("totalElements").asInt()
        );

        assertEquals(
                0,
                empty.get("content").size()
        );
    }


    // MI04: Tu choi tham so phan trang khong hop le.
    @Test
    void MI04_invalidPaginationIsRejected()
            throws Exception {

        f.readyCase();

        var actor = f.login(f.student, null);

        for (String query : List.of(
                "page=-1",
                "page=10001",
                "size=0",
                "size=101"
        )) {

            rejection(
                    actor.call(
                            "GET",
                            BASE + "?" + query,
                            null,
                            null,
                            false
                    ),
                    400,
                    "INVALID_REQUEST"
            );
        }

        expect(
                actor.call(
                        "GET",
                        BASE + "?page=0&size=1",
                        null,
                        null,
                        false
                ),
                200
        );
    }


    // MI05: Thu hoi quyen khong lam mat du lieu ho so.
    @Test
    void MI05_revokedMembershipHidesCaseWithoutDeletingIt()
            throws Exception {

        String caseId = f.readyCase();

        var actor = f.login(f.student, null);

        var before = expect(
                actor.call(
                        "GET", BASE, null, null, false
                ),
                200
        );

        assertEquals(
                List.of(caseId),
                values(before.get("content"), "caseId")
        );

        var databaseBefore = f.jdbc.queryForMap("""
                SELECT * FROM internship_cases
                WHERE id=?
                """, caseId);

        int updated = f.jdbc.update("""
                UPDATE memberships
                SET active=false
                WHERE user_id=?
                  AND organization_id=?
                  AND role='STUDENT'
                  AND active=true
                """, f.student.id, f.school);

        assertEquals(1, updated);

        var after = expect(
                actor.call(
                        "GET", BASE, null, null, false
                ),
                200
        );

        assertEquals(
                0,
                after.get("totalElements").asInt()
        );

        assertEquals(
                0,
                after.get("content").size()
        );

        assertEquals(
                databaseBefore,
                f.jdbc.queryForMap("""
                        SELECT * FROM internship_cases
                        WHERE id=?
                        """, caseId)
        );
    }


    // MI06: Tu choi nguoi dung chua dang nhap.
    @Test
    void MI06_unauthenticatedRequestIsRejected()
            throws Exception {

        var anonymous = f.new Browser();

        var response = anonymous.call(
                "GET",
                BASE,
                null,
                null,
                false
        );

        assertEquals(401, response.statusCode());
    }
}