package vn.utbridora.auth.modules.internship.infrastructure;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.security.core.Authentication;

import vn.utbridora.auth.contracts.ActorContext;
import vn.utbridora.auth.files.FileService;
import vn.utbridora.auth.files.FileMetadata;
import vn.utbridora.auth.files.FileContracts.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static vn.utbridora.auth.operations.WorkflowValues.failure;

class WeeklyReportFileBindingQaTest
        extends WeeklyReportAdapterTestSupport {

    private final FileService files = mock(FileService.class);

    private final WeeklyReportFileAdapter adapter =
            new WeeklyReportFileAdapter(files);

    private final UUID report = UUID.randomUUID();
    private final UUID file = UUID.randomUUID();

    private final Authentication actor = auth(student);

    private ResourceRef resource() {
        return new ResourceRef(
                ResourceType.WEEKLY_REPORT,
                report.toString());
    }

    private FileDto dto(
            UUID id,
            ResourceRef resource,
            FilePurpose purpose,
            FileMetadata.ScanStatus status,
            Instant deletedAt) {

        return new FileDto(
                id.toString(),
                resource,
                purpose,
                "synthetic.pdf",
                "application/pdf",
                12L,
                "0".repeat(64),
                status,
                now,
                deletedAt);
    }

    private FileDto clean(UUID id) {
        return dto(
                id,
                resource(),
                FilePurpose.WEEKLY_REPORT,
                FileMetadata.ScanStatus.CLEAN,
                null);
    }

    private void requireDraft(List<UUID> ids) {
        adapter.requireBound(
                actor, student, report, ids, false);
    }

    @Test
    void tc01RejectsMismatchedReturnedFileId() {
        when(files.metadata(actor, file.toString()))
                .thenReturn(clean(UUID.randomUUID()));

        code(422, "FILE_BINDING_INVALID",
                () -> requireDraft(List.of(file)));

        verify(files).metadata(actor, file.toString());
        verifyNoMoreInteractions(files);
    }

    @Test
    void tc02RejectsWrongFilePurpose() {
        when(files.metadata(actor, file.toString()))
                .thenReturn(dto(
                        file,
                        resource(),
                        FilePurpose.EVIDENCE,
                        FileMetadata.ScanStatus.CLEAN,
                        null));

        code(422, "FILE_BINDING_INVALID",
                () -> requireDraft(List.of(file)));

        verify(files).metadata(actor, file.toString());
        verifyNoMoreInteractions(files);
    }

    @Test
    void tc03RejectsDeletedFile() {
        when(files.metadata(actor, file.toString()))
                .thenReturn(dto(
                        file,
                        resource(),
                        FilePurpose.WEEKLY_REPORT,
                        FileMetadata.ScanStatus.CLEAN,
                        now.plusSeconds(1)));

        code(422, "FILE_BINDING_INVALID",
                () -> requireDraft(List.of(file)));

        verify(files).metadata(actor, file.toString());
        verifyNoMoreInteractions(files);
    }

    @Test
    void tc04RejectsWrongResourceTypeWithSameResourceId() {
        var wrongResource = new ResourceRef(
                ResourceType.EVALUATION,
                report.toString());

        when(files.metadata(actor, file.toString()))
                .thenReturn(dto(
                        file,
                        wrongResource,
                        FilePurpose.WEEKLY_REPORT,
                        FileMetadata.ScanStatus.CLEAN,
                        null));

        code(422, "FILE_BINDING_INVALID",
                () -> requireDraft(List.of(file)));

        verify(files).metadata(actor, file.toString());
        verifyNoMoreInteractions(files);
    }

    @Test
    void tc05DraftAcceptsValidCleanFile() {
        when(files.metadata(actor, file.toString()))
                .thenReturn(clean(file));

        assertDoesNotThrow(
                () -> requireDraft(List.of(file)));

        verify(files).metadata(
                same(actor), eq(file.toString()));

        verifyNoMoreInteractions(files);
    }

    @Test
    void tc06SubmitValidatesAllCleanFilesInOrder() {
        UUID second = UUID.randomUUID();
        UUID third = UUID.randomUUID();

        List<UUID> ids = List.of(file, second, third);

        for (UUID id : ids) {
            when(files.requireCleanBound(
                    eq(id.toString()),
                    eq(resource()),
                    eq(FilePurpose.WEEKLY_REPORT),
                    any(ActorContext.class)))
                    .thenAnswer(call -> {
                        ActorContext context =
                                call.getArgument(3);

                        assertSame(
                                actor, context.authentication());

                        assertEquals(
                                student.toString(),
                                context.actorId());

                        return clean(id);
                    });
        }

        assertDoesNotThrow(() ->
                adapter.requireBound(
                        actor, student, report, ids, true));

        var order = inOrder(files);

        for (UUID id : ids) {
            order.verify(files).requireCleanBound(
                    eq(id.toString()),
                    eq(resource()),
                    eq(FilePurpose.WEEKLY_REPORT),
                    any(ActorContext.class));
        }

        verifyNoMoreInteractions(files);
    }

    @Test
    void tc07InvalidSecondFileStopsBeforeThirdFile() {
        UUID second = UUID.randomUUID();
        UUID third = UUID.randomUUID();

        when(files.metadata(actor, file.toString()))
                .thenReturn(clean(file));

        when(files.metadata(actor, second.toString()))
                .thenReturn(dto(
                        second,
                        resource(),
                        FilePurpose.EVIDENCE,
                        FileMetadata.ScanStatus.CLEAN,
                        null));

        code(422, "FILE_BINDING_INVALID",
                () -> requireDraft(
                        List.of(file, second, third)));

        var order = inOrder(files);

        order.verify(files).metadata(
                actor, file.toString());

        order.verify(files).metadata(
                actor, second.toString());

        verify(files, never()).metadata(
                actor, third.toString());

        verifyNoMoreInteractions(files);
    }

    @Test
    void tc08SubmitPropagatesT1NotCleanFailure() {
        var expected = failure(409, "FILE_NOT_CLEAN");

        when(files.requireCleanBound(
                eq(file.toString()),
                eq(resource()),
                eq(FilePurpose.WEEKLY_REPORT),
                any(ActorContext.class)))
                .thenThrow(expected);

        var actual = assertThrows(
                vn.utbridora.auth.operations.OperationFailure.class,
                () -> adapter.requireBound(
                        actor, student, report,
                        List.of(file), true));

        assertSame(expected, actual);
        assertEquals(409, actual.status);
        assertEquals("FILE_NOT_CLEAN", actual.code);

        verify(files).requireCleanBound(
                eq(file.toString()),
                eq(resource()),
                eq(FilePurpose.WEEKLY_REPORT),
                any(ActorContext.class));

        verifyNoMoreInteractions(files);
    }
}