package vn.utbridora.dataflow.ingestion;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.mock.web.MockHttpServletResponse;
import vn.utbridora.dataflow.security.ServiceOperation;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import org.slf4j.LoggerFactory;
import java.nio.charset.StandardCharsets;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static vn.utbridora.dataflow.ingestion.IngestionContracts.*;

class G4AFix01PrivacyContractTest {
    static final String ALIAS="CANARY-PRIVATE-ALIAS",TITLE="CANARY-PRIVATE-TITLE-NAME-EMAIL",SECRET="CANARY-PRIVATE-AUTH-CREDENTIAL";
    static final class Harness implements AutoCloseable {
        final IngestionServiceFixture f=new IngestionServiceFixture();
        final Manifest manifest=f.manifest(1);
        final IngestionRepository.Run run=f.run(manifest,"PREPARED",0);
        final byte[] bytes=new String(f.csv(1),StandardCharsets.UTF_8).replace("AN01",ALIAS).replace(" Title ",TITLE).getBytes(StandardCharsets.UTF_8);
        final Logger logger=(Logger)LoggerFactory.getLogger("vn.utbridora.dataflow");
        final ListAppender<ILoggingEvent> logs=new ListAppender<>();
        Harness()throws Exception{
            f.bind(run,f.retained(bytes));var row=f.parser.parse(bytes,Format.CSV).records().getFirst();var original=f.json.mapper.createObjectNode();original.set("native",row.original());original.set("csvCells",f.json.mapper.valueToTree(row.originalCells()));
            when(f.repository.occurrence(f.connection,run,1)).thenReturn(new IngestionRepository.StoredOccurrence(UUID.randomUUID(),"PENDING",original));when(f.repository.insertSourceVersion(any(),any(),any(),any())).thenReturn(UUID.randomUUID());
            when(f.repository.commitChunk(any(),any(),any(),any(),anyInt(),anyInt(),anyInt())).thenAnswer(i->new ChunkReceipt(UUID.randomUUID(),"CHUNK",f.connectionId,f.runId,0,manifest.chunks().getFirst().key(),"COMMITTED",1,i.getArgument(4),i.getArgument(5),i.getArgument(6),"COMPLETE"));
            logs.start();logger.addAppender(logs);
        }
        MockHttpServletResponse call()throws Exception{
            var p=f.request(ServiceOperation.INGEST_CHUNK);
            var mvc=MockMvcBuilders.standaloneSetup(new IngestChunkController(f.chunkService,new IngestionAdmission(),f.json)).setControllerAdvice(new IngestionExceptionHandler()).build();
            MockHttpServletRequestBuilder request=post("/internal/v1/ingest-chunks").secure(true).principal(UsernamePasswordAuthenticationToken.authenticated(p,null,List.of())).contentType("application/json")
                .header("Authorization","Bearer "+SECRET).header("X-Correlation-Id",p.correlationId().toString()).header("X-Run-Id",f.runId.toString()).header("X-Chunk-Seq","0").header("Idempotency-Key",manifest.chunks().getFirst().key().toString()).content(f.normalized(f.projected(bytes,manifest)));
            return mvc.perform(request).andReturn().getResponse();
        }
        void redacted(MockHttpServletResponse response)throws Exception{
            String logsText=logs.list.stream().map(ILoggingEvent::getFormattedMessage).reduce("",(a,b)->a+"\n"+b);
            String audit=mockingDetails(f.repository).getInvocations().stream().filter(i->i.getMethod().getName().equals("audit")).map(i->Arrays.toString(i.getArguments())).reduce("",String::concat);
            for(String marker:List.of(ALIAS,TITLE,SECRET)){assertFalse(response.getContentAsString().contains(marker));assertFalse(logsText.contains(marker));assertFalse(audit.contains(marker));}
            assertEquals("no-store",response.getHeader("Cache-Control"));assertNotNull(response.getHeader("X-Correlation-Id"));
        }
        @Override public void close(){logger.detachAppender(logs);logs.stop();}
    }
    @ParameterizedTest @EnumSource(SourceIdentityService.Outcome.class)
    void realControllerServiceAndHandlerKeepReceiptAuditLogsAndErrorsRedacted(SourceIdentityService.Outcome outcome)throws Exception{
        try(var h=new Harness()){
            when(h.f.repository.identity(any(),anyString())).thenReturn(outcome);var response=h.call();h.redacted(response);
            if(outcome==SourceIdentityService.Outcome.UNVERIFIABLE){assertEquals(503,response.getStatus());verify(h.f.manager).rollback(any());verify(h.f.repository,never()).commitChunk(any(),any(),any(),any(),anyInt(),anyInt(),anyInt());}
            else{
                assertEquals(200,response.getStatus());var body=h.f.json.tree(response.getContentAsByteArray());assertEquals(outcome==SourceIdentityService.Outcome.MATCH?0:1,body.path("invalid").asInt());
                if(outcome!=SourceIdentityService.Outcome.MATCH){verify(h.f.repository,never()).insertSourceVersion(any(),any(),any(),any());
                    for(var i:mockingDetails(h.f.repository).getInvocations())if(i.getMethod().getName().equals("result"))assertFalse(Arrays.toString(i.getArguments()).contains("CANARY"));}
                if(outcome==SourceIdentityService.Outcome.WRONG_SUBJECT)verify(h.f.repository).audit(any(),any(),any(),any(),eq("SCOPE_VALIDATION_FAILED"),any(),any());
                else verify(h.f.repository,never()).audit(any(),any(),any(),any(),eq("SCOPE_VALIDATION_FAILED"),any(),any());
            }
        }
    }
    @Test void throwingDependencyProduces503AndOnlySanitizedTypeLog()throws Exception{
        try(var h=new Harness()){
            when(h.f.repository.identity(any(),anyString())).thenThrow(new IllegalStateException(SECRET+ALIAS+TITLE));var response=h.call();assertEquals(503,response.getStatus());h.redacted(response);assertTrue(h.logs.list.stream().anyMatch(e->e.getFormattedMessage().contains("type=IllegalStateException")));verify(h.f.manager).rollback(any());
        }
    }
    @Test void revokedRequestCannotDiscloseReceiptBeforeRowValidation()throws Exception{
        try(var h=new Harness()){
            when(h.f.authority.lockRoot(any(),eq(true))).thenThrow(new IngestionFailure(403,"DF_PERMISSION_DENIED"));var response=h.call();assertEquals(403,response.getStatus());h.redacted(response);verify(h.f.repository,never()).receipt(any(),any(),anyInt(),any(),any());verify(h.f.repository,never()).identity(any(),anyString());h.f.assertNoEffects();
        }
    }
}
