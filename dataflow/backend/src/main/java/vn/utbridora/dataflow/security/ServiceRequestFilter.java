package vn.utbridora.dataflow.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;
import tools.jackson.databind.json.JsonMapper;
import vn.utbridora.dataflow.contract.DataflowErrorResponse;

import java.io.IOException;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.UUID;

import static vn.utbridora.dataflow.security.CurrentServiceGrants.*;
import static vn.utbridora.dataflow.security.ServiceOperation.canonicalUuid;

final class ServiceRequestFilter extends OncePerRequestFilter {
    private static final Logger LOG = LoggerFactory.getLogger(ServiceRequestFilter.class);
    private static final String CORRELATION = "X-Correlation-Id";
    private static final String CONNECTION = "X-Connection-Id";
    private static final String SUBJECT = "X-Subject-Id";
    private static final String CASE = "X-Case-Id";
    private static final String TERM = "X-Term-Id";
    private static final String SCHOOL = "X-School-Id";
    private static final String ENTERPRISE = "X-Enterprise-Id";
    private static final String OBSERVED = "X-Context-Observed-At";
    private static final List<String> GATEWAY_HEADERS = List.of(SUBJECT, CASE, TERM, SCHOOL, ENTERPRISE, OBSERVED);

    private final AuthenticationManager authenticator;
    private final CurrentServiceGrants currentGrants;
    private final ServiceSecurityProperties properties;
    private final Clock clock;
    private final JsonMapper json;

    ServiceRequestFilter(AuthenticationManager authenticator, CurrentServiceGrants currentGrants,
                         ServiceSecurityProperties properties, Clock clock, JsonMapper json) {
        this.authenticator = authenticator;
        this.currentGrants = currentGrants;
        this.properties = properties;
        this.clock = clock;
        this.json = json;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain next)
            throws ServletException, IOException {
        UUID suppliedCorrelation = uuidHeader(request, CORRELATION);
        UUID correlation = suppliedCorrelation == null ? UUID.randomUUID() : suppliedCorrelation;
        if (!request.isSecure()) {
            reject(response, 401, correlation, json);
            return;
        }
        ServiceCredentialAuthentication.Identity identity;
        try {
            String header = singleHeader(request, "Authorization");
            String token = header != null && header.regionMatches(true, 0, "Bearer ", 0, 7)
                    ? header.substring(7) : null;
            var authentication = authenticator.authenticate(
                    UsernamePasswordAuthenticationToken.unauthenticated("dataflow-service", token));
            identity = (ServiceCredentialAuthentication.Identity) authentication.getPrincipal();
        } catch (AuthenticationException denied) {
            reject(response, 401, correlation, json);
            return;
        }

        var client = identity.client();
        var target = ServiceOperation.target(request.getMethod(), request.getRequestURI());
        if (target == null || client.kind() != target.operation().kind()
                || !client.operations().contains(target.operation()) || suppliedCorrelation == null) {
            reject(response, 403, correlation, json);
            return;
        }
        if(target.operation()==ServiceOperation.CONFIRMATION){try{request=new vn.utbridora.dataflow.confirmation.ConfirmationBodyRequest(request);}catch(vn.utbridora.dataflow.ingestion.IngestionFailure malformed){response.setStatus(400);response.setContentType("application/json");response.getOutputStream().write(json.writeValueAsBytes(new DataflowErrorResponse(new DataflowErrorResponse.ErrorDetails("DF_SCHEMA_INVALID","Invalid confirmation request",DataflowErrorResponse.SourceSystem.DATAFLOW,null,List.of(),correlation,false))));return;}}
        Scope scope = switch (client.kind()) {
            case GATEWAY -> gatewayScope(request, client, target);
            case NIFI -> connectionScope(request, client);
        };
        if (scope == null) {
            reject(response, 403, correlation, json);
            return;
        }

        var verified = new VerifiedRequest(client.clientId(), identity.credentialId(), target, scope, correlation);
        boolean granted;
        try {
            granted = currentGrants.permits(verified);
        } catch (RuntimeException unavailable) {
            // Grant provider failure never reaches the handler or serializes provider details.
            reject(response, 503, correlation, json);
            return;
        }
        if (!granted) {
            reject(response, 403, correlation, json);
            return;
        }

        var context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(UsernamePasswordAuthenticationToken.authenticated(verified, null, List.of()));
        SecurityContextHolder.setContext(context);
        try {
            next.doFilter(request, response);
        } finally {
            SecurityContextHolder.clearContext();
        }
    }

