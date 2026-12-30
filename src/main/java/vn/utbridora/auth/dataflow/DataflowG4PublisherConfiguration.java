package vn.utbridora.auth.dataflow;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.*;
import tools.jackson.databind.json.JsonMapper;
import java.nio.file.*;import java.security.KeyFactory;import java.security.spec.PKCS8EncodedKeySpec;import java.time.Clock;import java.util.*;

/** Server-owned explicit configuration. Never accepts a signing key/root map from request/raw. */
@Configuration(proxyBeanMethods=false)
@ConditionalOnProperty(prefix="app.dataflow.g4",name="enabled",havingValue="true")
@EnableConfigurationProperties(DataflowG4PublisherConfiguration.Settings.class)
public class DataflowG4PublisherConfiguration {
    @ConfigurationProperties(prefix="app.dataflow.g4",ignoreUnknownFields=false)
    public record Settings(boolean enabled,String issuer,String clientId,String credentialId,Path privateKeyFile,Path exchange,Path state,List<DataflowG4NativeBoundary.RootBinding> bindings){
        public Settings{bindings=bindings==null?List.of():List.copyOf(bindings);if(enabled&&(issuer==null||clientId==null||credentialId==null||privateKeyFile==null||exchange==null||state==null||!privateKeyFile.isAbsolute()||!exchange.isAbsolute()||!state.isAbsolute()||bindings.isEmpty()))throw new IllegalArgumentException("Explicit native G4 signer configuration required");}
        @Override public String toString(){return "NativeG4Settings[enabled="+enabled+"]";}
    }
    @Bean public DataflowG4NativeBoundary dataflowG4NativeBoundary(DataflowScopeAdapter scopes,Settings settings,ObjectProvider<Clock> clocks,ObjectProvider<JsonMapper> mappers){
        try{
            var file=settings.privateKeyFile().normalize();if(!Files.isRegularFile(file,LinkOption.NOFOLLOW_LINKS)||!file.toRealPath().equals(file)||Files.size(file)>1024||file.startsWith(settings.exchange().normalize())||file.startsWith(settings.state().normalize()))throw new IllegalArgumentException("Invalid native signer material location");
            var key=KeyFactory.getInstance("Ed25519").generatePrivate(new PKCS8EncodedKeySpec(Files.readAllBytes(file)));
            return new DataflowG4NativeBoundary(scopes,settings.bindings(),settings.issuer(),settings.clientId(),settings.credentialId(),key,settings.exchange(),settings.state(),clocks.getIfAvailable(Clock::systemUTC),mappers.getIfAvailable(()->JsonMapper.builder().build()));
        }catch(Exception invalid){throw new IllegalArgumentException("Native G4 signer configuration unavailable");}
    }
}
