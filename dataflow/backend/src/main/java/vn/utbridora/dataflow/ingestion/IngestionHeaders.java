package vn.utbridora.dataflow.ingestion;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.security.core.Authentication;
import vn.utbridora.dataflow.security.CurrentServiceGrants;

import java.util.UUID;

final class IngestionHeaders {
    private IngestionHeaders() {}
    static String optional(HttpServletRequest request, String name) {
        var values = request.getHeaders(name);
        if (values == null || !values.hasMoreElements()) return null;
        String value = values.nextElement();
        if (values.hasMoreElements() || value == null || value.isBlank() || value.indexOf(',') >= 0) throw IngestionFailure.schema();
        return value;
    }
    static String required(HttpServletRequest request, String name) {
        String value = optional(request, name); if (value == null) throw IngestionFailure.schema(); return value;
    }
    static UUID uuid(HttpServletRequest request, String name) {
        String value = required(request, name);
        try {
            UUID uuid = UUID.fromString(value);
            if (value.length() != 36 || !uuid.toString().equalsIgnoreCase(value)) throw IngestionFailure.schema();
            return uuid;
        } catch (IllegalArgumentException invalid) { throw IngestionFailure.schema(); }
    }
    static void forbid(HttpServletRequest request, String... names) {
        for (String name : names) if (request.getHeader(name) != null) throw IngestionFailure.schema();
    }
    static CurrentServiceGrants.VerifiedRequest verified(Authentication authentication, HttpServletRequest request) {
        if (authentication == null || !authentication.isAuthenticated()
                || !(authentication.getPrincipal() instanceof CurrentServiceGrants.VerifiedRequest principal)
                || !(principal.scope() instanceof CurrentServiceGrants.ConnectionScope)
                || request.getHeader("Cookie") != null) throw new IngestionFailure(403, "DF_PERMISSION_DENIED");
        if (request.getQueryString() != null || (request.getHeader("Content-Encoding") != null
                && !"identity".equalsIgnoreCase(required(request, "Content-Encoding")))) throw IngestionFailure.schema();
        return principal;
    }
}
