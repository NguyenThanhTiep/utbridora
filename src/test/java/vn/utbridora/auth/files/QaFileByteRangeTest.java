package vn.utbridora.auth.files;

import org.junit.jupiter.api.Test;
import vn.utbridora.auth.operations.OperationFailure;

import static org.junit.jupiter.api.Assertions.*;

class QaFileByteRangeTest {

    @Test
    void suffixRangeOnEmptyFileMustThrow416InvalidRangePerRfc9110() {
        OperationFailure failure = assertThrows(
            OperationFailure.class,
            () -> FileByteRange.parse("bytes=-5", 0L),
            "RFC 9110 section 14.1.2 requires 416 Range Not Satisfiable for suffix range on 0-byte resource instead of inverted 0..-1"
        );
        assertEquals(416, failure.status);
        assertEquals("INVALID_RANGE", failure.code);
    }

    @Test
    void explicitStartRangesOnEmptyFileThrow416() {
        assertEquals(416, assertThrows(OperationFailure.class, () -> FileByteRange.parse("bytes=0-", 0L)).status);
        assertEquals(416, assertThrows(OperationFailure.class, () -> FileByteRange.parse("bytes=0-0", 0L)).status);
    }

    @Test
    void singleByteFileHandlesFullExplicitAndSuffixRanges() {
        FileByteRange full = FileByteRange.parse(null, 1L);
        assertFalse(full.partial());
        assertEquals(0L, full.start());
        assertEquals(0L, full.end());
        assertEquals(1L, full.length());

        for (String header : new String[] { "bytes=0-0", "bytes=0-", "bytes=-1", "bytes=-100" }) {
            FileByteRange r = FileByteRange.parse(header, 1L);
            assertTrue(r.partial());
            assertEquals(0L, r.start());
            assertEquals(0L, r.end());
            assertEquals(1L, r.length());
        }

        assertEquals(416, assertThrows(OperationFailure.class, () -> FileByteRange.parse("bytes=1-", 1L)).status);
    }

    @Test
    void longMaxValueClampsSafelyAndOverflowThrows416() {
        FileByteRange suffixMax = FileByteRange.parse("bytes=-9223372036854775807", 10L);
        assertEquals(0L, suffixMax.start());
        assertEquals(9L, suffixMax.end());

        FileByteRange endMax = FileByteRange.parse("bytes=0-9223372036854775807", 10L);
        assertEquals(0L, endMax.start());
        assertEquals(9L, endMax.end());

        assertEquals(416, assertThrows(OperationFailure.class, () -> FileByteRange.parse("bytes=-9223372036854775808", 10L)).status);
        assertEquals(416, assertThrows(OperationFailure.class, () -> FileByteRange.parse("bytes=-0", 10L)).status);
    }
}
