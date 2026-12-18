package vn.utbridora.auth.partner;
import java.util.*;import org.junit.jupiter.api.Test;import org.springframework.mock.web.MockHttpServletRequest;
import vn.utbridora.auth.operations.*;import vn.utbridora.auth.audit.AuditService;
import static org.junit.jupiter.api.Assertions.*;import static org.mockito.Mockito.*;
class PartnerErrorsTest {
    @Test void deltaUsesTheApprovedCommonEnvelopeAndExactRetryAfter(){
        var errors=new PartnerErrors(new OperationErrors(mock(AuditService.class)));var request=new MockHttpServletRequest();request.setServletPath("/api/v1/partner-discovery");request.setAttribute("bridora.request_id",UUID.randomUUID().toString());
        var result=errors.failure(new OperationFailure(429,"RATE_LIMITED","Private raw cause must not leave service",3),request);
        assertEquals("3",result.getHeaders().getFirst("Retry-After"));PartnerJson.require(PartnerJson.tree(result.getBody()),"Error");var body=PartnerJson.tree(result.getBody());assertEquals("RATE_LIMITED",body.get("errorCode").asString());assertEquals(3,body.get("retryAfterSeconds").asInt());assertFalse(body.has("traceId"));assertFalse(body.has("code"));assertFalse(body.toString().contains("Private raw cause"));
    }
    @Test void oldAliasesRetainLegacyErrorsAndRangeHasNoBody(){
        var errors=new PartnerErrors(new OperationErrors(mock(AuditService.class)));var request=new MockHttpServletRequest();request.setServletPath("/api/v1/partners");var legacy=errors.failure(new OperationFailure(403,"ACCESS_DENIED","Legacy safe message",null),request);assertEquals("ACCESS_DENIED",((OperationErrors.Error)legacy.getBody()).errorCode());
        request.setServletPath("/api/v1/partner-media/discovery/x/1/LOGO");assertNull(errors.failure(new OperationFailure(416,"RANGE_NOT_SATISFIABLE","",null),request).getBody());
    }
    @Test void csrfFailureKeepsItsInheritedCodeSoTheEditorCanRetainInputAndRetry(){assertEquals("CSRF_INVALID",PartnerErrors.code(403,"CSRF_INVALID"));assertEquals("FORBIDDEN",PartnerErrors.code(403,"ACCESS_DENIED"));}
}
