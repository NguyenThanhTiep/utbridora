package vn.utbridora.auth.modules.internship.application;

import java.math.BigDecimal;
import java.util.*;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;

import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.operations.OperationLedger;
import vn.utbridora.auth.modules.internship.api.EvaluationDtos.RubricCriterion;
import vn.utbridora.auth.modules.internship.api.EvaluationDtos.RubricTemplate;
import vn.utbridora.auth.modules.internship.api.MentorTemplateDtos.Choice;
import vn.utbridora.auth.modules.internship.infrastructure.CaseRuntime.CaseRef;
import vn.utbridora.auth.modules.internship.infrastructure.EvaluationAccess;
import vn.utbridora.auth.modules.internship.infrastructure.EvaluationAccess.TemplateScope;
import vn.utbridora.auth.modules.internship.infrastructure.JdbcEvaluationStore;
import vn.utbridora.auth.modules.internship.infrastructure.WorkspaceRuntime.Page;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;

class MentorTemplateListQaTest {

    private final UUID caseId = UUID.randomUUID();
    private final UUID schoolId = UUID.randomUUID();
    private final UUID enterpriseId = UUID.randomUUID();
    private final UUID termId = UUID.randomUUID();
    private final UUID groupId = UUID.randomUUID();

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

        service = new MentorTemplateService(
                access, jdbc, store, ledger, audit);

        internship = new CaseRef(
                caseId, UUID.randomUUID(), UUID.randomUUID(),
                schoolId, enterpriseId, termId,
                "IN_PROGRESS", 1L);

