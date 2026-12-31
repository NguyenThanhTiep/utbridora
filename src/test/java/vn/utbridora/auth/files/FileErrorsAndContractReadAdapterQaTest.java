package vn.utbridora.auth.files;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.dao.ConcurrencyFailureException;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.MultipartException;
import vn.utbridora.auth.contracts.ActorContext;
import vn.utbridora.auth.files.FileContracts.FileDto;
import vn.utbridora.auth.files.FileContracts.FilePurpose;
import vn.utbridora.auth.files.FileContracts.ResourceRef;
import vn.utbridora.auth.files.FileContracts.ResourceType;
import vn.utbridora.auth.operations.OperationFailure;

class FileErrorsAndContractReadAdapterQaTest {

    private final FileErrors fileErrors = new FileErrors();

    @Test
    void tc01_fileErrorsSizeReturns413WithSecurityHeadersAndPreservedRequestId() {
        MockHttpServletRequest req = new MockHttpServletRequest();
        req.setAttribute("bridora.request_id", "req-file-413");

        var res = fileErrors.size(new MaxUploadSizeExceededException(10_485_760L), req);
        assertEquals(413, res.getStatusCode().value());
        assertEquals("private, no-store", res.getHeaders().getFirst("Cache-Control"));
        assertEquals("nosniff", res.getHeaders().getFirst("X-Content-Type-Options"));
        var body = res.getBody();
        assertNotNull(body);
        assertEquals("FILE_TOO_LARGE", body.errorCode());
        assertEquals("FILE_TOO_LARGE", body.error());
        assertEquals("req-file-413", body.requestId());
        assertTrue(body.fieldErrors().isEmpty());
        assertNull(body.retryAfterSeconds());
    }

    @Test
    void tc02_fileErrorsInvalidReturns400SchemaValidationWithUuidFallback() {
        MockHttpServletRequest req = new MockHttpServletRequest();
        var res = fileErrors.invalid(new MultipartException("missing part"), req);
        assertEquals(400, res.getStatusCode().value());
        assertEquals("private, no-store", res.getHeaders().getFirst("Cache-Control"));
        assertEquals("nosniff", res.getHeaders().getFirst("X-Content-Type-Options"));
        var body = res.getBody();
        assertNotNull(body);
        assertEquals("SCHEMA_VALIDATION", body.errorCode());
        assertEquals("SCHEMA_VALIDATION", body.error());
        assertDoesNotThrow(() -> UUID.fromString(body.requestId()));
    }

    @Test
    void tc03_fileErrorsConcurrentAndUnavailableReturn503And500WithHardenedHeaders() {
        MockHttpServletRequest req = new MockHttpServletRequest();
        req.setAttribute("bridora.request_id", "req-file-5xx");

        var res503 = fileErrors.concurrent(new ConcurrencyFailureException("race") {}, req);
        assertEquals(503, res503.getStatusCode().value());
        assertEquals("private, no-store", res503.getHeaders().getFirst("Cache-Control"));
        assertEquals("nosniff", res503.getHeaders().getFirst("X-Content-Type-Options"));
        assertNotNull(res503.getBody());
        assertEquals("TRANSIENT_FAILURE", res503.getBody().errorCode());
        assertEquals("req-file-5xx", res503.getBody().requestId());

        var res500 = fileErrors.unavailable(new RuntimeException("io down"), req);
        assertEquals(500, res500.getStatusCode().value());
        assertEquals("private, no-store", res500.getHeaders().getFirst("Cache-Control"));
        assertEquals("nosniff", res500.getHeaders().getFirst("X-Content-Type-Options"));
        assertNotNull(res500.getBody());
        assertEquals("INTERNAL_ERROR", res500.getBody().errorCode());
        assertEquals("INTERNAL_ERROR", res500.getBody().error());
    }

    @Test
    void tc04_contractFileReadAdapterForwardsValidEnumsAndMapsAllDtoFields() {
        FileReadPort owner = mock(FileReadPort.class);
        ActorContext actor = mock(ActorContext.class);
        Instant createdAt = Instant.parse("2026-12-31T10:15:30Z");
        Instant deletedAt = Instant.parse("2026-12-31T12:00:00Z");
        var ownerDto = new FileDto(
            "file-001",
            new ResourceRef(ResourceType.ENTERPRISE_VERIFICATION, "ver-123"),
            FilePurpose.VERIFICATION,
            "business-license.pdf",
            "application/pdf",
            20480L,
            "a".repeat(64),
            FileMetadata.ScanStatus.CLEAN,
            createdAt,
            deletedAt
        );
        when(owner.requireCleanBound(
            "file-001",
            new ResourceRef(ResourceType.ENTERPRISE_VERIFICATION, "ver-123"),
            FilePurpose.VERIFICATION,
            actor
        )).thenReturn(ownerDto);

        var adapter = new ContractFileReadAdapter(owner);
        var mapped = adapter.requireCleanBound(
            "file-001",
            new vn.utbridora.auth.contracts.files.FileReadPort.ResourceRef("ENTERPRISE_VERIFICATION", "ver-123"),
            "VERIFICATION",
            actor
        );

        assertEquals("file-001", mapped.fileId());
        assertEquals("ENTERPRISE_VERIFICATION", mapped.resource().resourceType());
        assertEquals("ver-123", mapped.resource().resourceId());
        assertEquals("VERIFICATION", mapped.purpose());
        assertEquals("business-license.pdf", mapped.originalName());
        assertEquals("application/pdf", mapped.contentType());
        assertEquals(20480L, mapped.sizeBytes());
        assertEquals("a".repeat(64), mapped.sha256());
        assertEquals("CLEAN", mapped.scanStatus());
        assertEquals(createdAt, mapped.createdAt());
        assertEquals(deletedAt, mapped.deletedAt());
    }

    @Test
    void tc05_contractFileReadAdapterRejectsUnknownResourceTypeWith400SchemaValidation() {
        FileReadPort owner = mock(FileReadPort.class);
        ActorContext actor = mock(ActorContext.class);
        var adapter = new ContractFileReadAdapter(owner);

        var ex = assertThrows(OperationFailure.class, () -> adapter.requireCleanBound(
            "file-002",
            new vn.utbridora.auth.contracts.files.FileReadPort.ResourceRef("UNKNOWN_TYPE", "res-1"),
            "CV",
            actor
        ));
        assertEquals(400, ex.status);
        assertEquals("SCHEMA_VALIDATION", ex.code);
        verify(owner, never()).requireCleanBound(any(), any(), any(), any());
    }

    @Test
    void tc06_contractFileReadAdapterRejectsUnknownPurposeWith400SchemaValidation() {
        FileReadPort owner = mock(FileReadPort.class);
        ActorContext actor = mock(ActorContext.class);
        var adapter = new ContractFileReadAdapter(owner);

        var ex = assertThrows(OperationFailure.class, () -> adapter.requireCleanBound(
            "file-003",
            new vn.utbridora.auth.contracts.files.FileReadPort.ResourceRef("STUDENT_PROFILE", "stu-1"),
            "BOGUS_PURPOSE",
            actor
        ));
        assertEquals(400, ex.status);
        assertEquals("SCHEMA_VALIDATION", ex.code);
        verify(owner, never()).requireCleanBound(any(), any(), any(), any());
    }
}
