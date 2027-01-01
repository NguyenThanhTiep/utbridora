package vn.utbridora.dataflow.reports;

import java.nio.charset.StandardCharsets;
import java.time.*;
import java.util.*;
import javax.sql.DataSource;
import org.junit.jupiter.api.*;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import vn.utbridora.dataflow.ingestion.*;
import vn.utbridora.dataflow.security.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

/** Pure boundary tests. No SQL/transaction/runtime PASS is inferred from these mocks. */
class ReportSyncServiceTest {
    final IngestionJson json=new IngestionJson();
    final JdbcTemplate jdbc=mock(JdbcTemplate.class);
    final DataSource source=mock(DataSource.class);
    final UUID actor=UUID.randomUUID(),caseId=UUID.randomUUID();
    CurrentServiceGrants.VerifiedRequest request(){return new CurrentServiceGrants.VerifiedRequest("g6-client","g6-key",new ServiceOperation.Target(ServiceOperation.REPORT_OBSERVATION,null),new CurrentServiceGrants.GatewayScope(actor,caseId,UUID.randomUUID(),UUID.randomUUID(),UUID.randomUUID(),Instant.now(),LocalDate.of(2026,12,28)),UUID.randomUUID());}
    ReportSyncService service(ReportSyncService.Access access){when(jdbc.getDataSource()).thenReturn(source);return new ReportSyncService(jdbc,new DataSourceTransactionManager(source),access,r->false,json,Clock.systemUTC());}
    byte[] body(String s){return s.getBytes(StandardCharsets.UTF_8);}
    @Test void deniedCurrentAuthorityNeverTouchesReceiptOrDatasource() {
        var service=service((r,w)->false);clearInvocations(jdbc,source);
        var e=assertThrows(IngestionFailure.class,()->service.observe(request(),body("{\"recordKind\":\"COMMAND_REQUESTED\"}")));
        assertEquals(404,e.status());verifyNoInteractions(jdbc,source);
    }
    @Test void unknownDiscriminatorDoesNotOpenTransaction(){var service=service((r,w)->true);clearInvocations(jdbc,source);assertThrows(IngestionFailure.class,()->service.observe(request(),body("{\"recordKind\":\"PURGE\"}")));verifyNoInteractions(jdbc,source);}
    @Test void browserDispatchMetadataOutsideCommandIsRejectedBeforeIo(){var service=service((r,w)->true);clearInvocations(jdbc,source);assertThrows(IngestionFailure.class,()->service.observe(request(),body("{\"recordKind\":\"CURRENT\",\"dispatchAttempt\":1}")));verifyNoInteractions(jdbc,source);}
    @Test void ambientTransactionCannotContainHttpObservationBoundary(){var service=service((r,w)->true);clearInvocations(jdbc,source);TransactionSynchronizationManager.setActualTransactionActive(true);try{assertThrows(IngestionFailure.class,()->service.observe(request(),body("{}")));verifyNoInteractions(jdbc,source);}finally{TransactionSynchronizationManager.clear();}}
    @Test void sameNameOtherSubjectCannotPassScopedBodyBinding(){var service=service((r,w)->true);clearInvocations(jdbc,source);var b=json.mapper.createObjectNode().put("recordKind","COMMAND_REQUESTED").put("caseId",UUID.randomUUID().toString()).put("weekStart","2026-12-28");assertThrows(IngestionFailure.class,()->service.observe(request(),json.bytes(b)));verifyNoInteractions(jdbc,source);}
    @Test void projectionRetainsOrderedFileIds(){String a=UUID.randomUUID().toString(),b=UUID.randomUUID().toString();var p=json.tree(body("{\"projection\":{\"completedWork\":\"work\",\"difficulties\":\"\",\"nextPlan\":\"plan\",\"evidenceFileIds\":[\""+a+"\",\""+b+"\"]}}"));assertEquals(a,ReportSyncService.projection(p).path("evidenceFileIds").get(0).asString());assertEquals(b,p.path("projection").path("evidenceFileIds").get(1).asString());}
    @Test void duplicateFileReferenceIsNotSilentlyCollapsed(){String a=UUID.randomUUID().toString();var p=json.tree(body("{\"projection\":{\"completedWork\":\"work\",\"difficulties\":\"\",\"nextPlan\":\"plan\",\"evidenceFileIds\":[\""+a+"\",\""+a+"\"]}}"));assertThrows(IngestionFailure.class,()->ReportSyncService.projection(p));}
    @Test void supplementaryUnicodeUsesCodePointsWithoutTruncation(){String work="\ud83d\ude80".repeat(10000);var p=json.mapper.createObjectNode();p.set("projection",json.mapper.createObjectNode().put("completedWork",work).put("difficulties","").put("nextPlan","plan").set("evidenceFileIds",json.mapper.createArrayNode()));assertEquals(work,ReportSyncService.projection(p).path("completedWork").asString());((tools.jackson.databind.node.ObjectNode)p.path("projection")).put("completedWork",work+"x");assertThrows(IngestionFailure.class,()->ReportSyncService.projection(p));}
    @ParameterizedTest @ValueSource(strings={"-1","1.0","9007199254740992","null","\"1\""})void invalidVersionIsRejected(String value){var n=json.tree(body("{\"version\":"+value+"}"));assertThrows(IngestionFailure.class,()->ReportSyncService.positive(n,"version"));}
    @Test void duplicateJsonKeyDoesNotChangeCommandBinding(){assertThrows(IngestionFailure.class,()->json.tree(body("{\"commandId\":\"a\",\"commandId\":\"b\"}")));}
    @Test void reservationHashMatchesIndependentNativeWireVector(){
        var scope=new CurrentServiceGrants.GatewayScope(vectorId(1),vectorId(2),vectorId(4),vectorId(5),vectorId(6),Instant.parse("2026-12-31T12:00:00Z"),LocalDate.of(2026,12,28));
        var command=json.mapper.createObjectNode().put("commandId",vectorId(7).toString()).put("snapshotId",vectorId(8).toString()).put("snapshotVersion",1).put("action","CREATE");command.putNull("targetReportId");command.putNull("expectedReportVersion");
        var frozen=Map.<String,Object>of("completed_work","work","difficulties","none","next_plan","plan","evidence_file_ids","[]");
        var payload=service((r,w)->true).commandPayload(vectorId(3).toString(),scope,command,frozen);
        assertEquals("b10d653400c37c5bbf602d285e1ddcfad709e5e1f4d028b48a9ce86e125e9aa0",json.hash(json.mapper.valueToTree(payload)));
        command.put("commandId",vectorId(9).toString());assertNotEquals(json.hash(json.mapper.valueToTree(payload)),json.hash(json.mapper.valueToTree(service((r,w)->true).commandPayload(vectorId(3).toString(),scope,command,frozen))));
    }
    private static UUID vectorId(int n){return UUID.fromString("00000000-0000-4000-8000-"+String.format("%012d",n));}
}
