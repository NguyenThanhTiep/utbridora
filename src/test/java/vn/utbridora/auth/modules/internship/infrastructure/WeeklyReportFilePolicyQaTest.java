package vn.utbridora.auth.modules.internship.infrastructure;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import vn.utbridora.auth.contracts.ActorContext;
import vn.utbridora.auth.files.FileContracts.*;
import vn.utbridora.auth.modules.internship.domain.WeeklyReport;
import vn.utbridora.auth.modules.internship.application.WeeklyReportPorts.CaseScope;
import vn.utbridora.auth.operations.OperationFailure;

class WeeklyReportFilePolicyQaTest {

    private final JdbcWeeklyReportSession reports = mock(JdbcWeeklyReportSession.class);
    private final WeeklyReportCaseAdapter cases = mock(WeeklyReportCaseAdapter.class);
    private final WeeklyReportAccessAdapter access = mock(WeeklyReportAccessAdapter.class);
    private final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    private final WeeklyReportFilePolicy policy = new WeeklyReportFilePolicy(reports, cases, access, jdbc);

    private static ActorContext actor(UUID id) {
        var ctx = mock(ActorContext.class);
        when(ctx.actorId()).thenReturn(id.toString());
        when(ctx.authentication()).thenReturn(mock(Authentication.class));
        return ctx;
    }

    private static CaseScope activeScope(UUID caseId, UUID studentId, UUID schoolId, Instant now) {
        return new CaseScope(caseId, UUID.randomUUID(), studentId, schoolId, UUID.randomUUID(), UUID.randomUUID(),
                "ACTIVE", "ACTIVE", now.minusSeconds(86400 * 7), now.minusSeconds(86400 * 7),
                LocalDate.of(2027, 1, 4), LocalDate.of(2027, 3, 28), 1L, 1L);
    }

    private static WeeklyReport report(UUID reportId, UUID caseId, WeeklyReport.State state, List<UUID> files) {
        var key = new WeeklyReport.Key(caseId, LocalDate.of(2027, 1, 4));
        var content = new WeeklyReport.Content("Done", "None", "Next", files);
        Instant submittedAt = state == WeeklyReport.State.DRAFT ? null : Instant.now().minusSeconds(60);
        var rev = new WeeklyReport.Revision(1, 2L, state, content, null, submittedAt, null, false);
        Instant dueAt = vn.utbridora.auth.modules.internship.domain.WeeklyReportPolicy.dueAt(key.weekStart());
        return WeeklyReport.restore(reportId, key, dueAt, 2L, List.of(rev));
    }

    @Test
    void tc01_resourceTypeIsWeeklyReport() {
        assertEquals(ResourceType.WEEKLY_REPORT, policy.resourceType());
    }

    @Test
    void tc02_nonWeeklyReportPurposeOrMissingReportIsDenied() {
        UUID id = UUID.randomUUID();
        assertFalse(policy.check(actor(UUID.randomUUID()), new ResourceRef(ResourceType.WEEKLY_REPORT, id.toString()),
                FilePurpose.CV, Action.READ_METADATA, Instant.now()).authorization().allowed());
        when(reports.find(id)).thenReturn(null);
        assertFalse(policy.check(actor(UUID.randomUUID()), new ResourceRef(ResourceType.WEEKLY_REPORT, id.toString()),
                FilePurpose.WEEKLY_REPORT, Action.READ_METADATA, Instant.now()).authorization().allowed());
    }

    @Test
    void tc03_nonOwnerUploadIsDenied() {
        UUID reportId = UUID.randomUUID(), caseId = UUID.randomUUID(), studentId = UUID.randomUUID(), otherId = UUID.randomUUID();
        var now = Instant.now();
        var a = actor(otherId);
        when(reports.find(reportId)).thenReturn(report(reportId, caseId, WeeklyReport.State.DRAFT, List.of()));
        when(cases.current(caseId)).thenReturn(activeScope(caseId, studentId, UUID.randomUUID(), now));
        when(access.currentUser(a.authentication())).thenReturn(otherId);

        assertFalse(policy.check(a, new ResourceRef(ResourceType.WEEKLY_REPORT, reportId.toString()),
                FilePurpose.WEEKLY_REPORT, Action.UPLOAD, now).authorization().allowed());
    }

