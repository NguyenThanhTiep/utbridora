package vn.utbridora.auth.modules.cooperation.port;
/** Invoked inside T5's cooperation->proposal boundary. No quota, timer or profile data leaves this port. */
public interface ScreeningDecisionPort {
    /** Minimal published decision evidence; never includes identity, drafts, answers or assessor notes. */
    record Round(int roundNo,String method,String state,String outcome,java.time.Instant publishedAt) {}
    record Summary(String status,boolean required,boolean satisfied,String reasonCode,int requiredRounds,int passedRounds,java.util.List<Round> rounds) {
        public static Summary notRequired(){return new Summary("NOT_REQUIRED",false,true,null,0,0,java.util.List.of());}
        public static Summary unavailable(){return new Summary("UNAVAILABLE",true,false,"SCREENING_DEPENDENCY_UNAVAILABLE",0,0,java.util.List.of());}
    }
    default Summary summary(org.springframework.security.core.Authentication auth,String proposalItemId,long expectedProposalVersion){return Summary.unavailable();}
    void shared(String cooperationId,String proposalItemId);
    void requirePass(org.springframework.security.core.Authentication auth,String proposalItemId,long expectedProposalVersion);
}
