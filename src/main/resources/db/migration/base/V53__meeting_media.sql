-- Additive media state. Join credentials have their own encrypted 90s receipt, never operation_records.
ALTER TABLE workspace_meetings
 ADD room_ref VARCHAR(64) NULL UNIQUE,
 ADD media_fence BIGINT NOT NULL DEFAULT 0,
 ADD media_desired VARCHAR(16) NOT NULL DEFAULT 'ABSENT',
 ADD media_enforcement VARCHAR(16) NOT NULL DEFAULT 'CONFIRMED';
ALTER TABLE workspace_meeting_participants ADD removed_at DATETIME(6) NULL;
CREATE TABLE workspace_meeting_admissions (
 id VARCHAR(36) PRIMARY KEY, meeting_id VARCHAR(36) NOT NULL, schedule_version BIGINT NOT NULL,
 user_id VARCHAR(36) NOT NULL, state VARCHAR(16) NOT NULL, version BIGINT NOT NULL DEFAULT 1,
 requested_at DATETIME(6) NOT NULL, approved_at DATETIME(6) NULL, expires_at DATETIME(6) NOT NULL,
 CHECK(state IN ('WAITING','APPROVED','DENIED','EXPIRED','CONSUMED')),
 FOREIGN KEY(meeting_id) REFERENCES workspace_meetings(id), FOREIGN KEY(user_id) REFERENCES users(id),
 INDEX ix_admission_meeting(meeting_id,schedule_version,user_id,state)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE workspace_meeting_identities (
 identity_ref VARCHAR(64) PRIMARY KEY, meeting_id VARCHAR(36) NOT NULL, schedule_version BIGINT NOT NULL,
 user_id VARCHAR(36) NOT NULL, session_ref VARCHAR(36) NOT NULL, security_version BIGINT NOT NULL,
 issued_at DATETIME(6) NOT NULL, credential_until DATETIME(6) NOT NULL, disabled_at DATETIME(6) NULL,
 revoked_at DATETIME(6) NULL, presence VARCHAR(16) NOT NULL DEFAULT 'UNKNOWN', presence_at DATETIME(6) NULL,
 FOREIGN KEY(meeting_id) REFERENCES workspace_meetings(id), FOREIGN KEY(user_id) REFERENCES users(id),
 INDEX ix_media_identity(meeting_id,user_id,disabled_at), INDEX ix_media_session(session_ref)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE workspace_meeting_join_receipts (
 user_id VARCHAR(36) NOT NULL, idempotency_key VARCHAR(128) NOT NULL, payload_hash CHAR(64) NOT NULL,
 meeting_id VARCHAR(36) NOT NULL, identity_ref VARCHAR(64) NOT NULL, session_ref VARCHAR(36) NOT NULL,
 schedule_version BIGINT NOT NULL, media_fence BIGINT NOT NULL, ciphertext TEXT NULL,
 expires_at DATETIME(6) NOT NULL, PRIMARY KEY(user_id,idempotency_key),
 FOREIGN KEY(meeting_id) REFERENCES workspace_meetings(id),
 FOREIGN KEY(identity_ref) REFERENCES workspace_meeting_identities(identity_ref)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE workspace_meeting_media_jobs (
 id VARCHAR(36) PRIMARY KEY, meeting_id VARCHAR(36) NOT NULL, kind VARCHAR(16) NOT NULL,
 target_user VARCHAR(36) NULL, media_fence BIGINT NOT NULL, schedule_version BIGINT NOT NULL,
 state VARCHAR(16) NOT NULL DEFAULT 'PENDING', attempts INT NOT NULL DEFAULT 0,
 lease_ref VARCHAR(36) NULL, lease_until DATETIME(6) NULL, next_at DATETIME(6) NOT NULL,
 error_code VARCHAR(64) NULL, reason_code VARCHAR(64) NULL, decision_ref VARCHAR(120) NULL, created_at DATETIME(6) NOT NULL,
 CHECK(kind IN ('OPEN','REMOVE','END')), CHECK(state IN ('PENDING','RUNNING','CONFIRMED','FAILED')),
 FOREIGN KEY(meeting_id) REFERENCES workspace_meetings(id), INDEX ix_media_job(state,next_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE workspace_meeting_webhooks (
 event_id VARCHAR(128) PRIMARY KEY, meeting_id VARCHAR(36) NOT NULL, event_type VARCHAR(48) NOT NULL,
 occurred_at DATETIME(6) NOT NULL, received_at DATETIME(6) NOT NULL,
 FOREIGN KEY(meeting_id) REFERENCES workspace_meetings(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
