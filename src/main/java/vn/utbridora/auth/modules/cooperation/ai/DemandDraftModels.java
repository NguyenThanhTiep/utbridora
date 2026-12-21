package vn.utbridora.auth.modules.cooperation.ai;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import vn.utbridora.auth.modules.cooperation.domain.DemandModels.SkillCriterion;

public final class DemandDraftModels {
    private DemandDraftModels() {}
    public record Scope(String schoolOrgId, String termId, String academicCatalogVersion,
                        String taxonomyVersion, String demandId, Long expectedVersion) {}
    public record Request(Scope scope, String description) {}
    public record ContextCheck(Scope scope, String contextVersion) {}
    public record Response(String mode, String status, String contextVersion, Map<String,String> fields,
                           List<SkillCriterion> required, List<SkillCriterion> preferred, List<String> majorCodes,
                           Integer durationWeeks, BigDecimal supportVndPerMonth,
                           List<String> missing, List<String> conflicts, List<String> notices) {}
}
