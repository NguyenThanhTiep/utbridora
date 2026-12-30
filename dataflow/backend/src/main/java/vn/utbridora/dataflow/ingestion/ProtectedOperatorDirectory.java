package vn.utbridora.dataflow.ingestion;

import java.io.StringReader;import java.nio.charset.StandardCharsets;import java.nio.file.*;import java.time.Instant;import java.util.*;

/** Administrative configuration, separate from issuer packages/inbox. Re-read for each authorization and commit. */
public final class ProtectedOperatorDirectory implements CatalogProvisioningService.Operators {
    private final Path file;private long highestVersion;private String highestDigest;private final SignedAuthorityDocuments.HighWater water;
    public ProtectedOperatorDirectory(Path file){this(file,null);}
    public ProtectedOperatorDirectory(Path file,SignedAuthorityDocuments.HighWater water){if(file==null||!file.isAbsolute())throw new IllegalArgumentException("Explicit operator policy file required");this.file=file.normalize();this.water=water;}
    @Override public synchronized Optional<CatalogProvisioningService.Operator> current(UUID id){
        try{
            if(!Files.isRegularFile(file,LinkOption.NOFOLLOW_LINKS)||!file.toRealPath().equals(file)||Files.size(file)>32768)throw IngestionFailure.unavailable();
            byte[] bytes=Files.readAllBytes(file);if(bytes.length>32768)throw IngestionFailure.unavailable();String digest=ImmutableRawStore.sha256(bytes);var p=new Properties(){@Override public synchronized Object put(Object key,Object value){if(containsKey(key))throw IngestionFailure.unavailable();return super.put(key,value);}};p.load(new StringReader(new String(bytes,StandardCharsets.UTF_8)));if(!"g4-operators-v1".equals(p.getProperty("format")))throw IngestionFailure.unavailable();
            long version=Long.parseLong(p.getProperty("version"));if(version<1||version<highestVersion||version==highestVersion&&!Objects.equals(highestDigest,digest))throw IngestionFailure.unavailable();if(water!=null)water.observe("OPERATOR_POLICY:"+file,version,digest);highestVersion=version;highestDigest=digest;
            String ids=p.getProperty("operatorIds","");var allowed=new HashSet<UUID>();if(!ids.isBlank())for(String value:ids.split(","))if(!allowed.add(UUID.fromString(value)))throw IngestionFailure.unavailable();if(allowed.size()>32)throw IngestionFailure.unavailable();if(!allowed.contains(id))return Optional.empty();
            String prefix="operator."+id+".";String flag=p.getProperty(prefix+"enabled");if(!Set.of("true","false").contains(flag))throw IngestionFailure.unavailable();
            Set<UUID> roots=new HashSet<>();for(String root:p.getProperty(prefix+"roots","").split(","))roots.add(UUID.fromString(root));
            return Optional.of(new CatalogProvisioningService.Operator(id,Boolean.parseBoolean(flag),roots,Instant.parse(p.getProperty(prefix+"expiresAt")),p.getProperty(prefix+"verifier"),version));
        }catch(IngestionFailure failure){throw failure;}catch(Exception unavailable){throw IngestionFailure.unavailable();}
    }
}
