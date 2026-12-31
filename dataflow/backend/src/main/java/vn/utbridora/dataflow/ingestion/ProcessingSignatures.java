package vn.utbridora.dataflow.ingestion;

import java.util.Objects;
import java.util.regex.Pattern;

/** Separates the S10 projection template from the quality result identity; legacy rules keep their exact identity. */
public final class ProcessingSignatures {
    private static final Pattern COMPOSITE = Pattern.compile("^(dq-v[1-9][0-9]*)\\+projection-v[1-9][0-9]*$");
    private ProcessingSignatures() {}

    public static String qualityRule(String rootRule) {
        Objects.requireNonNull(rootRule);
        var match = COMPOSITE.matcher(rootRule);
        return match.matches() ? match.group(1) : rootRule;
    }

    public static String current(String normalization, String rootRule, long mappingVersion) {
        if (normalization == null || normalization.isBlank() || mappingVersion < 1) {
            throw new IllegalArgumentException("Current normalization and mapping version required");
        }
        return normalization + ":" + qualityRule(rootRule) + ":m" + mappingVersion + ":g4b-v3";
    }
}
