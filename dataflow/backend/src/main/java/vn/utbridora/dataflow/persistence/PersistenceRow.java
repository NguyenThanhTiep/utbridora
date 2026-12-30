package vn.utbridora.dataflow.persistence;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.UUID;

final class PersistenceRow {
    private PersistenceRow() {}

    static UUID uuid(ResultSet row, String column) throws SQLException {
        String value = row.getString(column);
        if (value == null) return null;
        try {
            UUID id = UUID.fromString(value);
            if (!id.toString().equals(value)) throw PersistenceJson.invalid();
            return id;
        } catch (IllegalArgumentException malformed) {
            throw PersistenceJson.invalid();
        }
    }

    static Instant utc(ResultSet row, String column) throws SQLException {
        LocalDateTime value = row.getObject(column, LocalDateTime.class);
        return value == null ? null : value.toInstant(ZoneOffset.UTC);
    }
}