        scope(null);
        schoolTemplates(List.of());
        mentorRows(List.of());
    }

    private void scope(UUID limit) {
        when(access.mentorTemplate(auth, caseId))
                .thenReturn(new TemplateScope(
                        internship, groupId, limit));
    }

    private RubricTemplate template() {
        return new RubricTemplate(
                UUID.randomUUID(), 1L,
                List.of(new RubricCriterion(
                        "QUALITY", "Quality",
                        new BigDecimal("100.00"))));
    }

    private void schoolTemplates(List<RubricTemplate> templates) {
        when(store.templates(schoolId, termId, 0, 100))
                .thenReturn(new Page<>(
                        templates, 0, 100, templates.size(),
                        templates.isEmpty() ? 0 : 1));
    }

    private void mentorRows(List<Map<String, Object>> rows) {
        when(jdbc.queryForList(
                anyString(),
                eq(enterpriseId.toString()),
                eq(schoolId.toString()),
                eq(termId.toString()),
                eq(groupId.toString()),
                eq(caseId.toString())))
                .thenReturn(rows);
    }

    private Map<String, Object> row(
            RubricTemplate template, UUID limit) {

        Map<String, Object> result = new HashMap<>();
        result.put("template_id", template.templateId().toString());
        result.put("name", "Mentor rubric");
        result.put("latest_version", template.templateVersion());
        result.put("case_id",
                limit == null ? null : limit.toString());

        when(store.template(
                schoolId, termId,
                template.templateId(),
                template.templateVersion()))
                .thenReturn(template);

        return result;
    }

    private List<UUID> ids(Page<Choice> page) {
        return page.content().stream()
                .map(choice -> choice.template().templateId())
                .toList();
    }

    private List<RubricTemplate> fiveTemplates() {
        List<RubricTemplate> templates = List.of(
                template(), template(), template(),
                template(), template());

        schoolTemplates(templates);
        return templates;
    }

    @Test
    void tc01EmptyListReturnsZeroElementsAndPages() {
        var result = service.list(auth, caseId, 0, 10);

        assertAll(
                () -> assertTrue(result.content().isEmpty()),
                () -> assertEquals(0L, result.totalElements()),
                () -> assertEquals(0, result.totalPages()),
                () -> assertEquals(0, result.page()),
                () -> assertEquals(10, result.size()));
    }

    @Test
    void tc02MentorTemplatesAppearBeforeSchoolTemplates() {
        var mentor = template();
        var school = template();

        mentorRows(List.of(row(mentor, null)));
        schoolTemplates(List.of(school));

        var result = service.list(auth, caseId, 0, 10);

        assertEquals(
                List.of(mentor.templateId(), school.templateId()),
                ids(result));
        assertEquals(2L, result.totalElements());
        assertEquals(1, result.totalPages());
    }

    @Test
    void tc03FirstPageRespectsRequestedSize() {
        var templates = fiveTemplates();

        var result = service.list(auth, caseId, 0, 2);

        assertEquals(
                List.of(templates.get(0).templateId(),
                        templates.get(1).templateId()),
                ids(result));
        assertEquals(5L, result.totalElements());
        assertEquals(3, result.totalPages());
        assertEquals(2, result.size());
    }

    @Test
    void tc04SecondPageHasCorrectOffset() {
        var templates = fiveTemplates();

        var result = service.list(auth, caseId, 1, 2);

        assertEquals(
                List.of(templates.get(2).templateId(),
                        templates.get(3).templateId()),
                ids(result));
        assertEquals(1, result.page());
        assertEquals(5L, result.totalElements());
    }

    @Test
    void tc05LastPageContainsOnlyRemainingElements() {
        var templates = fiveTemplates();

        var result = service.list(auth, caseId, 2, 2);

        assertEquals(
                List.of(templates.get(4).templateId()),
                ids(result));
        assertEquals(3, result.totalPages());
        assertEquals(5L, result.totalElements());
    }

    @Test
    void tc06PageBeyondEndReturnsEmptyContent() {
        fiveTemplates();

        var result = service.list(auth, caseId, 3, 2);

        assertTrue(result.content().isEmpty());
        assertEquals(5L, result.totalElements());
        assertEquals(3, result.totalPages());
        assertEquals(3, result.page());
    }

    @Test
    void tc07SchoolTemplateIsNotManagedByMentor() {
        schoolTemplates(List.of(template()));

        var choice = service.list(auth, caseId, 0, 10)
                .content().getFirst();

        assertFalse(choice.managed());
        assertNull(choice.groupId());
        assertNull(choice.caseId());
    }

    @Test
    void tc08GroupMentorCanManageGroupTemplate() {
        var template = template();
        mentorRows(List.of(row(template, null)));

        var choice = service.list(auth, caseId, 0, 10)
                .content().getFirst();

        assertTrue(choice.managed());
        assertEquals(groupId, choice.groupId());
        assertNull(choice.caseId());
        assertEquals(template, choice.template());
    }

    @Test
    void tc09CaseLimitedMentorCannotManageGroupTemplate() {
        scope(caseId);
        mentorRows(List.of(row(template(), null)));

        var choice = service.list(auth, caseId, 0, 10)
                .content().getFirst();

        assertFalse(choice.managed());
        assertEquals(groupId, choice.groupId());
        assertNull(choice.caseId());
    }

    @Test
    void tc10CaseLimitedMentorCanManageOwnCaseTemplate() {
        scope(caseId);
        mentorRows(List.of(row(template(), caseId)));

        var choice = service.list(auth, caseId, 0, 10)
                .content().getFirst();

        assertTrue(choice.managed());
        assertEquals(caseId, choice.caseId());
        assertEquals(groupId, choice.groupId());
    }

    @Test
    void tc11CollectsAllPagesOfSchoolTemplates() {
        var first = new ArrayList<RubricTemplate>();

        for (int i = 0; i < 100; i++) {
            first.add(template());
        }

        var last = template();

        when(store.templates(schoolId, termId, 0, 100))
                .thenReturn(new Page<>(first, 0, 100, 101, 2));

        when(store.templates(schoolId, termId, 1, 100))
                .thenReturn(new Page<>(
                        List.of(last), 1, 100, 101, 2));

        var result = service.list(auth, caseId, 10, 10);

        assertEquals(List.of(last.templateId()), ids(result));
        assertEquals(101L, result.totalElements());
        assertEquals(11, result.totalPages());

        verify(store).templates(schoolId, termId, 0, 100);
        verify(store).templates(schoolId, termId, 1, 100);
        verify(store, never()).templates(
                eq(schoolId), eq(termId), eq(2), anyInt());
    }

    @Test
    void tc12QueriesUseCurrentAuthorizedScopeWithoutWrites() {
        service.list(auth, caseId, 0, 10);

        verify(access).mentorTemplate(auth, caseId);

        verify(store).templates(schoolId, termId, 0, 100);

        verify(jdbc).queryForList(
                argThat(sql ->
                        sql.contains("enterprise_org_id=?")
                        && sql.contains("school_org_id=?")
                        && sql.contains("term_id=?")
                        && sql.contains("group_id=?")
                        && sql.contains("(case_id IS NULL OR case_id=?)")),
                eq(enterpriseId.toString()),
                eq(schoolId.toString()),
                eq(termId.toString()),
                eq(groupId.toString()),
                eq(caseId.toString()));

        verifyNoMoreInteractions(jdbc);
        verifyNoInteractions(ledger, audit);
    }
}