    private GatewayScope gatewayScope(HttpServletRequest request, ServiceSecurityProperties.Client client,
                                      ServiceOperation.Target target) {
        if (request.getHeader(CONNECTION) != null) return null;
        UUID subject = uuidHeader(request, SUBJECT);
        UUID caseId = uuidHeader(request, CASE);
        UUID term = uuidHeader(request, TERM);
        UUID school = uuidHeader(request, SCHOOL);
        UUID enterprise = uuidHeader(request, ENTERPRISE);
        String observedHeader = singleHeader(request, OBSERVED);
        if (subject == null || caseId == null || term == null || school == null || enterprise == null
                || observedHeader == null || !client.caseIds().contains(caseId)) return null;

        try {
            var observed = OffsetDateTime.parse(observedHeader).toInstant();
            var now = clock.instant();
            if (observed.isBefore(now.minus(properties.contextMaxAge()))
                    || observed.isAfter(now.plus(properties.contextFutureSkew()))) return null;
            LocalDate week = null;
            if(target.operation()==ServiceOperation.CONFIRMATION){if(!(request instanceof vn.utbridora.dataflow.confirmation.ConfirmationBodyRequest body)||!caseId.equals(body.caseId))return null;week=body.week;}
            if (target.operation() == ServiceOperation.WORK_PREVIEW) {
                String weekValue = singleParameter(request, "weekStart");
                if (weekValue == null || !caseId.equals(canonicalUuid(singleParameter(request, "caseId")))) return null;
                week = LocalDate.parse(weekValue);
                if (week.getDayOfWeek() != DayOfWeek.MONDAY) return null;
            }
            return new GatewayScope(subject, caseId, term, school, enterprise, observed, week);
        } catch (DateTimeParseException invalid) {
            return null;
        }
    }

    private static ConnectionScope connectionScope(HttpServletRequest request, ServiceSecurityProperties.Client client) {
        if (GATEWAY_HEADERS.stream().anyMatch(name -> request.getHeader(name) != null)
                || request.getHeader("X-Actor-Id") != null || request.getHeader("X-Role") != null) return null;
        UUID connection = uuidHeader(request, CONNECTION);
        return connection != null && client.connectionIds().contains(connection) ? new ConnectionScope(connection) : null;
    }

    private static UUID uuidHeader(HttpServletRequest request, String name) {
        return canonicalUuid(singleHeader(request, name));
    }

    private static String singleHeader(HttpServletRequest request, String name) {
        var values = request.getHeaders(name);
        if (values == null || !values.hasMoreElements()) return null;
        String value = values.nextElement();
        return values.hasMoreElements() || value == null || value.indexOf(',') >= 0 ? null : value;
    }

    private static String singleParameter(HttpServletRequest request, String name) {
        var values = request.getParameterValues(name);
        return values == null || values.length != 1 ? null : values[0];
    }

    static void reject(HttpServletResponse response, int status, UUID correlation, JsonMapper json) throws IOException {
        String code = status == 401 ? "DF_SERVICE_AUTH" : status == 503 ? "DF_DEPENDENCY_UNAVAILABLE" : "DF_PERMISSION_DENIED";
        String message = status == 401 ? "Service authentication failed" : status == 503 ? "Current authority unavailable" : "Service access denied";
        LOG.debug("DataFlow service deny status={} correlationId={}", status, correlation);
        response.setStatus(status);
        response.setContentType("application/json");
        response.setHeader(CORRELATION, correlation.toString());
        response.setHeader("Cache-Control", "no-store");
        if (status == 401) response.setHeader("WWW-Authenticate", "Bearer");
        json.writeValue(response.getOutputStream(), new DataflowErrorResponse(
                new DataflowErrorResponse.ErrorDetails(code, message, DataflowErrorResponse.SourceSystem.DATAFLOW,
                        null, List.of(), correlation, false)));
    }
}
