package vn.utbridora.dataflow;

import vn.utbridora.dataflow.contract.DataflowErrorResponse;
import vn.utbridora.dataflow.contract.PreviewContracts.*;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** Executable JDK-only checks of config rules and synthetic scope fixtures. */
public final class SyntheticContractChecks {
    private static final String ORIGIN = "http://127.0.0.1:18088";

    private SyntheticContractChecks() {}

    public static void main(String[] args) throws Exception {
        int configs = verifySettings();
        int fixtures = verifyFixtures(Files.readAllLines(Path.of(args[0]), StandardCharsets.UTF_8));
        System.out.printf("PASS: %d settings checks and %d synthetic contract fixtures%n", configs, fixtures);
    }

    static int verifySettings() {
        require("127.0.0.1".equals(new DataflowSettings("local-demo", 18089, ORIGIN)
                .httpAddress().getHostAddress()), "loopback address");
        require(new DataflowSettings("local-demo", 18099, "http://127.0.0.1:18098").httpPort() == 18099,
                "documented fallback");
        expectInvalid(() -> new DataflowSettings(null, 18089, ORIGIN));
        expectInvalid(() -> new DataflowSettings("local-demo", null, ORIGIN));
        expectInvalid(() -> new DataflowSettings("local-demo", 18089, null));
        expectInvalid(() -> new DataflowSettings("local-demo", 8088, ORIGIN));
        expectInvalid(() -> new DataflowSettings("local-demo", 18089, "https://example.invalid"));
        return 7;
    }

    static int verifyFixtures(List<String> rows) {
        require(rows.size() == 10, "expected one header and nine fixture rows");
        for (String row : rows.subList(1, rows.size())) {
            var c = row.split(",", -1);
            require(c.length == 9 && c[0].startsWith("SYNTHETIC-"), "synthetic fixture format");
            require(c[8].equals(outcome(c)), c[0]);
        }
        return rows.size() - 1;
    }

    private static String outcome(String[] c) {
        PreviewQuery query;
        try {
            query = new PreviewQuery(id(c[3]), LocalDate.parse(c[6]), null, null, null);
        } catch (IllegalArgumentException invalid) {
            return "INVALID_CONTRACT";
        }

        // Fixture authority is supplied by the test, never by the DTO or a browser request.
        var allowed = new StudentContext(id("student-demo"), id("case-demo"), id("term-demo"),
                id("school-demo"), id("company-demo"));
        if (!c[1].equals("GATEWAY")) return denied("SERVICE_DENIED", "DF_PERMISSION_DENIED");
        if (!allowed.subjectId().equals(id(c[2])) || !allowed.caseId().equals(query.caseId())
                || !allowed.enterpriseId().equals(id(c[4])) || !c[5].equals("assignment-demo")) {
            return denied("SCOPE_DENIED", "DF_PERMISSION_DENIED");
        }

        var status = CoverageStatus.valueOf(c[7]);
        var summary = new SourceOverview(status, null, null, null);
        var response = new PreviewResponse(query.caseId(), query.weekStart(), 0,
                new Versions(0, 0, 0, "contract-only", 0, List.of()),
                new Coverage(summary.status(), CoverageStatus.UNKNOWN),
                new Counters(0, 0, 0, 0, 0, 0, 0, 0, 0),
                List.of(), List.of(), List.of(), List.of(), null, List.of());
        require(response.caseId().equals(allowed.caseId()) && response.works().isEmpty(), c[0]);
        require(response.coverage().A() == status && response.coverage().B() == CoverageStatus.UNKNOWN
                && summary.lastSuccessfulProcessingAt() == null, "coverage/timestamps independent");
        return "ACCEPT";
    }

    private static String denied(String outcome, String errorCode) {
        var envelope = new DataflowErrorResponse(new DataflowErrorResponse.ErrorDetails(
                errorCode, "Synthetic scope denied", DataflowErrorResponse.SourceSystem.DATAFLOW,
                null, List.of(), id("correlation-demo"), false));
        require(!envelope.error().retryable() && envelope.error().correlationId() != null, "typed error");
        return outcome;
    }

    private static UUID id(String syntheticName) {
        return UUID.nameUUIDFromBytes(syntheticName.getBytes(StandardCharsets.UTF_8));
    }

    private static void expectInvalid(Runnable action) {
        try {
            action.run();
        } catch (IllegalArgumentException expected) {
            return;
        }
        throw new AssertionError("Invalid config was accepted");
    }

    private static void require(boolean condition, String failure) {
        if (!condition) throw new AssertionError(failure);
    }
}
