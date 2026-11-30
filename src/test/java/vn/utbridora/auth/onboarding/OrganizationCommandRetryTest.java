package vn.utbridora.auth.onboarding;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
class OrganizationCommandRetryTest {
    @Test void transientDeadlockRetriesTheWholeCallAndReturnsOnlyCommittedResult(){var calls=new AtomicInteger();assertEquals("committed",OrganizationCommandRetry.run(()->{if(calls.incrementAndGet()<3)throw new org.springframework.dao.CannotAcquireLockException("Synthetic deadlock");return "committed";}));assertEquals(3,calls.get());}
    @Test void repeatedConflictIsBoundedAndDomainRejectionIsNotRetried(){var calls=new AtomicInteger();var error=assertThrows(vn.utbridora.auth.operations.OperationFailure.class,()->OrganizationCommandRetry.run(()->{calls.incrementAndGet();throw new org.springframework.dao.CannotAcquireLockException("Synthetic deadlock");}));assertEquals(3,calls.get());assertEquals(503,error.status);assertEquals("RETRYABLE_CONFLICT",error.code);calls.set(0);assertThrows(IllegalArgumentException.class,()->OrganizationCommandRetry.run(()->{calls.incrementAndGet();throw new IllegalArgumentException("Invalid command");}));assertEquals(1,calls.get());}
}
