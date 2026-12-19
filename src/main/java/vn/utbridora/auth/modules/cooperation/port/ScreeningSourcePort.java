package vn.utbridora.auth.modules.cooperation.port;
import java.time.Instant;
import org.springframework.security.core.Authentication;
public interface ScreeningSourcePort {
    record Source(String cooperationId,String enterpriseOrgId,String schoolOrgId,String termId,String studentUserId,long proposalVersion,Instant latestAllowedAt,String stamp){}
    Source require(Authentication actor,String proposalItemId);
    default String sharedDisplayName(Authentication actor,String proposalItemId){return null;}
}
