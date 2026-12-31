package vn.utbridora.dataflow.confirmation;
import org.junit.jupiter.api.TestInfo;import java.util.*;import vn.utbridora.dataflow.ingestion.*;import vn.utbridora.dataflow.persistence.*;
/** Reuses the original acceptance input builders without inheriting or recounting its tests. */
public final class G5R1ConfirmationFixture implements AutoCloseable {
 private final G5ConfirmationMySqlIT f=new G5ConfirmationMySqlIT();private Map<String,Object> expected,proposal;
 public static void configure()throws Exception{G5Scenario.configure();}
 public G5R1ConfirmationFixture(TestInfo info)throws Exception{f.setup(info);f.data.golden();expected=f.vector();proposal=f.plan();}
 public G5Scenario data(){return f.data;}public G5AuthorityScenario authority(){return f.authority;}public ConfirmationService service(){return f.service;}public IngestionJson json(){return f.json;}
 public byte[] previewBody(){return f.body("PREVIEW",expected,proposal,null);}public byte[] confirmBody(ConfirmationContracts.Projection projection){return f.body("CONFIRM",expected,proposal,projection);}public Map<String,Object> durable(){return f.durable();}
 @Override public void close(){f.close();}
}
