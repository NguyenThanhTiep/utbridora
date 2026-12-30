package vn.utbridora.dataflow.persistence;

import java.util.UUID;

/** The server UUID must be obtained from the approved, isolated instance before configuring access. */
public record DataflowDatabaseTarget(String host, int port, String schema, UUID serverUuid) {
    public static final String SCHEMA = "utb_dataflow_demo";

    public DataflowDatabaseTarget {
        if (!"127.0.0.1".equals(host) || (port != 13308 && port != 13318)
                || !SCHEMA.equals(schema) || serverUuid == null || serverUuid.equals(new UUID(0, 0))) {
            throw new IllegalArgumentException("DataFlow database target must name the approved loopback instance");
        }
    }

    String jdbcUrl() {
        return "jdbc:mysql://" + host + ":" + port + "/" + schema
                + "?sslMode=REQUIRED&connectionTimeZone=UTC&forceConnectionTimeZoneToSession=true"
                + "&connectTimeout=3000&socketTimeout=10000&allowMultiQueries=false&allowPublicKeyRetrieval=false";
    }
}
