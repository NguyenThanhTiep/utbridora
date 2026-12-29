package vn.utbridora.auth.modules.student.application;

import java.time.*;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import tools.jackson.databind.JsonNode;
import vn.utbridora.auth.onboarding.OrganizationAuthority;
import vn.utbridora.auth.operations.OperationLedger;
import static vn.utbridora.auth.onboarding.OrganizationJson.*;
import static vn.utbridora.auth.operations.WorkflowValues.*;

/** T2 owns catalog writes and immutable revisions; active catalogs only evolve monotonically. */
@Service
public class AcademicCatalogManagement {
    private final JdbcTemplate jdbc;private final OrganizationAuthority authority;private final OperationLedger ledger;
    public AcademicCatalogManagement(JdbcTemplate jdbc,OrganizationAuthority authority,OperationLedger ledger){this.jdbc=jdbc;this.authority=authority;this.ledger=ledger;}
    @Transactional public Map<String,Object> read(Authentication auth,String term){var t=term(term,false);authority.mandate(auth,t.get("school_org_id").toString(),"school:catalog:manage",null);return view(t);}
    @Transactional public Map<String,Object> replace(Authentication auth,String term,String key,JsonNode in){var t=term(term,false);String school=t.get("school_org_id").toString();authority.mandate(auth,school,"school:catalog:manage",in.get("expectedMandateVersion").asLong());return authority.command(ledger,actor(auth),school,"ORG_CATALOG_REPLACE",key,Map.of("term",term,"input",wire(in)),()->{var current=term(term,true);if(((Number)current.get("version")).longValue()!=in.get("expectedTermVersion").asLong())throw failure(409,"VERSION_CONFLICT");if(current.get("status").equals("CLOSED"))throw failure(409,"STATE_CONFLICT");var header=jdbc.queryForList("SELECT catalog_version FROM academic_catalogs WHERE term_id=? FOR UPDATE",String.class,term);String old=header.isEmpty()?null:header.getFirst();if(!Objects.equals(old,in.get("expectedCatalogVersion").isNull()?null:in.get("expectedCatalogVersion").asString()))throw failure(409,"CATALOG_CHANGED");
        var entries=new TreeMap<String,JsonNode>();var majors=new HashSet<String>();var activeMajors=new HashSet<String>();for(var e:in.get("entries")){String k=e.get("kind").asString()+"|"+e.get("code").asString();if(entries.put(k,e)!=null)throw failure(422,"CATALOG_INVALID");if(e.get("kind").asString().equals("MAJOR")){String code=e.get("code").asString();majors.add(code);if(e.get("status").asString().equals("ACTIVE"))activeMajors.add(code);}}
        for(var e:entries.values()){boolean major=e.get("kind").asString().equals("MAJOR");var refs=new HashSet<String>();for(var m:e.get("majorCodes"))if(!refs.add(m.asString()))throw failure(422,"CATALOG_INVALID");if(major&&!refs.isEmpty()||!major&&(refs.isEmpty()||!(e.get("status").asString().equals("DEPRECATED") ? majors : activeMajors).containsAll(refs)))throw failure(422,"CATALOG_INVALID");}
        var previous=entryViews(term);if(current.get("status").equals("ACTIVE"))for(var oldEntry:previous){var replacement=entries.get(oldEntry.get("kind")+"|"+oldEntry.get("code"));if(replacement==null||!oldEntry.get("name").equals(replacement.get("name").asString())||!new HashSet<>((List<?>)oldEntry.get("majorCodes")).equals(new HashSet<>((List<?>)wire(replacement.get("majorCodes"))))||!oldEntry.get("status").equals("ACTIVE")&&replacement.get("status").asString().equals("ACTIVE"))throw failure(422,"CATALOG_IMMUTABLE_ENTRY");}
        String version="academic-"+UUID.randomUUID();jdbc.update("INSERT INTO academic_catalogs VALUES(?,?,?) ON DUPLICATE KEY UPDATE catalog_version=VALUES(catalog_version)",term,school,version);if(current.get("status").equals("DRAFT"))jdbc.update("DELETE FROM academic_catalog_entries WHERE term_id=?",term);for(var e:entries.values())jdbc.update("INSERT INTO academic_catalog_entries VALUES(?,?,?,?,?,?) ON DUPLICATE KEY UPDATE name=VALUES(name),major_codes=VALUES(major_codes),status=VALUES(status)",term,e.get("kind").asString(),e.get("code").asString(),e.get("name").asString(),encode(e.get("majorCodes")),e.get("status").asString());var result=view(current);String snapshot=encode(result);jdbc.update("INSERT INTO academic_catalog_revisions VALUES(?,?,?,?,?,?)",term,version,snapshot,OperationLedger.payloadHash(result),actor(auth),utc(Instant.now()));authority.event(actor(auth),"ORG_CATALOG_REPLACED",term,school,Map.of("catalogVersion",version,"version",current.get("version")));return result;});}
    @Transactional(propagation=Propagation.MANDATORY) public boolean activatable(String term){return jdbc.queryForObject("SELECT COUNT(*) FROM academic_catalog_entries WHERE term_id=? AND kind='MAJOR' AND status='ACTIVE'",Long.class,term)>0;}
    private Map<String,Object> term(String term,boolean lock){return jdbc.queryForList("SELECT * FROM terms WHERE id=?"+(lock?" FOR UPDATE":""),uuid(term)).stream().findFirst().orElseThrow(()->failure(404,"RESOURCE_NOT_FOUND"));}
    private List<Map<String,Object>> entryViews(String term){return jdbc.queryForList("SELECT kind,code,name,major_codes AS major_codes_json,status FROM academic_catalog_entries WHERE term_id=? ORDER BY kind,code",term).stream().map(r->Map.<String,Object>of("kind",r.get("kind"),"code",r.get("code"),"name",r.get("name"),"majorCodes",wire(stored(r.get("major_codes_json").toString())),"status",r.get("status").equals("INACTIVE")?"DEPRECATED":r.get("status"))).toList();}
    private Map<String,Object> view(Map<String,Object> term){var versions=jdbc.queryForList("SELECT catalog_version FROM academic_catalogs WHERE term_id=?",String.class,term.get("id"));var out=new LinkedHashMap<String,Object>();out.put("schoolOrgId",term.get("school_org_id"));out.put("termId",term.get("id"));out.put("catalogVersion",versions.isEmpty()?null:versions.getFirst());out.put("entries",entryViews(term.get("id").toString()));return out;}
}
