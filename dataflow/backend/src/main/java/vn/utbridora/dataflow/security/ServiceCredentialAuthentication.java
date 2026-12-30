package vn.utbridora.dataflow.security;

import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

import java.time.Clock;
import java.util.List;
import java.util.regex.Pattern;

final class ServiceCredentialAuthentication implements AuthenticationManager {
    private static final Pattern OPAQUE_TOKEN = Pattern.compile("[A-Za-z0-9._~+/-]+={0,2}");
    private final ServiceSecurityProperties properties;
    private final Clock clock;
    private final BCryptPasswordEncoder encoder = new BCryptPasswordEncoder();

    ServiceCredentialAuthentication(ServiceSecurityProperties properties, Clock clock) {
        this.properties = properties;
        this.clock = clock;
    }

    record Identity(ServiceSecurityProperties.Client client, String credentialId) {}

    @Override
    public Authentication authenticate(Authentication candidate) {
        if (!(candidate.getCredentials() instanceof String token)
                || token.length() < 32 || token.length() > 72 || !OPAQUE_TOKEN.matcher(token).matches()) {
            throw rejected();
        }
        var now = clock.instant();
        Identity identity = null;
        for (var client : properties.clients()) {
            if (!client.enabled()) continue;
            for (var credential : client.credentials()) {
                if (!credential.enabled() || !credential.expiresAt().isAfter(now)) continue;
                if (!encoder.matches(token, credential.verifier())) continue;
                if (identity != null) throw rejected();
                identity = new Identity(client, credential.credentialId());
            }
        }
        if (identity == null) throw rejected();
        return UsernamePasswordAuthenticationToken.authenticated(identity, null, List.of());
    }

    private static BadCredentialsException rejected() {
        return new BadCredentialsException("Service authentication failed");
    }
}
