package vn.utbridora.auth.partner;
import java.util.*;import jakarta.servlet.http.HttpServletRequest;import org.springframework.http.*;import org.springframework.security.core.Authentication;import org.springframework.web.bind.annotation.*;
import static vn.utbridora.auth.partner.PartnerJson.*;import static vn.utbridora.auth.operations.WorkflowValues.failure;
@RestController @RequestMapping("/api/v1") public class PartnerNetworkController {
    private final PartnerConnections connections;private final PartnerRelations relations;private final NetworkReviewCases cases;private final NetworkNotices notices;private final PartnerErrors errors;
    public PartnerNetworkController(PartnerConnections c,PartnerRelations r,NetworkReviewCases rc,NetworkNotices n,PartnerErrors e){connections=c;relations=r;cases=rc;notices=n;errors=e;}
    @ExceptionHandler(vn.utbridora.auth.operations.OperationFailure.class)public ResponseEntity<?> failureHandler(vn.utbridora.auth.operations.OperationFailure e,HttpServletRequest r){return errors.failure(e,r);}
    private static String org(HttpServletRequest r){return uuid(r.getHeader("X-Organization-Id"));}private static void self(HttpServletRequest r){if(r.getHeader("X-Organization-Id")!=null)throw failure(400,"INVALID_REQUEST");}private static void noQuery(HttpServletRequest r){PartnerQuery.parse(r,Set.of());}
    @PostMapping("/connections")@ResponseStatus(HttpStatus.CREATED)public Object send(Authentication a,HttpServletRequest r,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){noQuery(r);return PartnerController.retry(()->connections.send(a,org(r),k,input(b,"NetConnectionSend")));}
    @GetMapping("/connections")public Object list(Authentication a,HttpServletRequest r){var q=PartnerQuery.parse(r,Set.of("page","size","direction","state"));return connections.list(a,org(r),q.values().get("direction"),q.values().get("state"),q.page(),q.size());}
    @GetMapping("/connections/{id}")public Object read(Authentication a,HttpServletRequest r,@PathVariable String id){noQuery(r);return connections.read(a,org(r),uuid(id));}
    @GetMapping("/connections/{id}/parties")public Object connectionParties(Authentication a,HttpServletRequest r,@PathVariable String id){noQuery(r);return connections.parties(a,org(r),uuid(id));}
    @GetMapping("/connections/{id}/history")public Object history(Authentication a,HttpServletRequest r,@PathVariable String id){var q=PartnerQuery.parse(r,PartnerQuery.PAGE);return connections.history(a,org(r),uuid(id),q.page(),q.size());}
    @PostMapping("/connections/{id}/response")public Object response(Authentication a,HttpServletRequest r,@PathVariable String id,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){return connectionCommand(a,r,id,k,b,"RESPONSE","NetConnectionReply");}
    @PostMapping("/connections/{id}/supplements")public Object supplement(Authentication a,HttpServletRequest r,@PathVariable String id,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){return connectionCommand(a,r,id,k,b,"SUPPLEMENT","NetConnectionSupplement");}
    @PostMapping("/connections/{id}/withdraw")public Object withdraw(Authentication a,HttpServletRequest r,@PathVariable String id,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){return connectionCommand(a,r,id,k,b,"WITHDRAW","NetReason");}
    @PostMapping("/connections/{id}/close")public Object close(Authentication a,HttpServletRequest r,@PathVariable String id,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){return connectionCommand(a,r,id,k,b,"CLOSE","NetReason");}
    private Object connectionCommand(Authentication a,HttpServletRequest r,String id,String k,String b,String op,String schema){noQuery(r);return PartnerController.retry(()->connections.command(a,org(r),uuid(id),k,op,input(b,schema)));}
    @GetMapping("/organization-relations/{id}")public Object relation(Authentication a,HttpServletRequest r,@PathVariable String id){noQuery(r);return relations.read(a,org(r),uuid(id));}
    @PostMapping("/review-cases")@ResponseStatus(HttpStatus.CREATED)public Object createCase(Authentication a,HttpServletRequest r,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){self(r);noQuery(r);return PartnerController.retry(()->cases.create(a,k,input(b,"NetReviewDraftCreate")));}
    @GetMapping("/review-cases")public Object caseList(Authentication a,HttpServletRequest r){self(r);var q=PartnerQuery.parse(r,PartnerQuery.PAGE);return cases.list(a,false,null,q.page(),q.size());}
    @GetMapping("/review-cases/{id}")public Object caseRead(Authentication a,HttpServletRequest r,@PathVariable String id){self(r);noQuery(r);return cases.read(a,uuid(id),false);}
    @PutMapping("/review-cases/{id}/draft")public Object caseSave(Authentication a,HttpServletRequest r,@PathVariable String id,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){self(r);noQuery(r);return PartnerController.retry(()->cases.save(a,uuid(id),k,input(b,"NetReviewDraftUpdate"),false));}
    @PostMapping("/review-cases/{id}/submit")public Object caseSubmit(Authentication a,HttpServletRequest r,@PathVariable String id,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){self(r);noQuery(r);return PartnerController.retry(()->cases.save(a,uuid(id),k,input(b,"NetVersion"),true));}
    @PostMapping("/review-cases/{id}/soft-delete")
    public Object caseDiscard(Authentication auth,HttpServletRequest request,@PathVariable String id,
                              @RequestHeader("Idempotency-Key") String key,@RequestBody String body) {
        self(request);
        noQuery(request);
        return PartnerController.retry(() -> cases.deleteDraft(auth,uuid(id),key,input(body,"NetVersion")));
    }
    @PostMapping("/review-cases/{id}/responses")public Object caseResponse(Authentication a,HttpServletRequest r,@PathVariable String id,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){self(r);noQuery(r);return PartnerController.retry(()->cases.respond(a,uuid(id),k,input(b,"NetReviewResponse")));}
    @GetMapping("/review-cases/{id}/entries")public Object caseEntries(Authentication a,HttpServletRequest r,@PathVariable String id){self(r);var q=PartnerQuery.parse(r,PartnerQuery.PAGE);return cases.entries(a,uuid(id),false,q.page(),q.size());}
    @GetMapping("/admin/review-cases")public Object adminCaseList(Authentication a,HttpServletRequest r){self(r);var q=PartnerQuery.parse(r,Set.of("page","size","state"));return cases.list(a,true,q.values().get("state"),q.page(),q.size());}
    @GetMapping("/admin/review-cases/{id}")public Object adminCaseRead(Authentication a,HttpServletRequest r,@PathVariable String id){self(r);noQuery(r);return cases.read(a,uuid(id),true);}
    @GetMapping("/admin/review-cases/{id}/entries")public Object adminCaseEntries(Authentication a,HttpServletRequest r,@PathVariable String id){self(r);var q=PartnerQuery.parse(r,PartnerQuery.PAGE);return cases.entries(a,uuid(id),true,q.page(),q.size());}
    @GetMapping("/admin/review-cases/{id}/parties")public Object adminCaseParties(Authentication a,HttpServletRequest r,@PathVariable String id){self(r);noQuery(r);return cases.parties(a,uuid(id));}
    @PostMapping("/admin/review-cases/{id}/actions")public Object caseAction(Authentication a,HttpServletRequest r,@PathVariable String id,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){self(r);noQuery(r);return PartnerController.retry(()->cases.action(a,uuid(id),k,input(b,"NetReviewAction")));}
    @PostMapping("/admin/review-cases/{id}/assignment")public Object caseAssign(Authentication a,HttpServletRequest r,@PathVariable String id,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){self(r);noQuery(r);return PartnerController.retry(()->cases.assign(a,uuid(id),k,input(b,"NetReviewAssignment")));}
    @GetMapping("/network-notifications")public Object notices(Authentication a,HttpServletRequest r){connections.ready();self(r);var q=PartnerQuery.parse(r,PartnerQuery.PAGE);return notices.list(a,q.page(),q.size());}
    @PostMapping("/network-notifications/{id}/read")public Object noticeRead(Authentication a,HttpServletRequest r,@PathVariable String id,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){connections.ready();self(r);noQuery(r);input(b,"NetEmpty");return PartnerController.retry(()->notices.mark(a,uuid(id),k));}
}
