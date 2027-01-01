package vn.utbridora.auth.modules.internship.api;

import static org.junit.jupiter.api.Assertions.*;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import vn.utbridora.auth.modules.internship.domain.WorkspaceRuleException;
import vn.utbridora.auth.user.AccountStatus;
import vn.utbridora.auth.user.AccountStatusHistory;

class OperationsHttpErrorsAndAccountHistoryQaTest {

    private final OperationsHttpErrors handler = new OperationsHttpErrors();

    private static MockHttpServletRequest reqWithId(String requestId) {
        var req = new MockHttpServletRequest();
        if (requestId != null) {
            req.setAttribute("bridora.request_id", requestId);
        }
        return req;
    }

    @Test
    void tc01_workspaceRuleMapsWithSuppliedRequestId() {
        String id = UUID.randomUUID().toString();
        var ex = new WorkspaceRuleException(WorkspaceRuleException.Kind.STATE_CONFLICT);
        var resp = handler.workspace(ex, reqWithId(id));
        assertEquals(409, resp.getStatusCode().value());
        assertNotNull(resp.getBody());
        assertEquals(UUID.fromString(id), resp.getBody().requestId());
    }

    @Test
    void tc02_schemaValidationReturns400AndPropagatesRequestId() {
        String id = UUID.randomUUID().toString();
        var resp = handler.schema(new IllegalArgumentException("bad input"), reqWithId(id));
        assertEquals(400, resp.getStatusCode().value());
        assertNotNull(resp.getBody());
        assertEquals("SCHEMA_VALIDATION", resp.getBody().errorCode());
        assertEquals(id, resp.getBody().requestId());
    }

    @Test
    void tc03_schemaGeneratesFallbackUuidWhenRequestIdMissing() {
        var resp = handler.schema(new IllegalArgumentException("missing attr"), reqWithId(null));
        assertEquals(400, resp.getStatusCode().value());
        assertNotNull(resp.getBody());
        assertDoesNotThrow(() -> UUID.fromString(resp.getBody().requestId()));
    }

    @Test
    void tc04_tooLargeReturns413WithFileTooLargeCode() {
        String id = UUID.randomUUID().toString();
        var resp = handler.tooLarge(new MaxUploadSizeExceededException(1024L), reqWithId(id));
        assertEquals(413, resp.getStatusCode().value());
        assertNotNull(resp.getBody());
        assertEquals("FILE_TOO_LARGE", resp.getBody().errorCode());
        assertEquals(id, resp.getBody().requestId());
    }

    @Test
    void tc05_conflictHandlesDuplicateAndOptimisticLockingFailures() {
        String id1 = UUID.randomUUID().toString();
        String id2 = UUID.randomUUID().toString();
        var dup = handler.conflict(new DuplicateKeyException("dup"), reqWithId(id1));
        var opt = handler.conflict(new OptimisticLockingFailureException("stale"), reqWithId(id2));
        assertEquals(409, dup.getStatusCode().value());
        assertEquals("VERSION_CONFLICT", dup.getBody().errorCode());
        assertEquals(409, opt.getStatusCode().value());
        assertEquals(id2, opt.getBody().requestId());
    }

    @Test
    void tc06_accountStatusHistoryStoresFieldsAndLifecycleDefaults() throws Exception {
        var h = new AccountStatusHistory();
        h.userId = UUID.randomUUID().toString();
        h.actorId = UUID.randomUUID().toString();
        h.fromStatus = AccountStatus.PENDING_ACTIVATION;
        h.toStatus = AccountStatus.ACTIVE;
        h.reasonCode = "EMAIL_VERIFIED";
        var m = AccountStatusHistory.class.getDeclaredMethod("onCreate");
        m.setAccessible(true);
        m.invoke(h);
        assertNotNull(h.id);
        assertDoesNotThrow(() -> UUID.fromString(h.id));
        assertNotNull(h.changedAt);
        assertEquals(AccountStatus.ACTIVE, h.toStatus);
    }
}
