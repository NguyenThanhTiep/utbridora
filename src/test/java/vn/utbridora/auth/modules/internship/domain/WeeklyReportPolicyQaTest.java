package vn.utbridora.auth.modules.internship.domain;

import static org.junit.jupiter.api.Assertions.*;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import vn.utbridora.auth.operations.OperationFailure;

class WeeklyReportPolicyQaTest {

    @Test
    void textTrimsUnicodeWhitespaceAndCountsCodePointsAccurately() {
        assertEquals("Hello", WeeklyReportPolicy.text("\u2003  Hello\u00A0", 1, 5, "summary"));
        // 2 emoji = 2 code points (4 UTF-16 chars)
        assertEquals("\uD83D\uDE80\uD83D\uDD25", WeeklyReportPolicy.text(" \uD83D\uDE80\uD83D\uDD25 ", 2, 2, "summary"));
        assertThrows(IllegalArgumentException.class, () -> WeeklyReportPolicy.text("   \u00A0  ", 1, 10, "summary"));
        assertThrows(IllegalArgumentException.class, () -> WeeklyReportPolicy.text("abcdef", 1, 5, "summary"));
        assertThrows(IllegalArgumentException.class, () -> WeeklyReportPolicy.text(null, 0, 5, "summary"));
    }

    @Test
    void versionAndNextVersionEnforceSafeContractBoundsAndOverflowConflict() {
        assertEquals(0L, WeeklyReportPolicy.version(0L));
        assertEquals(WeeklyReportPolicy.MAX_VERSION, WeeklyReportPolicy.version(WeeklyReportPolicy.MAX_VERSION));
        assertThrows(IllegalArgumentException.class, () -> WeeklyReportPolicy.version(null));
        assertThrows(IllegalArgumentException.class, () -> WeeklyReportPolicy.version(-1L));
        assertThrows(IllegalArgumentException.class, () -> WeeklyReportPolicy.version(WeeklyReportPolicy.MAX_VERSION + 1));

        assertEquals(1L, WeeklyReportPolicy.nextVersion(0L, 0L));
        assertEquals(WeeklyReportPolicy.MAX_VERSION,
                WeeklyReportPolicy.nextVersion(WeeklyReportPolicy.MAX_VERSION - 1, WeeklyReportPolicy.MAX_VERSION - 1));

        OperationFailure mismatch = assertThrows(OperationFailure.class, () -> WeeklyReportPolicy.nextVersion(2L, 1L));
        assertEquals(409, mismatch.status);
        assertEquals("VERSION_CONFLICT", mismatch.code);

        OperationFailure atMax = assertThrows(OperationFailure.class,
                () -> WeeklyReportPolicy.nextVersion(WeeklyReportPolicy.MAX_VERSION, WeeklyReportPolicy.MAX_VERSION));
        assertEquals(409, atMax.status);
        assertEquals("VERSION_CONFLICT", atMax.code);
    }

    @Test
    void reasonEnforcesUppercaseAlphanumericUnderscoreLengthThreeToSixtyFour() {
        assertEquals("OK1", WeeklyReportPolicy.reason("OK1"));
        String max64 = "A".repeat(64);
        assertEquals(max64, WeeklyReportPolicy.reason(max64));

        assertThrows(IllegalArgumentException.class, () -> WeeklyReportPolicy.reason(null));
        assertThrows(IllegalArgumentException.class, () -> WeeklyReportPolicy.reason("AB"));
        assertThrows(IllegalArgumentException.class, () -> WeeklyReportPolicy.reason("A".repeat(65)));
        assertThrows(IllegalArgumentException.class, () -> WeeklyReportPolicy.reason("bad_case"));
        assertThrows(IllegalArgumentException.class, () -> WeeklyReportPolicy.reason("BAD-HYPHEN"));
    }

