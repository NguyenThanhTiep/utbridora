-- DF-DB-001–003. UUIDs and generation numbers are provided by the owning application.
CREATE TABLE source_connection (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    scope_key VARCHAR(180) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    version BIGINT NOT NULL DEFAULT 1,
    created_at DATETIME(6) NOT NULL DEFAULT (UTC_TIMESTAMP(6)),
    updated_at DATETIME(6) NOT NULL DEFAULT (UTC_TIMESTAMP(6)),
    kind ENUM('CASE_SCOPE','JOURNAL','TASK') NOT NULL,
    parent_connection_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    subject_ref CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    case_ref CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    term_ref CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    school_ref CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    enterprise_ref CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    source_system VARCHAR(128) NULL,
    project_ref VARCHAR(128) NULL,
    week_start DATE NOT NULL,
    state ENUM('ACTIVE','REVOKED','CLOSED') NOT NULL DEFAULT 'ACTIVE',
    schema_version VARCHAR(32) NOT NULL,
    candidate_version BIGINT NULL,
    mapping_version BIGINT NULL,
    link_version BIGINT NULL,
    coverage_version BIGINT NULL,
    rule_version VARCHAR(64) NULL,
    credential_ref VARCHAR(128) NULL,
    root_case_week_key VARCHAR(47) CHARACTER SET ascii COLLATE ascii_bin
        GENERATED ALWAYS AS (CASE WHEN kind = 'CASE_SCOPE' THEN CONCAT(case_ref, '/', week_start) END) STORED,
    PRIMARY KEY (id),
    UNIQUE KEY uq_connection_scope_id (scope_key, id),
    UNIQUE KEY uq_connection_scope_subject (scope_key, id, subject_ref),
    UNIQUE KEY uq_connection_scope_week (scope_key, id, week_start),
    UNIQUE KEY uq_connection_parent_binding
        (scope_key, id, week_start, subject_ref, case_ref, term_ref, school_ref, enterprise_ref),
    UNIQUE KEY uq_connection_root_case_week (root_case_week_key),
    UNIQUE KEY uq_connection_scope_kind (scope_key, kind),
    KEY ix_connection_case_state (case_ref, state),
    CONSTRAINT fk_connection_parent_scope
        FOREIGN KEY (scope_key, parent_connection_id, week_start, subject_ref, case_ref, term_ref, school_ref, enterprise_ref)
        REFERENCES source_connection (scope_key, id, week_start, subject_ref, case_ref, term_ref, school_ref, enterprise_ref),
    CONSTRAINT ck_connection_version CHECK (version >= 1 AND updated_at >= created_at),
    CONSTRAINT ck_connection_week CHECK (WEEKDAY(week_start) = 0),
    CONSTRAINT ck_connection_kind CHECK (
        (kind = 'CASE_SCOPE' AND scope_key = id AND parent_connection_id IS NULL
            AND source_system IS NULL AND project_ref IS NULL AND credential_ref IS NULL
            AND candidate_version IS NOT NULL AND candidate_version >= 0
            AND mapping_version IS NOT NULL AND mapping_version >= 0
            AND link_version IS NOT NULL AND link_version >= 0
            AND coverage_version IS NOT NULL AND coverage_version >= 0
            AND rule_version IS NOT NULL AND rule_version <> '')
        OR (kind IN ('JOURNAL','TASK') AND parent_connection_id IS NOT NULL
            AND parent_connection_id = scope_key AND id <> scope_key
            AND candidate_version IS NULL AND mapping_version IS NULL
            AND link_version IS NULL AND coverage_version IS NULL AND rule_version IS NULL
            AND (kind = 'JOURNAL' OR (source_system IS NOT NULL AND project_ref IS NOT NULL
                AND source_system <> '' AND project_ref <> '')))
    )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

CREATE TABLE source_identity (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    scope_key VARCHAR(180) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    version BIGINT NOT NULL DEFAULT 1,
    created_at DATETIME(6) NOT NULL DEFAULT (UTC_TIMESTAMP(6)),
    updated_at DATETIME(6) NOT NULL DEFAULT (UTC_TIMESTAMP(6)),
    connection_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    external_account_id VARCHAR(128) NOT NULL,
    subject_ref CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    mapping_version BIGINT NOT NULL,
    state ENUM('ACTIVE','RETIRED') NOT NULL,
    verified_by VARCHAR(128) NOT NULL,
    verified_at DATETIME(6) NOT NULL,
    retired_at DATETIME(6) NULL,
    active_alias_key VARCHAR(128) COLLATE utf8mb4_0900_bin
        GENERATED ALWAYS AS (CASE WHEN state = 'ACTIVE' THEN external_account_id END) STORED,
    PRIMARY KEY (id),
    UNIQUE KEY uq_identity_version (scope_key, connection_id, external_account_id, mapping_version),
    UNIQUE KEY uq_identity_active_alias (scope_key, connection_id, active_alias_key),
    KEY ix_identity_subject_state (subject_ref, state),
    CONSTRAINT fk_identity_connection_subject FOREIGN KEY (scope_key, connection_id, subject_ref)
        REFERENCES source_connection (scope_key, id, subject_ref),
    CONSTRAINT ck_identity_binding CHECK (connection_id <> scope_key AND external_account_id <> ''
        AND verified_by <> '' AND mapping_version >= 1 AND version >= 1 AND updated_at >= created_at),
    CONSTRAINT ck_identity_lifecycle CHECK (
        (state = 'ACTIVE' AND retired_at IS NULL)
        OR (state = 'RETIRED' AND retired_at IS NOT NULL AND retired_at >= verified_at)
    )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

CREATE TABLE ingestion_batch (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    scope_key VARCHAR(180) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    version BIGINT NOT NULL DEFAULT 1,
    created_at DATETIME(6) NOT NULL DEFAULT (UTC_TIMESTAMP(6)),
    updated_at DATETIME(6) NOT NULL DEFAULT (UTC_TIMESTAMP(6)),
    connection_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    file_generation CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    generation_no BIGINT NOT NULL,
    business_week DATE NOT NULL,
    parent_run_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    replay_request_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    schema_version VARCHAR(64) NOT NULL,
    normalization_version VARCHAR(64) NOT NULL,
    rule_version VARCHAR(64) NOT NULL,
    record_count INT NULL,
    chunk_count INT NULL,
    eof BOOLEAN NOT NULL DEFAULT FALSE,
    manifest JSON NOT NULL,
    state ENUM('PREPARING','PREPARED','PARTIAL','COMPLETE','QUARANTINED','FAILED') NOT NULL,
    terminal_count INT NOT NULL DEFAULT 0,
    accepted_count INT NOT NULL DEFAULT 0,
    duplicate_count INT NOT NULL DEFAULT 0,
    invalid_count INT NOT NULL DEFAULT 0,
    PRIMARY KEY (id),
    UNIQUE KEY uq_run_scope_connection_id (scope_key, connection_id, id),
    UNIQUE KEY uq_run_generation_binding (scope_key, connection_id, id, file_generation),
    UNIQUE KEY uq_run_generation (scope_key, connection_id, file_generation),
    UNIQUE KEY uq_run_generation_order (scope_key, connection_id, generation_no),
    UNIQUE KEY uq_run_replay_request (replay_request_id),
    KEY ix_run_state_created (state, created_at),
    KEY ix_run_scope_state_generation (scope_key, connection_id, state, generation_no),
    CONSTRAINT fk_run_connection_week FOREIGN KEY (scope_key, connection_id, business_week)
        REFERENCES source_connection (scope_key, id, week_start),
    CONSTRAINT fk_run_parent_scope FOREIGN KEY (scope_key, connection_id, parent_run_id)
        REFERENCES ingestion_batch (scope_key, connection_id, id),
    CONSTRAINT ck_run_binding CHECK (connection_id <> scope_key AND generation_no >= 1
        AND (parent_run_id IS NULL OR parent_run_id <> id) AND version >= 1 AND updated_at >= created_at),
    CONSTRAINT ck_run_counts CHECK (
        eof IN (0,1) AND JSON_TYPE(manifest) = 'OBJECT'
        AND ((record_count IS NULL AND chunk_count IS NULL AND terminal_count = 0)
            OR (record_count IS NOT NULL AND record_count BETWEEN 0 AND 200 AND chunk_count IS NOT NULL
                AND chunk_count = (record_count + 19) DIV 20 AND terminal_count <= record_count))
        AND accepted_count >= 0 AND duplicate_count >= 0 AND invalid_count >= 0
        AND terminal_count = accepted_count + duplicate_count + invalid_count
    ),
    CONSTRAINT ck_run_terminal CHECK (
        state NOT IN ('PREPARED','PARTIAL','COMPLETE')
        OR (record_count IS NOT NULL AND chunk_count IS NOT NULL AND eof = 1
            AND JSON_CONTAINS_PATH(manifest, 'all',
                '$.fileGeneration', '$.rawFileId', '$.recordCount', '$.eof', '$.processingSignature', '$.chunks') = 1
            AND JSON_TYPE(JSON_EXTRACT(manifest, '$.chunks')) = 'ARRAY'
            AND JSON_LENGTH(JSON_EXTRACT(manifest, '$.chunks')) = chunk_count
            AND (state <> 'COMPLETE' OR terminal_count = record_count))
    )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
