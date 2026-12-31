package vn.utbridora.dataflow.confirmation;
import org.junit.jupiter.params.ParameterizedTest;import org.junit.jupiter.params.provider.ValueSource;import org.springframework.test.util.ReflectionTestUtils;import vn.utbridora.dataflow.ingestion.IngestionJson;import static org.junit.jupiter.api.Assertions.*;
class G5ProofContractTest {
 final IngestionJson json=new IngestionJson();
 @ParameterizedTest @ValueSource(strings={"0","1","9007199254740991"})void exactNonNegativeSafeVersionsAccepted(String number){assertEquals(true,ReflectionTestUtils.invokeMethod(ConfirmationAuthority.class,"validVersion",json.tree(number.getBytes(java.nio.charset.StandardCharsets.UTF_8))));}
 @ParameterizedTest @ValueSource(strings={"-1","9007199254740992","99999999999999999999999999999999999","1.0","1e0","true","null","\"1\""})void malformedOrUnsafeVersionsFailClosed(String number){assertEquals(false,ReflectionTestUtils.invokeMethod(ConfirmationAuthority.class,"validVersion",json.tree(number.getBytes(java.nio.charset.StandardCharsets.UTF_8))));}
}
