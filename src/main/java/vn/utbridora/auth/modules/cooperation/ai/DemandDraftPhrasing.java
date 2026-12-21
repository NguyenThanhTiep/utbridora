package vn.utbridora.auth.modules.cooperation.ai;

import java.util.Map;
import tools.jackson.databind.JsonNode;
import vn.utbridora.auth.ai.AiJsonContract;

/** Closed Vietnamese phrasing choices: the model selects presentation, never new factual text. */
final class DemandDraftPhrasing {
    private DemandDraftPhrasing() {}
    private static final Map<String,String> STYLES=Map.of("title","RECRUITMENT","description","FORMAL","benefits","BENEFITS");

    static boolean valid(JsonNode node,Map<String,String> facts) {
        if(!node.has("phrasing"))return true; // G3A exact-evidence responses remain valid.
        var choices=node.path("phrasing");
        if(!AiJsonContract.only(choices,STYLES.keySet()))return false;
        for(String field:STYLES.keySet())if(choices.has(field)) {
            if(!choices.path(field).isString()||!STYLES.get(field).equals(choices.path(field).asString()))return false;
            if(field.equals("title")&&("Tuyển dụng: "+node.path("title").asString()).length()>200)return false;
            if(field.equals("benefits")&&(!facts.containsKey(field)||("Quyền lợi: "+facts.get(field)).length()>2000))return false;
        }
        return true;
    }

    static void apply(JsonNode node,String original,Map<String,String> fields) {
        var choices=node.path("phrasing");
        if(choices.has("title"))fields.put("title","Tuyển dụng: "+fields.get("title"));
        if(choices.has("benefits"))fields.put("benefits","Quyền lợi: "+fields.get("benefits"));
        if(choices.has("description")) {
            if(DemandDraftText.split(original).structured()){
                String formatted="Thông tin nhu cầu thực tập\n"+fields.get("description");
                if(formatted.length()<=10000)fields.put("description",formatted);
                return;
            }
            // Only this neutral, leading recruiting phrase is rewritten. All factual clauses stay verbatim.
            String prose=original.replaceFirst("^(?:Công ty\\s+)?[Cc]ần tuyển\\s+","Doanh nghiệp có nhu cầu tuyển dụng ");
            String formatted="Thông tin nhu cầu thực tập\n"+prose+"\n\nThông tin gốc đã cung cấp:\n"+original;
            if(formatted.length()<=10000)fields.put("description",formatted);
            // A long narrative keeps its existing G3A evidence representation; never truncate a fact.
        }
    }
}
