package vn.utbridora.auth.modules.student.port;
import java.util.*;import org.springframework.security.core.Authentication;
/** Only the student chooses a new FREELANCE_SELECTION snapshot. T5 shares/consents are never consulted. */
public interface FreelanceProfilePort {Map<String,Object> ownSnapshot(Authentication actor,String school,String term,List<String> selectedFields);}
