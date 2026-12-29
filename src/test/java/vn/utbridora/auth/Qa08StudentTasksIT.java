package vn.utbridora.auth;

import java.util.List;
import java.util.Map;
import java.util.LinkedHashMap;

import org.junit.jupiter.api.Test;

import tools.jackson.databind.JsonNode;

import static org.junit.jupiter.api.Assertions.*;

class Qa08StudentTasksIT extends Qa08IntegrationFixture {

    private static final String BASE = "/t3/tasks";

    private static final String PRODUCT_URL =
            "https://example.test/qa08-product";

    private record TaskScope(
            T3OperationsIT.Browser mentor,
            String groupId,
            String ownCase,
            String otherCase
    ) {}

    private TaskScope prepareScope(boolean twoStudents)
            throws Exception {

        String ownCase = f.readyCase();

        String otherCase = null;

        List<String> placements;

        if (twoStudents) {

            String otherPlacement =
                    f.placement(f.otherStudent.id);

            f.activate(otherPlacement);

            f.consume(f.publish(otherPlacement));

            otherCase = f.caseId(otherPlacement);

            placements = List.of(
                    f.placement,
                    otherPlacement
            );

        } else {

            placements = List.of(f.placement);
        }

        var hr = f.login(f.hr, f.hrGrant);

        String cohort = f.cohort(hr);

        String group = f.group(
                hr,
                cohort,
                placements
        );

        String mentorGrant = f.grant(
                "MENTOR",
                f.mentor.id,
                f.hr.id,
                f.hrGrant,
                null,
                group
        );

        var mentor = f.login(
                f.mentor,
                mentorGrant
        );

        return new TaskScope(
                mentor,
                group,
                ownCase,
                otherCase
        );
    }

    private JsonNode createTask(
            TaskScope scope,
            List<String> caseIds,
            String title
    ) throws Exception {

        var input = new LinkedHashMap<>(
                f.task(scope.groupId(), caseIds)
        );

        input.put("title", title);

        return expect(
                scope.mentor().call(
                        "POST",
                        BASE,
                        input,
                        T3OperationsIT.id(),
                        true
                ),
                201
        );
    }

    private JsonNode readTask(
            T3OperationsIT.Browser actor,
            String taskId
    ) throws Exception {

        return expect(
                actor.call(
                        "GET",
                        BASE + "/" + taskId,
                        null,
                        null,
                        false
                ),
                200
        );
    }

    private JsonNode startAssignment(
            T3OperationsIT.Browser actor,
            String assignmentId,
            long version
    ) throws Exception {

        return expect(
                actor.call(
                        "PATCH",
                        "/t3/assignments/" +
                                assignmentId + "/status",
                        Map.of(
                                "expectedVersion", version,
                                "state", "IN_PROGRESS"
                        ),
                        T3OperationsIT.id(),
                        true
                ),
                200
        );
    }

    private Map<String, Object> submissionInput(
            long version,
            String url
    ) {

        Map<String, Object> body =
                new LinkedHashMap<>();

        body.put("expectedAssignmentVersion", version);
        body.put("fileIds", List.of());
        body.put("url", url);
        body.put("note", null);

        return body;
    }

    private JsonNode submitProduct(
            T3OperationsIT.Browser actor,
            String assignmentId,
            long version
    ) throws Exception {

        return expect(
                actor.call(
                        "POST",
                        "/t3/assignments/" +
                                assignmentId + "/submissions",
                        submissionInput(version, PRODUCT_URL),
                        T3OperationsIT.id(),
                        true
                ),
                201
        );
    }

    private Map<String, Object> assignmentDatabase(
            String assignmentId
    ) {

        return f.jdbc.queryForMap("""
                SELECT *
                FROM internship_task_assignments
                WHERE id=?
                """, assignmentId);
    }


