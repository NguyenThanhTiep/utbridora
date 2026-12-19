package vn.utbridora.auth.onboarding;
import java.util.*;import org.springframework.jdbc.core.JdbcTemplate;import vn.utbridora.auth.partner.NetworkReviewCases;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.*;
import vn.utbridora.auth.files.FileReviewContextPort;
import static vn.utbridora.auth.operations.WorkflowValues.*;
@Component public class OrganizationReviewFiles implements FileReviewContextPort {
    private final ObjectProvider<OrganizationGovernance> governance;private final ObjectProvider<NetworkReviewCases> cases;private final JdbcTemplate jdbc;
    public OrganizationReviewFiles(ObjectProvider<OrganizationGovernance> g,ObjectProvider<NetworkReviewCases> c,JdbcTemplate j){governance=g;cases=c;jdbc=j;}
    @Transactional(propagation=Propagation.MANDATORY)public void require(Authentication auth,String file,Context context){uuid(file);if(context.type()==Type.REVIEW_CASE){if(!cases.getObject().fileVisible(auth,context.id(),file))throw failure(404,"RESOURCE_NOT_FOUND");return;}
        var d=context.type()==Type.SENSITIVE_DECISION?governance.getObject().read(auth,context.id()):governance.getObject().readEmergency(auth,context.id());String purpose=context.type()==Type.SENSITIVE_DECISION?"SENSITIVE":"EMERGENCY",org=null,app=null,account=null;String type=context.type()==Type.EMERGENCY_RESTRICTION?d.get("targetType").toString():switch(d.get("action").toString()){case "APPLICATION_DECISION"->"APPLICATION";case "SUSPEND_ORGANIZATION"->"ORGANIZATION";case "REVOKE_PRIMARY_MANDATE","ADD_MANDATE_PERMISSIONS","AMEND_MANDATE_PERMISSIONS"->"MANDATE";default->"RESTRICTION";};String id=d.get("targetId").toString();if(type.equals("RESTRICTION")){var target=jdbc.queryForMap("SELECT account_id,organization_id,mandate_id FROM network_emergency_restrictions WHERE id=?",id);if(target.get("account_id")!=null){account=target.get("account_id").toString();type="ACCOUNT";id=account;}else if(target.get("organization_id")!=null){type="ORGANIZATION";id=target.get("organization_id").toString();}else {type="MANDATE";id=target.get("mandate_id").toString();}}
        switch(type){case "APPLICATION"->{app=id;org=jdbc.queryForObject("SELECT target_organization_id FROM organization_applications WHERE id=?",String.class,id);}case "ORGANIZATION"->org=id;case "MANDATE"->org=jdbc.queryForObject("SELECT organization_id FROM organization_mandates WHERE id=?",String.class,id);case "ACCOUNT"->account=id;default->throw failure(404,"RESOURCE_NOT_FOUND");}
        var refs=OrganizationJson.stored(OrganizationJson.encode(d.get("evidenceRefs")));for(var ref:refs){String source=ref.get("referenceId").asString();if(ref.get("referenceType").asString().equals("FILE")&&source.equals(file)){if(jdbc.queryForObject("SELECT COUNT(*) FROM file_bindings WHERE file_id=? AND binding_kind='REVIEW_CASE'",Long.class,file)>0)cases.getObject().decisionFileStamp(auth,file,org,app,account,purpose);return;}if(ref.get("referenceType").asString().equals("REVIEW_CASE_ENTRY")&&cases.getObject().decisionEntryContains(auth,source,ref.get("entrySequence").asLong(),file,org,app,account,purpose))return;}throw failure(404,"RESOURCE_NOT_FOUND");
    }
}
