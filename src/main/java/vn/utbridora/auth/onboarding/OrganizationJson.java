package vn.utbridora.auth.onboarding;

import java.math.BigDecimal;
import java.net.URI;
import java.text.Normalizer;
import java.util.*;
import tools.jackson.databind.*;
import tools.jackson.databind.json.JsonMapper;
import static vn.utbridora.auth.operations.WorkflowValues.failure;

/** Request validation against the versioned G1 definitions, without scalar coercion. */
public final class OrganizationJson {
    public static final JsonMapper JSON=JsonMapper.builder()
        .enable(DeserializationFeature.FAIL_ON_READING_DUP_TREE_KEY,DeserializationFeature.FAIL_ON_TRAILING_TOKENS).build();
    private static final JsonNode DEFINITIONS;
    static {
        try(var in=OrganizationJson.class.getResourceAsStream("/onboarding/schemas-v1.json")) {
            if(in==null) throw new IllegalStateException("Missing onboarding schemas");
            DEFINITIONS=JSON.readTree(in).get("$defs");
        } catch(java.io.IOException e) {throw new ExceptionInInitializerError(e);}
    }
    private OrganizationJson() {}
    public static JsonNode input(String body,String schema) {
        try {
            if(body==null || body.getBytes(java.nio.charset.StandardCharsets.UTF_8).length>(schema.equals("CatalogInput")?2097152:65536)) throw new IllegalArgumentException();
            JsonNode node=normalize(JSON.readTree(body),null);
            validate(node,DEFINITIONS.get(schema));
            return node;
        } catch(RuntimeException e) {throw failure(400,"SCHEMA_VALIDATION");}
    }
    public static JsonNode stored(String body) {return JSON.readTree(body);}
    public static Object wire(JsonNode node) {return JSON.convertValue(node,Object.class);}
    public static String encode(Object value) {return JSON.writeValueAsString(value);}
    private static JsonNode normalize(JsonNode n,String key) {
        if(n.isObject()) {var result=JSON.createObjectNode();n.properties().forEach(e->result.set(e.getKey(),normalize(e.getValue(),e.getKey())));return result;}
        if(n.isArray()) {var result=JSON.createArrayNode();n.forEach(e->result.add(normalize(e,key)));return result;}
        if(n.isString() && !Set.of("token","newPassword").contains(key==null?"":key)) {
            String value=Normalizer.normalize(n.asString().trim(),Normalizer.Form.NFC);
            if(Set.of("email","contactEmail","nomineeEmail").contains(key==null?"":key)) value=value.toLowerCase(Locale.ROOT);
            return JSON.getNodeFactory().stringNode(value);
        }
        return n;
    }
    public static void validate(JsonNode n,JsonNode s) {
        if(s==null || n==null) throw new IllegalArgumentException();
        if(s.has("$ref")) {validate(n,DEFINITIONS.get(s.get("$ref").asString().substring("#/$defs/".length())));return;}
        if(s.has("oneOf")) {int matches=0;for(var option:s.get("oneOf"))try{validate(n,option);matches++;}catch(IllegalArgumentException ignored){}if(matches!=1)throw new IllegalArgumentException();return;}
        if(s.has("anyOf")) {for(var option:s.get("anyOf")) try {validate(n,option);return;}catch(IllegalArgumentException ignored){} throw new IllegalArgumentException();}
        String type=s.path("type").asString("");
        boolean valid=switch(type) {case "object"->n.isObject();case "array"->n.isArray();case "string"->n.isString();case "integer"->n.isIntegralNumber();case "boolean"->n.isBoolean();case "null"->n.isNull();default->false;};
        if(!valid) throw new IllegalArgumentException();
        if(s.has("const")&&!s.get("const").equals(n))throw new IllegalArgumentException();
        if(s.has("enum")) {boolean found=false;for(var v:s.get("enum"))if(v.equals(n))found=true;if(!found)throw new IllegalArgumentException();}
        if(n.isObject()) {
            var props=s.get("properties");
            for(var e:n.properties()) {if(props==null || !props.has(e.getKey()))throw new IllegalArgumentException();validate(e.getValue(),props.get(e.getKey()));}
            if(s.has("required"))for(var r:s.get("required"))if(!n.has(r.asString()))throw new IllegalArgumentException();
        } else if(n.isArray()) {
            bound(n.size(),s,"minItems","maxItems");for(var v:n)validate(v,s.get("items"));
            if(s.path("uniqueItems").asBoolean(false)){Set<JsonNode> seen=new HashSet<>();for(var v:n)if(!seen.add(v))throw new IllegalArgumentException();}
        } else if(n.isString()) {
            String text=n.asString();
            bound(text.codePointCount(0,text.length()),s,"minLength","maxLength");
            if(s.has("pattern") && !java.util.regex.Pattern.compile(s.get("pattern").asString()).matcher(text).find())throw new IllegalArgumentException();
            if(text.codePoints().anyMatch(c->Character.isISOControl(c)&&c!='\n'&&c!='\t'))throw new IllegalArgumentException();
            switch(s.path("format").asString("")) {
                case "email" -> {if(!text.matches("[^\\s@]+@[^\\s@]+\\.[^\\s@]+"))throw new IllegalArgumentException();}
                case "date" -> {try{java.time.LocalDate.parse(text);}catch(java.time.format.DateTimeParseException e){throw new IllegalArgumentException(e);}}
                case "date-time" -> {try{java.time.Instant.parse(text);}catch(java.time.format.DateTimeParseException e){throw new IllegalArgumentException(e);}}
                case "uri" -> {URI uri=URI.create(text);if(uri.getScheme()==null || uri.getHost()==null || uri.getUserInfo()!=null || !Set.of("http","https").contains(uri.getScheme()))throw new IllegalArgumentException();}
                default -> {}
            }
        } else if(n.isNumber()) {
            var value=new BigDecimal(n.asString());
            if(s.has("minimum")&&value.compareTo(new BigDecimal(s.get("minimum").asString()))<0 || s.has("maximum")&&value.compareTo(new BigDecimal(s.get("maximum").asString()))>0)throw new IllegalArgumentException();
        }
    }
    private static void bound(int n,JsonNode s,String min,String max) {if(s.has(min)&&n<s.get(min).asInt() || s.has(max)&&n>s.get(max).asInt())throw new IllegalArgumentException();}
}
