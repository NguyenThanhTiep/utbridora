package vn.utbridora.dataflow.confirmation;
import org.junit.jupiter.params.ParameterizedTest;import org.junit.jupiter.params.provider.ValueSource;import vn.utbridora.dataflow.ingestion.ProcessingSignatures;import static org.junit.jupiter.api.Assertions.*;
class G5ProcessingSignaturesTest {
 @ParameterizedTest @ValueSource(strings={"r1","dq-v1","legacy-rule","dq-v1+projection-v0","dq-v1+projection-other","custom+projection-v1"})void legacyAndUnknownRuleIdentitiesAreUnchanged(String rule){assertEquals("nifi-v1:"+rule+":m1:g4b-v3",ProcessingSignatures.current("nifi-v1",rule,1));}
 @ParameterizedTest @ValueSource(strings={"dq-v1+projection-v1","dq-v1+projection-v2","dq-v1+projection-v999"})void templateVersionDoesNotCreateNewQualityResultIdentity(String rule){assertEquals("nifi-v1:dq-v1:m1:g4b-v3",ProcessingSignatures.current("nifi-v1",rule,1));assertEquals("dq-v1",ProcessingSignatures.qualityRule(rule));}
}
