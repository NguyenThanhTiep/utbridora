package vn.utbridora.auth.ai;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
class Ai04Http400DiagnosticTest {
 @org.junit.jupiter.api.AfterAll static void exportClasspath() throws Exception {String dir=System.getProperty("ai04.receipts.dir");if(dir!=null)java.nio.file.Files.writeString(java.nio.file.Path.of(dir,"diagnostic-classpath.txt"),System.getProperty("java.class.path"));}
 @Test void exactCredentialIsRedacted(){assertEquals("bad [REDACTED] argument",Ai04Http400Probe.safeMessage("bad SYNTHETIC_SECRET_LONG argument","SYNTHETIC_SECRET_LONG"));}
 @Test void queryCredentialsAndEmailAreRedacted(){String s=Ai04Http400Probe.safeMessage("https://example.test?key=synthetic-key&token=synthetic-token contact demo@example.test","");assertFalse(s.contains("synthetic-key"));assertFalse(s.contains("synthetic-token"));assertFalse(s.contains("demo@example.test"));}
 @Test void bearerAndApiKeyShapesAreRedacted(){String s=Ai04Http400Probe.safeMessage("Bearer synthetic_token_value AIzaSyntheticSecretTokenValue","");assertFalse(s.contains("synthetic_token_value"));assertFalse(s.contains("AIza"));}
 @Test void messageHasStrictLengthBound(){assertEquals(1600,Ai04Http400Probe.safeMessage("x".repeat(9000),"").length());}
 @Test void emptyErrorMessageIsSafe(){assertEquals("",Ai04Http400Probe.safeMessage(null,"secret"));}
}
