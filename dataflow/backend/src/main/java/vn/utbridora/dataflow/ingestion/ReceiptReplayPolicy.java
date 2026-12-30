package vn.utbridora.dataflow.ingestion;

import java.time.Clock;
import java.time.DateTimeException;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.Objects;

/** FIX03: a fixed replay window, independent of raw/run retention and physical payload cleanup. */
public final class ReceiptReplayPolicy {
    private static final Duration WINDOW = Duration.ofDays(14);
    private final Clock clock;

    public ReceiptReplayPolicy(Clock clock) { this.clock = Objects.requireNonNull(clock); }

    public static LocalDateTime fromDatabase(String timestamp) {
        if (timestamp == null) throw IngestionFailure.manifest();
        try { return LocalDateTime.parse(timestamp.replace(' ', 'T')); }
        catch (DateTimeException invalidTime) { throw IngestionFailure.manifest(); }
    }

    public void requireAvailable(LocalDateTime committedAt) {
        try {
            // DATETIME(6) is a UTC wall-clock value, independent of the JVM default timezone.
            if (committedAt == null || committedAt.getYear() < 1000 || committedAt.getYear() > 9999
                    || committedAt.getNano() % 1000 != 0) throw IngestionFailure.manifest();
            var expiresAt = committedAt.toInstant(ZoneOffset.UTC).plus(WINDOW);
            var now = clock.instant().truncatedTo(ChronoUnit.MICROS);
            int expiryYear = expiresAt.atOffset(ZoneOffset.UTC).getYear();
            int nowYear = now.atOffset(ZoneOffset.UTC).getYear();
            if (expiryYear > 9999 || nowYear < 1000 || nowYear > 9999) throw IngestionFailure.manifest();
            if (!now.isBefore(expiresAt)) throw new IngestionFailure(409, "DF_MISSING_CONTENT", "RECEIPT_EXPIRED");
        } catch (DateTimeException | ArithmeticException invalidTime) {
            throw IngestionFailure.manifest();
        }
    }
}
