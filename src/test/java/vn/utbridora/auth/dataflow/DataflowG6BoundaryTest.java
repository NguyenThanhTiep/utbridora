package vn.utbridora.auth.dataflow;

import java.nio.file.*;
import java.security.*;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.mock.web.MockHttpServletRequest;
import tools.jackson.databind.json.JsonMapper;
import vn.utbridora.auth.operations.OperationFailure;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

/** Signature/operation/current-authority contract, not real session or SQL proof. */
class DataflowG6BoundaryTest {
    @TempDir Path directory;
    final DataflowScopeAdapter scopes=mock(DataflowScopeAdapter.class);
    final Clock clock=Clock.fixed(Instant.parse("2026-12-31T12:00:00Z"),ZoneOffset.UTC);
    final UUID root=UUID.randomUUID(),caseId=UUID.randomUUID();
    final LocalDate week=LocalDate.of(2026,12,28);
    final DataflowScopeAdapter.RequestedScope selected=new DataflowScopeAdapter.RequestedScope(caseId,week);
    final MockHttpServletRequest request=new MockHttpServletRequest();
    DataflowScopeAdapter.AuthorityProof proof(){return new DataflowScopeAdapter.AuthorityProof(new DataflowScopeAdapter.VerifiedScope(UUID.randomUUID(),caseId,UUID.randomUUID(),UUID.randomUUID(),UUID.randomUUID(),week,clock.instant()),2,UUID.randomUUID(),3,4);}
    DataflowG6Boundary boundary(KeyPair key){var settings=new DataflowG5GatewayConfiguration.Settings(true,java.net.URI.create("https://127.0.0.1:19362"),directory.resolve("not-read-credential"),directory.resolve("not-read-key"),directory,"g6-issuer","g6-client","g6-key",List.of(new DataflowG5GatewayBoundary.Binding(root,caseId,week)));return new DataflowG6Boundary(scopes,settings,key.getPrivate(),clock);}
    @Test void commandProofHasExactOperationCapabilityAndVerifiableSignature()throws Exception {
        var key=KeyPairGenerator.getInstance("Ed25519").generateKeyPair();var p=proof();when(scopes.resolveSubmissionProof(request,selected)).thenReturn(p);var json=JsonMapper.builder().build();
        String result=boundary(key).observe(request,selected,true,c->{var envelope=json.readTree(Files.readAllBytes(directory.resolve("g5-request-"+c.correlation()).resolve("gateway_grant-"+root+".json")));byte[] payload=Base64.getDecoder().decode(envelope.path("payload").asString());var signature=Signature.getInstance("Ed25519");signature.initVerify(key.getPublic());signature.update(payload);assertTrue(signature.verify(Base64.getDecoder().decode(envelope.path("signature").asString())));var doc=json.readTree(payload);assertEquals("REPORT_OBSERVATION",doc.path("body").path("operation").asString());assertEquals("SUBMISSION_WRITE",doc.path("body").path("capability").asString());assertEquals(c.correlation().toString(),doc.path("body").path("requestId").asString());var wrong=KeyPairGenerator.getInstance("Ed25519").generateKeyPair();signature.initVerify(wrong.getPublic());signature.update(payload);assertFalse(signature.verify(Base64.getDecoder().decode(envelope.path("signature").asString())));return "ok";});
        assertEquals("ok",result);verify(scopes,never()).resolveProof(any(),any());
    }
    @Test void revokedWritePermissionNeverCallsTransport()throws Exception {when(scopes.resolveSubmissionProof(request,selected)).thenThrow(new OperationFailure(404,"RESOURCE_NOT_FOUND","hidden",null));assertThrows(OperationFailure.class,()->boundary(KeyPairGenerator.getInstance("Ed25519").generateKeyPair()).observe(request,selected,true,c->{fail("No transport after revoke");return null;}));assertEquals(0,Files.list(directory).count());}
    @Test void authorityChangeAfterIoDiscardsSuccessAndPublishesRevoke()throws Exception {var p=proof();var changed=new DataflowScopeAdapter.AuthorityProof(p.scope(),p.caseVersion(),p.placementId(),p.placementVersion(),p.securityVersion()+1);when(scopes.resolveProof(request,selected)).thenReturn(p,p,changed);var key=KeyPairGenerator.getInstance("Ed25519").generateKeyPair();var e=assertThrows(OperationFailure.class,()->boundary(key).observe(request,selected,false,c->"not-returned"));assertEquals("DF_G6_SCOPE_DRIFT",e.code);var slot=Files.list(directory).findFirst().orElseThrow();var json=JsonMapper.builder().build();var envelope=json.readTree(Files.readAllBytes(slot.resolve("gateway_grant-"+root+".json")));var doc=json.readTree(Base64.getDecoder().decode(envelope.path("payload").asString()));assertTrue(doc.path("revoked").asBoolean());assertEquals("READ",doc.path("body").path("capability").asString());verify(scopes,never()).resolveSubmissionProof(any(),any());}
}
