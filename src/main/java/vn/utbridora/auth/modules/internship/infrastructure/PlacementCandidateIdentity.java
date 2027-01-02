package vn.utbridora.auth.modules.internship.infrastructure;

import java.util.List;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import vn.utbridora.auth.contracts.ActorContext;
import vn.utbridora.auth.contracts.profile.ProfileAccessPort;
import vn.utbridora.auth.modules.student.port.StudentProfileProjectionPort;

/** Share the caller transaction: retain actor/privacy locks and avoid waiting on a suspended parent. Expected domain denials remain catchable by the list owner. */
@Service
public class PlacementCandidateIdentity {
    public record Identity(List<String> allowedFields,String displayName,String studentCode) {
        public Identity {allowedFields=List.copyOf(allowedFields);}
        public static Identity hidden() {return new Identity(List.of(),null,null);}
    }
    private final StudentProfileProjectionPort profiles;
    public PlacementCandidateIdentity(StudentProfileProjectionPort profiles) {this.profiles=profiles;}
    @Transactional(propagation=Propagation.REQUIRED,noRollbackFor=vn.utbridora.auth.operations.OperationFailure.class)
    public Identity read(Authentication actor,String enterprise,String student,String term,String share) {
        var projection=profiles.readAllowed(ActorContext.fromAuthenticatedWorkflow(actor,enterprise),
            new ProfileAccessPort.Query(student,term,share,List.of("displayName","studentCode"),"INTERNSHIP_SELECTION"));
        var fields=List.of("displayName","studentCode").stream().filter(projection.allowedFields()::contains).toList();
        return new Identity(fields,fields.contains("displayName")?projection.data().displayName():null,
            fields.contains("studentCode")?projection.data().studentCode():null);
    }
}
