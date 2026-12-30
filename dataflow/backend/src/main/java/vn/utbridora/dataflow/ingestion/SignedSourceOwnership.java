package vn.utbridora.dataflow.ingestion;

import java.util.*;
import static vn.utbridora.dataflow.ingestion.SignedAuthorityDocuments.*;

/** Directory evidence is independent of a source file, local alias mapping, native actor and service principal. */
public final class SignedSourceOwnership implements SourceIdentityService.Ownership {
    private final SignedAuthorityDocuments documents;
    public SignedSourceOwnership(SignedAuthorityDocuments documents){this.documents=Objects.requireNonNull(documents);}
    public void requireAccess(JdbcIngestionAuthority.Connection connection){var view=documents.read(Purpose.SOURCE_OWNERSHIP,Scope.of(connection));documents.holdCurrent(view);validate(view);}
    @Override public SourceIdentityService.Outcome resolve(JdbcIngestionAuthority.Connection connection,String alias){
        var view=documents.read(Purpose.SOURCE_OWNERSHIP,Scope.of(connection));documents.holdCurrent(view);validate(view);
        var entries=view.body().path("accounts");UUID owner=null;
        for(var entry:entries){if(!UUID.fromString(string(entry,"connectionId")).equals(connection.id())||!string(entry,"alias").equals(alias))continue;
            if(!Objects.equals(nullable(entry.get("sourceSystem")),connection.sourceSystem())||!Objects.equals(nullable(entry.get("project")),connection.project()))throw IngestionFailure.unavailable();
            if(entry.path("revoked").asBoolean())return SourceIdentityService.Outcome.UNKNOWN;
            owner=UUID.fromString(string(entry,"ownerSubject"));
        }
        return owner==null?SourceIdentityService.Outcome.UNKNOWN:owner.equals(connection.subject())?SourceIdentityService.Outcome.MATCH:SourceIdentityService.Outcome.WRONG_SUBJECT;
    }
    private static String nullable(tools.jackson.databind.JsonNode n){if(n==null||!(n.isNull()||n.isString()))throw IngestionFailure.unavailable();return n.isNull()?null:n.asString();}
    private static void validate(View view){try{var body=view.body();keys(body,Set.of("accounts"));if(!body.path("accounts").isArray()||body.path("accounts").size()>100)throw IngestionFailure.unavailable();Set<String> seen=new HashSet<>();for(var entry:body.path("accounts")){keys(entry,Set.of("connectionId","alias","sourceSystem","project","ownerSubject","revoked"));UUID.fromString(string(entry,"connectionId"));UUID.fromString(string(entry,"ownerSubject"));if(!entry.path("revoked").isBoolean()||!seen.add(string(entry,"connectionId")+":"+string(entry,"alias")))throw IngestionFailure.unavailable();nullable(entry.get("sourceSystem"));nullable(entry.get("project"));}}catch(IngestionFailure known){throw known;}catch(RuntimeException malformed){throw IngestionFailure.unavailable();}}
}
