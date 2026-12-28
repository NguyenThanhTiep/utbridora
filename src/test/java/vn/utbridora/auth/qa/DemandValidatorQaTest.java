package vn.utbridora.auth.qa;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.Test;
import vn.utbridora.auth.modules.cooperation.domain.DemandFailure;
import vn.utbridora.auth.modules.cooperation.domain.DemandModels.DateRange;
import vn.utbridora.auth.modules.cooperation.domain.DemandModels.DemandInput;
import vn.utbridora.auth.modules.cooperation.domain.DemandModels.RequiredCriteria;
import vn.utbridora.auth.modules.cooperation.domain.DemandModels.SkillCriterion;
import vn.utbridora.auth.modules.cooperation.domain.DemandValidator;

import static org.junit.jupiter.api.Assertions.*;

class DemandValidatorQaTest {

    private static final String SCHOOL_ID = "11111111-1111-4111-8111-111111111111";
    private static final String TERM_ID = "22222222-2222-4222-8222-222222222222";
    private static final Instant DEADLINE = Instant.parse("2026-06-30T16:59:59Z");
    private static final DateRange VALID_RANGE = new DateRange(LocalDate.of(2026, 7, 1), LocalDate.of(2026, 9, 30));

    private static DemandInput validInput() {
        return new DemandInput(
            SCHOOL_ID,
            TERM_ID,
            "  Thực tập Backend Java  ",
            15,
            "  Tham gia phát triển dịch vụ Spring Boot và kiểm thử tự động.  ",
            "  TP.HCM  ",
            "  Hỗ trợ thực tập  ",
            DEADLINE,
            new RequiredCriteria(
                List.of("  SE  ", "IT"),
                List.of(new SkillCriterion("  JAVA  ", 3, new BigDecimal("1.500"))),
                VALID_RANGE
            ),
            List.of(new SkillCriterion("DOCKER", 2, new BigDecimal("0.00"))),
            "  2026.1  ",
            "  tax-v1  "
        );
    }

    @Test
    void uuidAndVersionEnforceStrictFormatAndSafeIntegerBounds() {
        assertEquals(SCHOOL_ID, DemandValidator.uuid(SCHOOL_ID.toUpperCase(), "schoolOrgId"));
        DemandFailure badUuid = assertThrows(DemandFailure.class, () -> DemandValidator.uuid("not-a-uuid", "schoolOrgId"));
        assertEquals(400, badUuid.status());
        assertEquals("SCHEMA_VALIDATION", badUuid.code());
        assertEquals("schoolOrgId", badUuid.fields().getFirst().field());

        assertEquals(0L, DemandValidator.version(0L));
        assertEquals(DemandValidator.MAX_VERSION, DemandValidator.version(DemandValidator.MAX_VERSION));
        assertThrows(DemandFailure.class, () -> DemandValidator.version(null));
        assertThrows(DemandFailure.class, () -> DemandValidator.version(-1L));
        assertThrows(DemandFailure.class, () -> DemandValidator.version(DemandValidator.MAX_VERSION + 1L));
    }

    @Test
    void validateNormalizesStringsAndStripsTrailingZerosOnSkillYears() {
        DemandInput normalized = DemandValidator.validate(validInput());

        assertEquals("Thực tập Backend Java", normalized.title());
        assertEquals("TP.HCM", normalized.location());
        assertEquals(List.of("SE", "IT"), normalized.required().majorCodes());
        assertEquals("JAVA", normalized.required().skills().getFirst().skillCode());
        assertEquals(new BigDecimal("1.5"), normalized.required().skills().getFirst().minYearsPractice());
        assertEquals(0, BigDecimal.ZERO.compareTo(normalized.preferred().getFirst().minYearsPractice()));
        assertEquals("2026.1", normalized.academicCatalogVersion());
        assertEquals("tax-v1", normalized.taxonomyVersion());
    }

