package vn.utbridora.dataflow.ingestion;

import org.springframework.jdbc.core.JdbcTemplate;import org.springframework.jdbc.support.JdbcTransactionManager;
import vn.utbridora.dataflow.persistence.*;
import java.io.*;import java.nio.charset.StandardCharsets;import java.nio.file.*;import java.security.*;import java.security.spec.X509EncodedKeySpec;import java.time.*;import java.util.*;

/** Run under the controlled service account. Fixed administrative config comes from deployment, never issuer/raw input. */
public final class CatalogProvisioningCli {
    private CatalogProvisioningCli(){}
    public static void main(String[] args){int exit=2;try{
        String configured=System.getenv("DATAFLOW_G4_PROVISIONING_CONFIG");if(configured==null)throw new IllegalArgumentException("Provisioning disabled");Properties p=properties(Path.of(configured));if(!"true".equals(p.getProperty("enabled")))throw new IllegalArgumentException("Provisioning disabled");
        var arguments=CatalogProvisioningCommand.parse(args);var json=new IngestionJson();var clock=Clock.systemUTC();
        Path docs=absolute(p,"documents"),state=absolute(p,"state"),archive=absolute(p,"archive"),operators=absolute(p,"operators"),inputRoot=absolute(p,"inputRoot");
        for(Path privatePath:List.of(docs,state,archive,operators))if(privatePath.startsWith(inputRoot)||inputRoot.startsWith(privatePath))throw new IllegalArgumentException("Independent configuration required");
        if(docs.startsWith(state)||state.startsWith(docs)||operators.startsWith(docs)||archive.equals(docs)||operators.startsWith(archive))throw new IllegalArgumentException("Independent configuration required");
        var anchors=new ArrayList<SignedAuthorityDocuments.Anchor>();for(String name:required(p,"anchors").split(",")){String prefix="anchor."+name+".";Set<UUID> roots=new HashSet<>();for(String root:required(p,prefix+"roots").split(","))roots.add(UUID.fromString(root));anchors.add(new SignedAuthorityDocuments.Anchor(required(p,prefix+"issuer"),KeyFactory.getInstance("Ed25519").generatePublic(new X509EncodedKeySpec(Base64.getDecoder().decode(required(p,prefix+"publicKey")))),SignedAuthorityDocuments.Purpose.CATALOG,roots,Long.parseLong(required(p,prefix+"minimumVersion")),Instant.parse(required(p,prefix+"notBefore")),Instant.parse(required(p,prefix+"expiresAt"))));}
        var target=new DataflowDatabaseTarget(required(p,"host"),Integer.parseInt(required(p,"port")),required(p,"schema"),UUID.fromString(required(p,"serverUuid")));
        Path credentialFile=absolute(p,"databaseCredentialFile");if(!Files.isRegularFile(credentialFile,LinkOption.NOFOLLOW_LINKS)||!credentialFile.toRealPath().equals(credentialFile)||Files.size(credentialFile)>4096||credentialFile.startsWith(docs)||credentialFile.startsWith(inputRoot))throw new IOException("Protected credential unavailable");String credential=Files.readString(credentialFile,StandardCharsets.UTF_8).strip();var ds=new CatalogProvisionerDataSource(target,credential);var jdbc=new JdbcTemplate(ds);
        var water=new ProtectedAuthorityHighWater(state,json);var documents=new SignedAuthorityDocuments(docs,anchors,clock,json,water);var service=new CatalogProvisioningService(jdbc,new JdbcTransactionManager(ds),documents,new ProtectedOperatorDirectory(operators,water),clock,archive,json);
        String prefix="scope."+arguments.root()+".";var scope=new SignedAuthorityDocuments.Scope(arguments.root(),UUID.fromString(required(p,prefix+"subject")),UUID.fromString(required(p,prefix+"caseId")),UUID.fromString(required(p,prefix+"term")),UUID.fromString(required(p,prefix+"school")),UUID.fromString(required(p,prefix+"enterprise")),LocalDate.parse(required(p,prefix+"week")));
        exit=new CatalogProvisioningCommand(service,Map.of(scope.root(),scope),json).run(args,new BufferedReader(new InputStreamReader(System.in,StandardCharsets.UTF_8)),new PrintWriter(System.out,true));
    }catch(Exception rejected){System.out.println("{\"error\":\"PROVISIONING_DISABLED_OR_UNAVAILABLE\"}");}if(exit!=0)System.exit(exit);}
    private static Properties properties(Path file)throws IOException{if(!file.isAbsolute()||!Files.isRegularFile(file,LinkOption.NOFOLLOW_LINKS)||!file.toRealPath().equals(file.normalize())||Files.size(file)>32768)throw new IOException("Protected configuration unavailable");var p=new Properties(){@Override public synchronized Object put(Object key,Object value){if(containsKey(key))throw new IllegalArgumentException("Duplicate protected setting");return super.put(key,value);}};try(var reader=Files.newBufferedReader(file,StandardCharsets.UTF_8)){p.load(reader);}return p;}
    private static Path absolute(Properties p,String name)throws IOException{Path file=Path.of(required(p,name));if(!file.isAbsolute())throw new IOException("Explicit protected path required");return file.normalize();}
    private static String required(Properties p,String name){String value=p.getProperty(name);if(value==null||value.isBlank())throw new IllegalArgumentException("Protected provisioning setting unavailable");return value;}
}
