package vn.utbridora.auth.partner;

import java.io.IOException;import java.nio.ByteBuffer;import java.util.*;import jakarta.servlet.http.*;
import org.springframework.http.*;import org.springframework.security.core.Authentication;import org.springframework.web.bind.annotation.*;
import vn.utbridora.auth.files.FileService;
import static vn.utbridora.auth.partner.PartnerJson.*;
import static vn.utbridora.auth.operations.WorkflowValues.failure;

@RestController @RequestMapping("/api/v1")
public class PartnerController {
    private final PartnerProfiles profiles;private final PartnerReferences references;private final PartnerErrors errors;
    public PartnerController(PartnerProfiles p,PartnerReferences r,PartnerErrors e){profiles=p;references=r;errors=e;}
    @ExceptionHandler(vn.utbridora.auth.operations.OperationFailure.class)
    public ResponseEntity<?> handleFailure(vn.utbridora.auth.operations.OperationFailure error,HttpServletRequest request){return errors.failure(error,request);}
    private static String workspace(HttpServletRequest r,String org){String v=uuid(r.getHeader("X-Organization-Id"));if(org!=null&&!v.equals(uuid(org)))throw failure(400,"INVALID_REQUEST");return v;}
    private static void self(HttpServletRequest r){if(r.getHeader("X-Organization-Id")!=null)throw failure(400,"INVALID_REQUEST");}
    private static void noQuery(HttpServletRequest r){PartnerQuery.parse(r,Set.of());}
    @GetMapping("/partner-discovery/eligibility")public Object eligibility(Authentication a,HttpServletRequest r){self(r);noQuery(r);return profiles.eligibility(a);}
    @GetMapping("/partner-discovery/references")public Object discoveryReferences(Authentication a,HttpServletRequest r){self(r);profiles.ready();var q=PartnerQuery.parse(r,PartnerQuery.REFERENCE);return references.read(a,null,true,q.values().get("kind"),q.values().get("namespace"),q.page(),q.size());}
    @GetMapping("/partner-discovery")public Object discovery(Authentication a,HttpServletRequest r){self(r);var q=PartnerQuery.parse(r,PartnerQuery.DIRECTORY);return profiles.list(a,null,true,q.values(),q.page(),q.size());}
    @GetMapping("/partner-discovery/{org}")public Object discoveryDetail(Authentication a,HttpServletRequest r,@PathVariable String org){self(r);noQuery(r);return profiles.detail(a,null,uuid(org),true,true);}
    @GetMapping("/partner-directory")public Object full(Authentication a,HttpServletRequest r){String org=workspace(r,null);var q=PartnerQuery.parse(r,PartnerQuery.DIRECTORY);return profiles.list(a,org,false,q.values(),q.page(),q.size());}
    @GetMapping("/partner-directory/{org}")public Object fullDetail(Authentication a,HttpServletRequest r,@PathVariable String org){noQuery(r);return profiles.detail(a,workspace(r,null),uuid(org),false,true);}
    @GetMapping("/organizations/{org}/partner-profile/audiences")public Object own(Authentication a,HttpServletRequest r,@PathVariable String org){noQuery(r);return profiles.own(a,workspace(r,org),false);}
    @PostMapping("/organizations/{org}/partner-profile/audience-preview")public Object preview(Authentication a,HttpServletRequest r,@PathVariable String org,@RequestBody String body){noQuery(r);return retry(()->profiles.preview(a,workspace(r,org),input(body,"PreviewInput")));}
    @PostMapping("/organizations/{org}/partner-profile/publications")public Object publish(Authentication a,HttpServletRequest r,@PathVariable String org,@RequestHeader("Idempotency-Key")String key,@RequestBody String body){noQuery(r);return retry(()->profiles.confirm(a,workspace(r,org),key,input(body,"PublishInput"),true));}
    @PutMapping("/organizations/{org}/partner-profile/audience-releases")public Object releases(Authentication a,HttpServletRequest r,@PathVariable String org,@RequestHeader("Idempotency-Key")String key,@RequestBody String body){noQuery(r);return retry(()->profiles.confirm(a,workspace(r,org),key,input(body,"ReleaseInput"),false));}
    @PostMapping("/organizations/{org}/partner-profile/audience-releases/withdraw")public Object withdraw(Authentication a,HttpServletRequest r,@PathVariable String org,@RequestHeader("Idempotency-Key")String key,@RequestBody String body){noQuery(r);return retry(()->profiles.withdraw(a,workspace(r,org),key,input(body,"WithdrawInput"),false));}
    @PostMapping("/organizations/{org}/partner-profile/unpublish-all")public Object unpublish(Authentication a,HttpServletRequest r,@PathVariable String org,@RequestHeader("Idempotency-Key")String key,@RequestBody String body){noQuery(r);return retry(()->profiles.withdraw(a,workspace(r,org),key,input(body,"UnpublishInput"),true));}
    @GetMapping("/partner-media/{mode}/{org}/{version}/{slot}")public void media(Authentication a,HttpServletRequest r,HttpServletResponse response,@PathVariable String mode,@PathVariable String org,@PathVariable String version,@PathVariable String slot)throws IOException{
        noQuery(r);if(!Set.of("verified","discovery").contains(mode)||!Set.of("LOGO","COVER").contains(slot)||!version.matches("[1-9][0-9]{0,15}"))throw failure(400,"INVALID_REQUEST");boolean early=mode.equals("discovery");if(early)self(r);String workspace=early?null:workspace(r,null);long pub;try{pub=Long.parseLong(version);if(pub>9007199254740991L)throw new NumberFormatException();}catch(NumberFormatException invalid){throw failure(400,"INVALID_REQUEST");}
        writeMedia(r,response,profiles.mediaDownload(a,workspace,uuid(org),pub,slot,early,r.getHeader("Range")));
    }
    @GetMapping("/partner-media/workspace/{org}/logo")
    public void workspaceLogo(Authentication auth,HttpServletRequest request,HttpServletResponse response,@PathVariable String org)throws IOException{
        noQuery(request);
        writeMedia(request,response,profiles.workspaceLogo(auth,workspace(request,org)));
    }
    private static void writeMedia(HttpServletRequest request,HttpServletResponse response,FileService.Download download)throws IOException{
        try(var d=download){response.setStatus(d.partial()?206:200);response.setContentType(d.file().contentType());response.setContentLengthLong(d.length());response.setHeader("Accept-Ranges","bytes");response.setHeader("Content-Disposition","inline");if(d.partial())response.setHeader("Content-Range","bytes "+d.start()+"-"+(d.start()+d.length()-1)+"/"+d.file().sizeBytes());if(!request.getMethod().equals("HEAD")){var output=response.getOutputStream();var buffer=ByteBuffer.allocate(8192);long remaining=d.length();while(remaining>0){buffer.clear();buffer.limit((int)Math.min(buffer.capacity(),remaining));int n=d.channel().read(buffer);if(n<0)throw new IOException("Private media ended early");output.write(buffer.array(),0,n);remaining-=n;}}}
    }
    // Baseline wire shapes are retained; these aliases share current authority/release/rate guards.
    @PostMapping("/organizations/{org}/partner-profile")@ResponseStatus(HttpStatus.CREATED)public Object create(Authentication a,HttpServletRequest r,@PathVariable String org,@RequestHeader("Idempotency-Key")String key,@RequestBody String body){noQuery(r);input(body,"Empty");return retry(()->profiles.create(a,workspace(r,org),key));}
    @GetMapping("/organizations/{org}/partner-profile")public Object legacyOwn(Authentication a,HttpServletRequest r,@PathVariable String org){noQuery(r);return profiles.own(a,workspace(r,org),true);}
    @PutMapping("/organizations/{org}/partner-profile/draft")public Object save(Authentication a,HttpServletRequest r,@PathVariable String org,@RequestHeader("Idempotency-Key")String key,@RequestBody String body){noQuery(r);return retry(()->profiles.save(a,workspace(r,org),key,input(body,"NetProfileDraftInput")));}
    @PostMapping("/organizations/{org}/partner-profile/preview")public Object legacyPreview(Authentication a,HttpServletRequest r,@PathVariable String org,@RequestBody String body){noQuery(r);return profiles.legacyPreview(a,workspace(r,org),input(body,"NetVersion"));}
    @PostMapping("/organizations/{org}/partner-profile/publish")public Object legacyPublish(Authentication a,HttpServletRequest r,@PathVariable String org,@RequestHeader("Idempotency-Key")String key,@RequestBody String body){noQuery(r);return retry(()->profiles.legacyCommand(a,workspace(r,org),key,input(body,"NetPublish"),true));}
    @PostMapping("/organizations/{org}/partner-profile/unpublish")public Object legacyUnpublish(Authentication a,HttpServletRequest r,@PathVariable String org,@RequestHeader("Idempotency-Key")String key,@RequestBody String body){noQuery(r);return retry(()->profiles.legacyCommand(a,workspace(r,org),key,input(body,"NetVersion"),false));}
    @GetMapping("/partners")@SuppressWarnings("unchecked")public Object legacyList(Authentication a,HttpServletRequest r){String org=workspace(r,null);var q=PartnerQuery.parse(r,PartnerQuery.DIRECTORY);var page=profiles.list(a,org,false,q.values(),q.page(),q.size());return obj("content",((List<Map<String,Object>>)page.get("items")).stream().map(profiles::legacyProjection).toList(),"page",q.page(),"size",q.size(),"totalElements",page.get("totalElements"),"totalPages",((Number)page.get("totalElements")).longValue()==0?0:(((Number)page.get("totalElements")).longValue()+q.size()-1)/q.size());}
    @GetMapping("/partners/{org}")public Object legacyDetail(Authentication a,HttpServletRequest r,@PathVariable String org){noQuery(r);return profiles.legacyProjection(profiles.detail(a,workspace(r,null),uuid(org),false,true));}
    @GetMapping("/partner-references")public Object legacyReferences(Authentication a,HttpServletRequest r){String org=workspace(r,null);profiles.ready();var q=PartnerQuery.parse(r,PartnerQuery.REFERENCE);var page=references.read(a,org,false,q.values().get("kind"),q.values().get("namespace"),q.page(),q.size());return obj("content",page.get("items"),"page",q.page(),"size",q.size(),"totalElements",page.get("totalElements"),"totalPages",(((Number)page.get("totalElements")).longValue()+q.size()-1)/q.size());}
    public static <T>T retry(java.util.function.Supplier<T> work){for(int n=0;n<3;n++)try{return work.get();}catch(org.springframework.dao.PessimisticLockingFailureException e){if(n==2)throw failure(503,"RETRYABLE_CONFLICT");}catch(vn.utbridora.auth.operations.OperationFailure e){if(!e.code.equals("TRANSIENT_FAILURE"))throw e;if(n==2)throw failure(503,"RETRYABLE_CONFLICT");}throw new IllegalStateException();}
}
