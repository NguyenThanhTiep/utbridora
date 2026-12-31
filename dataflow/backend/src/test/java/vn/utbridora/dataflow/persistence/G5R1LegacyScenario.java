package vn.utbridora.dataflow.persistence;

import vn.utbridora.dataflow.ingestion.*;import vn.utbridora.dataflow.security.*;
import org.springframework.jdbc.core.JdbcTemplate;
import java.nio.file.Path;import java.time.*;import java.util.*;

/** ROOT/connections/local aliases only. Canonical works are never seeded by this new acceptance helper. */
public final class G5R1LegacyScenario {
    private final G5R1LegacyQualityMySqlIT fixture;private final String name;
    public static void configure()throws Exception{G5R1LegacyQualityMySqlIT.configureR1();}
    public G5R1LegacyScenario(String name)throws Exception{this.name=name;fixture=new G5R1LegacyQualityMySqlIT();fixture.fixtureFor(name,false);}
    public SignedAuthorityDocuments.Scope scope(){return new SignedAuthorityDocuments.Scope(fixture.scope,fixture.subject,fixture.caseId,fixture.term,fixture.school,fixture.enterprise,LocalDate.parse("2026-12-21"));}
    public UUID journal(){return fixture.journal;}public UUID task(){return fixture.task;}public UUID owner(){return fixture.owner;}public Path raw(){return fixture.rawRoot;}public Clock clock(){return fixture.clock;}
    public JdbcTemplate setup(){return fixture.fixture;}public JdbcTemplate app(){return fixture.jdbc;}
    public static javax.sql.DataSource runtimeSource(){return G5R1LegacyQualityMySqlIT.runtime;}
    public void useApplication(G4FinalApplicationHarness application){fixture.authority=application.bean(JdbcIngestionAuthority.class);fixture.raw=application.bean(RawPreparationService.class);fixture.chunks=application.bean(IngestChunkService.class);}
    public IngestionContracts.Prepared prepare(boolean journal)throws Exception{return fixture.prepare(journal,fixture.bytes(journal?"journal.csv":"tasks.json"));}
    public IngestionContracts.ChunkReceipt ingest(IngestionContracts.Prepared prepared){return fixture.ingest(prepared);}
    public List<IngestionContracts.ChunkReceipt> golden()throws Exception{return List.of(ingest(prepare(true)),ingest(prepare(false)));}
    public Map<String,Object> vector()throws Exception{return G5R1LegacyQualityMySqlIT.observer.vector(fixture.scope);}
    public void after()throws Exception{G5R1LegacyQualityMySqlIT.observer.capture(name,"after-method",fixture.scope);}
    public CurrentServiceGrants.VerifiedRequest nifi(UUID connection,ServiceOperation op){return fixture.request(connection,op);}
}