    // TP01: Giao nhiem vu cho hai sinh vien.
    @Test
    void TP01_eachStudentOnlySeesOwnAssignment()
            throws Exception {

        var scope = prepareScope(true);

        var created = createTask(
                scope,
                List.of(
                        scope.ownCase(),
                        scope.otherCase()
                ),
                "QA08 Shared Task"
        );

        String taskId =
                created.get("taskId").asString();

        assertEquals(
                2,
                created.get("assignments").size()
        );

        assertEquals(
                2L,
                f.count(
                        "internship_task_assignments",
                        "task_id",
                        taskId
                )
        );

        var student = f.login(f.student, null);

        var other = f.login(
                f.otherStudent,
                null
        );

        var ownTask = readTask(student, taskId);

        var otherTask = readTask(other, taskId);

        assertEquals(
                1,
                ownTask.get("assignments").size()
        );

        assertEquals(
                1,
                otherTask.get("assignments").size()
        );

        var own = ownTask.get("assignments").get(0);

        var foreign = otherTask.get("assignments").get(0);

        assertEquals(
                f.student.id,
                own.get("studentUserId").asString()
        );

        assertEquals(
                f.otherStudent.id,
                foreign.get("studentUserId").asString()
        );

        assertNotEquals(
                own.get("assignmentId").asString(),
                foreign.get("assignmentId").asString()
        );

        assertEquals(
                "NEW",
                own.get("state").asString()
        );

        assertEquals(
                "NEW",
                foreign.get("state").asString()
        );
    }


    // TP02: Loc nhiem vu theo trang thai.
    @Test
    void TP02_taskFilteringMatchesDatabase()
            throws Exception {

        var scope = prepareScope(false);

        var first = createTask(
                scope,
                List.of(scope.ownCase()),
                "QA08 Started Task"
        );

        var second = createTask(
                scope,
                List.of(scope.ownCase()),
                "QA08 New Task"
        );

        String firstTask =
                first.get("taskId").asString();

        String secondTask =
                second.get("taskId").asString();

        var assignment =
                first.get("assignments").get(0);

        String assignmentId =
                assignment.get("assignmentId")
                        .asString();

        var actor = f.login(f.student, null);

        startAssignment(
                actor,
                assignmentId,
                assignment.get("version").asLong()
        );

        var started = expect(
                actor.call(
                        "GET",
                        BASE + "?state=IN_PROGRESS",
                        null,
                        null,
                        false
                ),
                200
        );

        assertEquals(
                List.of(firstTask),
                values(
                        started.get("content"),
                        "taskId"
                )
        );

        var pending = expect(
                actor.call(
                        "GET",
                        BASE + "?state=NEW",
                        null,
                        null,
                        false
                ),
                200
        );

        assertEquals(
                List.of(secondTask),
                values(
                        pending.get("content"),
                        "taskId"
                )
        );

        assertEquals(
                "IN_PROGRESS",
                assignmentDatabase(assignmentId)
                        .get("state")
        );

        String secondAssignment =
                second.get("assignments")
                        .get(0)
                        .get("assignmentId")
                        .asString();

        assertEquals(
                "NEW",
                assignmentDatabase(secondAssignment)
                        .get("state")
        );
    }


