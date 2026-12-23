package vn.utbridora.auth.basic;

import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.jdbc.core.JdbcTemplate;
import vn.utbridora.auth.files.FileBindingChecks;
import vn.utbridora.auth.files.FileContracts;
import vn.utbridora.auth.files.FileContracts.FileAuthorization;
import vn.utbridora.auth.files.FileContracts.FileDto;
import vn.utbridora.auth.files.FileContracts.FilePurpose;
import vn.utbridora.auth.files.FileContracts.ResourceRef;
import vn.utbridora.auth.files.FileContracts.ResourceType;
import vn.utbridora.auth.files.FileMetadata;
import vn.utbridora.auth.files.FileResourcePolicy;
import vn.utbridora.auth.operations.OperationFailure;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class BasicFileUploadSafetyTest {

    @Test
    void fileAuthorizationFactoriesProduceExpectedAllowedAndDeniedRecords() {
        FileAuthorization denied = FileAuthorization.deny();
        assertFalse(denied.allowed());
        assertEquals("RESOURCE_NOT_FOUND", denied.reasonCode());
        assertNull(denied.resourceVersion());

        FileAuthorization owner = FileAuthorization.owner(5L);
        assertTrue(owner.allowed());
        assertEquals("OWNER_ACCESS", owner.reasonCode());
        assertEquals(5L, owner.resourceVersion());
    }

    @Test
    void fileResourcePolicyGrantFactoriesPropagateScopeAndNeutralName() {
        FileResourcePolicy.Grant denied = FileResourcePolicy.Grant.deny();
        assertFalse(denied.authorization().allowed());
        assertNull(denied.organizationId());
        assertFalse(denied.neutralName());

        FileResourcePolicy.Grant owner = FileResourcePolicy.Grant.owner(3L, "org-1", true);
        assertTrue(owner.authorization().allowed());
        assertEquals(3L, owner.authorization().resourceVersion());
        assertEquals("org-1", owner.organizationId());
        assertTrue(owner.neutralName());
    }

    @Test
    void fileDtoPreservesMetadataWithoutLeakingStoragePath() {
        Instant now = Instant.parse("2026-12-23T00:00:00Z");
        ResourceRef ref = new ResourceRef(ResourceType.ENTERPRISE_VERIFICATION, "ver-1");
        FileDto dto = new FileDto(
            "file-1", ref, FilePurpose.VERIFICATION, "license.pdf",
            "application/pdf", 1024L, "abc123", FileMetadata.ScanStatus.CLEAN, now, null
        );

        assertEquals("file-1", dto.fileId());
        assertEquals(ResourceType.ENTERPRISE_VERIFICATION, dto.resource().resourceType());
        assertEquals(FileMetadata.ScanStatus.CLEAN, dto.scanStatus());
        assertNull(dto.deletedAt());
    }

    @Test
    void verificationEvidenceCheckLocksFileIdsInDeterministicSortedOrder() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        when(jdbc.queryForList(anyString(), eq(String.class), eq("file-a"), eq("ent-1"), eq("actor-1"), eq("ver-1")))
            .thenReturn(List.of("file-a"));
        when(jdbc.queryForList(anyString(), eq(String.class), eq("file-b"), eq("ent-1"), eq("actor-1"), eq("ver-1")))
            .thenReturn(List.of("file-b"));

        FileBindingChecks checks = new FileBindingChecks(jdbc);
        assertDoesNotThrow(() -> checks.requireVerificationEvidence("actor-1", "ent-1", "ver-1", List.of("file-b", "file-a")));

        ArgumentCaptor<Object> firstArg = ArgumentCaptor.forClass(Object.class);
        verify(jdbc, times(2)).queryForList(anyString(), eq(String.class), firstArg.capture(), eq("ent-1"), eq("actor-1"), eq("ver-1"));
        assertEquals(List.of("file-a", "file-b"), firstArg.getAllValues());
    }

    @Test
    void verificationEvidenceCheckRejectsUncleanOrUnboundFileWith422() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        when(jdbc.queryForList(anyString(), eq(String.class), eq("file-bad"), eq("ent-1"), eq("actor-1"), eq("ver-1")))
            .thenReturn(List.of());

        FileBindingChecks checks = new FileBindingChecks(jdbc);
        OperationFailure failure = assertThrows(
            OperationFailure.class,
            () -> checks.requireVerificationEvidence("actor-1", "ent-1", "ver-1", List.of("file-bad"))
        );
        assertEquals(422, failure.status);
        assertEquals("VERIFICATION_DATA_INVALID", failure.code);
    }
}
