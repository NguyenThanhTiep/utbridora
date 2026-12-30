package vn.utbridora.dataflow.contract;

import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

/** API-001/005 overview contract slice. Full evidence, history and command DTOs are deferred. */
public final class PreviewContracts {
    private PreviewContracts() {}

    public enum View {
        overview, evidence, report, history
    }

    public enum CoverageStatus {
        COMPLETE, PARTIAL, MISSING, STALE, UNKNOWN
    }

    public enum WorkStatus {
        OPEN, IN_PROGRESS, DONE
    }

    public record Week(LocalDate weekStart) {
        public Week {
            Objects.requireNonNull(weekStart, "weekStart");
            if (weekStart.getDayOfWeek() != DayOfWeek.MONDAY) {
                throw new IllegalArgumentException("weekStart must be a Monday");
            }
        }
    }

    public record PreviewQuery(UUID caseId, LocalDate weekStart, View view, String cursor, Integer limit) {
        public PreviewQuery {
            Objects.requireNonNull(caseId, "caseId");
            new Week(weekStart);
            view = view == null ? View.overview : view;
            if (view != View.history && (cursor != null || limit != null)) {
                throw new IllegalArgumentException("cursor and limit apply to the history view");
            }
            if (cursor != null && (cursor.isBlank() || cursor.length() > 256)) {
                throw new IllegalArgumentException("cursor is outside contract bounds");
            }
            if (limit != null && (limit < 1 || limit > 100)) {
                throw new IllegalArgumentException("history limit must be 1–100");
            }
            if (view == View.history && limit == null) limit = 50;
        }
    }

    /** Context established by UTBridora. This type is not accepted from browser input. */
    public record StudentContext(UUID subjectId, UUID caseId, UUID termId, UUID schoolId, UUID enterpriseId) {
        public StudentContext {
            Objects.requireNonNull(subjectId, "subjectId");
            Objects.requireNonNull(caseId, "caseId");
            Objects.requireNonNull(termId, "termId");
            Objects.requireNonNull(schoolId, "schoolId");
            Objects.requireNonNull(enterpriseId, "enterpriseId");
        }
    }

    /** Read model for the three independent observations introduced by G0.4C F03. */
    public record SourceOverview(
            CoverageStatus status, Instant lastReceivedAt, Instant lastSuccessfulProcessingAt,
            Instant lastFeedbackSynchronizationAt) {
        public SourceOverview {
            Objects.requireNonNull(status, "status");
        }
    }

    public record Coverage(CoverageStatus A, CoverageStatus B) {
        public Coverage {
            Objects.requireNonNull(A, "A");
            Objects.requireNonNull(B, "B");
        }
    }

    public record Versions(
            long candidateVersion, long mappingVersion, long linkVersion, String ruleVersion,
            long coverageVersion, List<UUID> sourceVersions) {
        public Versions {
            for (long version : new long[] {candidateVersion, mappingVersion, linkVersion, coverageVersion}) {
                if (version < 0 || version > 9_007_199_254_740_991L) {
                    throw new IllegalArgumentException("version outside the JSON integer contract");
                }
            }
            if (ruleVersion == null || ruleVersion.isBlank() || ruleVersion.length() > 64) {
                throw new IllegalArgumentException("ruleVersion is outside contract bounds");
            }
            sourceVersions = List.copyOf(sourceVersions);
            if (sourceVersions.size() > 400) {
                throw new IllegalArgumentException("sourceVersions exceeds 400");
            }
        }
    }

    public record Counters(
            int inputOccurrences, int acceptedSourceVersions, int duplicates, int invalid,
            int distinctWorks, int selectedWorks, int selectedEvidence, int conflictFlags,
            int conflictGroups) {}

    public record WorkSummary(
            UUID workId, String workRef, String title, long workVersion, List<WorkStatus> statuses,
            int evidenceCount) {
        public WorkSummary {
            statuses = List.copyOf(statuses);
        }
    }

    /** Wire response slice for the synthetic overview. Deferred collections must be empty. */
    public record PreviewResponse(
            UUID caseId, LocalDate weekStart, long candidateVersion, Versions versions, Coverage coverage,
            Counters counters, List<WorkSummary> works, List<Void> errors, List<Void> history,
            List<Void> commands, Instant lastSuccessfulSyncAt, List<Void> currentSelection) {
        public PreviewResponse {
            Objects.requireNonNull(caseId, "caseId");
            new Week(weekStart);
            if (candidateVersion != versions.candidateVersion()) {
                throw new IllegalArgumentException("candidate version disagrees with versions");
            }
            Objects.requireNonNull(coverage, "coverage");
            Objects.requireNonNull(counters, "counters");
            works = List.copyOf(works);
            errors = empty(errors);
            history = empty(history);
            commands = empty(commands);
            currentSelection = empty(currentSelection);
        }

        private static List<Void> empty(List<Void> values) {
            if (!Objects.requireNonNull(values).isEmpty()) {
                throw new IllegalArgumentException("Collection is outside the foundation overview slice");
            }
            return List.of();
        }
    }
}
