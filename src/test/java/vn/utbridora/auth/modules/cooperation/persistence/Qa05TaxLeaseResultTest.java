package vn.utbridora.auth.modules.cooperation.persistence;

import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import vn.utbridora.auth.modules.cooperation.api.TaxAssessmentView;
import vn.utbridora.auth.modules.cooperation.api.TaxAssessmentView.*;
import vn.utbridora.auth.modules.cooperation.domain.TaxCodeValidationResult.CodeKind;
import vn.utbridora.auth.modules.cooperation.persistence.VerificationTaxCheckStore.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;

class Qa05TaxLeaseResultTest {
    final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    final VerificationTaxCheckStore store = new VerificationTaxCheckStore(jdbc, mock(PlatformTransactionManager.class));

    TaxAssessmentView assessment(LookupStatus status) {
        return new TaxAssessmentView("0101248141", "0101248141", CodeKind.ENTERPRISE_10, true,
            status, null, null, null, null, null, "stub", Instant.EPOCH,
            Verdict.UNVERIFIED_OFFLINE, null, null, List.of(), List.of());
    }

    @Test void unavailableResultsBackOffAndEventuallyBecomeTerminal() {
        int[] seconds = {30, 120, 600, 600};
        for (int attempt = 1; attempt <= 4; attempt++) {
            var job = new Job("job-" + attempt, "lease-" + attempt, attempt, new Input("mst", "name", "address"));
            store.finish(job, assessment(LookupStatus.UNAVAILABLE));
            verify(jdbc).update(contains("WHERE id=? AND state='PROCESSING' AND lease_token=?"),
                eq(attempt < 4 ? "PENDING" : "FAILED"), contains("UNAVAILABLE"), eq(seconds[attempt - 1]),
                eq(attempt < 4), eq(job.id()), eq(job.leaseToken()));
        }
        verifyNoMoreInteractions(jdbc);
    }

    @Test void successfulResultCompletesOnlyTheClaimedLease() {
        var job = new Job("job", "current-lease", 2, new Input("mst", "name", "address"));
        store.finish(job, assessment(LookupStatus.FOUND));
        verify(jdbc).update(contains("WHERE id=? AND state='PROCESSING' AND lease_token=?"),
            eq("COMPLETED"), contains("FOUND"), eq(120), eq(false), eq("job"), eq("current-lease"));
        verifyNoMoreInteractions(jdbc);
    }
}

