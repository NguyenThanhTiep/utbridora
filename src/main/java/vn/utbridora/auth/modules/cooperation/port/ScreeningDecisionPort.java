package vn.utbridora.auth.modules.cooperation.port;
/** Invoked inside T5's cooperation->proposal boundary. No quota, timer or profile data leaves this port. */
public interface ScreeningDecisionPort {
    void shared(String cooperationId,String proposalItemId);
    void requirePass(org.springframework.security.core.Authentication auth,String proposalItemId,long expectedProposalVersion);
}
