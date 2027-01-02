package vn.utbridora.auth.modules.internship.infrastructure;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

import vn.utbridora.auth.contracts.placement.CaseClosedConsumer;
import vn.utbridora.auth.contracts.placement.CaseClosedEvent;
import vn.utbridora.auth.contracts.placement.EventConsumeResult;
import vn.utbridora.auth.contracts.placement.TrustedEventContext;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static vn.utbridora.auth.operations.WorkflowValues.JSON;

class CaseClosureOutboxWorkerQaTest {

    private static final String EVENT_ID = id();
    private static final String CASE_ID = id();
    private static final String PLACEMENT_ID = id();
    private static final String OPERATION_ID = id();
    private static final String TRACE_ID = id();

    private static final String PENDING_SQL =
        "SELECT * FROM internship_case_closed_outbox WHERE state='PENDING' AND next_attempt_at<=UTC_TIMESTAMP(6) ORDER BY next_attempt_at,event_id LIMIT 25";

    private static final String DONE_SQL =
        "UPDATE internship_case_closed_outbox SET state='DONE',last_reason=? WHERE event_id=? AND state='PENDING'";

    private static final String DLQ_SQL =
        "UPDATE internship_case_closed_outbox SET state='DLQ',last_reason=? WHERE event_id=? AND state='PENDING'";

    private static final String RETRY_SQL =
        "UPDATE internship_case_closed_outbox SET attempts=attempts+1,next_attempt_at=DATE_ADD(UTC_TIMESTAMP(6),INTERVAL ? SECOND),last_reason=? WHERE event_id=? AND state='PENDING' AND attempts=?";

    private final JdbcTemplate jdbc =
        mock(JdbcTemplate.class);

    private final CaseClosedConsumer consumer =
        mock(CaseClosedConsumer.class);

    private final CaseClosureOutboxWorker worker =
        new CaseClosureOutboxWorker(
            jdbc, consumer, true
        );

    private final CaseClosedEvent event =
        new CaseClosedEvent(
            EVENT_ID,
            "CaseClosed",
            1,
            CASE_ID,
            PLACEMENT_ID,
            2L,
            2L,
            "NORMAL_COMPLETION",
            "QA02-BE40",
            "NORMAL_COMPLETION",
            Instant.parse("2026-12-01T00:00:00Z"),
            TRACE_ID
        );

    private final TrustedEventContext context =
        new TrustedEventContext(
            "T3",
            OPERATION_ID,
            TRACE_ID
        );

    // TC01 - Positive
    @Test
    void disabledWorkerDoesNotPollOrDeliverEvents() {
        var disabled = new CaseClosureOutboxWorker(
            jdbc,
            consumer,
            false
        );

        assertDoesNotThrow(disabled::tick);

        verifyNoInteractions(jdbc, consumer);
    }

    // TC02 - Positive
    @Test
    void enabledWorkerMarksValidAcknowledgedEventDone() {
        pendingRow(
            EVENT_ID,
            JSON.writeValueAsString(event),
            0
        );

        when(consumer.consume(context, event))
            .thenReturn(new EventConsumeResult(
                EVENT_ID,
                "ACK_APPLIED",
                2L,
                "APPLIED",
                null
            ));

        assertDoesNotThrow(worker::tick);

        verify(consumer).consume(context, event);

        verify(jdbc).queryForList(PENDING_SQL);

        verify(jdbc).update(
            DONE_SQL,
            "APPLIED",
            EVENT_ID
        );

        verifyNoMoreInteractions(jdbc, consumer);
    }

    // TC03 - Negative
    @Test
    void rejectedEventIsMovedDirectlyToDeadLetterQueue() {
        pendingEvent(0);

        when(consumer.consume(context, event))
            .thenReturn(new EventConsumeResult(
                EVENT_ID,
                "REJECT",
                null,
                "STATE_CONFLICT",
                null
            ));

        worker.deliverPending();

        verify(consumer).consume(context, event);

        verifyDeadLetter(
            EVENT_ID,
            "STATE_CONFLICT"
        );

        verifyNoMoreInteractions(jdbc, consumer);
    }

