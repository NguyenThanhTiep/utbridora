package vn.utbridora.auth.modules.internship.domain;

import static org.junit.jupiter.api.Assertions.*;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import vn.utbridora.auth.modules.internship.api.CohortGroupDtos.CohortDto;
import vn.utbridora.auth.modules.internship.api.CohortGroupDtos.GroupDto;

class CohortGroupAndActivityPolicyQaTest {

    private static final long MAX_VERSION = 9_007_199_254_740_991L;

    @Test
    void matchesScopeRequiresAllThreeIdentifiersExact() {
        UUID cohortId = UUID.randomUUID();
        UUID enterpriseId = UUID.randomUUID();
        UUID schoolId = UUID.randomUUID();
        UUID termId = UUID.randomUUID();
        CohortDto cohort = new CohortDto(cohortId, enterpriseId, schoolId, termId, "COH-01", "Spring Cohort", 1L);

        assertTrue(CohortGroupPolicy.matchesScope(cohort, schoolId, enterpriseId, termId));
        assertFalse(CohortGroupPolicy.matchesScope(null, schoolId, enterpriseId, termId));
        assertFalse(CohortGroupPolicy.matchesScope(cohort, UUID.randomUUID(), enterpriseId, termId));
        assertFalse(CohortGroupPolicy.matchesScope(cohort, schoolId, UUID.randomUUID(), termId));
        assertFalse(CohortGroupPolicy.matchesScope(cohort, schoolId, enterpriseId, UUID.randomUUID()));
        assertFalse(CohortGroupPolicy.matchesScope(cohort, null, enterpriseId, termId));
    }

    @Test
    void belongsToCohortChecksBothNonNullAndMatchingCohortId() {
        UUID cohortId = UUID.randomUUID();
        UUID otherCohortId = UUID.randomUUID();
        CohortDto cohort = new CohortDto(cohortId, UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), "C1", "Cohort 1", 0L);
        GroupDto sameGroup = new GroupDto(UUID.randomUUID(), cohortId, "G1", List.of(), List.of(), 0L);
        GroupDto otherGroup = new GroupDto(UUID.randomUUID(), otherCohortId, "G2", List.of(), List.of(), 0L);

        assertTrue(CohortGroupPolicy.belongsToCohort(cohort, sameGroup));
        assertFalse(CohortGroupPolicy.belongsToCohort(cohort, otherGroup));
        assertFalse(CohortGroupPolicy.belongsToCohort(null, sameGroup));
        assertFalse(CohortGroupPolicy.belongsToCohort(cohort, null));
    }

    @Test
    void canAddMemberEnforcesSingleGroupMembershipAndNoDuplicates() {
        UUID existingCase = UUID.randomUUID();
        UUID newCase = UUID.randomUUID();
        UUID activeGroup = UUID.randomUUID();
        GroupDto group = new GroupDto(UUID.randomUUID(), UUID.randomUUID(), "G1", List.of(existingCase), List.of(), 2L);

        assertTrue(CohortGroupPolicy.canAddMember(group, newCase, null));
        assertFalse(CohortGroupPolicy.canAddMember(group, existingCase, null));
        assertFalse(CohortGroupPolicy.canAddMember(group, newCase, activeGroup));
        assertFalse(CohortGroupPolicy.canAddMember(null, newCase, null));
        assertFalse(CohortGroupPolicy.canAddMember(group, null, null));
    }

    @Test
    void matchesVersionEnforcesExactZeroToSafeMaxRange() {
        assertTrue(CohortGroupPolicy.matchesVersion(0L, 0L));
        assertTrue(CohortGroupPolicy.matchesVersion(MAX_VERSION, MAX_VERSION));
        assertFalse(CohortGroupPolicy.matchesVersion(-1L, -1L));
        assertFalse(CohortGroupPolicy.matchesVersion(MAX_VERSION + 1, MAX_VERSION + 1));
        assertFalse(CohortGroupPolicy.matchesVersion(1L, 2L));
        assertFalse(CohortGroupPolicy.matchesVersion(null, null));
        assertFalse(CohortGroupPolicy.matchesVersion(1L, null));
    }

    @Test
    void activityPolicySatisfiedAtExactEffectiveTimeAndPast() {
        Instant now = Instant.parse("2026-12-30T08:00:00Z");

        assertTrue(InternshipActivityPolicy.hasRequiredStateAndStartTime("IN_PROGRESS", "ACTIVE", now, now));
        assertTrue(InternshipActivityPolicy.hasRequiredStateAndStartTime("IN_PROGRESS", "ACTIVE", now.minusMillis(1), now));
        assertFalse(InternshipActivityPolicy.hasRequiredStateAndStartTime("IN_PROGRESS", "ACTIVE", now.plusMillis(1), now));
    }

    @Test
    void activityPolicyFailsClosedOnWrongStatesCaseMismatchOrNullInputs() {
        Instant now = Instant.parse("2026-12-30T08:00:00Z");

        assertFalse(InternshipActivityPolicy.hasRequiredStateAndStartTime("in_progress", "ACTIVE", now, now));
        assertFalse(InternshipActivityPolicy.hasRequiredStateAndStartTime("IN_PROGRESS", "active", now, now));
        assertFalse(InternshipActivityPolicy.hasRequiredStateAndStartTime("CLOSED", "ACTIVE", now, now));
        assertFalse(InternshipActivityPolicy.hasRequiredStateAndStartTime("IN_PROGRESS", "APPROVED", now, now));
        assertFalse(InternshipActivityPolicy.hasRequiredStateAndStartTime(null, "ACTIVE", now, now));
        assertFalse(InternshipActivityPolicy.hasRequiredStateAndStartTime("IN_PROGRESS", null, now, now));
        assertFalse(InternshipActivityPolicy.hasRequiredStateAndStartTime("IN_PROGRESS", "ACTIVE", null, now));
        assertFalse(InternshipActivityPolicy.hasRequiredStateAndStartTime("IN_PROGRESS", "ACTIVE", now, null));
    }
}
