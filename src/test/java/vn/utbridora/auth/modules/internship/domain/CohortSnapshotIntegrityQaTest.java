package vn.utbridora.auth.modules.internship.domain;

import java.util.UUID;
import org.junit.jupiter.api.Test;
import vn.utbridora.auth.modules.internship.api.CohortGroupDtos.CreateCohort;

import static org.junit.jupiter.api.Assertions.*;

class CohortSnapshotIntegrityQaTest {

    private static final long MAX_VERSION = 9_007_199_254_740_991L;

    private static final UUID ENTERPRISE = new UUID(0L, 1L);
    private static final UUID SCHOOL = new UUID(0L, 2L);
    private static final UUID TERM = new UUID(0L, 3L);
    private static final UUID COHORT = new UUID(0L, 4L);
    private static final UUID OTHER_COHORT = new UUID(0L, 5L);

    private static final WorkspaceScope SCOPE =
            new WorkspaceScope(ENTERPRISE, SCHOOL, TERM);

    @Test
    void tc01CreateCohortAtBothUnicodeTextLimits() {
        String symbol = "\uD83D\uDE80";
        String code = symbol.repeat(64);
        String name = symbol.repeat(200);

        var input = new CreateCohort(
                TERM,
                "\u00a0" + code + "\u2003",
                "\u2003" + name + "\u00a0");

        var cohort = Cohort.create(COHORT, SCOPE, input);

        assertAll(
                () -> assertEquals(COHORT, cohort.id()),
                () -> assertEquals(SCOPE, cohort.scope()),
                () -> assertEquals(code, cohort.code()),
                () -> assertEquals(name, cohort.name()),
                () -> assertEquals(64,
                        cohort.code().codePointCount(0, cohort.code().length())),
                () -> assertEquals(200,
                        cohort.name().codePointCount(0, cohort.name().length())),
                () -> assertEquals(1L, cohort.version()),
                () -> assertEquals(code, cohort.key().code()),
                () -> assertEquals(code, cohort.toDto().code()),
                () -> assertEquals(name, cohort.toDto().name())
        );
    }

    @Test
    void tc02DtoPreservesAllIdentityAndScopeFields() {
        var cohort = new Cohort(
                COHORT, SCOPE, " C-2026 ", " Internship Cohort ", 42L);

        var dto = cohort.toDto();

        assertAll(
                () -> assertEquals(COHORT, dto.cohortId()),
                () -> assertEquals(ENTERPRISE, dto.enterpriseOrgId()),
                () -> assertEquals(SCHOOL, dto.schoolOrgId()),
                () -> assertEquals(TERM, dto.termId()),
                () -> assertEquals("C-2026", dto.code()),
                () -> assertEquals("Internship Cohort", dto.name()),
                () -> assertEquals(Long.valueOf(42L), dto.version()),
                () -> assertEquals(dto, cohort.toDto())
        );

        var restored = new Cohort(
                dto.cohortId(),
                new WorkspaceScope(
                        dto.enterpriseOrgId(),
                        dto.schoolOrgId(),
                        dto.termId()),
                dto.code(),
                dto.name(),
                dto.version());

        assertEquals(cohort, restored);
    }

    @Test
    void tc03ZeroVersionIsPreservedInDomainAndDto() {
        var cohort = new Cohort(
                COHORT, SCOPE, "C-2026", "Internship Cohort", 0L);

        assertEquals(0L, cohort.version());
        assertEquals(Long.valueOf(0L), cohort.toDto().version());
        assertEquals(COHORT, cohort.toDto().cohortId());
        assertEquals(SCOPE, cohort.scope());
    }

    @Test
    void tc04MaximumVersionIsPreservedWithoutPrecisionLoss() {
        var cohort = new Cohort(
                COHORT, SCOPE, "C-2026", "Internship Cohort", MAX_VERSION);

        var dto = cohort.toDto();

        assertEquals(MAX_VERSION, cohort.version());
        assertEquals(Long.valueOf(MAX_VERSION), dto.version());
        assertEquals(COHORT, dto.cohortId());
        assertEquals(TERM, dto.termId());

        var restored = new Cohort(
                dto.cohortId(), SCOPE, dto.code(), dto.name(), dto.version());

        assertEquals(cohort, restored);
    }

    @Test
    void tc05BusinessKeyDoesNotDependOnIdentityNameOrVersion() {
        var first = new Cohort(
                COHORT, SCOPE, " C-2026 ", "First Cohort", 1L);

        var second = new Cohort(
                OTHER_COHORT, SCOPE, "\u00a0C-2026\u2003",
                "Second Cohort", 7L);

        assertNotEquals(first.id(), second.id());
        assertNotEquals(first.name(), second.name());
        assertNotEquals(first.version(), second.version());
        assertNotEquals(first, second);

        assertEquals(first.key(), second.key());
        assertEquals(first.key().hashCode(), second.key().hashCode());
        assertEquals(new Cohort.Key(SCOPE, "C-2026"), first.key());
    }

    @Test
    void tc06NullCohortIdIsRejected() {
        assertThrows(IllegalArgumentException.class,
                () -> new Cohort(
                        null, SCOPE, "C-2026", "Internship Cohort", 1L));
    }

    @Test
    void tc07NullScopeIsRejected() {
        assertThrows(NullPointerException.class,
                () -> new Cohort(
                        COHORT, null, "C-2026", "Internship Cohort", 1L));
    }

    @Test
    void tc08VersionAboveMaximumIsRejected() {
        assertThrows(IllegalArgumentException.class,
                () -> new Cohort(
                        COHORT, SCOPE, "C-2026",
                        "Internship Cohort", MAX_VERSION + 1L));
    }
}
