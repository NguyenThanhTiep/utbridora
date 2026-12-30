package vn.utbridora.dataflow.security;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.boot.autoconfigure.condition.ConditionalOnWebApplication;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authorization.AuthorizationDecision;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configuration.WebSecurityCustomizer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.intercept.AuthorizationFilter;
import tools.jackson.databind.json.JsonMapper;

import java.time.Clock;
import java.util.UUID;

@Configuration(proxyBeanMethods = false)
@ConditionalOnWebApplication(type = ConditionalOnWebApplication.Type.SERVLET)
@EnableWebSecurity
@EnableConfigurationProperties(ServiceSecurityProperties.class)
class DataflowServiceSecurity {
    @Bean
    Clock dataflowServiceClock() {
        return Clock.systemUTC();
    }

    @Bean
    AuthenticationManager dataflowServiceAuthentication(ServiceSecurityProperties properties, Clock clock) {
        return new ServiceCredentialAuthentication(properties, clock);
    }

    @Bean
    SecurityFilterChain dataflowServiceFilterChain(HttpSecurity http, ServiceSecurityProperties properties,
                                                  AuthenticationManager authentication, Clock clock, JsonMapper json,
                                                  ObjectProvider<CurrentServiceGrants> grants) throws Exception {
        CurrentServiceGrants authority = grants.getIfAvailable(() -> request -> false);
        return http
                .csrf(csrf -> csrf.disable()) // This separate backend accepts only stateless service tokens.
                .formLogin(form -> form.disable())
                .httpBasic(basic -> basic.disable())
                .logout(logout -> logout.disable())
                .requestCache(cache -> cache.disable())
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .addFilterBefore(new ServiceRequestFilter(authentication, authority, properties, clock, json),
                        AuthorizationFilter.class)
                .authorizeHttpRequests(authorize -> authorize.anyRequest().access((currentAuthentication, context) -> {
                    var current = currentAuthentication.get();
                    var request = context.getRequest();
                    return new AuthorizationDecision(current.isAuthenticated()
                            && current.getPrincipal() instanceof CurrentServiceGrants.VerifiedRequest verified
                            && verified.target().equals(ServiceOperation.target(request.getMethod(), request.getRequestURI())));
                }))
                .build();
    }

    @Bean
    WebSecurityCustomizer dataflowRequestRejection(JsonMapper json) {
        return web -> web.requestRejectedHandler((request, response, failure) ->
                ServiceRequestFilter.reject(response, 403, UUID.randomUUID(), json));
    }
}
