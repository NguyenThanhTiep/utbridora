package vn.utbridora.dataflow.security;

import java.time.*;
import java.util.*;
import org.springframework.security.authentication.*;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

/** Isolated verification of the real authentication boundary; never changes application clocks. */
public final class G7CredentialClockProbe {
    public static void main(String[] args) {
        Instant end=Instant.parse("2027-01-02T17:00:00Z");
        String canary="G7_CANARY_ONLY_NOT_A_RUNTIME_SECRET_0123456789";
        var credential=new ServiceSecurityProperties.Credential("canary",true,end,new BCryptPasswordEncoder(12).encode(canary));
        var client=new ServiceSecurityProperties.Client("canary",ServiceOperation.PrincipalKind.GATEWAY,true,
            Set.of(ServiceOperation.WORK_PREVIEW),Set.of(UUID.randomUUID()),Set.of(),List.of(credential));
        var configuration=new ServiceSecurityProperties(Duration.ofSeconds(30),Duration.ofSeconds(5),List.of(client));
        for(var point:List.of(end.minusSeconds(1),end.minusNanos(1),end,end.plusNanos(1))) {
            boolean accepted;
            try { new ServiceCredentialAuthentication(configuration,Clock.fixed(point,ZoneOffset.UTC))
                .authenticate(UsernamePasswordAuthenticationToken.unauthenticated("dataflow-service",canary));accepted=true; }
            catch(BadCredentialsException expected){accepted=false;}
            if(accepted!=point.isBefore(end))throw new AssertionError("Expiry boundary mismatch");
        }
        try {new ServiceCredentialAuthentication(configuration,Clock.fixed(end.minusSeconds(1),ZoneOffset.UTC))
            .authenticate(UsernamePasswordAuthenticationToken.unauthenticated("dataflow-service",canary+"WRONG"));throw new AssertionError("Wrong token accepted");}
        catch(BadCredentialsException expected){}
        System.out.println("G7_REAL_AUTH_FIXED_CLOCK last-second=PASS last-nanosecond=PASS exclusive-end-denied=PASS after-denied=PASS wrong-token-denied=PASS; LIVE_PROOF=NO");
    }
}
