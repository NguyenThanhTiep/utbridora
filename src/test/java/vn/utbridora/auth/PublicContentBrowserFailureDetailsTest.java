package vn.utbridora.auth;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashMap;
import java.util.List;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import static org.junit.jupiter.api.Assertions.*;

class PublicContentBrowserFailureDetailsTest {
    @TempDir Path output;

    @Test
    void preservesLinuxBrowserCacheWithoutExplicitPlaywrightPath() throws Exception {
        var environment = new HashMap<String, String>();
        environment.put("XDG_CACHE_HOME", "/ci/cache");
        PublicContentIT.configureBrowserEnvironment(environment, output, "5177", 8080,
            "admin@example.test", "synthetic-password", "{}");
        assertEquals("/ci/cache", environment.get("XDG_CACHE_HOME"));
    }

    @Test
    void invokesPlaywrightWithNodeDirectlyOnWindowsAndLinux() {
        assertEquals(List.of("node.exe", "node_modules/@playwright/test/cli.js", "test",
            "--config=playwright.public-content.config.ts"), PublicContentIT.publicContentBrowserCommand("Windows 11"));
        assertEquals(List.of("node", "node_modules/@playwright/test/cli.js", "test",
            "--config=playwright.public-content.config.ts"), PublicContentIT.publicContentBrowserCommand("Linux"));
    }

    @Test
    void usesWorkspaceCachesAndPreservesHomeAndInstalledBrowserPath() throws Exception {
        var environment = new HashMap<String, String>();
        environment.put("HOME", "/root");
        environment.put("PLAYWRIGHT_BROWSERS_PATH", "/ms-playwright");

        PublicContentIT.configureBrowserEnvironment(environment, output, "5177", 8080,
            "admin@example.test", "synthetic-password", "{}");

        Path cache = Path.of(environment.get("npm_config_cache"));
        assertEquals(cache.toString(), environment.get("NPM_CONFIG_CACHE"));
        assertTrue(cache.startsWith(output.toAbsolutePath()));
        assertTrue(Files.isDirectory(cache));
        assertTrue(Files.isWritable(cache));
        assertNotEquals(Path.of("/root/.npm"), cache);
        assertEquals("false", environment.get("npm_config_update_notifier"));
        assertEquals("false", environment.get("npm_config_audit"));
        assertEquals("false", environment.get("npm_config_fund"));
        assertTrue(Path.of(environment.get("TMPDIR")).startsWith(output.toAbsolutePath()));
        org.junit.jupiter.api.Assertions.assertFalse(environment.containsKey("XDG_CACHE_HOME"));
        assertTrue(Path.of(environment.get("XDG_CONFIG_HOME")).startsWith(output.toAbsolutePath()));
        assertEquals("/root", environment.get("HOME"));
        assertEquals("/ms-playwright", environment.get("PLAYWRIGHT_BROWSERS_PATH"));
    }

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
