package vn.utbridora.auth.modules.internship.api;

import java.math.BigDecimal;
import java.util.*;
import static vn.utbridora.auth.modules.internship.api.CohortGroupDtos.*;
import static vn.utbridora.auth.modules.internship.api.EvaluationDtos.*;

public final class MentorTemplateDtos {
    private MentorTemplateDtos() {}
    public record Input(UUID caseId, String name, List<RubricCriterion> criteria) {
        public Input {
            required(caseId,"caseId"); name=text(name,160,"name");
            if(criteria==null || criteria.isEmpty() || criteria.size()>100 || criteria.stream().anyMatch(Objects::isNull)) throw new IllegalArgumentException("criteria");
            criteria=List.copyOf(criteria);
            if(criteria.stream().map(RubricCriterion::criterionCode).distinct().count()!=criteria.size()
                || criteria.stream().anyMatch(c->c.weight().compareTo(new BigDecimal("100"))>0)
                || criteria.stream().map(RubricCriterion::weight).reduce(BigDecimal.ZERO,BigDecimal::add).compareTo(new BigDecimal("100"))!=0)
                throw new IllegalArgumentException("weights must sum to 100");
        }
    }
    public record NewVersion(Long expectedVersion, Input input) {
        public NewVersion {version(expectedVersion,"expectedVersion");required(input,"input");}
    }
    public record Choice(RubricTemplate template, String name, UUID groupId, UUID caseId, boolean managed) {}
}
