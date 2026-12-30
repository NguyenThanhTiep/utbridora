package vn.utbridora.dataflow.ingestion;

import tools.jackson.databind.JsonNode;
import java.text.Normalizer;
import java.time.Instant;
import java.time.LocalDate;
import java.util.function.Predicate;
import static vn.utbridora.dataflow.ingestion.IngestionContracts.*;

/** G3 compatibility boundary delegating every row rule to the shared G4A validator. */
public final class CoreRowClassifier {
    public record Decision(String externalId, String revision, String workRef, String title, String status,
                           LocalDate workDate, Instant activity, JsonNode errors, JsonNode warnings) {
        public boolean valid() { return errors.isEmpty(); }
    }
    private final QualityService quality;
    public CoreRowClassifier(IngestionJson json) { quality = new QualityService(json); }
    public Decision classify(JdbcIngestionAuthority.Connection connection, Parsed file, NativeRecord record,
                             Predicate<String> mappedAlias) {
        return classifyCurrent(connection,file,record,alias -> mappedAlias.test(alias)
                ? SourceIdentityService.Outcome.MATCH : SourceIdentityService.Outcome.UNKNOWN);
    }
    public Decision classifyCurrent(JdbcIngestionAuthority.Connection connection, Parsed file, NativeRecord record,
                                    SourceIdentityService.Lookup identities) {
        return quality.validate(connection,file,record,identities).decision();
    }
    static String canonical(String value) {
        String text = Normalizer.normalize(value.replace("\r\n", "\n").replace('\r', '\n'), Normalizer.Form.NFC);
        int start = 0, end = text.length();
        while (start < end && space(text.codePointAt(start))) start += Character.charCount(text.codePointAt(start));
        while (end > start && space(text.codePointBefore(end))) end -= Character.charCount(text.codePointBefore(end));
        return text.substring(start, end);
    }
    private static boolean space(int cp) { return Character.isWhitespace(cp) || Character.isSpaceChar(cp); }
}
