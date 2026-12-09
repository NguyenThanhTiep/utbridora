package vn.utbridora.auth.collaboration;

import java.util.List;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import vn.utbridora.auth.contracts.ActorContext;
import vn.utbridora.auth.contracts.profile.ProfileAccessPort;
import vn.utbridora.auth.modules.student.port.StudentProfileProjectionPort;

/** Request only displayName from the existing explicit share/consent projection; no SQL identity fallback. */
@Service
public class ConversationIdentityProjection {
    private final StudentProfileProjectionPort profiles;
    public ConversationIdentityProjection(StudentProfileProjectionPort profiles){this.profiles=profiles;}
    @Transactional(propagation=Propagation.REQUIRES_NEW)
    public String read(Authentication auth,String enterprise,String student,String term,String share){
        var value=profiles.readAllowed(ActorContext.fromAuthenticatedWorkflow(auth,enterprise),new ProfileAccessPort.Query(student,term,share,List.of("displayName"),"INTERNSHIP_SELECTION"));
        return value.allowedFields().contains("displayName")?value.data().displayName():null;
    }
}
