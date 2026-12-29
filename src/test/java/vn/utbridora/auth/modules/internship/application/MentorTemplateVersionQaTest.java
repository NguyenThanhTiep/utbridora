package vn.utbridora.auth.modules.internship.application;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.*;
import java.util.function.Supplier;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;

import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.operations.OperationLedger;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.modules.internship.api.EvaluationDtos.RubricCriterion;
import vn.utbridora.auth.modules.internship.api.MentorTemplateDtos.Input;
import vn.utbridora.auth.modules.internship.api.MentorTemplateDtos.NewVersion;
import vn.utbridora.auth.modules.internship.api.MentorTemplateDtos.Choice;
import vn.utbridora.auth.modules.internship.infrastructure.CaseRuntime.CaseRef;
import vn.utbridora.auth.modules.internship.infrastructure.EvaluationAccess;
import vn.utbridora.auth.modules.internship.infrastructure.EvaluationAccess.TemplateScope;
import vn.utbridora.auth.modules.internship.infrastructure.JdbcEvaluationStore;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;

class MentorTemplateVersionQaTest {

    private static final long MAX_VERSION =
            9_007_199_254_740_991L;

    private static final String SELECT_ROOT =
            "SELECT * FROM internship_mentor_template_scopes WHERE template_id=?";

    private static final String INSERT_VERSION =
            "INSERT INTO internship_rubric_templates(id,template_version,school_org_id,term_id,template_json) VALUES (?,?,?,?,?)";

    private static final String UPDATE_ROOT =
            "UPDATE internship_mentor_template_scopes SET name=?,latest_version=? WHERE template_id=? AND latest_version=?";

    private final UUID caseId = UUID.randomUUID();
    private final UUID schoolId = UUID.randomUUID();
    private final UUID enterpriseId = UUID.randomUUID();
    private final UUID termId = UUID.randomUUID();
    private final UUID groupId = UUID.randomUUID();
    private final UUID templateId = UUID.randomUUID();
    private final String actorId = UUID.randomUUID().toString();
    private final String operationKey = UUID.randomUUID().toString();

    private Authentication auth;
    private EvaluationAccess access;
    private JdbcTemplate jdbc;
    private JdbcEvaluationStore store;
    private OperationLedger ledger;
    private AuditService audit;
    private MentorTemplateService service;
    private CaseRef internship;

    @BeforeEach
    void setup() {
        auth = mock(Authentication.class);
        access = mock(EvaluationAccess.class);
        jdbc = mock(JdbcTemplate.class);
        store = mock(JdbcEvaluationStore.class);
        ledger = mock(OperationLedger.class);
        audit = mock(AuditService.class);

        var principal = new AppPrincipal(
                actorId, "mentor@example.test",
                null, 1L, List.of());

        when(auth.isAuthenticated()).thenReturn(true);
        when(auth.getPrincipal()).thenReturn(principal);

        internship = new CaseRef(
                caseId, UUID.randomUUID(), UUID.randomUUID(),
                schoolId, enterpriseId, termId,
                "IN_PROGRESS", 1L);

        when(access.mentorTemplate(auth, caseId))
                .thenReturn(new TemplateScope(
                        internship, groupId, null));

        when(ledger.execute(
                any(OperationLedger.Command.class),
                eq(Choice.class),
                org.mockito.ArgumentMatchers.<Supplier<Choice>>any(),
                any()))
                .thenAnswer(invocation -> {
                    Supplier<Choice> mutation =
                            invocation.getArgument(2);
                    return mutation.get();
                });

        service = new MentorTemplateService(
                access, jdbc, store, ledger, audit);
    }

    private NewVersion input(long expectedVersion) {
        return new NewVersion(
                expectedVersion,
                new Input(
                        caseId,
                        "Updated mentor rubric",
                        List.of(new RubricCriterion(
                                "QUALITY",
                                "Quality",
                                new BigDecimal("100.00")))));
    }

    private Map<String, Object> root(long version) {
        Map<String, Object> row = new HashMap<>();

        row.put("template_id", templateId.toString());
        row.put("enterprise_org_id", enterpriseId.toString());
        row.put("school_org_id", schoolId.toString());
        row.put("term_id", termId.toString());
        row.put("group_id", groupId.toString());
        row.put("case_id", null);
        row.put("name", "Original rubric");
        row.put("latest_version", version);

        return row;
    }

