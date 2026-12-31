package vn.utbridora.auth.modules.cooperation.api;

import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.http.ResponseEntity;
import org.springframework.mock.web.MockHttpServletRequest;
import vn.utbridora.auth.modules.cooperation.domain.DemandFailure;
import vn.utbridora.auth.modules.cooperation.domain.DemandModels.FieldError;
import vn.utbridora.auth.operations.OperationErrors;

import static org.junit.jupiter.api.Assertions.*;

class CooperationAndVerificationErrorsQaTest {

    @Test
    void cooperationErrorsMapsDomainFailureWithFieldsAndPreservesRequestId() {
        CooperationErrors advice = new CooperationErrors();
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setAttribute("bridora.request_id", "req-coop-001");
        DemandFailure failure = DemandFailure.invalid("quantity", "Must be positive");

        ResponseEntity<DemandErrorHandler.ErrorBody> response = advice.domain(failure, request);

        assertEquals(422, response.getStatusCode().value());
        assertNull(response.getHeaders().getFirst("Retry-After"));
        DemandErrorHandler.ErrorBody body = response.getBody();
        assertNotNull(body);
        assertEquals("INVALID_CRITERIA", body.errorCode());
        assertEquals("INVALID_CRITERIA", body.error());
        assertEquals("req-coop-001", body.requestId());
        assertNull(body.retryAfterSeconds());
        assertEquals(List.of(new FieldError("quantity", "INVALID_VALUE", "Must be positive")), body.fieldErrors());
    }

    @Test
    void cooperationErrorsHandlesSchemaConcurrencyWithRetryAfterAndUnexpectedWithUuidFallback() {
        CooperationErrors advice = new CooperationErrors();
        MockHttpServletRequest request = new MockHttpServletRequest();

        ResponseEntity<DemandErrorHandler.ErrorBody> schema = advice.schema(new IllegalArgumentException("bad"), request);
        assertEquals(400, schema.getStatusCode().value());
        assertEquals("SCHEMA_VALIDATION", schema.getBody().errorCode());
        assertDoesNotThrow(() -> UUID.fromString(schema.getBody().requestId()));
        assertNull(schema.getHeaders().getFirst("Retry-After"));

        ResponseEntity<DemandErrorHandler.ErrorBody> concurrent = advice.concurrent(new OptimisticLockingFailureException("race"), request);
        assertEquals(409, concurrent.getStatusCode().value());
        assertEquals("REQUEST_IN_PROGRESS", concurrent.getBody().errorCode());
        assertEquals(1, concurrent.getBody().retryAfterSeconds());
        assertEquals("1", concurrent.getHeaders().getFirst("Retry-After"));

        ResponseEntity<DemandErrorHandler.ErrorBody> unexpected = advice.unexpected(new RuntimeException("secret SQL details"), request);
        assertEquals(500, unexpected.getStatusCode().value());
        assertEquals("INTERNAL_ERROR", unexpected.getBody().errorCode());
        assertFalse(unexpected.getBody().message().contains("secret SQL"));
        assertNull(unexpected.getHeaders().getFirst("Retry-After"));
    }

    @Test
    void demandErrorHandlerMapsDemandFailureAndAddsRetryAfterOnlyForRequestInProgress() {
        DemandErrorHandler advice = new DemandErrorHandler();
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setAttribute("bridora.request_id", "req-demand-99");

        ResponseEntity<DemandErrorHandler.ErrorBody> conflict = advice.failure(
            new DemandFailure(409, "VERSION_CONFLICT", "Stale version"), request);
        assertEquals(409, conflict.getStatusCode().value());
        assertEquals("VERSION_CONFLICT", conflict.getBody().errorCode());
        assertEquals("req-demand-99", conflict.getBody().requestId());
        assertNull(conflict.getBody().retryAfterSeconds());
        assertNull(conflict.getHeaders().getFirst("Retry-After"));

        ResponseEntity<DemandErrorHandler.ErrorBody> inProgress = advice.failure(
            new DemandFailure(409, "REQUEST_IN_PROGRESS", "In progress"), request);
        assertEquals(409, inProgress.getStatusCode().value());
        assertEquals(1, inProgress.getBody().retryAfterSeconds());
        assertEquals("1", inProgress.getHeaders().getFirst("Retry-After"));
    }

