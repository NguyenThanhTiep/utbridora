package vn.utbridora.dataflow.ingestion;

import org.junit.jupiter.api.*;import org.junit.jupiter.api.io.TempDir;
import org.springframework.jdbc.core.JdbcTemplate;import org.springframework.jdbc.support.JdbcTransactionManager;import org.springframework.transaction.support.TransactionSynchronizationManager;
import javax.sql.DataSource;import java.nio.file.*;import java.time.*;import java.util.*;
import static org.junit.jupiter.api.Assertions.*;import static org.mockito.Mockito.*;import static org.mockito.ArgumentMatchers.*;

class G4AuthorityWiringTest {
    @TempDir Path temp;
    @Test void enabledApplicationWiresIndependentOwnerAndOnePrimaryGrantWithoutOpeningSql()throws Exception{
        var c=QualityServiceTest.connection("TASK");var f=new SyntheticAuthorityFixture(Files.createDirectory(temp.resolve("documents")),SignedAuthorityDocuments.Scope.of(c),SignedAuthorityDocuments.Purpose.SOURCE_OWNERSHIP,Instant.parse("2026-12-29T13:00:00Z"));
        var entry=f.json.mapper.createObjectNode().put("connectionId",c.id().toString()).put("alias","source-account").put("sourceSystem",c.sourceSystem()).put("project",c.project()).put("ownerSubject",UUID.randomUUID().toString()).put("revoked",false);f.publish(f.payload(1,f.json.mapper.createObjectNode().set("accounts",f.json.mapper.createArrayNode().add(entry))));
        Path raw=Files.createDirectory(temp.resolve("raw"));UUID owner=UUID.randomUUID();Files.writeString(raw.resolve(".dataflow-owner"),owner.toString());Path archive=Files.createDirectory(temp.resolve("archive")),state=Files.createDirectory(temp.resolve("state"));
        var ds=mock(DataSource.class);var jdbc=mock(JdbcTemplate.class);when(jdbc.getDataSource()).thenReturn(ds);when(jdbc.queryForList(anyString(),any(),any(),any())).thenReturn(List.of());
        Map<String,Object> p=new LinkedHashMap<>();p.put("dataflow.ingestion.enabled","true");p.put("dataflow.ingestion.raw-root",raw.toString());p.put("dataflow.ingestion.storage-owner",owner.toString());p.put("dataflow.g4-authority.enabled","true");p.put("dataflow.g4-authority.documents",f.directory.toString());p.put("dataflow.g4-authority.archive",archive.toString());p.put("dataflow.g4-authority.state",state.toString());p.put("dataflow.g4-authority.operators",temp.resolve("operators.properties").toString());
        String key="dataflow.g4-authority.anchors[0].";p.put(key+"issuer","synthetic-issuer");p.put(key+"public-key",Base64.getEncoder().encodeToString(f.pair.getPublic().getEncoded()));p.put(key+"purpose","SOURCE_OWNERSHIP");p.put(key+"roots[0]",c.scopeId().toString());p.put(key+"minimum-version","1");p.put(key+"not-before",f.now.minusSeconds(1).toString());p.put(key+"expires-at",f.now.plusSeconds(7200).toString());
        try(var app=new G4FinalApplicationHarness(jdbc,new JdbcTransactionManager(ds),Clock.fixed(f.now,ZoneOffset.UTC),p)){
            assertNotNull(app.bean(G4GatewayCurrentGrants.class));assertNotNull(app.bean(G4CoverageReadService.class));assertNotNull(app.bean(CatalogProvisioningService.class));assertFalse(app.grants().permits(null));
            TransactionSynchronizationManager.initSynchronization();TransactionSynchronizationManager.setActualTransactionActive(true);
            try{assertEquals(SourceIdentityService.Outcome.WRONG_SUBJECT,app.bean(IngestionRepository.class).identity(c,"source-account"));}finally{TransactionSynchronizationManager.clearSynchronization();TransactionSynchronizationManager.setActualTransactionActive(false);}
            verify(ds,never()).getConnection();
        }
    }
}
