package vn.utbridora.dataflow.ingestion;

import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;

import static org.junit.jupiter.api.Assertions.*;

class ReceiptReplayPolicyTest {
    private static final LocalDateTime COMMITTED = LocalDateTime.parse("2026-12-26T05:00:00.123456");
    private static final Instant EXPIRY = COMMITTED.toInstant(ZoneOffset.UTC).plus(Duration.ofDays(14));

    @Test void oneMicrosecondBeforeExpiryRemainsAvailable() {
        assertDoesNotThrow(() -> policy(EXPIRY.minusNanos(1000)).requireAvailable(COMMITTED));
    }
    @Test void exactUtcBoundaryExpiresRegardlessOfClockDisplayZone() {
        var policy = new ReceiptReplayPolicy(Clock.fixed(EXPIRY, ZoneId.of("Asia/Bangkok")));
        assertExpired(() -> policy.requireAvailable(COMMITTED));
    }
    @Test void laterAndNewPolicyInstanceDoNotRenewReceipt() {
        assertExpired(() -> policy(EXPIRY.plusSeconds(1)).requireAvailable(COMMITTED));
        assertExpired(() -> policy(EXPIRY.plusSeconds(1)).requireAvailable(COMMITTED));
    }
    @Test void clockNanosecondsAreComparedAtMicrosecondPrecision() {
        assertDoesNotThrow(() -> policy(EXPIRY.minusNanos(1)).requireAvailable(COMMITTED));
        assertExpired(() -> policy(EXPIRY.plusNanos(999)).requireAvailable(COMMITTED));
    }
    @Test void missingInvalidPrecisionOrOutOfRangeTimestampFailsClosed() {
        for (var timestamp : java.util.Arrays.asList(null, COMMITTED.withNano(123456001),
                LocalDateTime.parse("0999-12-31T00:00:00"), LocalDateTime.parse("9999-12-31T00:00:00"))) {
            var failure = assertThrows(IngestionFailure.class, () -> policy(EXPIRY).requireAvailable(timestamp));
            assertEquals(409, failure.status()); assertEquals("DF_MANIFEST_CONFLICT", failure.code());
            assertEquals("DF_MANIFEST_CONFLICT", failure.reason());
        }
    }
    @Test void unusableServerClockFailsClosedWithoutInventingCommitTime() {
        assertEquals("DF_MANIFEST_CONFLICT", assertThrows(IngestionFailure.class,
                () -> policy(Instant.MAX).requireAvailable(COMMITTED)).code());
    }
    @Test void databaseTimestampParsingPreservesPrecisionAndRejectsCorruption() {
        assertEquals(COMMITTED, ReceiptReplayPolicy.fromDatabase("2026-12-26 05:00:00.123456"));
        for (String value : java.util.Arrays.asList(null, "not-a-date", "2026-02-30 05:00:00.000000", "0000-00-00 00:00:00.000000")) {
            assertEquals("DF_MANIFEST_CONFLICT", assertThrows(IngestionFailure.class,
                    () -> ReceiptReplayPolicy.fromDatabase(value)).code());
        }
    }

    private static ReceiptReplayPolicy policy(Instant now) { return new ReceiptReplayPolicy(Clock.fixed(now, ZoneOffset.UTC)); }
    private static void assertExpired(org.junit.jupiter.api.function.Executable action) {
        var failure = assertThrows(IngestionFailure.class, action);
        assertEquals(409, failure.status()); assertEquals("DF_MISSING_CONTENT", failure.code());
        assertEquals("RECEIPT_EXPIRED", failure.reason());
    }
}
