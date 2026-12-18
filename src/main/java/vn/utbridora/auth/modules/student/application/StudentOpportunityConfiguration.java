package vn.utbridora.auth.modules.student.application;

import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import vn.utbridora.auth.modules.student.port.StudentOpportunityPort;
import vn.utbridora.auth.modules.cooperation.port.OpportunityPort;
import vn.utbridora.auth.contracts.ActorContext;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.springframework.security.core.Authentication;

@Configuration
public class StudentOpportunityConfiguration {
    @Bean
    @ConditionalOnMissingBean(StudentOpportunityPort.class)
    StudentOpportunityPort studentOpportunity(OpportunityPort provider) {
        return new StudentOpportunityPort() {
            @Override
            public Optional<OpportunityRef> publishedForStudent(Authentication student, String id) {
                var ref = provider.readForPreference(ActorContext.fromAuthenticatedWorkflow(student, null), id);
                return Optional.of(new OpportunityRef(ref.opportunityId(), ref.schoolOrgId(),
                    ref.enterpriseOrgId(), ref.termId(), ref.publishedAt(), ref.closedAt(), ref.version()));
            }

            @Override
            public Map<String, String> titlesForSchoolReview(Authentication reviewer, String school, String term,
                    Set<String> opportunityIds) {
                return provider.titlesForSchoolReview(reviewer, school, term, opportunityIds);
            }
        };
    }
}
