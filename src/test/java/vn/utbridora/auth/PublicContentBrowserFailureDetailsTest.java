package vn.utbridora.auth;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import static org.junit.jupiter.api.Assertions.*;

class PublicContentBrowserFailureDetailsTest {
    @TempDir Path output;

    @Test
    void reportsPlaywrightFailureSummaryAndCase() throws Exception {
        Files.writeString(output.resolve("qa-public-content-browser.xml"), """
            <testsuites tests="2" failures="1" errors="0" skipped="0">
              <testsuite><testcase name="PC-09 draft survives refresh">
                <failure message="draft detail was not visible after reload"/>
              </testcase></testsuite>
            </testsuites>
            """);

        String details = PublicContentIT.browserFailureDetails(output);

        assertTrue(details.contains("tests=2, failures=1, errors=0, skipped=0"));
        assertTrue(details.contains("Failed case: PC-09 draft survives refresh"));
        assertTrue(details.contains("draft detail was not visible after reload"));
    }

    @Test
    void includesOnlyTheLastTwentyFiveRunnerLinesAndRedactsSecrets() throws Exception {
        var lines = IntStream.rangeClosed(1, 30).mapToObj(i -> "runner line " + i).toList();
        lines = new java.util.ArrayList<>(lines);
        lines.set(29, "token=do-not-leak");
        Files.write(output.resolve("qa-public-content-browser.log"), lines);

        String details = PublicContentIT.browserFailureDetails(output);

        assertFalse(details.contains("runner line 5"));
        assertTrue(details.contains("runner line 6"));
        assertTrue(details.contains("runner line 29"));
        assertTrue(details.contains("[sensitive runner line omitted]"));
        assertFalse(details.contains("do-not-leak"));
    }
}
