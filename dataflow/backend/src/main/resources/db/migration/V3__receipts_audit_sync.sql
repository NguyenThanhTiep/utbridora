-- DF-DB-009–011. MANIFEST_CHECK is read-only and has no receipt kind.
CREATE TABLE ingest_receipt (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    scope_key VARCHAR(180) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    version BIGINT NOT NULL DEFAULT 1,
    created_at DATETIME(6) NOT NULL DEFAULT (UTC_TIMESTAMP(6)),
    updated_at DATETIME(6) NOT NULL DEFAULT (UTC_TIMESTAMP(6)),
    connection_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    run_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    receipt_kind ENUM('PREPARE','CHUNK') NOT NULL,
    chunk_seq INT NOT NULL,
    chunk_key CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    request_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    state ENUM('PREPARED','COMMITTED','FILE_ERROR') NOT NULL,
    http_status INT NOT NULL,
    response_ref CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    response_json JSON NULL,
    accepted_count INT NOT NULL DEFAULT 0,
    duplicate_count INT NOT NULL DEFAULT 0,
    invalid_count INT NOT NULL DEFAULT 0,
    terminal_count INT NOT NULL DEFAULT 0,
    committed_at DATETIME(6) NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uq_receipt_dispatch (scope_key, connection_id, run_id, chunk_seq),
    CONSTRAINT fk_receipt_run FOREIGN KEY (scope_key, connection_id, run_id)
        REFERENCES ingestion_batch (scope_key, connection_id, id),
    CONSTRAINT fk_receipt_raw FOREIGN KEY (scope_key, connection_id, run_id, response_ref)
        REFERENCES source_record (scope_key, connection_id, run_id, id),
    CONSTRAINT ck_receipt_counts CHECK (version = 1 AND updated_at = created_at
        AND accepted_count >= 0 AND duplicate_count >= 0 AND invalid_count >= 0
        AND terminal_count = accepted_count + duplicate_count + invalid_count
        AND http_status BETWEEN 200 AND 599),
    CONSTRAINT ck_receipt_kind CHECK (
        (receipt_kind = 'PREPARE' AND chunk_seq = -1 AND response_ref IS NOT NULL AND response_json IS NULL
            AND state IN ('PREPARED','FILE_ERROR') AND terminal_count = 0)
        OR (receipt_kind = 'CHUNK' AND chunk_seq BETWEEN 0 AND 9 AND response_ref IS NULL
            AND state = 'COMMITTED' AND terminal_count BETWEEN 1 AND 20 AND response_json IS NOT NULL
            AND JSON_TYPE(response_json) = 'OBJECT'
            AND JSON_CONTAINS_PATH(response_json, 'all', '$.receiptId', '$.kind', '$.connectionId', '$.runId',
                '$.chunkSeq', '$.chunkKey', '$.state', '$.terminalCount', '$.accepted',
                '$.duplicate', '$.invalid', '$.runState') = 1
            AND OCTET_LENGTH(CAST(response_json AS CHAR CHARACTER SET utf8mb4)) <= 4096)
    )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

CREATE TABLE audit_log (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    scope_key VARCHAR(180) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    version BIGINT NOT NULL DEFAULT 1,
    created_at DATETIME(6) NOT NULL DEFAULT (UTC_TIMESTAMP(6)),
    updated_at DATETIME(6) NOT NULL DEFAULT (UTC_TIMESTAMP(6)),
    event_key CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    event_type VARCHAR(64) NOT NULL,
    actor_type ENUM('USER','SERVICE','OPERATOR','ANONYMOUS') NOT NULL,
    actor_ref VARCHAR(128) NULL,
    resource_kind VARCHAR(32) NOT NULL,
    resource_ref VARCHAR(128) NULL,
    correlation_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    reason VARCHAR(500) NULL,
    old_version BIGINT NULL,
    new_version BIGINT NULL,
    old_state VARCHAR(64) NULL,
    new_state VARCHAR(64) NULL,
    old_value_ref VARCHAR(256) NULL,
    new_value_ref VARCHAR(256) NULL,
    event_at DATETIME(6) NOT NULL,
    outcome ENUM('SUCCESS','DENIED','FAILED','PENDING') NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uq_audit_event (event_key),
    KEY ix_audit_scope_time (scope_key, event_at),
    KEY ix_audit_correlation (correlation_id),
    KEY ix_audit_resource (resource_kind, resource_ref),
    CONSTRAINT ck_audit_immutable CHECK (version = 1 AND updated_at = created_at),
    CONSTRAINT ck_audit_scope CHECK (
        (CHAR_LENGTH(scope_key) = 36 OR (scope_key = 'SYSTEM' AND outcome = 'DENIED'))
        AND ((actor_type = 'ANONYMOUS' AND actor_ref IS NULL)
            OR (actor_type <> 'ANONYMOUS' AND actor_ref IS NOT NULL AND actor_ref <> ''))
    )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

CREATE TABLE report_sync (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    scope_key VARCHAR(180) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    version BIGINT NOT NULL DEFAULT 1,
    created_at DATETIME(6) NOT NULL DEFAULT (UTC_TIMESTAMP(6)),
    updated_at DATETIME(6) NOT NULL DEFAULT (UTC_TIMESTAMP(6)),
    record_kind ENUM('COMMAND','DELIVERY','CURRENT','SUBMITTED','REVIEW','SYNC_FAILURE') NOT NULL,
    parent_sync_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    snapshot_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    snapshot_version BIGINT NULL,
    sync_key VARCHAR(180) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    payload_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    command_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    command_state ENUM('REQUESTED','DELIVERED','SYNC_PENDING','SYNC_FAILED','UNVERIFIED') NULL,
    action ENUM('CREATE','UPDATE_DRAFT') NULL,
    expected_report_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    expected_report_version BIGINT NULL,
    attempt_count INT NULL,
    report_ref CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    revision_no INT NULL,
    entity_version BIGINT NULL,
    source_state ENUM('DRAFT','SUBMITTED','REVIEWED') NULL,
    comparison_status VARCHAR(40) NULL,
    completed_work TEXT NULL,
    difficulties TEXT NULL,
    next_plan TEXT NULL,
    evidence_file_ids JSON NULL,
    reviewer_ref CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    review_comment VARCHAR(2000) NULL,
    submitted_at DATETIME(6) NULL,
    reviewed_at DATETIME(6) NULL,
    receipt_recorded_at DATETIME(6) NULL,
    captured_at DATETIME(6) NULL,
    last_successful_sync_at DATETIME(6) NULL,
    failure_anchor ENUM('C','R') NULL,
    refresh_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    stage ENUM('PREPARE_DISPATCH','WRITER','DELIVERY_OBSERVATION','REPORT_READ','REVIEW_READ','REFRESH_OBSERVATION') NULL,
    logical_attempt INT NULL,
    error_code VARCHAR(64) NULL,
    effect_outcome ENUM('COMMITTED','NOT_COMMITTED','UNVERIFIED') NULL,
    command_unique_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin
        GENERATED ALWAYS AS (CASE WHEN record_kind = 'COMMAND' THEN command_id END) STORED,
    command_binding VARCHAR(180) CHARACTER SET ascii COLLATE ascii_bin
        GENERATED ALWAYS AS (CASE WHEN record_kind = 'COMMAND' THEN
            CONCAT(snapshot_id, ':', snapshot_version, ':', action, ':',
                COALESCE(expected_report_id, '-'),
                ':', COALESCE(CAST(expected_report_version AS CHAR CHARACTER SET ascii), '-')) END) STORED,
    PRIMARY KEY (id),
    UNIQUE KEY uq_sync_scope_key (scope_key, sync_key),
    UNIQUE KEY uq_sync_command_id (command_unique_id),
    UNIQUE KEY uq_sync_command_binding (scope_key, command_binding),
    UNIQUE KEY uq_sync_parent_command (scope_key, id, command_unique_id),
    KEY ix_sync_report_history (report_ref, revision_no, entity_version, captured_at),
    CONSTRAINT fk_sync_snapshot_version FOREIGN KEY (scope_key, snapshot_id, snapshot_version)
        REFERENCES confirmed_weekly_snapshot (scope_key, id, snapshot_version),
    CONSTRAINT fk_sync_parent_command FOREIGN KEY (scope_key, parent_sync_id, command_id)
        REFERENCES report_sync (scope_key, id, command_unique_id),
    CONSTRAINT ck_sync_version CHECK (
        updated_at >= created_at AND ((record_kind = 'COMMAND' AND version >= 1)
            OR (record_kind <> 'COMMAND' AND version = 1 AND updated_at = created_at))
        AND ((snapshot_id IS NULL AND snapshot_version IS NULL)
            OR (snapshot_id IS NOT NULL AND snapshot_version IS NOT NULL AND snapshot_version >= 1))
        AND (parent_sync_id IS NULL OR (parent_sync_id <> id AND command_id IS NOT NULL))
    ),
    CONSTRAINT ck_sync_command_fields CHECK (
        (record_kind = 'COMMAND' AND parent_sync_id IS NULL AND command_id IS NOT NULL
            AND snapshot_id IS NOT NULL AND command_state IS NOT NULL AND action IS NOT NULL
            AND attempt_count IS NOT NULL AND attempt_count BETWEEN 1 AND 3
            AND ((action = 'CREATE' AND expected_report_id IS NULL AND expected_report_version IS NULL)
                OR (action = 'UPDATE_DRAFT' AND expected_report_id IS NOT NULL
                    AND expected_report_version IS NOT NULL AND expected_report_version >= 1)))
        OR (record_kind <> 'COMMAND' AND command_state IS NULL AND action IS NULL AND attempt_count IS NULL
            AND expected_report_id IS NULL AND expected_report_version IS NULL)
    ),
    CONSTRAINT ck_sync_content CHECK (
        (record_kind IN ('DELIVERY','CURRENT','SUBMITTED','REVIEW')
            AND report_ref IS NOT NULL AND revision_no IS NOT NULL AND revision_no >= 1
            AND entity_version IS NOT NULL AND entity_version >= 1 AND source_state IS NOT NULL
            AND completed_work IS NOT NULL AND CHAR_LENGTH(completed_work) BETWEEN 1 AND 10000
            AND difficulties IS NOT NULL AND CHAR_LENGTH(difficulties) <= 5000
            AND next_plan IS NOT NULL AND CHAR_LENGTH(next_plan) BETWEEN 1 AND 5000
            AND evidence_file_ids IS NOT NULL AND JSON_TYPE(evidence_file_ids) = 'ARRAY'
            AND JSON_LENGTH(evidence_file_ids) <= 20)
        OR (record_kind IN ('COMMAND','SYNC_FAILURE') AND revision_no IS NULL AND entity_version IS NULL
            AND source_state IS NULL AND completed_work IS NULL AND difficulties IS NULL
            AND next_plan IS NULL AND evidence_file_ids IS NULL AND comparison_status IS NULL)
    ),
    CONSTRAINT ck_sync_observation_kind CHECK (
        (record_kind = 'DELIVERY' AND parent_sync_id IS NOT NULL AND command_id IS NOT NULL AND snapshot_id IS NOT NULL
            AND receipt_recorded_at IS NOT NULL AND source_state IS NOT NULL AND source_state = 'DRAFT')
        OR (record_kind = 'CURRENT' AND captured_at IS NOT NULL)
        OR (record_kind = 'SUBMITTED' AND submitted_at IS NOT NULL
            AND source_state IS NOT NULL AND source_state = 'SUBMITTED')
        OR (record_kind = 'REVIEW' AND submitted_at IS NOT NULL AND reviewed_at IS NOT NULL
            AND reviewer_ref IS NOT NULL AND review_comment IS NOT NULL
            AND source_state IS NOT NULL AND source_state = 'REVIEWED')
        OR record_kind IN ('COMMAND','SYNC_FAILURE')
    ),
    CONSTRAINT ck_sync_history_fields CHECK (
        (record_kind = 'DELIVERY' OR receipt_recorded_at IS NULL)
        AND (record_kind IN ('CURRENT','SUBMITTED','REVIEW') OR submitted_at IS NULL)
        AND (record_kind IN ('CURRENT','REVIEW') OR (reviewed_at IS NULL AND reviewer_ref IS NULL AND review_comment IS NULL))
    ),
    CONSTRAINT ck_sync_failure CHECK (
        (record_kind = 'SYNC_FAILURE' AND failure_anchor IS NOT NULL AND stage IS NOT NULL
            AND logical_attempt IS NOT NULL AND logical_attempt BETWEEN 1 AND 3
            AND error_code IS NOT NULL AND error_code <> '' AND effect_outcome IS NOT NULL
            AND ((failure_anchor = 'C' AND command_id IS NOT NULL AND refresh_id IS NULL
                    AND stage IN ('PREPARE_DISPATCH','WRITER','DELIVERY_OBSERVATION'))
                OR (failure_anchor = 'R' AND refresh_id IS NOT NULL AND command_id IS NULL
                    AND parent_sync_id IS NULL AND stage IN ('REPORT_READ','REVIEW_READ','REFRESH_OBSERVATION'))))
        OR (record_kind <> 'SYNC_FAILURE' AND failure_anchor IS NULL AND refresh_id IS NULL
            AND stage IS NULL AND logical_attempt IS NULL AND effect_outcome IS NULL AND error_code IS NULL)
    ),
    CONSTRAINT ck_sync_canonical_key CHECK (
        sync_key = CASE record_kind
            WHEN 'COMMAND' THEN CONCAT('COMMAND:', command_id)
            WHEN 'DELIVERY' THEN CONCAT('DELIVERY:', command_id)
            WHEN 'CURRENT' THEN CONCAT('CURRENT:', report_ref, ':', revision_no, ':', entity_version, ':v1')
            WHEN 'SUBMITTED' THEN CONCAT('SUBMITTED:', report_ref, ':', revision_no, ':', entity_version, ':v1')
            WHEN 'REVIEW' THEN CONCAT('REVIEW:', report_ref, ':', revision_no, ':', entity_version, ':v1')
            WHEN 'SYNC_FAILURE' THEN CONCAT('FAIL:', failure_anchor, ':',
                COALESCE(command_id, refresh_id), ':', stage, ':', logical_attempt)
        END
    )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