    private void versions(long initial, long locked) {
        when(jdbc.queryForList(
                SELECT_ROOT, templateId.toString()))
                .thenReturn(List.of(root(initial)));

        when(jdbc.queryForList(
                SELECT_ROOT + " FOR UPDATE",
                templateId.toString()))
                .thenReturn(List.of(root(locked)));
    }

    private void writes(long current, int updatedRows) {
        when(jdbc.update(
                eq(INSERT_VERSION),
                eq(templateId.toString()),
                eq(current + 1),
                eq(schoolId.toString()),
                eq(termId.toString()),
                anyString()))
                .thenReturn(1);

        when(jdbc.update(
                UPDATE_ROOT,
                "Updated mentor rubric",
                current + 1,
                templateId.toString(),
                current))
                .thenReturn(updatedRows);
    }

    private void assertConflict(long expectedVersion) {
        var error = assertThrows(
                OperationFailure.class,
                () -> service.version(
                        auth, templateId,
                        operationKey, input(expectedVersion)));

        assertEquals(409, error.status);
        assertEquals("VERSION_CONFLICT", error.code);
    }

    private void verifyNoWrites() {
        verify(jdbc).queryForList(
                SELECT_ROOT, templateId.toString());

        verify(jdbc).queryForList(
                SELECT_ROOT + " FOR UPDATE",
                templateId.toString());

        verifyNoMoreInteractions(jdbc);
        verifyNoInteractions(audit, store);
    }

    private void verifyVersionWrites(long current) {
        var order = inOrder(jdbc);

        order.verify(jdbc).update(
                eq(INSERT_VERSION),
                eq(templateId.toString()),
                eq(current + 1),
                eq(schoolId.toString()),
                eq(termId.toString()),
                anyString());

        order.verify(jdbc).update(
                UPDATE_ROOT,
                "Updated mentor rubric",
                current + 1,
                templateId.toString(),
                current);
    }

    @Test
    void tc01FutureExpectedVersionRejectedWithoutWrites() {
        versions(3L, 3L);

        assertConflict(4L);

        verifyNoWrites();
    }

    @Test
    void tc02MaximumVersionRejectedWithoutWrites() {
        versions(MAX_VERSION, MAX_VERSION);

        assertConflict(MAX_VERSION);

        verifyNoWrites();
    }

    @Test
    void tc03VersionBelowMaximumCanAdvanceToMaximum() {
        long current = MAX_VERSION - 1;

        versions(current, current);
        writes(current, 1);

        var result = service.version(
                auth, templateId,
                operationKey, input(current));

        assertAll(
                () -> assertEquals(
                        templateId,
                        result.template().templateId()),
                () -> assertEquals(
                        MAX_VERSION,
                        result.template().templateVersion().longValue()),
                () -> assertEquals(
                        "Updated mentor rubric", result.name()),
                () -> assertEquals(
                        input(current).input().criteria(),
                        result.template().criteria()),
                () -> assertEquals(groupId, result.groupId()),
                () -> assertNull(result.caseId()),
                () -> assertTrue(result.managed()));

        verifyVersionWrites(current);

        verify(audit).workflow(
                actorId,
                "MENTOR_EVALUATION_TEMPLATE_SAVED",
                templateId.toString(),
                schoolId.toString(),
                Map.of(
                        "groupId", groupId.toString(),
                        "templateVersion", MAX_VERSION));
    }

    @Test
    void tc04VersionChangedBeforeLockedReadIsRejected() {
        versions(3L, 4L);

        assertConflict(3L);

        verifyNoWrites();

        verify(access).holdMutation(
                eq(auth), eq(internship), any(Instant.class));
    }

    @Test
    void tc05CasUpdatingZeroRowsReturnsConflictWithoutAudit() {
        versions(3L, 3L);
        writes(3L, 0);

        assertConflict(3L);

        verifyVersionWrites(3L);
        verifyNoInteractions(audit);
    }

    @Test
    void tc06CasUpdatingMultipleRowsReturnsConflictWithoutAudit() {
        versions(3L, 3L);
        writes(3L, 2);

        assertConflict(3L);

        verifyVersionWrites(3L);
        verifyNoInteractions(audit);
    }
}