    // TP03: Version conflict va idempotency.
    @Test
    void TP03_startRejectsWrongVersionAndReplayIsAtomic()
            throws Exception {

        var scope = prepareScope(false);

        var task = createTask(
                scope,
                List.of(scope.ownCase()),
                "QA08 Version Task"
        );

        var assignment =
                task.get("assignments").get(0);

        String assignmentId =
                assignment.get("assignmentId")
                        .asString();

        long version =
                assignment.get("version").asLong();

        String endpoint =
                "/t3/assignments/" +
                        assignmentId + "/status";

        var actor = f.login(f.student, null);

        var before =
                assignmentDatabase(assignmentId);

        rejection(
                actor.call(
                        "PATCH",
                        endpoint,
                        Map.of(
                                "expectedVersion", version + 1,
                                "state", "IN_PROGRESS"
                        ),
                        T3OperationsIT.id(),
                        true
                ),
                409,
                "VERSION_CONFLICT"
        );

        assertEquals(
                before,
                assignmentDatabase(assignmentId)
        );

        String key = T3OperationsIT.id();

        var input = Map.of(
                "expectedVersion", version,
                "state", "IN_PROGRESS"
        );

        var result = expect(
                actor.call(
                        "PATCH",
                        endpoint,
                        input,
                        key,
                        true
                ),
                200
        );

        var replay = expect(
                actor.call(
                        "PATCH",
                        endpoint,
                        input,
                        key,
                        true
                ),
                200
        );

        assertEquals(result, replay);

        var database =
                assignmentDatabase(assignmentId);

        assertEquals(
                "IN_PROGRESS",
                database.get("state")
        );

        assertEquals(
                version + 1,
                ((Number) database.get("version"))
                        .longValue()
        );

        assertEquals(
                1L,
                f.jdbc.queryForObject("""
                        SELECT COUNT(*)
                        FROM audit_logs
                        WHERE action='TASK_UPDATED'
                          AND resource_id=?
                        """,
                        Long.class,
                        assignmentId
                ).longValue()
        );
    }


    // TP04: Nop san pham va kiem tra lich su.
    @Test
    void TP04_submissionPersistsAndUpdatesTaskPointer()
            throws Exception {

        var scope = prepareScope(false);

        var task = createTask(
                scope,
                List.of(scope.ownCase()),
                "QA08 Product Task"
        );

        String taskId =
                task.get("taskId").asString();

        var assignment =
                task.get("assignments").get(0);

        String assignmentId =
                assignment.get("assignmentId")
                        .asString();

        var actor = f.login(f.student, null);

        var started = startAssignment(
                actor,
                assignmentId,
                assignment.get("version").asLong()
        );

        var submitted = submitProduct(
                actor,
                assignmentId,
                started.get("version").asLong()
        );

        String submissionId =
                submitted.get("submissionId")
                        .asString();

        assertEquals(
                1,
                submitted.get("versionNo").asInt()
        );

        assertEquals(
                PRODUCT_URL,
                submitted.get("url").asString()
        );

        var detail = readTask(actor, taskId);

        var current =
                detail.get("assignments").get(0);

        assertEquals(
                "SUBMITTED",
                current.get("state").asString()
        );

        assertEquals(
                submissionId,
                current.get("currentSubmissionId")
                        .asString()
        );

        var history = expect(
                actor.call(
                        "GET",
                        "/t3/assignments/" +
                                assignmentId + "/submissions",
                        null,
                        null,
                        false
                ),
                200
        );

        assertEquals(
                1,
                history.get("totalElements").asInt()
        );

        assertEquals(
                submitted,
                history.get("content").get(0)
        );

        assertEquals(
                submissionId,
                assignmentDatabase(assignmentId)
                        .get("current_submission_id")
        );

        assertEquals(
                1L,
                f.count(
                        "internship_submissions",
                        "assignment_id",
                        assignmentId
                )
        );

        assertEquals(
                PRODUCT_URL,
                f.jdbc.queryForObject("""
                        SELECT url
                        FROM internship_submissions
                        WHERE id=?
                        """,
                        String.class,
                        submissionId
                )
        );
    }


