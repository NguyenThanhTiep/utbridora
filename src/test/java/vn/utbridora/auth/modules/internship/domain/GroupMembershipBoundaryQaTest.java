package vn.utbridora.auth.modules.internship.domain;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;
import static vn.utbridora.auth.modules.internship.domain.WorkspaceRuleException.Kind.*;

class GroupMembershipBoundaryQaTest {

    private static final long MAX_VERSION =
            9_007_199_254_740_991L;

    private static final UUID COHORT = id(1);
    private static final UUID SOURCE = id(2);
    private static final UUID TARGET = id(3);

    private static final UUID CASE_A = id(4);
    private static final UUID CASE_B = id(5);
    private static final UUID CASE_C = id(6);

    private static final UUID MENTOR_A = id(7);
    private static final UUID MENTOR_B = id(8);

    private static UUID id(long value) {
        return new UUID(0L, value);
    }

    private static InternshipGroup source(long version) {
        return new InternshipGroup(
                SOURCE,
                COHORT,
                "GROUP_A",
                List.of(CASE_A, CASE_B),
                List.of(MENTOR_A),
                version,
                "Internship Group A");
    }

    private static InternshipGroup target(long version) {
        return new InternshipGroup(
                TARGET,
                COHORT,
                "GROUP_B",
                List.of(CASE_C),
                List.of(MENTOR_B),
                version,
                "Internship Group B");
    }

    private static void assertMetadata(
            InternshipGroup before,
            InternshipGroup after) {

        assertAll(
                () -> assertEquals(before.id(), after.id()),
                () -> assertEquals(
                        before.cohortId(), after.cohortId()),
                () -> assertEquals(
                        before.code(), after.code()),
                () -> assertEquals(
                        before.name(), after.name()),
                () -> assertEquals(
                        before.mentorUserIds(),
                        after.mentorUserIds())
        );
    }

    private static void assertFailure(
            WorkspaceRuleException.Kind kind,
            org.junit.jupiter.api.function.Executable action) {

        var error = assertThrows(
                WorkspaceRuleException.class, action);

        assertEquals(kind, error.kind());
    }

    @Test
    void TC01_addAtMaximumMinusOneReachesMaximum() {
        var before = source(MAX_VERSION - 1);

        var after = before.add(
                CASE_C, null, MAX_VERSION - 1);

        assertEquals(MAX_VERSION, after.version());
        assertEquals(
                List.of(CASE_A, CASE_B, CASE_C),
                after.caseIds());

        assertEquals(MAX_VERSION - 1, before.version());
        assertEquals(
                List.of(CASE_A, CASE_B),
                before.caseIds());

        assertMetadata(before, after);
    }

    @Test
    void TC02_transferBothGroupsAtMaximumMinusOne() {
        var from = source(MAX_VERSION - 1);
        var to = target(MAX_VERSION - 1);

        var result = from.moveTo(
                to, CASE_A, SOURCE,
                MAX_VERSION - 1,
                MAX_VERSION - 1);

        assertEquals(
                MAX_VERSION, result.source().version());
        assertEquals(
                MAX_VERSION, result.target().version());

        assertEquals(
                List.of(CASE_B),
                result.source().caseIds());

        assertEquals(
                List.of(CASE_C, CASE_A),
                result.target().caseIds());

        assertEquals(
                List.of(CASE_A, CASE_B), from.caseIds());
        assertEquals(List.of(CASE_C), to.caseIds());

        assertEquals(MAX_VERSION - 1, from.version());
        assertEquals(MAX_VERSION - 1, to.version());
    }

    @Test
    void TC03_sourceAtMaximumRejectsTransfer() {
        var from = source(MAX_VERSION);
        var to = target(8L);

        assertFailure(VERSION_CONFLICT, () ->
                from.moveTo(
                        to, CASE_A, SOURCE,
                        MAX_VERSION, 8L));

        assertEquals(source(MAX_VERSION), from);
        assertEquals(target(8L), to);
    }

    @Test
    void TC04_addPreservesGroupMetadataAndMentors() {
        var before = source(4L);

        var after = before.add(CASE_C, null, 4L);

        assertMetadata(before, after);
        assertEquals(5L, after.version());

        assertEquals(
                List.of(CASE_A, CASE_B, CASE_C),
                after.caseIds());

        assertEquals(
                List.of(MENTOR_A),
                after.mentorUserIds());

        assertEquals(before.name(), after.toDto().name());

        assertEquals(source(4L), before);
    }

    @Test
    void TC05_transferPreservesIndependentGroupMetadata() {
        var from = source(3L);
        var to = target(7L);

        var result = from.moveTo(
                to, CASE_B, SOURCE, 3L, 7L);

        assertMetadata(from, result.source());
        assertMetadata(to, result.target());

        assertEquals(
                List.of(MENTOR_A),
                result.source().mentorUserIds());

        assertEquals(
                List.of(MENTOR_B),
                result.target().mentorUserIds());

        assertEquals(
                List.of(CASE_A),
                result.source().caseIds());

        assertEquals(
                List.of(CASE_C, CASE_B),
                result.target().caseIds());

        assertEquals(4L, result.source().version());
        assertEquals(8L, result.target().version());

        assertEquals(source(3L), from);
        assertEquals(target(7L), to);
    }

    @Test
    void TC06_inputListMutationCannotChangeSnapshot() {
        var members = new ArrayList<>(
                List.of(CASE_A, CASE_B));

        var mentors = new ArrayList<>(
                List.of(MENTOR_A));

        var group = new InternshipGroup(
                SOURCE, COHORT, "GROUP_A",
                members, mentors, 4L,
                "Internship Group A");

        members.clear();
        mentors.clear();

        members.add(CASE_C);
        mentors.add(MENTOR_B);

        assertEquals(
                List.of(CASE_A, CASE_B),
                group.caseIds());

        assertEquals(
                List.of(MENTOR_A),
                group.mentorUserIds());

        assertThrows(
                UnsupportedOperationException.class,
                () -> group.caseIds().clear());

        assertThrows(
                UnsupportedOperationException.class,
                () -> group.mentorUserIds().clear());

        assertEquals(source(4L), group);
    }

    @Test
    void TC07_staleSourceVersionRejectsTransfer() {
        var from = source(5L);
        var to = target(8L);

        assertFailure(VERSION_CONFLICT, () ->
                from.moveTo(
                        to, CASE_A, SOURCE, 4L, 8L));

        assertEquals(source(5L), from);
        assertEquals(target(8L), to);
    }

    @Test
    void TC08_missingSourceMemberRejectsTransfer() {
        var from = source(5L);
        var to = target(8L);

        UUID missingCase = id(99);

        assertFailure(GROUP_MEMBERSHIP_CONFLICT, () ->
                from.moveTo(
                        to, missingCase, SOURCE,
                        5L, 8L));

        assertEquals(source(5L), from);
        assertEquals(target(8L), to);
    }
}
