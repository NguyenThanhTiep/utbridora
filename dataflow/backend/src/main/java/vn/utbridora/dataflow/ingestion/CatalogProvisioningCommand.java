package vn.utbridora.dataflow.ingestion;

import java.io.*;import java.util.*;
import static vn.utbridora.dataflow.ingestion.SignedAuthorityDocuments.Scope;

/** Shared production command used by the standalone CLI and by isolated integration tests. Dry-run is default. */
public final class CatalogProvisioningCommand {
    public record Arguments(UUID operator,UUID root,boolean apply,long expectedRootVersion){}
    private final CatalogProvisioningService service;private final Map<UUID,Scope> scopes;private final IngestionJson json;
    public CatalogProvisioningCommand(CatalogProvisioningService service,Map<UUID,Scope> scopes,IngestionJson json){this.service=Objects.requireNonNull(service);this.scopes=Map.copyOf(scopes);this.json=json;}
    public CatalogProvisioningService.Result execute(String[] args,char[] password){var parsed=parse(args);var scope=scopes.get(parsed.root());if(scope==null)throw new IngestionFailure(403,"DF_PERMISSION_DENIED");return service.execute(parsed.operator(),password,scope,parsed.apply(),parsed.expectedRootVersion());}
    public int run(String[] args,BufferedReader input,PrintWriter output){char[] secret=null;try{String line=input.readLine();secret=line==null?new char[0]:line.toCharArray();var result=execute(args,secret);output.println(json.write(result));output.flush();return 0;}catch(Exception rejected){output.println("{\"error\":\"PROVISIONING_REJECTED\"}");output.flush();return 2;}finally{if(secret!=null)Arrays.fill(secret,'\0');}}
    public static Arguments parse(String[] args){UUID operator=null,root=null;boolean apply=false;long expected=-1;Set<String> seen=new HashSet<>();for(String arg:args){String key=arg.contains("=")?arg.substring(0,arg.indexOf('=')):arg;if(!seen.add(key))throw IngestionFailure.schema();switch(key){case "--operator"->operator=UUID.fromString(arg.substring(key.length()+1));case "--root"->root=UUID.fromString(arg.substring(key.length()+1));case "--expected-root-version"->expected=Long.parseLong(arg.substring(key.length()+1));case "--apply"->{if(!arg.equals("--apply"))throw IngestionFailure.schema();apply=true;}default->throw IngestionFailure.schema();}}if(operator==null||root==null||expected< -1||apply&&expected<1)throw IngestionFailure.schema();return new Arguments(operator,root,apply,expected);}
}