    @Test
    void tc04_uploadVersionMismatchThrows409VersionConflict() {
        UUID reportId = UUID.randomUUID(), caseId = UUID.randomUUID(), studentId = UUID.randomUUID();
        var now = Instant.now();
        var a = actor(studentId);
        when(reports.find(reportId)).thenReturn(report(reportId, caseId, WeeklyReport.State.DRAFT, List.of()));
        when(cases.current(caseId)).thenReturn(activeScope(caseId, studentId, UUID.randomUUID(), now));
        when(access.currentUser(a.authentication())).thenReturn(studentId);
        when(jdbc.queryForObject(anyString(), eq(Long.class), eq(reportId.toString()))).thenReturn(99L);

        var ex = assertThrows(OperationFailure.class, () -> policy.check(a,
                new ResourceRef(ResourceType.WEEKLY_REPORT, reportId.toString()), FilePurpose.WEEKLY_REPORT, Action.UPLOAD, now));
        assertEquals(409, ex.status);
        assertEquals("VERSION_CONFLICT", ex.code);
    }

    @Test
    void tc05_uploadOnSubmittedReportThrows409StateConflict() {
        UUID reportId = UUID.randomUUID(), caseId = UUID.randomUUID(), studentId = UUID.randomUUID();
        var now = Instant.now();
        var a = actor(studentId);
        when(reports.find(reportId)).thenReturn(report(reportId, caseId, WeeklyReport.State.SUBMITTED, List.of()));
        when(cases.current(caseId)).thenReturn(activeScope(caseId, studentId, UUID.randomUUID(), now));
        when(access.currentUser(a.authentication())).thenReturn(studentId);
        when(jdbc.queryForObject(anyString(), eq(Long.class), eq(reportId.toString()))).thenReturn(2L);

        var ex = assertThrows(OperationFailure.class, () -> policy.check(a,
                new ResourceRef(ResourceType.WEEKLY_REPORT, reportId.toString()), FilePurpose.WEEKLY_REPORT, Action.UPLOAD, now));
        assertEquals(409, ex.status);
        assertEquals("STATE_CONFLICT", ex.code);
    }

    @Test
    void tc06_mayReadFileProtectsOrphanDraftUploadsFromMentorAndRejectsWrongUploader() {
        UUID reportId = UUID.randomUUID(), caseId = UUID.randomUUID(), studentId = UUID.randomUUID(), mentorId = UUID.randomUUID();
        UUID attached = UUID.randomUUID(), orphan = UUID.randomUUID();
        var ref = new ResourceRef(ResourceType.WEEKLY_REPORT, reportId.toString());
        when(reports.find(reportId)).thenReturn(report(reportId, caseId, WeeklyReport.State.DRAFT, List.of(attached)));
        when(cases.current(caseId)).thenReturn(activeScope(caseId, studentId, UUID.randomUUID(), Instant.now()));

        assertFalse(policy.mayReadFile(actor(studentId), attached.toString(), mentorId.toString(), ref, FilePurpose.WEEKLY_REPORT));
        assertTrue(policy.mayReadFile(actor(studentId), orphan.toString(), studentId.toString(), ref, FilePurpose.WEEKLY_REPORT));
        assertTrue(policy.mayReadFile(actor(mentorId), attached.toString(), studentId.toString(), ref, FilePurpose.WEEKLY_REPORT));
        assertFalse(policy.mayReadFile(actor(mentorId), orphan.toString(), studentId.toString(), ref, FilePurpose.WEEKLY_REPORT));
    }
}
