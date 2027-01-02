package vn.utbridora.auth.ai;

import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

/** Local safety policy, not a claim about a provider's quota. Never render this bean (contains a secret). */
@Component
public final class AiConnectionSettings {
    final boolean cloudEnabled, ollamaEnabled;
    final String provider, apiKey, geminiModel, ollamaModel, ollamaBaseUrl, project;
    final int chainMs, geminiMs, ollamaMeasuredMs, maxInputBytes, maxResponseBytes, maxOutputTokens;
    final int userRpm, projectRpm, projectRpd, modelRpm, modelRpd, concurrent, dedupSeconds;
    final long projectUnits, modelUnits;

    public AiConnectionSettings(Environment e) {
        cloudEnabled = e.getProperty("app.ai.external-llm-enabled", Boolean.class, false);
        provider = e.getProperty("app.ai.task-planner.provider", "gemini").trim();
        apiKey = e.getProperty("app.ai.task-planner.gemini-api-key", "").trim();
        geminiModel = e.getProperty("app.ai.task-planner.gemini-model", "").trim();
        ollamaModel = e.getProperty("app.ai.task-planner.ollama-model", "").trim();
        ollamaBaseUrl = e.getProperty("app.ai.task-planner.ollama-base-url", "").replaceAll("/+$", "");
        ollamaEnabled = e.getProperty("app.ai.connection.ollama-enabled", Boolean.class, false);
        project = e.getProperty("app.ai.connection.project", "default");
        chainMs = bound(e.getProperty("app.ai.task-planner.timeout-ms", Integer.class, 20000), 1, 20000);
        geminiMs = bound(number(e, "gemini-timeout-ms", 12000), 1, chainMs);
        ollamaMeasuredMs = number(e, "ollama-measured-ms", 0);
        maxInputBytes = bound(number(e, "max-input-bytes", 32768), 1, 131072);
        maxResponseBytes = bound(number(e, "max-response-bytes", 131072), 1, 1048576);
        maxOutputTokens = bound(number(e, "max-output-tokens", 2048), 1, 8192);
        userRpm = bound(number(e, "user-rpm", 15), 1, 15);
        // Zero means unconfigured: fail closed until the operator verifies the real project/model budget.
        projectRpm = number(e, "project-rpm", 0);
        projectRpd = number(e, "project-rpd", 0);
        modelRpm = number(e, "model-rpm", 0);
        modelRpd = number(e, "model-rpd", 0);
        projectUnits = e.getProperty("app.ai.connection.project-token-units-per-minute", Long.class, 0L);
        modelUnits = e.getProperty("app.ai.connection.model-token-units-per-minute", Long.class, 0L);
        concurrent = bound(number(e, "max-concurrent", 6), 1, 6);
        dedupSeconds = bound(number(e, "dedup-seconds", 30), 1, 300);
    }

    private static int number(Environment e, String key, int fallback) {
        return e.getProperty("app.ai.connection." + key, Integer.class, fallback);
    }
    private static int bound(int value, int min, int max) { return Math.max(min, Math.min(max, value)); }
    boolean budgetConfigured() {
        return projectRpm > 0 && projectRpd > 0 && modelRpm > 0 && modelRpd > 0 && projectUnits > 0 && modelUnits > 0;
    }
    static boolean validModel(String model) { return model.matches("[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}") && !model.contains(".."); }
    boolean geminiReady() { return cloudEnabled && !apiKey.isBlank() && validModel(geminiModel) && !geminiModel.contains("/"); }
    boolean ollamaReady() {
        if (!ollamaEnabled || !validModel(ollamaModel) || ollamaMeasuredMs <= 0 || ollamaMeasuredMs >= chainMs) return false;
        try {
            var uri = java.net.URI.create(ollamaBaseUrl);
            return ("http".equals(uri.getScheme()) || "https".equals(uri.getScheme())) && uri.getHost() != null && uri.getUserInfo() == null
                && uri.getRawQuery() == null && uri.getRawFragment() == null && uri.getPort() <= 65535;
        } catch (IllegalArgumentException e) { return false; }
    }
}
