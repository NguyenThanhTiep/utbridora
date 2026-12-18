package vn.utbridora.auth.collaboration;

import java.util.List;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import vn.utbridora.auth.contracts.ActorContext;
import vn.utbridora.auth.contracts.profile.ProfileAccessPort;
import vn.utbridora.auth.modules.student.port.StudentProfileProjectionPort;

/** Academic name or student code from the current explicit share/consent projection; no identity fallback. */
@Service
public class ConversationIdentityProjection {
    private final StudentProfileProjectionPort profiles;
    public ConversationIdentityProjection(StudentProfileProjectionPort profiles){this.profiles=profiles;}
    @Transactional(propagation=Propagation.REQUIRES_NEW)
    public String read(Authentication auth,String enterprise,String student,String term,String share){
        var value=profiles.readAllowed(ActorContext.fromAuthenticatedWorkflow(auth,enterprise),new ProfileAccessPort.Query(student,term,share,List.of("displayName","studentCode"),"INTERNSHIP_SELECTION"));
        if(value.allowedFields().contains("displayName") && value.data().displayName()!=null)return value.data().displayName();
        return value.allowedFields().contains("studentCode")?value.data().studentCode():null;
    }
}
