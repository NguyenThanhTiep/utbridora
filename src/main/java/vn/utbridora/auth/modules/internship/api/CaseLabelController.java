package vn.utbridora.auth.modules.internship.api;

import java.util.*;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import vn.utbridora.auth.modules.internship.infrastructure.CaseLabels;

@RestController
@RequestMapping("/api/v1/t3/case-labels")
public class CaseLabelController {
    private final CaseLabels labels;
    public CaseLabelController(CaseLabels labels) {this.labels=labels;}
    @GetMapping public List<CaseLabels.Label> read(Authentication actor,@RequestParam List<UUID> caseIds) {
        return labels.read(actor,caseIds);
    }
}
