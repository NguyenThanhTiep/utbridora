package vn.utbridora.auth.modules.internship.infrastructure;

import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import vn.utbridora.auth.modules.student.port.StudentProfileProjectionPort;
import vn.utbridora.auth.security.AppPrincipal;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class PlacementCandidateIdentityTest {
    @Test void identityUsesFreshOwnerProjectionAndNeverCopiesFieldsOutsideItsMask() {
        var profiles=mock(StudentProfileProjectionPort.class);var service=new PlacementCandidateIdentity(profiles);
        String student=UUID.randomUUID().toString(),term=UUID.randomUUID().toString(),enterprise=UUID.randomUUID().toString(),share=UUID.randomUUID().toString();
        var actor=new UsernamePasswordAuthenticationToken(new AppPrincipal(UUID.randomUUID().toString(),"synthetic@example.test","",1,List.of()),null,List.of());
        var data=new StudentProfileProjectionPort.Data(List.of("displayName"),"Allowed name","PRIVATE-CODE",null,List.of(),List.of(),List.of(),null,List.of(),"private@example.test",null);
        when(profiles.readAllowed(any(),any())).thenReturn(new StudentProfileProjectionPort.Projection(student,1,List.of("displayName"),null,data));
        var result=service.read(actor,enterprise,student,term,share);
        assertEquals(List.of("displayName"),result.allowedFields());assertEquals("Allowed name",result.displayName());assertNull(result.studentCode());
        verify(profiles).readAllowed(argThat(a->a.authentication()==actor && enterprise.equals(a.organizationId())),argThat(q->q.studentUserId().equals(student)
            && q.termId().equals(term) && q.shareId().equals(share) && q.purpose().equals("INTERNSHIP_SELECTION") && q.requestedFields().equals(List.of("displayName","studentCode"))));
    }
    @Test void unexpectedProjectionFailuresPropagateInsteadOfPretendingIdentityWasDenied() {
        var profiles=mock(StudentProfileProjectionPort.class);var service=new PlacementCandidateIdentity(profiles);
        var actor=new UsernamePasswordAuthenticationToken(new AppPrincipal(UUID.randomUUID().toString(),"synthetic@example.test","",1,List.of()),null,List.of());
        when(profiles.readAllowed(any(),any())).thenThrow(new IllegalStateException("dependency failure"));
        assertThrows(IllegalStateException.class,()->service.read(actor,UUID.randomUUID().toString(),"s","t","share"));
    }
}
