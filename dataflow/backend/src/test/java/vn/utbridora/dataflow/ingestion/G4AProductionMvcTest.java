package vn.utbridora.dataflow.ingestion;

import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import vn.utbridora.dataflow.security.ServiceOperation;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static vn.utbridora.dataflow.ingestion.IngestionContracts.*;

class G4AProductionMvcTest {
    @Test void realControllerAndChunkServiceReturnReceiptWithoutRawOwnerData() throws Exception {
        var f=new IngestionServiceFixture();byte[] bytes=f.csv(1);var m=f.manifest(1);var run=f.run(m,"PREPARED",0);f.bind(run,f.retained(bytes));
        var row=f.parser.parse(bytes,Format.CSV).records().getFirst();var original=f.json.mapper.createObjectNode();original.set("native",row.original());original.set("csvCells",f.json.mapper.valueToTree(row.originalCells()));
        when(f.repository.occurrence(f.connection,run,1)).thenReturn(new IngestionRepository.StoredOccurrence(UUID.randomUUID(),"PENDING",original));
        when(f.repository.identity(any(),anyString())).thenReturn(SourceIdentityService.Outcome.WRONG_SUBJECT);
        var key=m.chunks().getFirst().key();
        when(f.repository.commitChunk(any(),any(),any(),any(),eq(0),eq(0),eq(1))).thenReturn(new ChunkReceipt(UUID.randomUUID(),"CHUNK",f.connectionId,f.runId,0,key,"COMMITTED",1,0,0,1,"COMPLETE"));
        var mvc=MockMvcBuilders.standaloneSetup(new IngestChunkController(f.chunkService,new IngestionAdmission(),f.json)).setControllerAdvice(new IngestionExceptionHandler()).build();
        var principal=f.request(ServiceOperation.INGEST_CHUNK);
        var response=mvc.perform(post("/internal/v1/ingest-chunks").secure(true).principal(UsernamePasswordAuthenticationToken.authenticated(principal,null,List.of())).contentType("application/json").header("X-Correlation-Id",principal.correlationId().toString()).header("X-Run-Id",f.runId.toString()).header("X-Chunk-Seq","0").header("Idempotency-Key",key.toString()).content(f.normalized(f.projected(bytes,m)))).andReturn().getResponse();
        assertEquals(200,response.getStatus());assertEquals("no-store",response.getHeader("Cache-Control"));assertEquals(principal.correlationId().toString(),response.getHeader("X-Correlation-Id"));
        assertFalse(response.getContentAsString().contains("AN01"));assertFalse(response.getContentAsString().contains("Title"));assertEquals(1,f.json.tree(response.getContentAsByteArray()).path("invalid").asInt());
        verify(f.repository,never()).insertSourceVersion(any(),any(),any(),any());
        verify(f.repository).audit(any(),any(),any(),any(),eq("SCOPE_VALIDATION_FAILED"),eq("CHUNK_0"),any());
    }
    @Test void wrongPrincipalOperationCannotReadReceiptOrWrite() throws Exception {
        var f=new IngestionServiceFixture();assertEquals(403,assertThrows(IngestionFailure.class,()->f.chunkService.ingest(f.request(ServiceOperation.RAW_PREPARE),new IngestChunkService.Dispatch(Mode.CHUNK,f.runId,0,UUID.randomUUID()),new byte[0])).status());verifyNoInteractions(f.authority);verify(f.repository,never()).receipt(any(),any(),anyInt(),any(),any());f.assertNoEffects();
    }
}
