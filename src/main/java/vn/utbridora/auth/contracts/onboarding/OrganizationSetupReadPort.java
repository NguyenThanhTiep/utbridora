package vn.utbridora.auth.contracts.onboarding;
import java.util.List;
/** T5/T2 setup projection without member/student PII. Called after T1 related-party authorization. */
public interface OrganizationSetupReadPort {List<String> missing(String organization,String type);}
