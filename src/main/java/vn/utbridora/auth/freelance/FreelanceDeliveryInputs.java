package vn.utbridora.auth.freelance;

import java.util.*;
import static vn.utbridora.auth.operations.WorkflowValues.failure;
import static vn.utbridora.auth.freelance.FreelanceInputs.*;

public final class FreelanceDeliveryInputs {
 private FreelanceDeliveryInputs(){}
 public record Deliver(Long expectedVersion,Map<String,Object> artifact){public Deliver{ver(expectedVersion);artifact=vn.utbridora.auth.screening.ScreeningInputs.answer(artifact);if("TEXT".equals(artifact.get("kind")))throw failure(400,"SCHEMA_VALIDATION");}}
 public record Review(Long expectedVersion,UUID deliveryId,String decision,String comment){public Review{ver(expectedVersion);if(deliveryId==null||decision==null||!Set.of("ACCEPT","REQUEST_REVISION").contains(decision))throw failure(400,"SCHEMA_VALIDATION");comment=text(comment,2000);}}
 public record Resume(Long expectedVersion,String reasonCode){public Resume{ver(expectedVersion);reasonCode=code(reasonCode);}}
 public record Cancel(Long expectedVersion,String reasonCode,String detail){public Cancel{ver(expectedVersion);reasonCode=code(reasonCode);detail=text(detail,2000);}}
 public record Decide(Long expectedVersion,String decision,String decisionRef,String comment){public Decide{ver(expectedVersion);if(decision==null||!Set.of("ACCEPT_CANCEL","REJECT_CANCEL").contains(decision))throw failure(400,"SCHEMA_VALIDATION");decisionRef=text(decisionRef,120);comment=text(comment,2000);}}
}
