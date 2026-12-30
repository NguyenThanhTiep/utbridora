package vn.utbridora.dataflow.ingestion;

import tools.jackson.databind.JsonNode;

/** Business comparison only; raw/native bytes and occurrence identity remain unchanged. */
public final class CanonicalSourcePayload {
    private CanonicalSourcePayload() {}
    public static String hash(IngestionJson json,JdbcIngestionAuthority.Connection connection,JsonNode nativeRecord){
        if(!"TASK".equals(connection.kind()))return hash(json,nativeRecord);
        var namespace=json.mapper.createObjectNode();namespace.put("sourceSystem",connection.sourceSystem());namespace.put("project",connection.project());
        var bound=json.mapper.createObjectNode();bound.set("namespace",namespace);bound.put("recordDigest",hash(json,nativeRecord));return json.hash(bound);
    }
    public static String hash(IngestionJson json,JsonNode nativeRecord){
        JsonNode canonical=normalize(json,nativeRecord);
        if(canonical instanceof tools.jackson.databind.node.ObjectNode object){
            boolean journal=object.has("journalId"),task=object.has("taskKey");
            if(journal||task){
                for(String field:journal?java.util.List.of("description","evidenceRef","durationMinutes"):java.util.List.of("dueAt","evidenceMetadata")){
                    var value=object.get(field);
                    if(value==null||value.isNull()||journal&&value.isString()&&value.asString().isEmpty())object.putNull(field);
                }
                if(journal&&object.path("durationMinutes").isString())object.put("durationMinutes",object.path("durationMinutes").asString().replaceFirst("^0+(?!$)",""));
                for(String field:java.util.List.of("updatedAt","createdAt","dueAt"))if(object.path(field).isString())object.put(field,java.time.OffsetDateTime.parse(object.path(field).asString()).toInstant().toString());
            }
        }
        return json.hash(canonical);
    }
    static JsonNode normalize(IngestionJson json,JsonNode node){
        if(node.isString())return json.mapper.getNodeFactory().stringNode(CoreRowClassifier.canonical(node.asString()));
        if(node.isObject()){var out=json.mapper.createObjectNode();for(String key:node.propertyNames())out.set(key,normalize(json,node.get(key)));return out;}
        if(node.isArray()){var out=json.mapper.createArrayNode();for(var value:node)out.add(normalize(json,value));return out;}
        return node.deepCopy();
    }
}