    // TC04 - Negative
    @Test
    void malformedJsonIsRejectedWithoutCallingConsumer() {
        pendingRow(EVENT_ID, "{", 0);

        worker.deliverPending();

        verifyNoInteractions(consumer);

        verifyDeadLetter(
            EVENT_ID,
            "INVALID_SCHEMA"
        );

        verifyNoMoreInteractions(jdbc);
    }

    // TC05 - Negative
    @Test
    void payloadIdentityMismatchIsRejectedBeforeDelivery() {
        String differentOutboxId = id();

        pendingRow(
            differentOutboxId,
            JSON.writeValueAsString(event),
            0
        );

        worker.deliverPending();

        verifyNoInteractions(consumer);

        verifyDeadLetter(
            differentOutboxId,
            "INVALID_SCHEMA"
        );

        verifyNoMoreInteractions(jdbc);
    }

    // TC06 - Negative
    @Test
    void consumerRuntimeFailureSchedulesThirtySecondRetry() {
        pendingEvent(2);

        when(consumer.consume(context, event))
            .thenThrow(new IllegalStateException(
                "Synthetic unavailable consumer"
            ));

        worker.deliverPending();

        verify(consumer).consume(context, event);

        verifyRetry(
            EVENT_ID,
            2,
            30,
            "SOURCE_UNAVAILABLE"
        );

        verifyNoMoreInteractions(jdbc, consumer);
    }

    // TC07 - Negative
    @Test
    void acknowledgementWithoutAppliedVersionRemainsPending() {
        pendingEvent(0);

        when(consumer.consume(context, event))
            .thenReturn(new EventConsumeResult(
                EVENT_ID,
                "ACK_APPLIED",
                null,
                "APPLIED",
                null
            ));

        worker.deliverPending();

        verify(consumer).consume(context, event);

        verifyRetry(
            EVENT_ID,
            0,
            1,
            "SOURCE_UNAVAILABLE"
        );

        verifyNoMoreInteractions(jdbc, consumer);
    }

    // TC08 - Negative
    @Test
    void exhaustedRetryMovesEventToDeadLetterQueue() {
        pendingEvent(5);

        when(consumer.consume(context, event))
            .thenReturn(new EventConsumeResult(
                EVENT_ID,
                "RETRY",
                null,
                "SOURCE_UNAVAILABLE",
                1
            ));

        worker.deliverPending();

        verify(consumer).consume(context, event);

        verifyDeadLetter(
            EVENT_ID,
            "SOURCE_UNAVAILABLE"
        );

        verifyNoMoreInteractions(jdbc, consumer);
    }

    private void pendingEvent(int attempts) {
        pendingRow(
            EVENT_ID,
            JSON.writeValueAsString(event),
            attempts
        );
    }

    private void pendingRow(
        String eventId,
        String payload,
        int attempts
    ) {
        when(jdbc.queryForList(PENDING_SQL))
            .thenReturn(List.of(
                Map.<String, Object>of(
                    "event_id", eventId,
                    "operation_id", OPERATION_ID,
                    "payload_json", payload,
                    "attempts", attempts
                )
            ));
    }

    private void verifyDeadLetter(
        String eventId,
        String reason
    ) {
        verify(jdbc).queryForList(PENDING_SQL);

        verify(jdbc).update(
            DLQ_SQL,
            reason,
            eventId
        );
    }

    private void verifyRetry(
        String eventId,
        int attempts,
        int delaySeconds,
        String reason
    ) {
        verify(jdbc).queryForList(PENDING_SQL);

        verify(jdbc).update(
            RETRY_SQL,
            delaySeconds,
            reason,
            eventId,
            attempts
        );
    }

    private static String id() {
        return UUID.randomUUID().toString();
    }
}
