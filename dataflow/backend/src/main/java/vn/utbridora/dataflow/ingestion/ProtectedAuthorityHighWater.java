package vn.utbridora.dataflow.ingestion;

import java.nio.ByteBuffer;import java.nio.channels.FileChannel;import java.nio.charset.StandardCharsets;import java.nio.file.*;import java.util.*;import java.util.concurrent.ConcurrentHashMap;import java.util.concurrent.TimeUnit;import java.util.concurrent.locks.ReentrantLock;

/** Service-owned anti-rollback metadata, separate from read-only issuer input and all business DBs. */
public final class ProtectedAuthorityHighWater implements SignedAuthorityDocuments.HighWater {
    private final Path directory;private final Map<String,ReentrantLock> locks=new ConcurrentHashMap<>();private final IngestionJson json;
    public ProtectedAuthorityHighWater(Path directory,IngestionJson json){if(directory==null||!directory.isAbsolute())throw new IllegalArgumentException("Explicit protected authority state required");this.directory=directory.normalize();this.json=Objects.requireNonNull(json);}
    @Override public void observe(String binding,long version,String digest){
        String key=ImmutableRawStore.sha256(binding.getBytes(StandardCharsets.UTF_8));ReentrantLock local=locks.computeIfAbsent(key,k->new ReentrantLock());boolean locked=false;
        try{
            locked=local.tryLock(1,TimeUnit.SECONDS);if(!locked)throw IngestionFailure.unavailable();
            if(!Files.isDirectory(directory,LinkOption.NOFOLLOW_LINKS)||!directory.toRealPath().equals(directory))throw IngestionFailure.unavailable();
            Path lockPath=directory.resolve(key+".lock"),state=directory.resolve(key+".json");if(Files.isSymbolicLink(lockPath)||Files.isSymbolicLink(state))throw IngestionFailure.unavailable();
            try(var channel=FileChannel.open(lockPath,StandardOpenOption.CREATE,StandardOpenOption.WRITE,LinkOption.NOFOLLOW_LINKS);var lock=channel.tryLock()){
                if(lock==null)throw IngestionFailure.unavailable();
                if(Files.exists(state,LinkOption.NOFOLLOW_LINKS)){
                    if(!Files.isRegularFile(state,LinkOption.NOFOLLOW_LINKS)||Files.size(state)>4096||!state.toRealPath().equals(state))throw IngestionFailure.unavailable();
                    var previous=json.tree(Files.readAllBytes(state));SignedAuthorityDocuments.keys(previous,Set.of("version","digest"));
                    if(!previous.path("version").isIntegralNumber()||previous.path("version").asLong()<1)throw IngestionFailure.unavailable();long old=previous.path("version").asLong();String hash=SignedAuthorityDocuments.string(previous,"digest");
                    if(old>version||old==version&&!hash.equals(digest))throw IngestionFailure.unavailable();if(old==version)return;
                }
                byte[] bytes=json.bytes(json.mapper.createObjectNode().put("version",version).put("digest",digest));Path temporary=Files.createTempFile(directory,"water-",".tmp");
                try(var output=FileChannel.open(temporary,StandardOpenOption.WRITE)){ByteBuffer buffer=ByteBuffer.wrap(bytes);while(buffer.hasRemaining())output.write(buffer);output.force(true);}
                Files.move(temporary,state,StandardCopyOption.ATOMIC_MOVE,StandardCopyOption.REPLACE_EXISTING);
            }
        }catch(InterruptedException stop){Thread.currentThread().interrupt();throw IngestionFailure.unavailable();}catch(Exception failure){throw IngestionFailure.unavailable();}finally{if(locked)local.unlock();}
    }
}
