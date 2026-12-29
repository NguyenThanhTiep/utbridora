package vn.utbridora.auth.files;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;
import vn.utbridora.auth.core.PasswordPolicy;
import vn.utbridora.auth.operations.OperationFailure;

class PasswordAndByteRangeQaTest {

    @Test
    void passwordPolicyEnforcesMinimumTwelveCodePointsAndMaximumSeventyTwoUtf8Bytes() {
        assertDoesNotThrow(() -> PasswordPolicy.requireValid("a".repeat(12)));
        assertDoesNotThrow(() -> PasswordPolicy.requireValid("a".repeat(72)));
        // 18 x 4-byte emoji = 18 code points and exactly 72 UTF-8 bytes
        assertDoesNotThrow(() -> PasswordPolicy.requireValid("\uD83D\uDE00".repeat(18)));
        // 12 x 2-byte accented char = 12 code points and 24 UTF-8 bytes
        assertDoesNotThrow(() -> PasswordPolicy.requireValid("\u00E9".repeat(12)));
    }

    @Test
    void passwordPolicyRejectsNullShortCodePointsAndOverSeventyTwoBytes() {
        assertThrows(IllegalArgumentException.class, () -> PasswordPolicy.requireValid(null));
        assertThrows(IllegalArgumentException.class, () -> PasswordPolicy.requireValid("a".repeat(11)));
        // 11 emojis = 22 UTF-16 chars but only 11 code points -> must reject!
        assertThrows(IllegalArgumentException.class, () -> PasswordPolicy.requireValid("\uD83D\uDE00".repeat(11)));
        assertThrows(IllegalArgumentException.class, () -> PasswordPolicy.requireValid("a".repeat(73)));
        // 18 emojis (72 bytes) + 'a' (1 byte) = 73 UTF-8 bytes -> must reject!
        assertThrows(IllegalArgumentException.class, () -> PasswordPolicy.requireValid("\uD83D\uDE00".repeat(18) + "a"));
    }

    @Test
    void byteRangeParsesNullFullRangeAndBoundedPartialRanges() {
        FileByteRange full = FileByteRange.parse(null, 100);
        assertEquals(0L, full.start());
        assertEquals(99L, full.end());
        assertEquals(100L, full.length());
        assertFalse(full.partial());

        FileByteRange single = FileByteRange.parse("bytes=0-0", 100);
        assertEquals(0L, single.start());
        assertEquals(0L, single.end());
        assertEquals(1L, single.length());
        assertTrue(single.partial());

        FileByteRange openEnd = FileByteRange.parse("bytes=90-", 100);
        assertEquals(90L, openEnd.start());
        assertEquals(99L, openEnd.end());
        assertEquals(10L, openEnd.length());

        FileByteRange clamped = FileByteRange.parse("bytes=50-500", 100);
        assertEquals(50L, clamped.start());
        assertEquals(99L, clamped.end());
        assertEquals(50L, clamped.length());
    }

    @Test
    void byteRangeParsesSuffixRangesAndClampsToZeroWhenSuffixExceedsSize() {
        FileByteRange tail = FileByteRange.parse("bytes=-10", 100);
        assertEquals(90L, tail.start());
        assertEquals(99L, tail.end());
        assertEquals(10L, tail.length());
        assertTrue(tail.partial());

        FileByteRange oversizedSuffix = FileByteRange.parse("bytes=-500", 100);
        assertEquals(0L, oversizedSuffix.start());
        assertEquals(99L, oversizedSuffix.end());
        assertEquals(100L, oversizedSuffix.length());
    }

    @Test
    void byteRangeRejectsInvalidSuffixesOutOfBoundsReversedAndMalformedHeaders() {
        for (String bad : new String[]{
                "bytes=-0",
                "bytes=100-100",
                "bytes=50-40",
                "bytes=0-10,20-30",
                "bytes=-",
                "items=0-5",
                "bytes=9999999999999999999999-10"
        }) {
            OperationFailure ex = assertThrows(OperationFailure.class, () -> FileByteRange.parse(bad, 100), "Should fail: " + bad);
            assertEquals(416, ex.status);
            assertEquals("INVALID_RANGE", ex.code);
        }

        OperationFailure zeroSizeSuffix = assertThrows(OperationFailure.class, () -> FileByteRange.parse("bytes=-5", 0));
        assertEquals(416, zeroSizeSuffix.status);
        assertEquals("INVALID_RANGE", zeroSizeSuffix.code);

        OperationFailure zeroSizeStart = assertThrows(OperationFailure.class, () -> FileByteRange.parse("bytes=0-0", 0));
        assertEquals(416, zeroSizeStart.status);
    }
}
