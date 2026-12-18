package vn.utbridora.auth.modules.internship.api;

import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import vn.utbridora.auth.modules.internship.infrastructure.StudentCasesRuntime;
import vn.utbridora.auth.modules.internship.infrastructure.WorkspaceRuntime;

@RestController
@RequestMapping("/api/v1/t3/me/cases")
public class StudentCasesController {
    private final StudentCasesRuntime runtime;
    public StudentCasesController(StudentCasesRuntime runtime) { this.runtime=runtime; }
    @GetMapping
    public WorkspaceRuntime.Page<StudentCasesRuntime.StudentCase> list(Authentication actor,
        @RequestParam(defaultValue="0") int page, @RequestParam(defaultValue="25") int size) {
        return runtime.list(actor,page,size);
    }
}