    @Test
    void validateRejectsQuantityOutOfRangeAndInvertedDateRange() {
        DemandInput base = validInput();
        DemandInput zeroQty = new DemandInput(base.schoolOrgId(), base.termId(), base.title(), 0,
            base.description(), base.location(), base.benefits(), base.deadline(), base.required(),
            base.preferred(), base.academicCatalogVersion(), base.taxonomyVersion());
        DemandInput hugeQty = new DemandInput(base.schoolOrgId(), base.termId(), base.title(), 5001,
            base.description(), base.location(), base.benefits(), base.deadline(), base.required(),
            base.preferred(), base.academicCatalogVersion(), base.taxonomyVersion());
        DemandInput inverted = new DemandInput(base.schoolOrgId(), base.termId(), base.title(), 10,
            base.description(), base.location(), base.benefits(), base.deadline(),
            new RequiredCriteria(List.of("SE"), List.of(), new DateRange(LocalDate.of(2026, 9, 30), LocalDate.of(2026, 7, 1))),
            List.of(), base.academicCatalogVersion(), base.taxonomyVersion());

        assertThrows(DemandFailure.class, () -> DemandValidator.validate(null));
        assertThrows(DemandFailure.class, () -> DemandValidator.validate(zeroQty));
        assertThrows(DemandFailure.class, () -> DemandValidator.validate(hugeQty));
        assertThrows(DemandFailure.class, () -> DemandValidator.validate(inverted));
    }

    @Test
    void validateRejectsDuplicateMajorsAndOverlappingRequiredPreferredSkills() {
        DemandInput base = validInput();
        DemandInput dupMajors = new DemandInput(base.schoolOrgId(), base.termId(), base.title(), 5,
            base.description(), null, null, base.deadline(),
            new RequiredCriteria(List.of("SE", " SE "), List.of(), VALID_RANGE),
            List.of(), base.academicCatalogVersion(), base.taxonomyVersion());
        DemandInput overlapSkills = new DemandInput(base.schoolOrgId(), base.termId(), base.title(), 5,
            base.description(), null, null, base.deadline(),
            new RequiredCriteria(List.of(), List.of(new SkillCriterion("JAVA", 3, BigDecimal.ONE)), VALID_RANGE),
            List.of(new SkillCriterion(" JAVA ", 2, BigDecimal.ZERO)),
            base.academicCatalogVersion(), base.taxonomyVersion());

        assertThrows(DemandFailure.class, () -> DemandValidator.validate(dupMajors));
        assertThrows(DemandFailure.class, () -> DemandValidator.validate(overlapSkills));
    }

    @Test
    void validateEnforcesSkillLevelBoundsNegativeYearsAndTitleCodePointLimits() {
        DemandInput base = validInput();
        DemandInput badLevel = new DemandInput(base.schoolOrgId(), base.termId(), base.title(), 5,
            base.description(), null, null, base.deadline(),
            new RequiredCriteria(List.of(), List.of(new SkillCriterion("JAVA", 6, BigDecimal.ONE)), VALID_RANGE),
            List.of(), base.academicCatalogVersion(), base.taxonomyVersion());
        DemandInput negYears = new DemandInput(base.schoolOrgId(), base.termId(), base.title(), 5,
            base.description(), null, null, base.deadline(),
            new RequiredCriteria(List.of(), List.of(new SkillCriterion("JAVA", 3, new BigDecimal("-0.5"))), VALID_RANGE),
            List.of(), base.academicCatalogVersion(), base.taxonomyVersion());
        DemandInput longTitle = new DemandInput(base.schoolOrgId(), base.termId(), "A".repeat(201), 5,
            base.description(), null, null, base.deadline(),
            new RequiredCriteria(List.of(), List.of(), VALID_RANGE),
            List.of(), base.academicCatalogVersion(), base.taxonomyVersion());
        DemandInput emojiBoundaryTitle = new DemandInput(base.schoolOrgId(), base.termId(), "\uD83D\uDE80".repeat(200), 5,
            base.description(), null, "", base.deadline(),
            new RequiredCriteria(List.of(), List.of(), VALID_RANGE),
            List.of(), base.academicCatalogVersion(), base.taxonomyVersion());

        assertThrows(DemandFailure.class, () -> DemandValidator.validate(badLevel));
        assertThrows(DemandFailure.class, () -> DemandValidator.validate(negYears));
        assertThrows(DemandFailure.class, () -> DemandValidator.validate(longTitle));
        assertEquals(200, DemandValidator.validate(emojiBoundaryTitle).title().codePointCount(0, 400));
    }
}
