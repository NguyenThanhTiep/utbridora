package vn.utbridora.auth;

import java.sql.ResultSet;
import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.security.authentication.TestingAuthenticationToken;
import vn.utbridora.auth.modules.internship.infrastructure.*;
import vn.utbridora.auth.operations.OperationFailure;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;

@SuppressWarnings({"unchecked","rawtypes"})
class CaseLabelsTest {
    final WorkspaceRuntime workspace=mock(WorkspaceRuntime.class);
    final NamedParameterJdbcTemplate jdbc=mock(NamedParameterJdbcTemplate.class);
    final PlacementCandidateIdentity identities=mock(PlacementCandidateIdentity.class);
    final TestingAuthenticationToken actor=new TestingAuthenticationToken("viewer","unused");
    final UUID id=UUID.randomUUID();
    final InternshipNameSharing nameSharing=mock(InternshipNameSharing.class);
    final OperationsAccess operationsAccess=mock(OperationsAccess.class);
    final CaseLabels labels=new CaseLabels(workspace,jdbc,identities,nameSharing,operationsAccess);
    @BeforeEach void row() throws Exception {
        var rs=mock(ResultSet.class);
        var values=Map.of("id",id.toString(),"student_user_id","student","enterprise_org_id","enterprise","term_id","term",
            "share_id","share","enterprise_name","Enterprise label","term_code","TERM-1","state","IN_PROGRESS");
        when(rs.getString(anyString())).thenAnswer(inv->values.get(inv.getArgument(0)));
        doAnswer(inv->List.of(((RowMapper<?>)inv.getArgument(2)).mapRow(rs,0))).when(jdbc).query(anyString(),anyMap(),any(RowMapper.class));
    }
    @Test void authorizedLabelsKeepTheProfileFieldCeilingAndNeverReturnExtraIdentity() {
        when(identities.read(actor,"enterprise","student","term","share")).thenReturn(new PlacementCandidateIdentity.Identity(List.of("displayName"),"Allowed name","Not allowed code"));
        var row=labels.read(actor,List.of(id,id)).getFirst();
        assertEquals("Allowed name",row.displayName());assertNull(row.studentCode());assertEquals("Enterprise label",row.enterpriseName());assertEquals("TERM-1",row.termCode());
        var order=inOrder(workspace,jdbc,identities);order.verify(workspace).caseRef(actor,id);order.verify(jdbc).query(anyString(),anyMap(),any(RowMapper.class));order.verify(identities).read(actor,"enterprise","student","term","share");
    }
    @Test void deniedCaseDoesNotReadLabelsOrIdentity() {
        when(workspace.caseRef(actor,id)).thenThrow(new OperationFailure(404,"RESOURCE_NOT_FOUND","Hidden",null));
        assertThrows(OperationFailure.class,()->labels.read(actor,List.of(id)));verifyNoInteractions(jdbc,identities);
    }
    @Test void revokedShareHidesIdentityButRetainsAuthorizedCaseContext() {
        when(identities.read(actor,"enterprise","student","term","share")).thenThrow(new OperationFailure(403,"ACCESS_DENIED","Hidden",null));
        var row=labels.read(actor,List.of(id)).getFirst();assertNull(row.displayName());assertNull(row.studentCode());assertEquals("Enterprise label",row.enterpriseName());
    }
    @Test void unavailableIdentityIsNotSilentlyReportedAsAPermissionDenial() {
        when(identities.read(actor,"enterprise","student","term","share")).thenThrow(new OperationFailure(503,"SOURCE_UNAVAILABLE","Unavailable",null));
        assertEquals(503,assertThrows(OperationFailure.class,()->labels.read(actor,List.of(id))).status);
    }
    @Test void batchSizeIsBoundedBeforeAnyAuthorityOrDataRead() {
        assertThrows(IllegalArgumentException.class,()->labels.read(actor,List.of()));
        assertThrows(IllegalArgumentException.class,()->labels.read(actor,Collections.nCopies(51,id)));verifyNoInteractions(workspace,jdbc,identities);
    }
}
