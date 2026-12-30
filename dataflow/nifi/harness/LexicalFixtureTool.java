import vn.utbridora.dataflow.ingestion.*;
import static vn.utbridora.dataflow.ingestion.IngestionContracts.*;
import java.nio.file.*;
import java.util.*;
import java.security.MessageDigest;

/** Reuses the G3A pure parser/projection, not a running backend/API/SQL proof. */
class LexicalFixtureTool {
    public static void main(String[] args) throws Exception {
        Path dir = Path.of(args[0]);
        var json = new IngestionJson();
        var specs = json.tree(Files.readAllBytes(dir.resolve("fixture-spec.json")));
        var inventory = new ArrayList<Map<String,Object>>();
        for (var spec : specs) {
            String name = spec.get("name").asString();
            byte[] raw = Files.readAllBytes(dir.resolve("raw").resolve(spec.get("file").asString()));
            UUID generation = UUID.fromString(spec.get("generation").asString());
            UUID connection = UUID.fromString(spec.get("connection").asString());
            var row = new LinkedHashMap<String,Object>(); row.put("name",name);
            row.put("generation",generation); row.put("connection",connection);
            String hash = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(raw));
            row.put("rawHash",hash); row.put("rawBytes",raw.length);
            try {
                Parsed parsed = new NativeLexicalParser().parse(raw, Format.valueOf(spec.get("format").asString()));
                int n=parsed.records().size(); var chunks = new ArrayList<Chunk>();
                for(int seq=0;seq<(n+19)/20;seq++) chunks.add(new Chunk(seq,UUID.randomUUID(),seq*20+1,Math.min(n,(seq+1)*20)));
                var manifest=new Manifest(generation,UUID.randomUUID(),n,true,"nifi-v1",chunks);
                UUID run=UUID.randomUUID();
                var envelopes=new LexicalEnvelopeFactory().create(connection,run,"g3b1:"+manifest.rawFileId(),parsed,manifest);
                var headers=Map.of("df-run-id",run.toString(),"df-connection-id",connection.toString(),
                    "df-record-count",String.valueOf(n),"df-expected-chunks",String.valueOf(chunks.size()),"Cache-Control","no-store");
                var fixture=new LinkedHashMap<String,Object>();fixture.put("rawHash",hash);fixture.put("status",201);
                fixture.put("headers",headers);fixture.put("envelopes",envelopes);
                Files.writeString(dir.resolve("fixture-data").resolve(generation+".json"),json.write(fixture));
                Files.writeString(dir.resolve("fixture-data").resolve(generation+"-native.json"),json.write(parsed));
                row.put("records",n);row.put("chunks",chunks.size());row.put("run",run);row.put("status","PURE_PARSER_FIXTURE_READY");
            } catch(IngestionFailure failure) {
                row.put("status","PURE_PARSER_REJECTED");row.put("http",failure.status());row.put("code",failure.code());
            }
            inventory.add(row);
        }
        Files.writeString(dir.resolve("fixture-inventory.json"),json.write(inventory));
        System.out.println("Synthetic fixtures prepared: "+inventory.size()+"; no backend, HTTP or SQL started");
    }
}
