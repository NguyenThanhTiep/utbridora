package vn.utbridora.auth.partner;
import java.util.Set;import jakarta.servlet.http.HttpServletRequest;import org.springframework.http.HttpStatus;import org.springframework.security.core.Authentication;import org.springframework.web.bind.annotation.*;
import static vn.utbridora.auth.partner.PartnerJson.*;import static vn.utbridora.auth.partner.PartnerController.retry;import static vn.utbridora.auth.operations.WorkflowValues.failure;
@RestController @RequestMapping("/api/v1")
public class PublicationCampaignController {
    private final PublicationCampaigns campaigns;private final PartnerErrors errors;
    public PublicationCampaignController(PublicationCampaigns c,PartnerErrors e){campaigns=c;errors=e;}
    @ExceptionHandler(vn.utbridora.auth.operations.OperationFailure.class)
    public org.springframework.http.ResponseEntity<?> handleFailure(vn.utbridora.auth.operations.OperationFailure error,HttpServletRequest request){return errors.failure(error,request);}
    private static void noQuery(HttpServletRequest r){PartnerQuery.parse(r,Set.of());}
    private static String org(HttpServletRequest r,String path){String header=uuid(r.getHeader("X-Organization-Id"));if(!header.equals(uuid(path)))throw failure(400,"INVALID_REQUEST");return header;}
    @PostMapping("/admin/partner-publication-campaigns")@ResponseStatus(HttpStatus.CREATED)public Object create(Authentication a,HttpServletRequest r,@RequestHeader("Idempotency-Key")String key,@RequestBody String body){noQuery(r);return retry(()->campaigns.create(a,key,input(body,"CampaignInput")));}
    @PostMapping("/admin/partner-publication-campaigns/{id}/commands")public Object command(Authentication a,HttpServletRequest r,@PathVariable String id,@RequestHeader("Idempotency-Key")String key,@RequestBody String body){noQuery(r);return retry(()->campaigns.command(a,uuid(id),key,input(body,"CampaignCommand")));}
    @GetMapping("/admin/partner-publication-campaigns/{id}/candidates")public Object candidates(Authentication a,HttpServletRequest r,@PathVariable String id){var q=PartnerQuery.parse(r,PartnerQuery.PAGE);return campaigns.candidates(a,uuid(id),q.page(),q.size());}
    @PostMapping("/admin/partner-publication-campaigns/{id}/invitations")@ResponseStatus(HttpStatus.ACCEPTED)public Object queue(Authentication a,HttpServletRequest r,@PathVariable String id,@RequestHeader("Idempotency-Key")String key,@RequestBody String body){noQuery(r);return retry(()->campaigns.queue(a,uuid(id),key,input(body,"InvitationQueue")));}
    @GetMapping("/admin/partner-publication-campaigns/{id}/summary")public Object summary(Authentication a,HttpServletRequest r,@PathVariable String id){noQuery(r);return campaigns.summary(a,uuid(id));}
    @GetMapping("/organizations/{org}/partner-publication-invitations")public Object own(Authentication a,HttpServletRequest r,@PathVariable String org){var q=PartnerQuery.parse(r,PartnerQuery.PAGE);return campaigns.own(a,org(r,org),q.page(),q.size());}
    @GetMapping("/organizations/{org}/partner-publication-invitations/{id}")public Object invitation(Authentication a,HttpServletRequest r,@PathVariable String org,@PathVariable String id){noQuery(r);return campaigns.read(a,org(r,org),uuid(id));}
    @PostMapping("/organizations/{org}/partner-publication-invitations/{id}/response")public Object response(Authentication a,HttpServletRequest r,@PathVariable String org,@PathVariable String id,@RequestHeader("Idempotency-Key")String key,@RequestBody String body){noQuery(r);return retry(()->campaigns.respond(a,org(r,org),uuid(id),key,input(body,"InvitationResponse")));}
}