    // TP05: Mentor chap nhan san pham.
    @Test
    void TP05_acceptedProductCompletesAssignment()
            throws Exception {

        var scope = prepareScope(false);

        var task = createTask(
                scope,
                List.of(scope.ownCase()),
                "QA08 Review Task"
        );

        String taskId =
                task.get("taskId").asString();

        var assignment =
                task.get("assignments").get(0);

        String assignmentId =
                assignment.get("assignmentId")
                        .asString();

        var actor = f.login(f.student, null);

        var started = startAssignment(
                actor,
                assignmentId,
                assignment.get("version").asLong()
        );

        var submitted = submitProduct(
                actor,
                assignmentId,
                started.get("version").asLong()
        );

        String submissionId =
                submitted.get("submissionId")
                        .asString();

        var current =
                readTask(actor, taskId)
                        .get("assignments").get(0);

        long version =
                current.get("version").asLong();

        var review = expect(
                scope.mentor().call(
                        "POST",
                        "/t3/submissions/" +
                                submissionId + "/reviews",
                        Map.of(
                                "expectedAssignmentVersion",
                                version,
                                "verdict", "ACCEPT",
                                "comment",
                                "QA08 product accepted"
                        ),
                        T3OperationsIT.id(),
                        true
                ),
                201
        );

        assertEquals(
                "ACCEPT",
                review.get("verdict").asString()
        );

        var completed =
                readTask(actor, taskId)
                        .get("assignments").get(0);

        assertEquals(
                "COMPLETED",
                completed.get("state").asString()
        );

        assertEquals(
                "COMPLETED",
                assignmentDatabase(assignmentId)
                        .get("state")
        );

        assertEquals(
                1L,
                f.count(
                        "internship_submission_reviews",
                        "submission_id",
                        submissionId
                )
        );

        var completedList = expect(
                actor.call(
                        "GET",
                        BASE + "?state=COMPLETED",
                        null,
                        null,
                        false
                ),
                200
        );

        assertEquals(
                List.of(taskId),
                values(
                        completedList.get("content"),
                        "taskId"
                )
        );

        var submittedList = expect(
                actor.call(
                        "GET",
                        BASE + "?state=SUBMITTED",
                        null,
                        null,
                        false
                ),
                200
        );

        assertEquals(
                0,
                submittedList.get("totalElements").asInt()
        );
    }


    // TP06: Sinh vien khac khong duoc sua nhiem vu.
    @Test
    void TP06_foreignStudentCannotReadOrModifyTask()
            throws Exception {

        var scope = prepareScope(false);

        var task = createTask(
                scope,
                List.of(scope.ownCase()),
                "QA08 Protected Task"
        );

        String taskId =
                task.get("taskId").asString();

        var assignment =
                task.get("assignments").get(0);

        String assignmentId =
                assignment.get("assignmentId")
                        .asString();

        var owner = f.login(f.student, null);

        var started = startAssignment(
                owner,
                assignmentId,
                assignment.get("version").asLong()
        );

        long version =
                started.get("version").asLong();

        var before =
                assignmentDatabase(assignmentId);

        var foreign = f.login(
                f.otherStudent,
                null
        );

        expect(
                foreign.call(
                        "GET",
                        BASE + "/" + taskId,
                        null,
                        null,
                        false
                ),
                404
        );

        rejection(
                foreign.call(
                        "PATCH",
                        "/t3/assignments/" +
                                assignmentId + "/status",
                        Map.of(
                                "expectedVersion", version,
                                "state", "IN_PROGRESS"
                        ),
                        T3OperationsIT.id(),
                        true
                ),
                404,
                "RESOURCE_NOT_FOUND"
        );

        rejection(
                foreign.call(
                        "POST",
                        "/t3/assignments/" +
                                assignmentId + "/submissions",
                        submissionInput(version, PRODUCT_URL),
                        T3OperationsIT.id(),
                        true
                ),
                404,
                "RESOURCE_NOT_FOUND"
        );

        assertEquals(
                before,
                assignmentDatabase(assignmentId)
        );

        assertEquals(
                0L,
                f.count(
                        "internship_submissions",
                        "assignment_id",
                        assignmentId
                )
        );

        var foreignList = expect(
                foreign.call(
                        "GET",
                        BASE,
                        null,
                        null,
                        false
                ),
                200
        );

        assertEquals(
                0,
                foreignList.get("totalElements").asInt()
        );
    }
}