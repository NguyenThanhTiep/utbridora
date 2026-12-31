package vn.utbridora.auth.modules.student.api;

import static org.junit.jupiter.api.Assertions.*;

import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.dao.ConcurrencyFailureException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.bind.MissingServletRequestParameterException;
import vn.utbridora.auth.modules.student.api.StudentProfileDtos.FieldErrorView;
import vn.utbridora.auth.modules.student.application.StudentProfileException;
import vn.utbridora.auth.operations.OperationFailure;

class StudentPreferenceAndProfileErrorsQaTest {

    private final StudentPreferenceErrors preferenceErrors = new StudentPreferenceErrors();
    private final StudentProfileErrors profileErrors = new StudentProfileErrors();

    @Test
    void tc01_preferenceOperationPreservesRequestIdAndSetsRetryAfterHeaderOnlyWhenPresent() {
        MockHttpServletRequest reqWithId = new MockHttpServletRequest();
        reqWithId.setAttribute("bridora.request_id", "req-pref-429");
        var rateLimited = new OperationFailure(429, "RATE_LIMITED", "Thử lại sau.", 45);

        var resWithRetry = preferenceErrors.operation(rateLimited, reqWithId);
        assertEquals(429, resWithRetry.getStatusCode().value());
        assertEquals("45", resWithRetry.getHeaders().getFirst("Retry-After"));
        var body = resWithRetry.getBody();
        assertNotNull(body);
        assertEquals("RATE_LIMITED", body.errorCode());
        assertEquals("RATE_LIMITED", body.error());
        assertEquals("Thử lại sau.", body.message());
        assertEquals("req-pref-429", body.requestId());
        assertEquals(List.of(), body.fieldErrors());
        assertEquals(45, body.retryAfterSeconds());

        var noRetry = new OperationFailure(403, "ACCESS_DENIED", "Không có quyền.", null);
        var resNoRetry = preferenceErrors.operation(noRetry, reqWithId);
        assertEquals(403, resNoRetry.getStatusCode().value());
        assertNull(resNoRetry.getHeaders().getFirst("Retry-After"));
        assertNotNull(resNoRetry.getBody());
        assertNull(resNoRetry.getBody().retryAfterSeconds());
    }

    @Test
    void tc02_preferenceMalformedReturnsSchemaValidationWithUuidFallbackWhenRequestIdMissingOrInvalid() {
        MockHttpServletRequest reqMissing = new MockHttpServletRequest();
        var resMissing = preferenceErrors.malformed(new IllegalArgumentException("bad"), reqMissing);
        assertEquals(400, resMissing.getStatusCode().value());
        var body = resMissing.getBody();
        assertNotNull(body);
        assertEquals("SCHEMA_VALIDATION", body.errorCode());
        assertEquals("SCHEMA_VALIDATION", body.error());
        assertFalse(body.message().isBlank());
        assertDoesNotThrow(() -> UUID.fromString(body.requestId()));
        assertEquals(List.of(), body.fieldErrors());
        assertNull(body.retryAfterSeconds());

        MockHttpServletRequest reqNonString = new MockHttpServletRequest();
        reqNonString.setAttribute("bridora.request_id", 12345);
        var resNonString = preferenceErrors.malformed(new IllegalArgumentException("bad"), reqNonString);
        assertNotNull(resNonString.getBody());
        assertDoesNotThrow(() -> UUID.fromString(resNonString.getBody().requestId()));
    }

    @Test
    void tc03_preferenceConcurrentMapsDataIntegrityAndConcurrencyFailuresTo409VersionConflict() {
        MockHttpServletRequest req = new MockHttpServletRequest();
        req.setAttribute("bridora.request_id", "req-pref-409");

        var integrityRes = preferenceErrors.concurrent(new DataIntegrityViolationException("dup"), req);
        assertEquals(409, integrityRes.getStatusCode().value());
        assertNotNull(integrityRes.getBody());
        assertEquals("VERSION_CONFLICT", integrityRes.getBody().errorCode());
        assertEquals("VERSION_CONFLICT", integrityRes.getBody().error());
        assertEquals("req-pref-409", integrityRes.getBody().requestId());
        assertTrue(integrityRes.getBody().fieldErrors().isEmpty());

        var concRes = preferenceErrors.concurrent(new ConcurrencyFailureException("lock") {}, req);
        assertEquals(409, concRes.getStatusCode().value());
        assertNotNull(concRes.getBody());
        assertEquals("VERSION_CONFLICT", concRes.getBody().errorCode());
    }

    @Test
    void tc04_profileDomainMapsStatusCodeMessageFieldErrorsAndRequestId() {
        MockHttpServletRequest req = new MockHttpServletRequest();
        req.setAttribute("bridora.request_id", "req-prof-422");
        var fieldErr = new FieldErrorView("majorCode", "INVALID_MAJOR", "Ngành học không tồn tại.");
        var ex = new StudentProfileException(422, "PROFILE_VALIDATION", "Hồ sơ chưa hợp lệ.", List.of(fieldErr));

        var res = profileErrors.domain(ex, req);
        assertEquals(422, res.getStatusCode().value());
        var body = res.getBody();
        assertNotNull(body);
        assertEquals("PROFILE_VALIDATION", body.errorCode());
        assertEquals("PROFILE_VALIDATION", body.error());
        assertEquals("Hồ sơ chưa hợp lệ.", body.message());
        assertEquals("req-prof-422", body.requestId());
        assertEquals(List.of(fieldErr), body.fieldErrors());
        assertNull(body.retryAfterSeconds());
    }

    @Test
    void tc05_profileMissingAndWrongParameterProduce400InvalidRequestWithExpectedFieldErrors() {
        MockHttpServletRequest req = new MockHttpServletRequest();
        req.setAttribute("bridora.request_id", "req-prof-400");

        var missingRes = profileErrors.missingParameter(
            new MissingServletRequestParameterException("termId", "String"), req);
        assertEquals(400, missingRes.getStatusCode().value());
        var missingBody = missingRes.getBody();
        assertNotNull(missingBody);
        assertEquals("INVALID_REQUEST", missingBody.errorCode());
        assertEquals("INVALID_REQUEST", missingBody.error());
        assertEquals(1, missingBody.fieldErrors().size());
        assertEquals("termId", missingBody.fieldErrors().get(0).field());
        assertEquals("INVALID_REQUEST", missingBody.fieldErrors().get(0).code());

        var wrongRes = profileErrors.wrongParameter(new IllegalArgumentException("mismatch"), req);
        assertEquals(400, wrongRes.getStatusCode().value());
        var wrongBody = wrongRes.getBody();
        assertNotNull(wrongBody);
        assertEquals("INVALID_REQUEST", wrongBody.errorCode());
        assertTrue(wrongBody.fieldErrors().isEmpty());
    }

    @Test
    void tc06_profileConcurrentReturns409ProfileStaleWithUuidFallback() {
        MockHttpServletRequest req = new MockHttpServletRequest();
        var res = profileErrors.concurrent(new DataIntegrityViolationException("unique"), req);
        assertEquals(409, res.getStatusCode().value());
        var body = res.getBody();
        assertNotNull(body);
        assertEquals("PROFILE_STALE", body.errorCode());
        assertEquals("PROFILE_STALE", body.error());
        assertFalse(body.message().isBlank());
        assertDoesNotThrow(() -> UUID.fromString(body.requestId()));
        assertTrue(body.fieldErrors().isEmpty());
        assertNull(body.retryAfterSeconds());
    }
}
