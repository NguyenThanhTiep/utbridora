package vn.utbridora.auth.modules.taxonomy.api;

import static org.junit.jupiter.api.Assertions.*;

import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.server.ResponseStatusException;
import vn.utbridora.auth.collaboration.CollaborationErrors;

class TaxonomyAndCollaborationErrorsQaTest {

    private final TaxonomyErrors taxonomyErrors = new TaxonomyErrors();
    private final CollaborationErrors collaborationErrors = new CollaborationErrors();

    @Test
    void tc01_taxonomyConflictReturns409TaxonomyConflictWithPreservedRequestId() {
        MockHttpServletRequest req = new MockHttpServletRequest();
        req.setAttribute("bridora.request_id", "req-tax-409");

        var res = taxonomyErrors.conflict(new DataIntegrityViolationException("duplicate"), req);
        assertEquals(409, res.getStatusCode().value());
        var body = res.getBody();
        assertNotNull(body);
        assertEquals("TAXONOMY_CONFLICT", body.errorCode());
        assertEquals("TAXONOMY_CONFLICT", body.error());
        assertEquals("req-tax-409", body.requestId());
        assertTrue(body.fieldErrors().isEmpty());
        assertNull(body.retryAfterSeconds());
    }

    @Test
    void tc02_taxonomyInvalidReturns400SchemaValidationWithUuidFallbackWhenRequestIdAbsentOrNonString() {
        MockHttpServletRequest reqMissing = new MockHttpServletRequest();
        var resMissing = taxonomyErrors.invalid(new IllegalArgumentException("bad skill"), reqMissing);
        assertEquals(400, resMissing.getStatusCode().value());
        var body = resMissing.getBody();
        assertNotNull(body);
        assertEquals("SCHEMA_VALIDATION", body.errorCode());
        assertEquals("SCHEMA_VALIDATION", body.error());
        assertDoesNotThrow(() -> UUID.fromString(body.requestId()));

        MockHttpServletRequest reqInvalidType = new MockHttpServletRequest();
        reqInvalidType.setAttribute("bridora.request_id", 999);
        var resInvalid = taxonomyErrors.invalid(new IllegalArgumentException("bad"), reqInvalidType);
        assertNotNull(resInvalid.getBody());
        assertDoesNotThrow(() -> UUID.fromString(resInvalid.getBody().requestId()));
    }

    @Test
    void tc03_taxonomyMissingPropagatesResponseStatusCodeWithResourceNotFoundCode() {
        MockHttpServletRequest req = new MockHttpServletRequest();
        req.setAttribute("bridora.request_id", "req-tax-404");

        var res404 = taxonomyErrors.missing(new ResponseStatusException(HttpStatus.NOT_FOUND, "missing"), req);
        assertEquals(404, res404.getStatusCode().value());
        assertNotNull(res404.getBody());
        assertEquals("RESOURCE_NOT_FOUND", res404.getBody().errorCode());
        assertEquals("RESOURCE_NOT_FOUND", res404.getBody().error());
        assertEquals("req-tax-404", res404.getBody().requestId());

        var res410 = taxonomyErrors.missing(new ResponseStatusException(HttpStatus.GONE, "archived"), req);
        assertEquals(410, res410.getStatusCode().value());
        assertNotNull(res410.getBody());
        assertEquals("RESOURCE_NOT_FOUND", res410.getBody().errorCode());
    }

    @Test
    void tc04_collaborationInvalidReturns400SchemaValidationWithJsonContentType() {
        MockHttpServletRequest req = new MockHttpServletRequest();
        req.setAttribute("bridora.request_id", "req-collab-400");

        var res = collaborationErrors.invalid(new IllegalArgumentException("invalid cursor"), req);
        assertEquals(400, res.getStatusCode().value());
        assertEquals(MediaType.APPLICATION_JSON, res.getHeaders().getContentType());
        var body = res.getBody();
        assertNotNull(body);
        assertEquals("SCHEMA_VALIDATION", body.errorCode());
        assertEquals("SCHEMA_VALIDATION", body.error());
        assertEquals("req-collab-400", body.requestId());
        assertTrue(body.fieldErrors().isEmpty());
        assertNull(body.retryAfterSeconds());
    }

    @Test
    void tc05_collaborationConflictReturns409VersionConflictWithJsonContentTypeAndUuidFallback() {
        MockHttpServletRequest req = new MockHttpServletRequest();
        var res = collaborationErrors.conflict(new DuplicateKeyException("dup key"), req);
        assertEquals(409, res.getStatusCode().value());
        assertEquals(MediaType.APPLICATION_JSON, res.getHeaders().getContentType());
        var body = res.getBody();
        assertNotNull(body);
        assertEquals("VERSION_CONFLICT", body.errorCode());
        assertEquals("VERSION_CONFLICT", body.error());
        assertDoesNotThrow(() -> UUID.fromString(body.requestId()));
        assertTrue(body.fieldErrors().isEmpty());
        assertNull(body.retryAfterSeconds());
    }

    @Test
    void tc06_bothErrorHandlersGuaranteeNonBlankMessageAndMatchingErrorFields() {
        MockHttpServletRequest req = new MockHttpServletRequest();
        var taxBody = taxonomyErrors.conflict(new IllegalStateException("state"), req).getBody();
        var collabBody = collaborationErrors.invalid(new IllegalArgumentException("arg"), req).getBody();

        assertNotNull(taxBody);
        assertNotNull(collabBody);
        assertEquals(taxBody.errorCode(), taxBody.error());
        assertEquals(collabBody.errorCode(), collabBody.error());
        assertFalse(taxBody.message().isBlank());
        assertFalse(collabBody.message().isBlank());
        assertNotEquals(taxBody.requestId(), collabBody.requestId());
    }
}
