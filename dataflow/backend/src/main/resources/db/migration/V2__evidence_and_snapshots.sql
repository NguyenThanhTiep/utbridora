-- DF-DB-004–008. All references below are local to the DataFlow schema.
CREATE TABLE source_record (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    scope_key VARCHAR(180) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    version BIGINT NOT NULL DEFAULT 1,
    created_at DATETIME(6) NOT NULL DEFAULT (UTC_TIMESTAMP(6)),
    updated_at DATETIME(6) NOT NULL DEFAULT (UTC_TIMESTAMP(6)),
    record_kind ENUM('RAW_FILE','SOURCE_VERSION','OCCURRENCE') NOT NULL,
    connection_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    run_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    raw_file_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    source_version_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    external_id VARCHAR(128) NULL,
    source_revision VARCHAR(64) NULL,
    payload_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
    raw_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
    raw_ref VARCHAR(256) NULL,
    generation CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    file_name VARCHAR(180) NULL,
    source_format ENUM('CSV','JSON') NULL,
    byte_size INT NULL,
    original_headers JSON NULL,
    ordinal INT NULL,
    physical_start_line INT NULL,
    json_pointer VARCHAR(512) NULL,
    original_cells JSON NULL,
    occurrence_state ENUM('PENDING','VALID','INVALID','DUPLICATE') NULL,
    availability ENUM('AVAILABLE','MISSING_CONTENT') NULL,
    raw_run_key CHAR(36) CHARACTER SET ascii COLLATE ascii_bin
        GENERATED ALWAYS AS (CASE WHEN record_kind = 'RAW_FILE' THEN run_id END) STORED,
    PRIMARY KEY (id),
    UNIQUE KEY uq_source_scope_id (scope_key, id),
    UNIQUE KEY uq_source_connection_id (scope_key, connection_id, id),
    UNIQUE KEY uq_source_run_id (scope_key, connection_id, run_id, id),
    UNIQUE KEY uq_source_raw_run (scope_key, connection_id, raw_run_key),
    UNIQUE KEY uq_source_version (scope_key, connection_id, external_id, source_revision, payload_hash),
    UNIQUE KEY uq_source_occurrence (raw_file_id, ordinal),
    KEY ix_source_run_kind (scope_key, connection_id, run_id, record_kind),
    CONSTRAINT fk_source_connection FOREIGN KEY (scope_key, connection_id)
        REFERENCES source_connection (scope_key, id),
    CONSTRAINT fk_source_run_scope FOREIGN KEY (scope_key, connection_id, run_id)
        REFERENCES ingestion_batch (scope_key, connection_id, id),
    CONSTRAINT fk_source_run_generation FOREIGN KEY (scope_key, connection_id, run_id, generation)
        REFERENCES ingestion_batch (scope_key, connection_id, id, file_generation),
    CONSTRAINT fk_source_raw_scope FOREIGN KEY (scope_key, connection_id, raw_file_id)
        REFERENCES source_record (scope_key, connection_id, id),
    CONSTRAINT fk_source_raw_run FOREIGN KEY (scope_key, connection_id, run_id, raw_file_id)
        REFERENCES source_record (scope_key, connection_id, run_id, id),
    CONSTRAINT fk_source_version_scope FOREIGN KEY (scope_key, connection_id, source_version_id)
        REFERENCES source_record (scope_key, connection_id, id),
    CONSTRAINT ck_source_version CHECK (connection_id <> scope_key AND version >= 1 AND updated_at >= created_at),
    CONSTRAINT ck_source_kind CHECK (
        (record_kind = 'RAW_FILE' AND run_id IS NOT NULL AND raw_file_id IS NULL AND source_version_id IS NULL
            AND external_id IS NULL AND source_revision IS NULL AND payload_hash IS NULL
            AND raw_hash IS NOT NULL AND raw_ref IS NOT NULL AND generation IS NOT NULL AND file_name IS NOT NULL
            AND source_format IS NOT NULL AND byte_size IS NOT NULL AND byte_size BETWEEN 0 AND 2097152
            AND (original_headers IS NULL OR (source_format = 'CSV' AND JSON_TYPE(original_headers) = 'ARRAY'))
            AND ordinal IS NULL AND physical_start_line IS NULL AND json_pointer IS NULL
            AND original_cells IS NULL AND occurrence_state IS NULL AND availability IS NOT NULL)
        OR (record_kind = 'SOURCE_VERSION' AND run_id IS NULL AND raw_file_id IS NULL AND source_version_id IS NULL
            AND external_id IS NOT NULL AND external_id <> '' AND source_revision IS NOT NULL AND source_revision <> ''
            AND payload_hash IS NOT NULL AND raw_hash IS NULL AND raw_ref IS NULL AND generation IS NULL
            AND file_name IS NULL AND source_format IS NULL AND byte_size IS NULL AND original_headers IS NULL
            AND ordinal IS NULL AND physical_start_line IS NULL AND json_pointer IS NULL
            AND original_cells IS NULL AND occurrence_state IS NULL AND availability IS NULL
            AND version = 1 AND updated_at = created_at)
        OR (record_kind = 'OCCURRENCE' AND raw_file_id IS NOT NULL AND raw_file_id <> id
            AND (source_version_id IS NULL OR source_version_id <> id)
            AND payload_hash IS NULL AND raw_hash IS NULL AND raw_ref IS NULL AND generation IS NULL
            AND file_name IS NULL AND byte_size IS NULL AND original_headers IS NULL
            AND ordinal IS NOT NULL AND ordinal BETWEEN 1 AND 200 AND original_cells IS NOT NULL
            AND JSON_TYPE(original_cells) = 'OBJECT' AND availability IS NULL AND occurrence_state IS NOT NULL
            AND ((physical_start_line IS NOT NULL AND physical_start_line >= 1 AND json_pointer IS NULL
                    AND (source_format IS NULL OR source_format = 'CSV'))
                OR (physical_start_line IS NULL AND json_pointer IS NOT NULL AND json_pointer <> ''
                    AND (source_format IS NULL OR source_format = 'JSON')))
            AND ((occurrence_state IN ('PENDING','INVALID') AND source_version_id IS NULL)
                OR (occurrence_state IN ('VALID','DUPLICATE') AND source_version_id IS NOT NULL)))
    )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

CREATE TABLE processing_result (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    scope_key VARCHAR(180) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    version BIGINT NOT NULL DEFAULT 1,
    created_at DATETIME(6) NOT NULL DEFAULT (UTC_TIMESTAMP(6)),
    updated_at DATETIME(6) NOT NULL DEFAULT (UTC_TIMESTAMP(6)),
    target_kind ENUM('SOURCE_VERSION','INVALID_OCCURRENCE') NOT NULL,
    source_version_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    occurrence_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    processing_signature VARCHAR(128) NOT NULL,
    work_ref VARCHAR(64) NULL,
    title VARCHAR(200) NULL,
    normalized_status ENUM('OPEN','IN_PROGRESS','DONE') NULL,
    work_date DATE NULL,
    activity_at DATETIME(6) NULL,
    normalized_details VARCHAR(2000) NULL,
    primary_status ENUM('VALID','INVALID','UNMATCHED') NOT NULL,
    field_errors JSON NOT NULL DEFAULT (JSON_ARRAY()),
    warning_codes JSON NOT NULL DEFAULT (JSON_ARRAY()),
    PRIMARY KEY (id),
    UNIQUE KEY uq_result_scope_id (scope_key, id),
    UNIQUE KEY uq_result_version_signature (source_version_id, processing_signature),
    UNIQUE KEY uq_result_occurrence_signature (occurrence_id, processing_signature),
    KEY ix_result_work_status (work_ref, primary_status),
    CONSTRAINT fk_result_source_version FOREIGN KEY (scope_key, source_version_id)
        REFERENCES source_record (scope_key, id),
    CONSTRAINT fk_result_occurrence FOREIGN KEY (scope_key, occurrence_id)
        REFERENCES source_record (scope_key, id),
    CONSTRAINT ck_result_immutable CHECK (version = 1 AND updated_at = created_at),
    CONSTRAINT ck_result_kind CHECK (
        ((target_kind = 'SOURCE_VERSION' AND source_version_id IS NOT NULL AND occurrence_id IS NULL
                AND primary_status IN ('VALID','UNMATCHED'))
            OR (target_kind = 'INVALID_OCCURRENCE' AND source_version_id IS NULL AND occurrence_id IS NOT NULL
                AND primary_status = 'INVALID'))
        AND processing_signature <> '' AND JSON_TYPE(field_errors) = 'ARRAY' AND JSON_TYPE(warning_codes) = 'ARRAY'
    )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

CREATE TABLE work_item (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    scope_key VARCHAR(180) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    version BIGINT NOT NULL DEFAULT 1,
    created_at DATETIME(6) NOT NULL DEFAULT (UTC_TIMESTAMP(6)),
    updated_at DATETIME(6) NOT NULL DEFAULT (UTC_TIMESTAMP(6)),
    scope_connection_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    work_ref VARCHAR(64) NOT NULL,
    week_start DATE NOT NULL,
    title VARCHAR(200) NOT NULL,
    selected_status ENUM('OPEN','IN_PROGRESS','DONE') NOT NULL,
    decision_version BIGINT NOT NULL,
    resolution_state ENUM('UNRESOLVED','RESOLVED','NONE') NOT NULL,
    selected BOOLEAN NOT NULL DEFAULT TRUE,
    exclusion_reason VARCHAR(500) NULL,
    last_actor_ref CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    last_reason VARCHAR(500) NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uq_work_scope_id (scope_key, id),
    UNIQUE KEY uq_work_reference (scope_key, week_start, work_ref),
    KEY ix_work_scope_selection (scope_key, selected, resolution_state),
    CONSTRAINT fk_work_root FOREIGN KEY (scope_key, scope_connection_id, week_start)
        REFERENCES source_connection (scope_key, id, week_start),
    CONSTRAINT ck_work_root CHECK (scope_connection_id = scope_key AND version >= 1 AND updated_at >= created_at
        AND work_ref <> '' AND title <> '' AND decision_version >= 0 AND selected IN (0,1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

CREATE TABLE work_evidence (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    scope_key VARCHAR(180) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    version BIGINT NOT NULL DEFAULT 1,
    created_at DATETIME(6) NOT NULL DEFAULT (UTC_TIMESTAMP(6)),
    updated_at DATETIME(6) NOT NULL DEFAULT (UTC_TIMESTAMP(6)),
    work_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    result_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    link_version BIGINT NOT NULL,
    link_state ENUM('ACTIVE','RETIRED') NOT NULL,
    link_kind ENUM('EXACT','MANUAL') NOT NULL,
    selected BOOLEAN NOT NULL,
    decision_version BIGINT NOT NULL,
    decision ENUM('EXCLUDE','RESTORE','INCLUDE','LINK') NOT NULL,
    reason VARCHAR(500) NULL,
    actor_ref CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    decided_at DATETIME(6) NOT NULL,
    conflict_group_key VARCHAR(128) NULL,
    conflict_codes JSON NOT NULL DEFAULT (JSON_ARRAY()),
    resolution_state ENUM('NONE','UNRESOLVED','RESOLVED') NOT NULL,
    active_result_key CHAR(36) CHARACTER SET ascii COLLATE ascii_bin
        GENERATED ALWAYS AS (CASE WHEN link_state = 'ACTIVE' THEN result_id END) STORED,
    PRIMARY KEY (id),
    UNIQUE KEY uq_link_history (work_id, result_id, link_version),
    UNIQUE KEY uq_link_active_result (scope_key, active_result_key),
    KEY ix_link_conflict (conflict_group_key, link_state),
    CONSTRAINT fk_link_work_scope FOREIGN KEY (scope_key, work_id) REFERENCES work_item (scope_key, id),
    CONSTRAINT fk_link_result_scope FOREIGN KEY (scope_key, result_id) REFERENCES processing_result (scope_key, id),
    CONSTRAINT ck_link_history CHECK (link_version >= 1 AND decision_version >= 0 AND selected IN (0,1)
        AND version >= 1 AND updated_at >= created_at AND JSON_TYPE(conflict_codes) = 'ARRAY')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

CREATE TABLE confirmed_weekly_snapshot (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    scope_key VARCHAR(180) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    version BIGINT NOT NULL DEFAULT 1,
    created_at DATETIME(6) NOT NULL DEFAULT (UTC_TIMESTAMP(6)),
    updated_at DATETIME(6) NOT NULL DEFAULT (UTC_TIMESTAMP(6)),
    scope_connection_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    week_start DATE NOT NULL,
    snapshot_version BIGINT NOT NULL,
    confirmation_key CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    request_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    confirmed_by CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    confirmed_at DATETIME(6) NOT NULL,
    snapshot_kind ENUM('REPORT_READY','DECISION_ONLY') NOT NULL,
    input_vector JSON NOT NULL,
    applied_vector JSON NOT NULL,
    selected_works JSON NOT NULL,
    selected_results JSON NOT NULL,
    evidence_manifest JSON NOT NULL,
    decisions JSON NOT NULL,
    coverage JSON NOT NULL,
    warnings JSON NOT NULL,
    completed_work TEXT NULL,
    difficulties TEXT NULL,
    next_plan TEXT NULL,
    evidence_file_ids JSON NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uq_snapshot_binding (scope_key, id, snapshot_version),
    UNIQUE KEY uq_snapshot_confirmation (scope_key, confirmation_key),
    UNIQUE KEY uq_snapshot_version (scope_key, week_start, snapshot_version),
    CONSTRAINT fk_snapshot_root FOREIGN KEY (scope_key, scope_connection_id, week_start)
        REFERENCES source_connection (scope_key, id, week_start),
    CONSTRAINT ck_snapshot_immutable CHECK (scope_connection_id = scope_key AND snapshot_version >= 1
        AND version = 1 AND updated_at = created_at),
    CONSTRAINT ck_snapshot_json CHECK (
        JSON_TYPE(input_vector) = 'OBJECT' AND JSON_TYPE(applied_vector) = 'OBJECT'
        AND JSON_TYPE(selected_works) = 'ARRAY' AND JSON_TYPE(selected_results) = 'ARRAY'
        AND JSON_TYPE(evidence_manifest) = 'ARRAY' AND JSON_TYPE(decisions) = 'OBJECT'
        AND JSON_CONTAINS_PATH(decisions, 'all', '$.inputPlan', '$.selectionEvents') = 1
        AND JSON_TYPE(JSON_EXTRACT(decisions, '$.inputPlan')) = 'OBJECT'
        AND JSON_TYPE(JSON_EXTRACT(decisions, '$.selectionEvents')) = 'ARRAY'
        AND JSON_TYPE(coverage) = 'OBJECT' AND JSON_TYPE(warnings) = 'ARRAY'
        AND JSON_LENGTH(selected_results) = JSON_LENGTH(evidence_manifest)
    ),
    CONSTRAINT ck_snapshot_kind CHECK (
        (snapshot_kind = 'DECISION_ONLY' AND JSON_LENGTH(selected_works) = 0 AND JSON_LENGTH(selected_results) = 0
            AND JSON_LENGTH(evidence_manifest) = 0 AND completed_work IS NULL AND difficulties IS NULL
            AND next_plan IS NULL AND evidence_file_ids IS NULL)
        OR (snapshot_kind = 'REPORT_READY' AND JSON_LENGTH(selected_works) > 0 AND JSON_LENGTH(selected_results) > 0
            AND completed_work IS NOT NULL AND CHAR_LENGTH(completed_work) BETWEEN 1 AND 10000
            AND difficulties IS NOT NULL AND CHAR_LENGTH(difficulties) <= 5000
            AND next_plan IS NOT NULL AND CHAR_LENGTH(next_plan) BETWEEN 1 AND 5000
            AND evidence_file_ids IS NOT NULL AND JSON_TYPE(evidence_file_ids) = 'ARRAY'
            AND JSON_LENGTH(evidence_file_ids) <= 20)
    )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