    @Test
    void filesPreservesOrderAndDuplicatesUpToTwentyAndRejectsTwentyOneOrNull() {
        UUID u1 = UUID.randomUUID();
        UUID u2 = UUID.randomUUID();
        List<UUID> kept = WeeklyReportPolicy.files(List.of(u2, u1, u2));
        assertEquals(List.of(u2, u1, u2), kept);
        assertThrows(UnsupportedOperationException.class, () -> kept.add(u1));

        List<UUID> twenty = new ArrayList<>();
        for (int i = 0; i < 20; i++) twenty.add(UUID.randomUUID());
        assertEquals(20, WeeklyReportPolicy.files(twenty).size());

        twenty.add(UUID.randomUUID());
        assertThrows(IllegalArgumentException.class, () -> WeeklyReportPolicy.files(twenty));
        assertThrows(IllegalArgumentException.class, () -> WeeklyReportPolicy.files(null));
        assertThrows(IllegalArgumentException.class, () -> WeeklyReportPolicy.files(Collections.singletonList(null)));
    }

    @Test
    void requireWeekValidatesMondayAndPlacementOverlapBoundaries() {
        LocalDate monday = LocalDate.of(2026, 12, 28);
        // Exact boundary: week Sunday == startDate, and week Monday == endDate
        assertDoesNotThrow(() -> WeeklyReportPolicy.requireWeek(monday, LocalDate.of(2027, 1, 3), LocalDate.of(2027, 3, 1)));
        assertDoesNotThrow(() -> WeeklyReportPolicy.requireWeek(monday, LocalDate.of(2026, 10, 1), monday));

        // Non-Monday rejected
        OperationFailure tuesday = assertThrows(OperationFailure.class,
                () -> WeeklyReportPolicy.requireWeek(LocalDate.of(2026, 12, 29), LocalDate.of(2026, 12, 1), LocalDate.of(2027, 2, 1)));
        assertEquals(422, tuesday.status);
        assertEquals("REPORT_WEEK_INVALID", tuesday.code);

        // Week ends 1 day before startDate
        assertEquals("REPORT_WEEK_INVALID", assertThrows(OperationFailure.class,
                () -> WeeklyReportPolicy.requireWeek(monday, LocalDate.of(2027, 1, 4), LocalDate.of(2027, 3, 1))).code);

        // Week starts 1 day after endDate
        assertEquals("REPORT_WEEK_INVALID", assertThrows(OperationFailure.class,
                () -> WeeklyReportPolicy.requireWeek(monday, LocalDate.of(2026, 10, 1), LocalDate.of(2026, 12, 27))).code);

        // Inverted placement interval
        assertEquals("REPORT_WEEK_INVALID", assertThrows(OperationFailure.class,
                () -> WeeklyReportPolicy.requireWeek(monday, LocalDate.of(2027, 2, 1), LocalDate.of(2026, 12, 1))).code);
    }

    @Test
    void dueAtComputesNextTuesdayEndOfDayInHoChiMinhAndLateFlagIsStrictAfter() {
        LocalDate monday = LocalDate.of(2026, 12, 28);
        // +8 days = Tuesday 2027-01-05 23:59:59+07:00 == 2027-01-05T16:59:59Z
        Instant expectedDue = Instant.parse("2027-01-05T16:59:59Z");
        Instant actualDue = WeeklyReportPolicy.dueAt(monday);
        assertEquals(expectedDue, actualDue);

        assertFalse(WeeklyReportPolicy.lateFlag(actualDue, actualDue));
        assertTrue(WeeklyReportPolicy.lateFlag(actualDue, actualDue.plusSeconds(1)));
        assertEquals("REPORT_WEEK_INVALID",
                assertThrows(OperationFailure.class, () -> WeeklyReportPolicy.dueAt(LocalDate.of(2026, 12, 30))).code);
        assertThrows(IllegalArgumentException.class, () -> WeeklyReportPolicy.lateFlag(null, actualDue));
        assertThrows(IllegalArgumentException.class, () -> WeeklyReportPolicy.lateFlag(actualDue, null));
    }
}
