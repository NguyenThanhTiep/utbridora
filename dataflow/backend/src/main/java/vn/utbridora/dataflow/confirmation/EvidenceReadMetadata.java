package vn.utbridora.dataflow.confirmation;

import org.springframework.jdbc.core.JdbcTemplate;
import vn.utbridora.dataflow.ingestion.IngestionJson;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.time.Instant;
import java.util.*;
import tools.jackson.databind.JsonNode;

/** CR-GATE-C-R1-002. Called only inside the existing authorized ROOT/week read transaction.
 * Projects an explicit metadata allowlist. Never reads raw files, mutates state or changes CONFIRM. */
final class EvidenceReadMetadata {
    private EvidenceReadMetadata() {}
    static Map<UUID,String> details(JdbcTemplate jdbc,String scope,Set<UUID> ids) {
        if(ids.isEmpty())return Map.of();
        if(ids.size()>400)throw new IllegalArgumentException("Bounded current evidence set required");
        var args=new ArrayList<Object>();args.add(scope);ids.forEach(id->args.add(id.toString()));
        var rows=jdbc.queryForList("SELECT id,normalized_details FROM processing_result WHERE scope_key=? AND target_kind='SOURCE_VERSION' AND id IN ("+String.join(",",Collections.nCopies(ids.size(),"?"))+")",args.toArray());
        var result=new HashMap<UUID,String>();for(var row:rows)result.put(UUID.fromString(row.get("id").toString()),Objects.toString(row.get("normalized_details"),""));
        if(result.size()!=ids.size())throw new IllegalStateException("Current evidence metadata incomplete");
        return result;
    }
    static String displayName(String value) {
        if(value==null||value.isBlank()||value.contains("/")||value.contains("\\")||value.codePoints().anyMatch(Character::isISOControl))return null;
        return bounded(value,180);
    }
    static String excerpt(String title,String details) {
        String value=Objects.toString(title,"")+(details==null||details.isBlank()?"":"\n"+details);
        return bounded(value,500);
    }
    private static String bounded(String text,int limit) {
        String n=Normalizer.normalize(text,Normalizer.Form.NFC);var clean=new StringBuilder();n.codePoints().filter(c->!Character.isISOControl(c)||c=='\n'||c=='\t').limit(limit).forEach(clean::appendCodePoint);return clean.toString();
    }
    static Map<String,Object> history(Map<String,Object> row,IngestionJson json,Instant at) {
        var data=json.tree(row.get("decisions").toString().getBytes(StandardCharsets.UTF_8));
        var events=new ArrayList<Map<String,Object>>();String actor=row.get("confirmed_by").toString();
        for(var e:data.path("selectionEvents"))events.add(event(e.path("targetKind").asString(),e.path("targetId").asString(),e.path("decision").asString(),e.path("reason").asString(),e.path("actorId").asString(),e.path("decidedAt").asString(),null,null));
        for(var e:data.path("inputPlan").path("links"))events.add(event("EVIDENCE",e.path("resultId").asString(),"LINK",e.path("reason").asString(),actor,at.toString(),e.path("targetWorkId").asString(),null));
        for(var e:data.path("inputPlan").path("statusResolutions"))events.add(event("WORK",e.path("workId").asString(),"RESOLVE_STATUS",e.path("reason").asString(),actor,at.toString(),null,e.path("selectedStatus").asString()));
        return Map.of("snapshotId",row.get("id"),"snapshotVersion",row.get("snapshot_version"),"snapshotKind",row.get("snapshot_kind"),"confirmedAt",at,"events",List.copyOf(events));
    }
    private static Map<String,Object> event(String kind,String target,String action,String reason,String actor,String at,String linked,String status) {
        var result=new LinkedHashMap<String,Object>();result.put("targetKind",kind);result.put("targetId",target);result.put("action",action);result.put("reason",reason);result.put("actorRef",actor);result.put("occurredAt",at);if(linked!=null)result.put("linkedWorkId",linked);if(status!=null)result.put("selectedStatus",status);return Collections.unmodifiableMap(result);
    }
}
