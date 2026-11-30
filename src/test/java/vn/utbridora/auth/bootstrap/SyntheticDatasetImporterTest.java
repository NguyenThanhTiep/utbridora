package vn.utbridora.auth.bootstrap;

import java.security.MessageDigest;
import java.util.HexFormat;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import static org.junit.jupiter.api.Assertions.*;
import static vn.utbridora.auth.operations.WorkflowValues.JSON;

class SyntheticDatasetImporterTest {
    @Test void standaloneImportUsesTheSameReviewedMigrationLineageAsSpring(){
        assertArrayEquals(new String[]{"classpath:db/migration/base","classpath:db/legacy/t5"},
            DatasetImportCli.migrationLocations("classpath:db/migration/base, classpath:db/legacy/t5"));
        assertThrows(IllegalArgumentException.class,()->DatasetImportCli.migrationLocations("filesystem:/tmp/sql"));
        assertThrows(IllegalArgumentException.class,()->DatasetImportCli.migrationLocations("classpath:db/../sql"));
        assertThrows(IllegalArgumentException.class,()->DatasetImportCli.migrationLocations("classpath:db/migration,"));
    }
    @Test void localAccountsUseReservedDomainAndNeverInventGmailMailboxes(){
        var b=new SyntheticDatasetImporter.EmailBinding("test","");
        assertEquals("utb20261128.bk.sv001@demo.utbridora.test",b.email("bk.sv001"));
        assertThrows(IllegalArgumentException.class,()->new SyntheticDatasetImporter.EmailBinding("test","unneeded@gmail.com"));
        assertThrows(IllegalArgumentException.class,()->b.email("../../bad"));
    }
    @Test void gmailAliasesPreserveTheWholeSlotAndRejectTruncationOrWrongProvider(){
        var b=new SyntheticDatasetImporter.EmailBinding("gmail","controlledunit@gmail.com");
        assertEquals("controlledunit+utb-synth-20261128-v1.uit.mentor01@gmail.com",b.email("uit.mentor01"));
        assertThrows(IllegalArgumentException.class,()->new SyntheticDatasetImporter.EmailBinding("gmail",""));
        assertThrows(IllegalArgumentException.class,()->new SyntheticDatasetImporter.EmailBinding("gmail","test@example.com"));
        assertThrows(IllegalArgumentException.class,()->new SyntheticDatasetImporter.EmailBinding("gmail","unit+alreadytagged@gmail.com"));
        assertThrows(IllegalArgumentException.class,()->new SyntheticDatasetImporter.EmailBinding("gmail","a".repeat(50)+"@gmail.com").email("uit.mentor01"));
    }
    @Test void onlyCompleteEmailFieldsCanBeSubstituted(){
        var b=new SyntheticDatasetImporter.EmailBinding("test","");
        assertEquals(b.email("bk.sv001"),b.bind("${DATASET_EMAIL:bk.sv001}"));
        assertThrows(IllegalArgumentException.class,()->b.bind("prefix ${DATASET_EMAIL:bk.sv001}"));
    }
    @Test void shippedFixtureHasReviewedIdentityAndNoPrivateMailboxOrPassword()throws Exception {
        var manifest=JSON.readTree(new ClassPathResource(SyntheticDatasetImporter.ROOT+"manifest.json").getContentAsByteArray());
        var packed=new ClassPathResource(SyntheticDatasetImporter.ROOT+"dataset-v1.json.gz").getContentAsByteArray();
        assertEquals(SyntheticDatasetImporter.ID,manifest.path("fixtureId").asText());
        assertEquals(SyntheticDatasetImporter.SOURCE_SHA,manifest.path("sourceDatasetSha256").asText());
        assertEquals(HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(packed)),manifest.path("sha256").asText());
        assertEquals(2080,manifest.path("accounts").asInt());assertEquals(2000,manifest.path("students").asInt());
        assertFalse(manifest.path("tables").has("enterprise_verifications"));
        assertFalse(manifest.path("tables").has("activation_mail_outbox"));
        SyntheticDatasetImporter.preflight("Synthetic-unit-test-password-20261128",new SyntheticDatasetImporter.EmailBinding("test",""));
    }
    @Test void backReferenceAllowlistCannotModifyOtherProperties(){
        assertTrue(SyntheticDatasetImporter.allowedBackReference("demands","cooperation_id"));
        assertTrue(SyntheticDatasetImporter.allowedBackReference("internship_evaluations","published_version"));
        assertFalse(SyntheticDatasetImporter.allowedBackReference("organizations","status"));
        assertFalse(SyntheticDatasetImporter.allowedBackReference("users","password_hash"));
    }
}
