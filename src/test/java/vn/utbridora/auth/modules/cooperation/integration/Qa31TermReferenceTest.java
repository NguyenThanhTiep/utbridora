package vn.utbridora.auth.modules.cooperation.integration;

import java.time.LocalDate;
import java.util.Optional;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import vn.utbridora.auth.modules.cooperation.domain.Term;
import vn.utbridora.auth.modules.cooperation.domain.TermStatus;
import vn.utbridora.auth.modules.cooperation.persistence.TermRepository;
import vn.utbridora.auth.student.port.TermReferencePort;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class Qa31TermReferenceTest {
    private final TermRepository terms = mock(TermRepository.class);
    private final StudentTermReferenceAdapter adapter = new StudentTermReferenceAdapter(terms);

    @AfterEach
    void clearTransactionFlags() {
        TransactionSynchronizationManager.clear();
    }

    @Test
    void TR01_usesOrdinaryReadWithoutTransaction() {
        adapter.findById("term");
        verify(terms).findById("term");
        verify(terms, never()).findByIdForRead("term");
    }

    @Test
    void TR02_usesOrdinaryReadInReadOnlyTransaction() {
        TransactionSynchronizationManager.setActualTransactionActive(true);
        TransactionSynchronizationManager.setCurrentTransactionReadOnly(true);
        adapter.findById("term");
        verify(terms).findById("term");
        verify(terms, never()).findByIdForRead("term");
    }

    @Test
    void TR03_usesLockingReadInWriteTransaction() {
        TransactionSynchronizationManager.setActualTransactionActive(true);
        adapter.findById("term");
        verify(terms).findByIdForRead("term");
        verify(terms, never()).findById("term");
    }

    @Test
    void TR04_missingTermIsEmptyForBothPaths() {
        when(terms.findById("missing")).thenReturn(Optional.empty());
        when(terms.findByIdForRead("missing")).thenReturn(Optional.empty());
        assertTrue(adapter.findById("missing").isEmpty());
        TransactionSynchronizationManager.setActualTransactionActive(true);
        assertTrue(adapter.findById("missing").isEmpty());
        var calls = inOrder(terms);
        calls.verify(terms).findById("missing");
        calls.verify(terms).findByIdForRead("missing");
        calls.verifyNoMoreInteractions();
    }

    @Test
    void TR05_preservesAllFieldsAcrossLifecycleStatuses() {
        var term = new Term();
        term.id = "term";
        term.termCode = "2026-T1";
        term.schoolOrgId = "school";
        term.startDate = LocalDate.of(2026, 9, 1);
        term.endDate = LocalDate.of(2026, 12, 31);
        term.version = 7;
        when(terms.findById("term")).thenReturn(Optional.of(term));
        for (TermStatus state : TermStatus.values()) {
            term.status = state;
            var expected = new TermReferencePort.TermReference("term", "2026-T1", "school",
                term.startDate, term.endDate, TermReferencePort.Status.valueOf(state.name()), 7);
            assertEquals(expected, adapter.findById("term").orElseThrow());
        }
    }
}
