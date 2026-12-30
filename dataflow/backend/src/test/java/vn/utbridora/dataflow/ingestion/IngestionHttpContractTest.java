package vn.utbridora.dataflow.ingestion;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import vn.utbridora.dataflow.security.CurrentServiceGrants;
import vn.utbridora.dataflow.security.ServiceOperation;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static vn.utbridora.dataflow.ingestion.IngestionContracts.*;

/** MVC routing/header/body contract only. Authentication filter is separately covered by G2A regression. */
class IngestionHttpContractTest {
    private final UUID connection = UUID.randomUUID(), generation = UUID.randomUUID(), run = UUID.randomUUID();
    private final IngestionJson json = new IngestionJson();
    private RawPreparationService raw;
    private IngestChunkService chunk;
    private MockMvc mvc;
    @BeforeEach void setup() {
        raw = mock(RawPreparationService.class); chunk = mock(IngestChunkService.class);
        var admission = new IngestionAdmission();
        mvc = MockMvcBuilders.standaloneSetup(new RawPreparationController(raw, admission, json),
                        new IngestChunkController(chunk, admission, json))
                .setControllerAdvice(new IngestionExceptionHandler()).build();
    }
    @Test void exactColonRouteReturnsBinarySafeRawPreparationAndExplicitZero() throws Exception {
        byte[] bytes = new byte[]{(byte) 0xef, (byte) 0xbb, (byte) 0xbf, 'a', '\r', '\n'};
        when(raw.prepare(any(), any(), any())).thenReturn(new Prepared(201, connection, run, 0, 0, List.of(), null, null));
        var response = mvc.perform(rawRequest().content(bytes)).andReturn().getResponse();
        assertEquals(201, response.getStatus()); assertEquals("0", response.getHeader("df-record-count"));
        assertEquals("0", response.getHeader("df-expected-chunks")); assertEquals(run.toString(), response.getHeader("df-run-id"));
        assertEquals("[]", response.getContentAsString()); assertEquals("no-store", response.getHeader("Cache-Control"));
        verify(raw).prepare(any(), argThat(p -> p.fileGeneration().equals(generation)), aryEq(bytes));
        assertEquals(404, mvc.perform(post("/internal/v1/raw-files/prepare").contentType("application/octet-stream")).andReturn().getResponse().getStatus());
    }
    @Test void fileFailureDoesNotAdvertiseFalseZeroOrSuccessEnvelope() throws Exception {
        when(raw.prepare(any(), any(), any())).thenReturn(new Prepared(422, connection, run, null, null, List.of(), "DF_FILE_FORMAT", "DF_CSV_HEADER"));
        var response = mvc.perform(rawRequest().content("synthetic")).andReturn().getResponse();
        assertEquals(422, response.getStatus()); assertNull(response.getHeader("df-record-count"));
        assertNull(response.getHeader("df-expected-chunks")); assertEquals("DF_FILE_FORMAT", json.tree(response.getContentAsByteArray()).path("error").path("code").asString());
    }
    @ParameterizedTest @ValueSource(strings = {"duplicate", "mismatch", "mode", "run", "filename", "date", "format", "short-uuid", "over-limit"})
    void rawSelectorsAndLimitFailBeforeService(String scenario) throws Exception {
        var request = rawRequest().content("synthetic");
        switch (scenario) {
            case "duplicate" -> request.header("X-File-Generation", generation.toString());
            case "mismatch" -> request.with(r -> { r.removeHeader("Idempotency-Key"); r.addHeader("Idempotency-Key", run.toString()); return r; });
            case "mode" -> request.header("X-Delivery-Mode", "");
            case "run" -> request.header("X-Run-Id", run.toString());
            case "filename" -> replace(request, "X-File-Name", "../fixture.csv");
            case "date" -> replace(request, "X-Business-Week", "2026-02-31");
            case "format" -> replace(request, "X-Source-Format", "XLSX");
            case "short-uuid" -> replace(request, "X-File-Generation", "1-1-1-1-1");
            case "over-limit" -> request.content(new byte[RAW_LIMIT + 1]);
        }
        assertEquals(scenario.equals("over-limit") ? 413 : 400, mvc.perform(request).andReturn().getResponse().getStatus());
        verifyNoInteractions(raw);
    }
    @Test void contentTypeIsPartOfContractAndCannotBecomeRetryable503() throws Exception {
        assertEquals(415, mvc.perform(rawRequest().contentType("application/json").content("{}")).andReturn().getResponse().getStatus());
        assertEquals(415, mvc.perform(chunkRequest().contentType("text/plain").content("[]")).andReturn().getResponse().getStatus());
        verifyNoInteractions(raw, chunk);
    }
    @ParameterizedTest @ValueSource(strings = {"blank-mode", "unknown-mode", "blank-seq", "duplicate-seq", "seq-ten", "leading-zero", "chunk-key", "mc-zero", "mc-blank", "mc-key", "over-limit"})
    void dispatchGuardsCannotBeBypassedByBlankOrDuplicateHeaders(String scenario) throws Exception {
        var request = chunkRequest().content("[]");
        switch (scenario) {
            case "blank-mode" -> request.header("X-Delivery-Mode", "");
            case "unknown-mode" -> request.header("X-Delivery-Mode", "REPLAY");
            case "blank-seq" -> replace(request, "X-Chunk-Seq", "");
            case "duplicate-seq" -> request.header("X-Chunk-Seq", "0");
            case "seq-ten" -> replace(request, "X-Chunk-Seq", "10");
            case "leading-zero" -> replace(request, "X-Chunk-Seq", "00");
            case "chunk-key" -> request.header("X-Chunk-Key", generation.toString());
            case "mc-zero", "mc-blank" -> { request.header("X-Delivery-Mode", "MANIFEST_CHECK"); replace(request, "Idempotency-Key", run.toString()); if (scenario.equals("mc-blank")) replace(request, "X-Chunk-Seq", ""); }
            case "mc-key" -> { request.header("X-Delivery-Mode", "MANIFEST_CHECK"); request.with(r -> { r.removeHeader("X-Chunk-Seq"); return r; }); }
            case "over-limit" -> request.content(new byte[RAW_LIMIT + 1]);
        }
        assertEquals(scenario.equals("over-limit") ? 413 : 400, mvc.perform(request).andReturn().getResponse().getStatus());
        verifyNoInteractions(chunk);
    }
    @Test void modeDispatchUsesStableManifestKeyAndDefaultChunk() throws Exception {
        when(chunk.ingest(any(), any(), any())).thenReturn(new ManifestAck("MANIFEST_CHECK", "VALIDATED", connection, run, 0, 0));
        var request = chunkRequest().header("X-Delivery-Mode", "MANIFEST_CHECK").content("[]");
        replace(request, "Idempotency-Key", run.toString()); request.with(r -> { r.removeHeader("X-Chunk-Seq"); return r; });
        assertEquals(200, mvc.perform(request).andReturn().getResponse().getStatus());
        verify(chunk).ingest(any(), eq(new IngestChunkService.Dispatch(Mode.MANIFEST_CHECK, run, null, run)), any());
        assertEquals(200, mvc.perform(chunkRequest().content("[]")).andReturn().getResponse().getStatus());
        verify(chunk).ingest(any(), eq(new IngestChunkService.Dispatch(Mode.CHUNK, run, 0, generation)), any());
    }
    @ParameterizedTest @ValueSource(strings = {"cookie", "query", "gzip", "no-auth"})
    void forbiddenTransportCannotReachService(String scenario) throws Exception {
        var request = chunkRequest().content("[]");
        switch (scenario) {
            case "cookie" -> request.header("Cookie", "SESSION=synthetic");
            case "query" -> request.with(r -> { r.setQueryString("scope=synthetic"); return r; });
            case "gzip" -> request.header("Content-Encoding", "gzip");
            case "no-auth" -> request.with(r -> { r.setUserPrincipal(null); return r; });
        }
        assertEquals(scenario.equals("cookie") || scenario.equals("no-auth") ? 403 : 400,
                mvc.perform(request).andReturn().getResponse().getStatus()); verifyNoInteractions(chunk);
    }
    @Test void dependencyErrorDoesNotExposeSqlRawOrPath() throws Exception {
        when(chunk.ingest(any(), any(), any())).thenThrow(new IllegalStateException("secret-synthetic SQL raw/path"));
        var response = mvc.perform(chunkRequest().content("[]")).andReturn().getResponse();
        assertEquals(503, response.getStatus()); assertFalse(response.getContentAsString().contains("secret-synthetic"));
        assertTrue(json.tree(response.getContentAsByteArray()).path("error").path("retryable").asBoolean());
    }
    @Test void admissionIsBoundedAndReleasingOldTicketTwiceCannotAdmitTwoWriters() {
        var gate = new IngestionAdmission(); var first = gate.enter();
        assertEquals(429, assertThrows(IngestionFailure.class, gate::enter).status()); first.close();
        try (var second = gate.enter()) {
            first.close(); assertEquals(429, assertThrows(IngestionFailure.class, gate::enter).status()); assertNotNull(second);
        }
        try (var third = gate.enter()) { assertNotNull(third); }
    }
    private MockHttpServletRequestBuilder rawRequest() {
        return base("/internal/v1/raw-files:prepare", ServiceOperation.RAW_PREPARE).contentType("application/octet-stream")
                .header("X-File-Generation", generation.toString()).header("Idempotency-Key", generation.toString())
                .header("X-File-Name", "journal.csv").header("X-Source-Format", "CSV").header("X-Schema-Version", "1")
                .header("X-Business-Week", "2026-12-21");
    }
    private MockHttpServletRequestBuilder chunkRequest() {
        return base("/internal/v1/ingest-chunks", ServiceOperation.INGEST_CHUNK).contentType("application/json")
                .header("X-Run-Id", run.toString()).header("Idempotency-Key", generation.toString()).header("X-Chunk-Seq", "0");
    }
    private MockHttpServletRequestBuilder base(String path, ServiceOperation operation) {
        var verified = new CurrentServiceGrants.VerifiedRequest("ingest", "key1", new ServiceOperation.Target(operation, null),
                new CurrentServiceGrants.ConnectionScope(connection), generation);
        return post(path).secure(true).principal(UsernamePasswordAuthenticationToken.authenticated(verified, null, List.of()))
                .header("X-Correlation-Id", generation.toString());
    }
    private static void replace(MockHttpServletRequestBuilder request, String header, String value) {
        request.with(r -> { r.removeHeader(header); r.addHeader(header, value); return r; });
    }
    private static byte[] aryEq(byte[] bytes) { return argThat(actual -> java.util.Arrays.equals(actual, bytes)); }
}
