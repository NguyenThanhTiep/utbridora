package vn.utbridora.auth.modules.internship.api;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import vn.utbridora.auth.operations.OperationFailure;

import static org.junit.jupiter.api.Assertions.*;
import static vn.utbridora.auth.modules.internship.api.InternshipOperationsDtos.*;

class HiringInterestInputQaTest {

    private static final long MAX_VERSION = 9007199254740990L;

    private static HiringInterestInput input(
            Long version, Long caseVersion,
            Boolean interested, String note) {
        return new HiringInterestInput(
                version, caseVersion, interested, note);
    }

    private static HiringInterestInput withNote(String note) {
        return input(1L, 1L, true, note);
    }

    private static void assertSchemaRejected(Executable action) {
        var error = assertThrows(OperationFailure.class, action);
        assertEquals(400, error.status);
        assertEquals("SCHEMA_VALIDATION", error.code);
    }

    // TC01
    @Test
    void rejectsNullExpectedVersion() {
        assertSchemaRejected(
                () -> input(null, 1L, true, null));
    }

    // TC02
    @Test
    void acceptsExpectedVersionBelowMaximum() {
        var result = input(MAX_VERSION - 1, 1L, true, null);
        assertEquals(Long.valueOf(MAX_VERSION - 1),
                result.expectedVersion());
    }

    // TC03
    @Test
    void acceptsMaximumExpectedVersion() {
        var result = input(MAX_VERSION, 1L, true, null);
        assertEquals(Long.valueOf(MAX_VERSION),
                result.expectedVersion());
    }

    // TC04
    @Test
    void rejectsExpectedVersionOneAboveMaximum() {
        assertSchemaRejected(
                () -> input(MAX_VERSION + 1, 1L, true, null));
    }

    // TC05
    @Test
    void rejectsExpectedVersionTwoAboveMaximum() {
        assertSchemaRejected(
                () -> input(MAX_VERSION + 2, 1L, true, null));
    }

    // TC06
    @Test
    void rejectsNullExpectedCaseVersion() {
        assertSchemaRejected(
                () -> input(1L, null, true, null));
    }

    // TC07
    @Test
    void rejectsNegativeExpectedCaseVersion() {
        assertSchemaRejected(
                () -> input(1L, -1L, true, null));
    }

    // TC08
    @Test
    void rejectsExpectedCaseVersionAboveMaximum() {
        assertSchemaRejected(
                () -> input(1L, 9007199254740992L, true, null));
    }

    // TC09
    @Test
    void acceptsFalseHiringInterest() {
        var result = input(1L, 1L, false, null);
        assertEquals(Boolean.FALSE, result.interested());
        assertEquals(Long.valueOf(1L), result.expectedVersion());
        assertEquals(Long.valueOf(1L), result.expectedCaseVersion());
    }

    // TC10
    @Test
    void acceptsEmptyNote() {
        assertEquals("", withNote("").note());
    }

    // TC11
    @Test
    void acceptsOneCharacterNote() {
        assertEquals("A", withNote("A").note());
    }

    // TC12
    @Test
    void acceptsNoteWith1999AsciiCharacters() {
        String note = "A".repeat(1999);
        assertEquals(note, withNote(note).note());
    }

    // TC13
    @Test
    void acceptsNoteWith2000AsciiCharacters() {
        String note = "A".repeat(2000);
        assertEquals(note, withNote(note).note());
    }

    // TC14
    @Test
    void rejectsNoteWith2001AsciiCharacters() {
        assertSchemaRejected(
                () -> withNote("A".repeat(2001)));
    }

    // TC15
    @Test
    void acceptsNoteWith2000UnicodeCodePoints() {
        String note = "\uD83D\uDE00".repeat(2000);
        assertEquals(2000,
                note.codePointCount(0, note.length()));
        assertEquals(note, withNote(note).note());
    }

    // TC16
    @Test
    void rejectsNoteWith2001UnicodeCodePoints() {
        String note = "\uD83D\uDE00".repeat(2001);
        assertEquals(2001,
                note.codePointCount(0, note.length()));
        assertSchemaRejected(() -> withNote(note));
    }
}