    @Test
    void demandErrorHandlerHandlesSchemaConcurrencyAndUnexpectedExceptions() {
        DemandErrorHandler advice = new DemandErrorHandler();
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setAttribute("bridora.request_id", 12345); // non-String attribute must fall back to UUID

        ResponseEntity<DemandErrorHandler.ErrorBody> schema = advice.schema(new RuntimeException("missing"), request);
        assertEquals(400, schema.getStatusCode().value());
        assertEquals("SCHEMA_VALIDATION", schema.getBody().errorCode());
        assertTrue(schema.getBody().fieldErrors().isEmpty());
        assertDoesNotThrow(() -> UUID.fromString(schema.getBody().requestId()));

        ResponseEntity<DemandErrorHandler.ErrorBody> concurrent = advice.concurrent(new OptimisticLockingFailureException("lock"), request);
        assertEquals(409, concurrent.getStatusCode().value());
        assertEquals("REQUEST_IN_PROGRESS", concurrent.getBody().errorCode());
        assertEquals(1, concurrent.getBody().retryAfterSeconds());
        assertEquals("1", concurrent.getHeaders().getFirst("Retry-After"));

        ResponseEntity<DemandErrorHandler.ErrorBody> unexpected = advice.unexpected(new IllegalStateException("boom"), request);
        assertEquals(500, unexpected.getStatusCode().value());
        assertEquals("INTERNAL_ERROR", unexpected.getBody().errorCode());
        assertNull(unexpected.getHeaders().getFirst("Retry-After"));
    }

    @Test
    void verificationErrorsMapsSchemaConflictAndConcurrencyWithExpectedStatusesAndHeaders() {
        VerificationErrors advice = new VerificationErrors();
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setAttribute("bridora.request_id", "req-ver-77");

        ResponseEntity<OperationErrors.Error> schema = advice.schema(new RuntimeException("bad"), request);
        assertEquals(400, schema.getStatusCode().value());
        assertEquals("SCHEMA_VALIDATION", schema.getBody().errorCode());
        assertEquals("req-ver-77", schema.getBody().requestId());
        assertNull(schema.getBody().retryAfterSeconds());
        assertNull(schema.getHeaders().getFirst("Retry-After"));

        ResponseEntity<OperationErrors.Error> conflict = advice.conflict(new DataIntegrityViolationException("dup"), request);
        assertEquals(409, conflict.getStatusCode().value());
        assertEquals("VERIFICATION_ALREADY_OPEN", conflict.getBody().errorCode());
        assertNull(conflict.getBody().retryAfterSeconds());
        assertNull(conflict.getHeaders().getFirst("Retry-After"));

        ResponseEntity<OperationErrors.Error> concurrent = advice.concurrent(new OptimisticLockingFailureException("lock"), request);
        assertEquals(409, concurrent.getStatusCode().value());
        assertEquals("REQUEST_IN_PROGRESS", concurrent.getBody().errorCode());
        assertEquals(1, concurrent.getBody().retryAfterSeconds());
        assertEquals("1", concurrent.getHeaders().getFirst("Retry-After"));
        assertTrue(concurrent.getBody().fieldErrors().isEmpty());
    }

    @Test
    void verificationErrorsGeneratesUuidRequestIdWhenAttributeMissingOrNonString() {
        VerificationErrors advice = new VerificationErrors();
        MockHttpServletRequest missingAttr = new MockHttpServletRequest();
        MockHttpServletRequest nonStringAttr = new MockHttpServletRequest();
        nonStringAttr.setAttribute("bridora.request_id", Boolean.TRUE);

        String id1 = advice.schema(new RuntimeException(), missingAttr).getBody().requestId();
        String id2 = advice.conflict(new DataIntegrityViolationException("x"), nonStringAttr).getBody().requestId();

        assertDoesNotThrow(() -> UUID.fromString(id1));
        assertDoesNotThrow(() -> UUID.fromString(id2));
        assertNotEquals(id1, id2);
    }
}
