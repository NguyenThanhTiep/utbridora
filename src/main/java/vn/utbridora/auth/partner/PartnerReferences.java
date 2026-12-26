package vn.utbridora.auth.partner;
import java.util.*;import org.springframework.jdbc.core.JdbcTemplate;import org.springframework.security.core.Authentication;import org.springframework.stereotype.Service;import org.springframework.transaction.annotation.Transactional;
import vn.utbridora.auth.onboarding.PartnerAuthority;
import static vn.utbridora.auth.partner.PartnerJson.*;
import static vn.utbridora.auth.operations.WorkflowValues.failure;
/** Source-authorized codes only. Empty source is not a fabricated taxonomy. */
@Service
public class PartnerReferences {
    private final JdbcTemplate jdbc;private final PartnerAuthority authority;private final DirectoryReadBudget budget;
    public PartnerReferences(JdbcTemplate j,PartnerAuthority a,DirectoryReadBudget b){jdbc=j;authority=a;budget=b;}
    private static final String READ_WHERE=" WHERE active=true AND ((? AND early_allowed=true AND organization_id IS NULL) OR (NOT ? AND (organization_id IS NULL OR organization_id=?))) AND (? IS NULL OR kind=?) AND (? IS NULL OR namespace=?)";
    @Transactional public Map<String,Object> read(Authentication auth,String workspace,boolean early,String kind,String namespace,int page,int size){
        if(early)authority.discovery(auth);else authority.require(auth,workspace,"partner:directory:read");budget.consume(authority.current(auth));
        long total=jdbc.queryForObject("SELECT COUNT(*) FROM partner_reference_catalog"+READ_WHERE,Long.class,early,early,workspace,kind,kind,namespace,namespace);
        var rows=jdbc.queryForList("SELECT namespace,code,label,kind,source_label FROM partner_reference_catalog"+READ_WHERE+" ORDER BY kind,namespace,code,id LIMIT ? OFFSET ?",early,early,workspace,kind,kind,namespace,namespace,size,(long)page*size).stream().map(r->obj("namespace",r.get("namespace"),"code",r.get("code"),"label",r.get("label"),"kind",r.get("kind"),"source",r.get("source_label"))).toList();return obj("items",rows,"page",page,"size",size,"totalElements",total,"emptyReason",total==0?"NO_RESULTS":null,"facets",List.of());
    }
    public void validate(String org,tools.jackson.databind.JsonNode d){
        for(var code:d.get("locationCodes"))if(jdbc.queryForObject("SELECT COUNT(*) FROM partner_reference_catalog WHERE active=true AND kind='LOCATION' AND code=? AND (organization_id IS NULL OR organization_id=?)",Long.class,code.asString(),org)==0)throw failure(422,"RELEASE_SELECTION_INVALID");
        for(var ref:d.get("sectorRefs"))if(jdbc.queryForObject("SELECT COUNT(*) FROM partner_reference_catalog WHERE active=true AND kind IN ('SECTOR','MAJOR_MAPPING') AND namespace=? AND code=? AND (organization_id IS NULL OR organization_id=?)",Long.class,ref.get("namespace").asString(),ref.get("code").asString(),org)==0)throw failure(422,"RELEASE_SELECTION_INVALID");
    }
    public List<Map<String,Object>> stamps(String org,tools.jackson.databind.JsonNode d){
        var stamps=new ArrayList<Map<String,Object>>();
        for(var code:d.get("locationCodes"))stamps.addAll(jdbc.queryForList("SELECT id,kind,namespace,code,source_version,source_label,organization_id,early_allowed,active FROM partner_reference_catalog WHERE kind='LOCATION' AND code=? AND (organization_id IS NULL OR organization_id=?) ORDER BY id FOR SHARE",code.asString(),org));
        for(var ref:d.get("sectorRefs"))stamps.addAll(jdbc.queryForList("SELECT id,kind,namespace,code,source_version,source_label,organization_id,early_allowed,active FROM partner_reference_catalog WHERE kind IN ('SECTOR','MAJOR_MAPPING') AND namespace=? AND code=? AND (organization_id IS NULL OR organization_id=?) ORDER BY id FOR SHARE",ref.get("namespace").asString(),ref.get("code").asString(),org));
        return stamps;
    }
    /** Source policy can narrow an existing release; it cannot add fields to its snapshot. */
    public Object visibleCodes(String org,tools.jackson.databind.JsonNode d,boolean early,boolean sectors){
        var out=PartnerJson.JSON.createArrayNode();
        for(var ref:d.get(sectors?"sectorRefs":"locationCodes")){
            long count;
            if(sectors&&early) count=jdbc.queryForObject("SELECT COUNT(*) FROM partner_reference_catalog WHERE active=true AND kind IN ('SECTOR','MAJOR_MAPPING') AND namespace=? AND code=? AND organization_id IS NULL AND early_allowed=true",Long.class,ref.get("namespace").asString(),ref.get("code").asString());
            else if(sectors) count=jdbc.queryForObject("SELECT COUNT(*) FROM partner_reference_catalog WHERE active=true AND kind IN ('SECTOR','MAJOR_MAPPING') AND namespace=? AND code=? AND (organization_id IS NULL OR organization_id=?)",Long.class,ref.get("namespace").asString(),ref.get("code").asString(),org);
            else if(early) count=jdbc.queryForObject("SELECT COUNT(*) FROM partner_reference_catalog WHERE active=true AND kind='LOCATION' AND code=? AND organization_id IS NULL AND early_allowed=true",Long.class,ref.asString());
            else count=jdbc.queryForObject("SELECT COUNT(*) FROM partner_reference_catalog WHERE active=true AND kind='LOCATION' AND code=? AND (organization_id IS NULL OR organization_id=?)",Long.class,ref.asString(),org);
            if(count>0)out.add(ref);
        }
        return wire(out);
    }
}
