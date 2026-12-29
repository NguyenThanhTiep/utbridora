package vn.utbridora.auth.partner;

import java.math.BigDecimal;
import java.net.URI;
import java.text.Normalizer;
import java.util.*;
import tools.jackson.databind.*;
import tools.jackson.databind.json.JsonMapper;
import static vn.utbridora.auth.operations.WorkflowValues.failure;

/** Versioned approved schemas; no coercion or acceptance of unknown fields. */
public final class PartnerJson {
    public static final JsonMapper JSON=JsonMapper.builder().enable(DeserializationFeature.FAIL_ON_READING_DUP_TREE_KEY,DeserializationFeature.FAIL_ON_TRAILING_TOKENS).build();
    private static final Map<String,JsonNode> DEFS=new HashMap<>();
    static {for(String resource:List.of("network-schemas-v1.json","schemas-v1.1.json","network-runtime-v1.0.1.json"))try(var in=PartnerJson.class.getResourceAsStream("/partner/"+resource)){if(in==null)throw new IllegalStateException(resource);JSON.readTree(in).get("$defs").properties().forEach(e->DEFS.put(e.getKey(),e.getValue()));}catch(java.io.IOException e){throw new ExceptionInInitializerError(e);}}
    private PartnerJson(){}
    public static JsonNode input(String body,String schema){try{if(body==null||body.getBytes(java.nio.charset.StandardCharsets.UTF_8).length>65536)throw new IllegalArgumentException();var node=normalize(JSON.readTree(body));validate(node,DEFS.get(schema));return node;}catch(RuntimeException invalid){throw failure(400,"INVALID_REQUEST");}}
    public static void require(JsonNode node,String schema){validate(node,DEFS.get(schema));}
    public static JsonNode tree(Object v){return JSON.valueToTree(v);}
    public static Object wire(JsonNode n){return JSON.convertValue(n,Object.class);}
    public static JsonNode stored(Object value){return JSON.readTree(value.toString());}
    public static String encode(Object v){return JSON.writeValueAsString(v);}
    public static Map<String,Object> obj(Object... pairs){var m=new LinkedHashMap<String,Object>();for(int i=0;i<pairs.length;i+=2)m.put(pairs[i].toString(),pairs[i+1]);return m;}
    private static JsonNode normalize(JsonNode n){if(n.isObject()){var v=JSON.createObjectNode();n.properties().forEach(e->v.set(e.getKey(),normalize(e.getValue())));return v;}if(n.isArray()){var v=JSON.createArrayNode();n.forEach(e->v.add(normalize(e)));return v;}return n.isString()?JSON.getNodeFactory().stringNode(Normalizer.normalize(n.asString().trim(),Normalizer.Form.NFC)):n;}
    private static boolean matches(JsonNode n,JsonNode s){try{validate(n,s);return true;}catch(IllegalArgumentException e){return false;}}
    private static void invalid(){throw new IllegalArgumentException("Schema mismatch");}
    static void validate(JsonNode n,JsonNode s){
        if(n==null||s==null)invalid();
        if(s.isBoolean()){if(!s.asBoolean())invalid();return;}
        if(s.has("$ref")){validate(n,DEFS.get(s.get("$ref").asString().substring("#/$defs/".length())));return;}
        if(s.has("const")&&!s.get("const").equals(n))invalid();
        if(s.has("enum")){boolean found=false;for(var v:s.get("enum"))if(v.equals(n))found=true;if(!found)invalid();}
        if(s.has("allOf"))for(var v:s.get("allOf"))validate(n,v);
        if(s.has("oneOf")){int count=0;for(var v:s.get("oneOf"))if(matches(n,v))count++;if(count!=1)invalid();}
        if(s.has("anyOf")){boolean found=false;for(var v:s.get("anyOf"))if(matches(n,v))found=true;if(!found)invalid();}
        if(s.has("not")&&matches(n,s.get("not")))invalid();
        if(s.has("if")){if(matches(n,s.get("if"))){if(s.has("then"))validate(n,s.get("then"));}else if(s.has("else"))validate(n,s.get("else"));}
        if(s.has("type")&&!switch(s.get("type").asString()){case "object"->n.isObject();case "array"->n.isArray();case "string"->n.isString();case "integer"->n.isIntegralNumber();case "number"->n.isNumber();case "boolean"->n.isBoolean();case "null"->n.isNull();default->false;})invalid();
        if(n.isObject()){
            if(s.has("required"))for(var f:s.get("required"))if(!n.has(f.asString()))invalid();
            var props=s.path("properties");
            for(var e:n.properties()){
                if(props.has(e.getKey())) validate(e.getValue(),props.get(e.getKey()));
                else if(!s.path("additionalProperties").asBoolean(true)) invalid();
            }
        }else if(n.isArray()){
            bound(n.size(),s,"minItems","maxItems");if(s.has("items"))for(var v:n)validate(v,s.get("items"));
            if(s.path("uniqueItems").asBoolean(false)){var seen=new HashSet<JsonNode>();for(var v:n)if(!seen.add(v))invalid();}
            if(s.has("contains")){int count=0;for(var v:n)if(matches(v,s.get("contains")))count++;if(count<s.path("minContains").asInt(1)||count>s.path("maxContains").asInt(Integer.MAX_VALUE))invalid();}
        }else if(n.isString()){
            String text=n.asString();bound(text.codePointCount(0,text.length()),s,"minLength","maxLength");
            if(text.codePoints().anyMatch(c->Character.isISOControl(c)&&c!='\n'&&c!='\t'))invalid();
            if(s.has("pattern")&&!java.util.regex.Pattern.compile(s.get("pattern").asString()).matcher(text).find())invalid();
            switch(s.path("format").asString("")){case "date"->{if(!text.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}"))invalid();try{java.time.LocalDate.parse(text);}catch(java.time.format.DateTimeParseException ignored){invalid();}}case "date-time"->{if(!text.endsWith("Z"))invalid();try{java.time.Instant.parse(text);}catch(java.time.format.DateTimeParseException ignored){invalid();}}case "uuid"->{if(!text.matches("[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}"))invalid();}case "uri"->{var u=URI.create(text);if(!"https".equals(u.getScheme())||u.getHost()==null||u.getUserInfo()!=null)invalid();}default->{}}
        }else if(n.isNumber()){var v=new BigDecimal(n.asString());if(s.has("minimum")&&v.compareTo(new BigDecimal(s.get("minimum").asString()))<0||s.has("maximum")&&v.compareTo(new BigDecimal(s.get("maximum").asString()))>0)invalid();}
    }
    private static void bound(int v,JsonNode s,String min,String max){if(s.has(min)&&v<s.get(min).asInt()||s.has(max)&&v>s.get(max).asInt())invalid();}
    public static String uuid(String v){if(v==null||!v.matches("[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}"))throw failure(400,"INVALID_REQUEST");return v;}
    public static List<String> strings(JsonNode n){var r=new ArrayList<String>();n.forEach(v->r.add(v.asString()));return r;}
}
