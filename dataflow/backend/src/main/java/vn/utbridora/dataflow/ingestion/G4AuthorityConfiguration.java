package vn.utbridora.dataflow.ingestion;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.JdbcTransactionManager;
import vn.utbridora.dataflow.security.*;
import java.nio.file.Path;import java.security.*;import java.security.spec.X509EncodedKeySpec;import java.time.*;import java.util.*;

/** Explicit opt-in application wiring; no endpoint, native DB connection or startup provisioning. */
@Configuration(proxyBeanMethods=false)
@ConditionalOnProperty(name={"dataflow.g4-authority.enabled","dataflow.ingestion.enabled"},havingValue="true")
@EnableConfigurationProperties(G4AuthorityConfiguration.Settings.class)
class G4AuthorityConfiguration {
    @ConfigurationProperties(prefix="dataflow.g4-authority",ignoreUnknownFields=false)
    record Settings(boolean enabled,Path documents,Path archive,Path operators,Path state,List<Trust> anchors){
        Settings{anchors=anchors==null?List.of():List.copyOf(anchors);if(enabled&&(documents==null||archive==null||operators==null||state==null||!documents.isAbsolute()||!archive.isAbsolute()||!operators.isAbsolute()||!state.isAbsolute()||anchors.isEmpty()))throw new IllegalArgumentException("Explicit independent G4 authority configuration required");}
    }
    record Trust(String issuer,String publicKey,SignedAuthorityDocuments.Purpose purpose,Set<UUID> roots,long minimumVersion,Instant notBefore,Instant expiresAt){}
    @Bean SignedAuthorityDocuments signedAuthorityDocuments(Settings s,IngestionConfiguration.Settings ingestion,Clock clock,IngestionJson json){
        for(Path p:List.of(s.documents(),s.archive(),s.operators(),s.state()))if(p.normalize().startsWith(ingestion.rawRoot().normalize())||ingestion.rawRoot().normalize().startsWith(p.normalize()))throw new IllegalArgumentException("Authority configuration cannot share raw/inbox storage");
        if(s.operators().normalize().startsWith(s.documents().normalize())||s.operators().normalize().startsWith(s.archive().normalize())||s.documents().normalize().equals(s.archive().normalize()))throw new IllegalArgumentException("Operator policy, issuer input and immutable archive must be separate");
        if(s.state().normalize().startsWith(s.documents().normalize())||s.state().normalize().startsWith(s.archive().normalize())||s.documents().normalize().startsWith(s.state().normalize()))throw new IllegalArgumentException("Authority state must be service-owned and separate from issuer input/archive");
        try{var keys=new ArrayList<SignedAuthorityDocuments.Anchor>();for(var a:s.anchors())keys.add(new SignedAuthorityDocuments.Anchor(a.issuer(),KeyFactory.getInstance("Ed25519").generatePublic(new X509EncodedKeySpec(Base64.getDecoder().decode(a.publicKey()))),a.purpose(),a.roots(),a.minimumVersion(),a.notBefore(),a.expiresAt()));return new SignedAuthorityDocuments(s.documents(),keys,clock,json,new ProtectedAuthorityHighWater(s.state(),json));}catch(GeneralSecurityException invalid){throw new IllegalArgumentException("Invalid authority public anchor");}
    }
    @Bean SignedSourceOwnership signedSourceOwnership(SignedAuthorityDocuments documents){return new SignedSourceOwnership(documents);}
    @Bean SourceIdentityService g4SourceIdentityService(JdbcTemplate jdbc,SignedSourceOwnership ownership){return new SourceIdentityService(jdbc,ownership);}
    @Bean CatalogProvisioningService catalogProvisioningService(JdbcTemplate jdbc,JdbcTransactionManager tx,SignedAuthorityDocuments docs,Settings settings,Clock clock,IngestionJson json){return new CatalogProvisioningService(jdbc,tx,docs,new ProtectedOperatorDirectory(settings.operators(),new ProtectedAuthorityHighWater(settings.state(),json)),clock,settings.archive(),json);}
    @Bean G4GatewayCurrentGrants g4GatewayCurrentGrants(SignedAuthorityDocuments docs,JdbcTemplate jdbc,ServiceSecurityProperties registry,Clock clock){return new G4GatewayCurrentGrants(docs,jdbc,registry,clock);}
    @Bean @Primary CurrentServiceGrants g4CurrentServiceGrants(JdbcIngestionAuthority nifi,G4GatewayCurrentGrants gateway,ObjectProvider<vn.utbridora.dataflow.confirmation.ConfirmationAuthority> confirmations){return request->{if(request!=null&&request.target()!=null&&(request.target().operation()==ServiceOperation.CONFIRMATION||request.target().operation()==ServiceOperation.CONFIRMED_SNAPSHOT)){var provider=confirmations.getIfAvailable();return provider!=null&&provider.permits(request);}return request!=null&&request.scope() instanceof CurrentServiceGrants.ConnectionScope?nifi.permits(request):gateway.permits(request);};}
    @Bean G4CoverageReadService g4CoverageReadService(JdbcTemplate jdbc,CurrentServiceGrants grants,JdbcTransactionManager tx,CatalogProvisioningService catalog){return new G4CoverageReadService(jdbc,grants,tx,catalog);}
}
