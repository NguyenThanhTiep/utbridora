package vn.utbridora.auth.modules.cooperation.ai;

import java.util.Map;
import tools.jackson.databind.JsonNode;
import vn.utbridora.auth.ai.AiJsonContract;

/** Closed Vietnamese phrasing choices: the model selects presentation, never new factual text. */
final class DemandDraftPhrasing {
    private DemandDraftPhrasing() {}
    private static final Map<String,String> STYLES=Map.of("title","RECRUITMENT","description","FORMAL","benefits","BENEFITS");

    static boolean valid(JsonNode node,Map<String,String> facts) {
        return issue(node,facts)==null;
    }

    static String issue(JsonNode node,Map<String,String> facts) {
        if(!node.has("phrasing"))return null;
        var choices=node.path("phrasing");
        if(!AiJsonContract.only(choices,STYLES.keySet()))return "INVALID_OBJECT";
        for(String field:STYLES.keySet())if(choices.has(field)) {
            if(!choices.path(field).isString()||!STYLES.get(field).equals(choices.path(field).asString()))return "UNSUPPORTED_STYLE";
            if(field.equals("title")&&("Tuyển dụng: "+node.path("title").asString()).length()>200)return "TITLE_LIMIT";
            if(field.equals("benefits")&&(!facts.containsKey(field)||("Quyền lợi: "+facts.get(field)).length()>2000))return "BENEFITS_UNAVAILABLE_OR_LIMIT";
        }
        return null;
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
            String prose=fields.get("description").replaceFirst("^(?:Công ty\\s+)?[Cc]ần tuyển\\s+","Doanh nghiệp có nhu cầu tuyển dụng ");
            String formatted="Thông tin nhu cầu thực tập\n"+prose;
            if(formatted.length()+original.length()+32<=10000)fields.put("description",formatted);
            // A long narrative keeps its existing G3A evidence representation; never truncate a fact.
        }
    }
}
