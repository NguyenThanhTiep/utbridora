package vn.utbridora.dataflow.persistence;

import java.util.Objects;
import java.util.UUID;

/** A DataFlow ROOT identifier. The SYSTEM audit scope is not a business scope. */
public record CaseScopeKey(UUID rootId) {
    public CaseScopeKey {
        Objects.requireNonNull(rootId);
    }

    String value() {
        return rootId.toString();
    }
}
