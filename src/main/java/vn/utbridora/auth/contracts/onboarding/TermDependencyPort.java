package vn.utbridora.auth.contracts.onboarding;
import java.util.Map;
/** Current counts, same transaction under the T5 term lock. A missing owner fails closed. */
public interface TermDependencyPort {String owner();Map<String,Long> counts(String term);}
