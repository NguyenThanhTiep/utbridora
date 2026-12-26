
package vn.utbridora.auth.modules.student.application;

import java.math.BigDecimal;

import org.junit.jupiter.api.Test;
import vn.utbridora.auth.modules.student.api.StudentProfileDtos.ProfileInput;

import static org.junit.jupiter.api.Assertions.*;

class StudentProfileInputQaTest {

    private String body(String phone, String level, String yearsPractice) {
        return """
            {
                "expectedProfileVersion": 0,
                "termId": "12345678-1234-1234-1234-123456789abc",
                "majorCode": null,
                "skillsDeclared": true,
                "skills": [
                    {
                        "skillCode": "JAVA",
                        "level": %s,
                        "yearsPractice": %s,
                        "note": null
                    }
                ],
                "customSkills": [],
                "availabilityDeclared": false,
                "availablePeriods": [],
                "orientationCodes": [],
                "subjectCodes": [],
                "projects": [],
                "certificates": [],
                "cvFileId": null,
                "phone": %s
            }
            """.formatted(level, yearsPractice, phone);
    }

    private String quoted(String value) {
        return "\"" + value + "\"";
    }

    private ProfileInput parse(String phone, String level, String yearsPractice) {
        return new ProfileInputParser().parse(
            body(phone, level, yearsPractice)
        );
    }

    private void assertRejected(
            String phone,
            String level,
            String yearsPractice,
            String expectedField) {

        StudentProfileException failure = assertThrows(
            StudentProfileException.class,
            () -> parse(phone, level, yearsPractice)
        );

        assertEquals(400, failure.status);
        assertEquals("SCHEMA_VALIDATION", failure.errorCode);

        assertEquals(1, failure.fieldErrors.size());
        assertEquals(expectedField, failure.fieldErrors.get(0).field());
        assertEquals(
            "SCHEMA_VALIDATION",
            failure.fieldErrors.get(0).code()
        );
    }

    // TC01: Phone below minimum length.
    @Test
    void rejectsPhoneWithSevenCharacters() {
        assertRejected(
            quoted("1".repeat(7)), "3", "1", "phone"
        );
    }

    // TC02: Phone at minimum length.
    @Test
    void acceptsPhoneWithEightCharacters() {
        String phone = "1".repeat(8);

        ProfileInput result = parse(quoted(phone), "3", "1");

        assertEquals(phone, result.phone());
    }

    // TC03: Phone at maximum length.
    @Test
    void acceptsPhoneWithTwentyCharacters() {
        String phone = "1".repeat(20);

        ProfileInput result = parse(quoted(phone), "3", "1");

        assertEquals(phone, result.phone());
    }

    // TC04: Phone above maximum length.
    @Test
    void rejectsPhoneWithTwentyOneCharacters() {
        assertRejected(
            quoted("1".repeat(21)), "3", "1", "phone"
        );
    }

    // TC05: Nullable phone.
    @Test
    void acceptsNullPhone() {
        ProfileInput result = parse("null", "3", "1");

        assertNull(result.phone());
    }

    // TC06: Skill level below minimum.
    @Test
    void rejectsSkillLevelZero() {
        assertRejected(
            quoted("0901234567"), "0", "1",
            "skills[0].level"
        );
    }

    // TC07: Skill level at minimum.
    @Test
    void acceptsSkillLevelOne() {
        ProfileInput result = parse(
            quoted("0901234567"), "1", "1"
        );

        assertEquals(1, result.skills().get(0).level());
    }

    // TC08: Skill level at maximum.
    @Test
    void acceptsSkillLevelFive() {
        ProfileInput result = parse(
            quoted("0901234567"), "5", "1"
        );

        assertEquals(5, result.skills().get(0).level());
    }

    // TC09: Skill level above maximum.
    @Test
    void rejectsSkillLevelSix() {
        assertRejected(
            quoted("0901234567"), "6", "1",
            "skills[0].level"
        );
    }

    // TC10: Skill level must be an integer.
    @Test
    void rejectsFractionalSkillLevel() {
        assertRejected(
            quoted("0901234567"), "2.5", "1",
            "skills[0].level"
        );
    }

    // TC11: Minimum years of practice.
    @Test
    void acceptsZeroYearsPractice() {
        ProfileInput result = parse(
            quoted("0901234567"), "3", "0"
        );

        assertEquals(
            0,
            BigDecimal.ZERO.compareTo(
                result.skills().get(0).yearsPractice()
            )
        );
    }

    // TC12: Valid decimal years of practice.
    @Test
    void acceptsDecimalYearsPractice() {
        ProfileInput result = parse(
            quoted("0901234567"), "3", "0.125"
        );

        assertEquals(
            0,
            new BigDecimal("0.125").compareTo(
                result.skills().get(0).yearsPractice()
            )
        );
    }

    // TC13: Years of practice must be numeric.
    @Test
    void rejectsStringYearsPractice() {
        assertRejected(
            quoted("0901234567"), "3", quoted("2"),
            "skills[0].yearsPractice"
        );
    }
}
