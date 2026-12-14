package vn.utbridora.auth.modules.internship.api;

import java.util.UUID;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import vn.utbridora.auth.modules.internship.infrastructure.*;

@RestController
@RequestMapping("/api/v1/t3/case-directory")
public class CaseDirectoryController {
    private final CaseDirectory service;
    public CaseDirectoryController(CaseDirectory service) {this.service=service;}
    @ModelAttribute void privateResponse(jakarta.servlet.http.HttpServletResponse response) {response.setHeader("Cache-Control","private, no-store");}
    @GetMapping public WorkspaceRuntime.Page<CaseDirectory.Item> read(Authentication auth,@RequestParam UUID termId,
        @RequestParam String mode,@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="25") int size) {
        return service.read(auth,termId,mode,page,size);
    }
    @GetMapping("/{caseId}/coordination-owners") public java.util.List<CaseDirectory.Owner> owners(Authentication auth,@PathVariable UUID caseId) {return service.owners(auth,caseId);}
}
