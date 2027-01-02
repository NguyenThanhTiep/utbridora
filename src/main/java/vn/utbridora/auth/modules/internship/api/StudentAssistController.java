package vn.utbridora.auth.modules.internship.api;

import java.time.LocalDate;
import java.util.UUID;
import org.springframework.http.*;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.format.annotation.DateTimeFormat;
import vn.utbridora.auth.modules.internship.ai.StudentChecklist;
import vn.utbridora.auth.modules.internship.infrastructure.InternshipNextActions;

@RestController @RequestMapping("/api/v1/t3/cases/{caseId}")
public class StudentAssistController {
    private final StudentChecklist checklist;private final InternshipNextActions actions;
    public StudentAssistController(StudentChecklist checklist,InternshipNextActions actions){this.checklist=checklist;this.actions=actions;}
    @PostMapping("/tasks/{taskId}/checklist-draft") public ResponseEntity<?> checklist(Authentication auth,@PathVariable UUID caseId,@PathVariable UUID taskId,@RequestBody StudentChecklist.Request input){return fresh(checklist.draft(auth,caseId,taskId,input));}
    @GetMapping("/next-actions") public ResponseEntity<?> actions(Authentication auth,@PathVariable UUID caseId,@RequestParam(required=false) @DateTimeFormat(iso=DateTimeFormat.ISO.DATE) LocalDate weekStart){return fresh(actions.advise(auth,caseId,weekStart));}
    @GetMapping("/next-actions/resolve") public ResponseEntity<?> resolve(Authentication auth,@PathVariable UUID caseId,@RequestParam(required=false) @DateTimeFormat(iso=DateTimeFormat.ISO.DATE) LocalDate weekStart,@RequestParam String key,@RequestParam String version){return fresh(actions.resolve(auth,caseId,weekStart,key,version));}
    private static ResponseEntity<?> fresh(Object value){return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(value);}
}
