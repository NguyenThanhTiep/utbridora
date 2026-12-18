-- Batch 4 additive migration. No legacy data publication, grants or synthetic business data.
CREATE TABLE network_policies (
 policy_version VARCHAR(64) PRIMARY KEY, rules_json JSON NOT NULL,
 sha256 CHAR(64) NOT NULL, created_at DATETIME(6) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE network_connection_pairs (
 school_id VARCHAR(36) NOT NULL, enterprise_id VARCHAR(36) NOT NULL,
 declined_at DATETIME(6) NULL, declined_until DATETIME(6) NULL, latest_request_id VARCHAR(36) NULL,
 version BIGINT NOT NULL DEFAULT 1, PRIMARY KEY(school_id,enterprise_id),
 FOREIGN KEY(school_id) REFERENCES organizations(id), FOREIGN KEY(enterprise_id) REFERENCES organizations(id),
 CHECK(school_id<>enterprise_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE network_connections (
 id VARCHAR(36) PRIMARY KEY, school_id VARCHAR(36) NOT NULL, enterprise_id VARCHAR(36) NOT NULL,
 sender_id VARCHAR(36) NOT NULL, receiver_id VARCHAR(36) NOT NULL,
 state VARCHAR(24) NOT NULL, version BIGINT NOT NULL DEFAULT 1,
 data_json JSON NOT NULL, last_reason VARCHAR(1000) NULL, submission_no INT NOT NULL DEFAULT 1, policy_version VARCHAR(64) NOT NULL,
 created_by VARCHAR(36) NOT NULL, created_at DATETIME(6) NOT NULL, expires_at DATETIME(6) NOT NULL,
 updated_at DATETIME(6) NOT NULL, previous_request_id VARCHAR(36) NULL,
 open_school VARCHAR(36) GENERATED ALWAYS AS
  (CASE WHEN state IN ('PENDING','NEEDS_INFORMATION','ACCEPTED') THEN school_id ELSE NULL END) STORED,
 open_enterprise VARCHAR(36) GENERATED ALWAYS AS
  (CASE WHEN state IN ('PENDING','NEEDS_INFORMATION','ACCEPTED') THEN enterprise_id ELSE NULL END) STORED,
 UNIQUE(open_school,open_enterprise),
 FOREIGN KEY(school_id,enterprise_id) REFERENCES network_connection_pairs(school_id,enterprise_id),
 FOREIGN KEY(sender_id) REFERENCES organizations(id), FOREIGN KEY(receiver_id) REFERENCES organizations(id),
 FOREIGN KEY(created_by) REFERENCES users(id), FOREIGN KEY(previous_request_id) REFERENCES network_connections(id),
 FOREIGN KEY(policy_version) REFERENCES network_policies(policy_version),
 CHECK((sender_id=school_id AND receiver_id=enterprise_id) OR (sender_id=enterprise_id AND receiver_id=school_id)),
 CHECK(state IN ('PENDING','NEEDS_INFORMATION','ACCEPTED','DECLINED','WITHDRAWN','EXPIRED','CLOSED')),
 CHECK(version BETWEEN 1 AND 9007199254740991), CHECK(submission_no>=1), CHECK(expires_at>created_at),
 INDEX ix_net_conn_in(receiver_id,state,created_at,id), INDEX ix_net_conn_out(sender_id,state,created_at,id),
 INDEX ix_net_conn_expiry(state,expires_at,id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE network_connection_submissions (
 request_id VARCHAR(36) NOT NULL, sequence INT NOT NULL, data_json JSON NOT NULL,
 snapshot_sha256 CHAR(64) NOT NULL, actor_id VARCHAR(36) NOT NULL, created_at DATETIME(6) NOT NULL,
 PRIMARY KEY(request_id,sequence), FOREIGN KEY(request_id) REFERENCES network_connections(id),
 FOREIGN KEY(actor_id) REFERENCES users(id), CHECK(sequence>=1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE network_connection_history (
 id VARCHAR(36) PRIMARY KEY, request_id VARCHAR(36) NOT NULL, sequence BIGINT NOT NULL,
 submission_no INT NOT NULL, event_type VARCHAR(32) NOT NULL, resulting_state VARCHAR(24) NOT NULL,
 actor_id VARCHAR(36) NULL, actor_org_id VARCHAR(36) NULL, reason VARCHAR(1000) NULL, occurred_at DATETIME(6) NOT NULL,
 UNIQUE(request_id,sequence), FOREIGN KEY(request_id,submission_no) REFERENCES network_connection_submissions(request_id,sequence),
 FOREIGN KEY(actor_id) REFERENCES users(id), FOREIGN KEY(actor_org_id) REFERENCES organizations(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE network_connection_send_events (
 request_id VARCHAR(36) PRIMARY KEY, sender_id VARCHAR(36) NOT NULL, committed_at DATETIME(6) NOT NULL,
 FOREIGN KEY(request_id) REFERENCES network_connections(id), FOREIGN KEY(sender_id) REFERENCES organizations(id),
 INDEX ix_net_quota_sender(sender_id,committed_at,request_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE network_review_cases (
 id VARCHAR(36) PRIMARY KEY, requester_id VARCHAR(36) NOT NULL, assigned_reviewer_id VARCHAR(36) NULL,
 application_id VARCHAR(36) NULL, connection_id VARCHAR(36) NULL, organization_id VARCHAR(36) NULL,
 state VARCHAR(24) NOT NULL DEFAULT 'DRAFT', version BIGINT NOT NULL DEFAULT 1,
 requested_party VARCHAR(16) NULL, draft_json JSON NOT NULL, current_sequence INT NOT NULL DEFAULT 0,
 public_reason VARCHAR(1000) NULL, internal_note VARCHAR(2000) NOT NULL DEFAULT '',
 created_at DATETIME(6) NOT NULL, updated_at DATETIME(6) NOT NULL,
 FOREIGN KEY(requester_id) REFERENCES users(id), FOREIGN KEY(assigned_reviewer_id) REFERENCES users(id),
 FOREIGN KEY(application_id) REFERENCES organization_applications(id), FOREIGN KEY(connection_id) REFERENCES network_connections(id),
 FOREIGN KEY(organization_id) REFERENCES organizations(id),
 CHECK((application_id IS NOT NULL)+(connection_id IS NOT NULL)+(organization_id IS NOT NULL)=1),
 CHECK(state IN ('DRAFT','SUBMITTED','UNDER_REVIEW','NEEDS_INFORMATION','RESOLVED','DISMISSED')),
 CHECK(version BETWEEN 1 AND 9007199254740991), INDEX ix_net_case_queue(state,created_at,id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE network_review_case_entries (
 case_id VARCHAR(36) NOT NULL, sequence INT NOT NULL, author_id VARCHAR(36) NOT NULL,
 visibility VARCHAR(24) NOT NULL, message VARCHAR(3000) NOT NULL, created_at DATETIME(6) NOT NULL,
 PRIMARY KEY(case_id,sequence), FOREIGN KEY(case_id) REFERENCES network_review_cases(id), FOREIGN KEY(author_id) REFERENCES users(id),
 CHECK(visibility IN ('REQUESTER_REVIEWER','AFFECTED_REVIEWER','REVIEWER_ONLY','RELATED_PARTIES')),
 CHECK(sequence>=1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE network_review_case_files (
 case_id VARCHAR(36) NOT NULL, sequence INT NOT NULL, file_id VARCHAR(36) NOT NULL,
 PRIMARY KEY(case_id,sequence,file_id), FOREIGN KEY(case_id,sequence) REFERENCES network_review_case_entries(case_id,sequence),
 FOREIGN KEY(file_id) REFERENCES files(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE network_review_case_grants (
 case_id VARCHAR(36) NOT NULL, user_id VARCHAR(36) NOT NULL, party_kind VARCHAR(16) NOT NULL,
 granted_by VARCHAR(36) NOT NULL, valid_until DATETIME(6) NOT NULL, revoked_at DATETIME(6) NULL,
 PRIMARY KEY(case_id,user_id), FOREIGN KEY(case_id) REFERENCES network_review_cases(id),
 FOREIGN KEY(user_id) REFERENCES users(id), FOREIGN KEY(granted_by) REFERENCES users(id),
 CHECK(party_kind IN ('AFFECTED','REQUESTER'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

ALTER TABLE network_connection_pairs ADD CONSTRAINT fk_net_pair_latest FOREIGN KEY(latest_request_id) REFERENCES network_connections(id);
ALTER TABLE network_review_case_grants ADD mandate_id VARCHAR(36) NULL, ADD FOREIGN KEY(mandate_id) REFERENCES organization_mandates(id);
CREATE TABLE network_notifications (
 id VARCHAR(36) PRIMARY KEY, event_id VARCHAR(36) NOT NULL, dedupe_key VARCHAR(200) NOT NULL,
 recipient_user_id VARCHAR(36) NOT NULL, scope_org_id VARCHAR(36) NULL,
 target_type VARCHAR(32) NOT NULL, target_id VARCHAR(36) NOT NULL, event_type VARCHAR(80) NOT NULL,
 message VARCHAR(500) NOT NULL, created_at DATETIME(6) NOT NULL, read_at DATETIME(6) NULL,
 UNIQUE(dedupe_key,recipient_user_id), FOREIGN KEY(recipient_user_id) REFERENCES users(id),
 FOREIGN KEY(scope_org_id) REFERENCES organizations(id),
 CHECK(target_type IN ('CONNECTION','REVIEW_CASE')), INDEX ix_network_notice_user(recipient_user_id,created_at,id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE network_notification_recipients (
 notification_id VARCHAR(36) PRIMARY KEY, outbox_id VARCHAR(36) NOT NULL,
 UNIQUE(outbox_id), FOREIGN KEY(notification_id) REFERENCES network_notifications(id), FOREIGN KEY(outbox_id) REFERENCES org_notification_outbox(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
INSERT INTO network_policies VALUES('NET-CONNECTION-1','{"id":"NET-CONNECTION-1","expirySeconds":2592000,"declinedCooldownSeconds":604800,"newPerSenderRolling86400Seconds":10,"reminderOffsetsSeconds":[604800,1814400],"openStates":["PENDING","NEEDS_INFORMATION","ACCEPTED"],"expiryAppliesTo":["PENDING","NEEDS_INFORMATION"],"reminderState":"PENDING","reminderRecipient":"Current receiver capable representatives; do not remind NEEDS_INFORMATION or already accepted","repeatPolicy":"Terminal reopen keeps previousRequestId; DECLINED cooldown pair-wide whichever side sends; fresh request consumes sender quota. Idempotent replay/existing pair does not consume quota."}','664fbd41d80fd5805c28b81b82fa006b2efc6e8b6dad09b22d32b41d67e86681','2026-11-29 00:00:00');
INSERT INTO permissions(code,resource,action,description) VALUES('organization:concern:review','organization_concern','review','Independent assigned ReviewCase purpose');
INSERT INTO role_permissions(role,permission_code) VALUES('ADMIN','organization:concern:review');

CREATE TABLE network_connection_reminders (request_id VARCHAR(36) NOT NULL, day_offset INT NOT NULL, checked_at DATETIME(6) NOT NULL, PRIMARY KEY(request_id,day_offset), FOREIGN KEY(request_id) REFERENCES network_connections(id), CHECK(day_offset IN (7,21))) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
