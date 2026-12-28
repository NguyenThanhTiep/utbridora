package vn.utbridora.auth.qa;

import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;
import vn.utbridora.auth.modules.matching.domain.CompletenessPolicy;
import vn.utbridora.auth.modules.student.api.StudentProfileDtos.CompletenessCheck;
import vn.utbridora.auth.modules.student.api.StudentProfileDtos.CompletenessResult;
import vn.utbridora.auth.modules.student.api.StudentProfileDtos.DateRange;
import vn.utbridora.auth.modules.student.api.StudentProfileDtos.SelfProfileData;

import static org.junit.jupiter.api.Assertions.*;

class CompletenessPolicyQaTest {

    private static SelfProfileData profile(String majorCode, boolean skillsDeclared, boolean availabilityDeclared, List<DateRange> periods) {
        return new SelfProfileData(
            "11111111-1111-4111-8111-111111111111",
            majorCode,
            skillsDeclared,
            List.of(),
            List.of(),
            availabilityDeclared,
            periods,
            List.of(),
            List.of(),
            List.of(),
            List.of(),
            null,
            null
        );
    }

    private static Map<String, CompletenessCheck> byCode(CompletenessResult result) {
        return result.checks().stream().collect(Collectors.toMap(CompletenessCheck::code, c -> c));
    }

    @Test
    void completeProfileWithAllValidChecksPassesWithDemoV1RuleVersion() {
        SelfProfileData data = profile("SE", true, true, List.of(new DateRange("2026-06-01", "2026-08-31")));
        CompletenessResult result = CompletenessPolicy.evaluate(data, true, true, true);

        assertEquals("demo-v1", result.policyVersion());
        assertTrue(result.complete());
        assertEquals(6, result.checks().size());
        assertTrue(result.checks().stream().allMatch(c -> c.passed() && "OK".equals(c.reasonCode())));
    }

    @Test
    void majorCheckDistinguishesMissingNullMajorFromInvalidNonNullMajor() {
        CompletenessResult missingMajor = CompletenessPolicy.evaluate(
            profile(null, true, true, List.of()), true, false, true);
        CompletenessResult invalidMajor = CompletenessPolicy.evaluate(
            profile("UNKNOWN_MAJOR", true, true, List.of()), true, false, true);

        assertFalse(missingMajor.complete());
        assertEquals("MAJOR_MISSING", byCode(missingMajor).get("MAJOR_VALID").reasonCode());
        assertFalse(invalidMajor.complete());
        assertEquals("MAJOR_INVALID", byCode(invalidMajor).get("MAJOR_VALID").reasonCode());
    }

    @Test
    void unlinkedStudentTermProducesStudentTermMissingReason() {
        CompletenessResult result = CompletenessPolicy.evaluate(
            profile("SE", true, true, List.of(new DateRange("2026-06-01", "2026-07-01"))),
            false, true, true);

        assertFalse(result.complete());
        CompletenessCheck check = byCode(result).get("STUDENT_TERM_PRESENT");
        assertFalse(check.passed());
        assertEquals("STUDENT_TERM_MISSING", check.reasonCode());
    }

    @Test
    void undeclaredOrInvalidSkillsReportExactSkillFailureCodes() {
        CompletenessResult result = CompletenessPolicy.evaluate(
            profile("SE", false, true, List.of()), true, true, false);
        Map<String, CompletenessCheck> map = byCode(result);

        assertFalse(result.complete());
        assertEquals("SKILLS_NOT_DECLARED", map.get("SKILLS_DECLARED").reasonCode());
        assertEquals("SKILL_INVALID", map.get("SKILLS_VALID").reasonCode());
    }

    @Test
    void availabilityChecksAcceptSameDayBoundaryAndRejectInvertedPeriods() {
        CompletenessResult sameDay = CompletenessPolicy.evaluate(
            profile("SE", true, true, List.of(new DateRange("2026-07-15", "2026-07-15"))),
            true, true, true);
        CompletenessResult inverted = CompletenessPolicy.evaluate(
            profile("SE", true, false, List.of(
                new DateRange("2026-06-01", "2026-06-30"),
                new DateRange("2026-08-10", "2026-08-01")
            )),
            true, true, true);

        assertTrue(sameDay.complete());
        assertTrue(byCode(sameDay).get("AVAILABILITY_VALID").passed());
        assertFalse(inverted.complete());
        assertEquals("AVAILABILITY_NOT_DECLARED", byCode(inverted).get("AVAILABILITY_DECLARED").reasonCode());
        assertEquals("PERIOD_INVALID", byCode(inverted).get("AVAILABILITY_VALID").reasonCode());
    }

    private static void assertSingleCheckFailed(CompletenessResult result, String failedCode, String expectedReason) {
        assertFalse(result.complete());
        assertEquals(6, result.checks().size());
        for (CompletenessCheck check : result.checks()) {
            if (check.code().equals(failedCode)) {
                assertFalse(check.passed(), "Expected check " + failedCode + " to fail");
                assertEquals(expectedReason, check.reasonCode());
            } else {
                assertTrue(check.passed(), "Expected sibling check " + check.code() + " to pass");
                assertEquals("OK", check.reasonCode(), "Expected sibling check " + check.code() + " reason OK");
            }
        }
    }

    @Test
    void eachSingleCheckFailureIsolatesExactReasonCodeWhileOtherFiveChecksRemainOk() {
        List<DateRange> validPeriods = List.of(new DateRange("2026-06-01", "2026-08-31"));
        List<DateRange> invalidPeriods = List.of(new DateRange("2026-08-31", "2026-06-01"));

        assertSingleCheckFailed(
            CompletenessPolicy.evaluate(profile(null, true, true, validPeriods), true, false, true),
            "MAJOR_VALID", "MAJOR_MISSING");
        assertSingleCheckFailed(
            CompletenessPolicy.evaluate(profile("INVALID_MAJOR", true, true, validPeriods), true, false, true),
            "MAJOR_VALID", "MAJOR_INVALID");
        assertSingleCheckFailed(
            CompletenessPolicy.evaluate(profile("SE", true, true, validPeriods), false, true, true),
            "STUDENT_TERM_PRESENT", "STUDENT_TERM_MISSING");
        assertSingleCheckFailed(
            CompletenessPolicy.evaluate(profile("SE", false, true, validPeriods), true, true, true),
            "SKILLS_DECLARED", "SKILLS_NOT_DECLARED");
        assertSingleCheckFailed(
            CompletenessPolicy.evaluate(profile("SE", true, true, validPeriods), true, true, false),
            "SKILLS_VALID", "SKILL_INVALID");
        assertSingleCheckFailed(
            CompletenessPolicy.evaluate(profile("SE", true, false, validPeriods), true, true, true),
            "AVAILABILITY_DECLARED", "AVAILABILITY_NOT_DECLARED");
        assertSingleCheckFailed(
            CompletenessPolicy.evaluate(profile("SE", true, true, invalidPeriods), true, true, true),
            "AVAILABILITY_VALID", "PERIOD_INVALID");
    }
}
