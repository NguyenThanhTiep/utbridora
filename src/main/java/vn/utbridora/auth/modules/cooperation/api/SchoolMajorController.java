package vn.utbridora.auth.modules.cooperation.api;

import java.util.List;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import vn.utbridora.auth.authorization.SchoolDelegationAccess;
import vn.utbridora.auth.modules.cooperation.domain.DemandFailure;
import vn.utbridora.auth.modules.cooperation.integration.DemandMajorCatalogPort;
import vn.utbridora.auth.modules.cooperation.integration.DemandMajorCatalogPort.MajorEntry;
import vn.utbridora.auth.modules.cooperation.persistence.TermRepository;
import static vn.utbridora.auth.operations.WorkflowValues.*;

@RestController
@RequestMapping("/api/v1/school/terms")
public class SchoolMajorController {
    private final TermRepository terms;
    private final SchoolDelegationAccess scope;
    private final ObjectProvider<DemandMajorCatalogPort> catalogs;

    public SchoolMajorController(TermRepository terms, SchoolDelegationAccess scope, ObjectProvider<DemandMajorCatalogPort> catalogs) {
        this.terms = terms;
        this.scope = scope;
        this.catalogs = catalogs;
    }

    @GetMapping("/{termId}/majors")
    @Transactional(readOnly = true)
    public List<MajorEntry> list(Authentication actor, @RequestHeader("X-Organization-Id") String schoolOrgId, @PathVariable String termId) {
        String school = uuid(schoolOrgId);
        String term = uuid(termId);
        var found = terms.findById(term).orElseThrow(() -> failure(404, "RESOURCE_NOT_FOUND"));
        if (!school.equals(found.schoolOrgId)) throw failure(404, "RESOURCE_NOT_FOUND");
        scope.requireAnyTermAccess(actor, school, term);
        var source = catalogs.getIfAvailable();
        if (source == null) throw new DemandFailure(503, "DEPENDENCY_UNAVAILABLE", "Chưa thể tải danh mục ngành học.");
        return source.readMajors(school, term);
    }
}
