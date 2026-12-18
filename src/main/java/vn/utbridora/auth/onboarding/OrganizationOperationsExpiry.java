package vn.utbridora.auth.onboarding;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
@Component public class OrganizationOperationsExpiry {
    private final OrganizationGovernance governance;private final OrganizationMembers members;private final boolean enabled;
    public OrganizationOperationsExpiry(OrganizationGovernance governance,OrganizationMembers members,@Value("${app.onboarding.check-worker-enabled:true}")boolean enabled){this.governance=governance;this.members=members;this.enabled=enabled;}
    @Scheduled(initialDelay=60000,fixedDelay=60000) public void tick(){if(enabled){governance.expireProposals();governance.overdue();members.expire();}}
}
