-- TARGET CONTRACT DDL ONLY. MySQL-compatible design, NOT a Flyway migration.
-- Never execute directly. Apply lifecycle target DDL first, then allocate migration numbers.
-- Actual clean/upgrade/lineage/charset/constraint tests remain required at implementation.
-- Existing organizations/users/memberships/files/organization_mandates are T1-owned.

CREATE TABLE network_policies (
 policy_version VARCHAR(64) PRIMARY KEY, rules_json JSON NOT NULL,
 sha256 CHAR(64) NOT NULL, created_at DATETIME(6) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE partner_profiles (
 id VARCHAR(36) PRIMARY KEY, organization_id VARCHAR(36) NOT NULL,
 draft_version BIGINT NOT NULL DEFAULT 1, draft_json JSON NULL,
 published_version BIGINT NULL, publication_sequence BIGINT NOT NULL DEFAULT 0,
 created_at DATETIME(6) NOT NULL, updated_at DATETIME(6) NOT NULL,
 UNIQUE(organization_id), FOREIGN KEY(organization_id) REFERENCES organizations(id),
 CHECK(draft_version BETWEEN 1 AND 9007199254740991),
 CHECK(publication_sequence BETWEEN 0 AND 9007199254740991)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE partner_publications (
 profile_id VARCHAR(36) NOT NULL, version BIGINT NOT NULL,
 organization_version BIGINT NOT NULL, data_json JSON NOT NULL,
 snapshot_sha256 CHAR(64) NOT NULL, published_by VARCHAR(36) NOT NULL,
 published_at DATETIME(6) NOT NULL, PRIMARY KEY(profile_id,version),
 FOREIGN KEY(profile_id) REFERENCES partner_profiles(id), FOREIGN KEY(published_by) REFERENCES users(id),
 CHECK(version BETWEEN 1 AND 9007199254740991)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
ALTER TABLE partner_profiles ADD CONSTRAINT fk_partner_current_publication
 FOREIGN KEY(id,published_version) REFERENCES partner_publications(profile_id,version);

CREATE TABLE partner_publication_files (
 profile_id VARCHAR(36) NOT NULL, publication_version BIGINT NOT NULL,
 slot VARCHAR(8) NOT NULL, file_id VARCHAR(36) NOT NULL,
 PRIMARY KEY(profile_id,publication_version,slot),
 UNIQUE(profile_id,publication_version,file_id),
 FOREIGN KEY(profile_id,publication_version) REFERENCES partner_publications(profile_id,version),
 FOREIGN KEY(file_id) REFERENCES files(id), CHECK(slot IN ('LOGO','COVER'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE network_connection_pairs (
 school_id VARCHAR(36) NOT NULL, enterprise_id VARCHAR(36) NOT NULL,
 declined_at DATETIME(6) NULL, latest_request_id VARCHAR(36) NULL,
 version BIGINT NOT NULL DEFAULT 1, PRIMARY KEY(school_id,enterprise_id),
 FOREIGN KEY(school_id) REFERENCES organizations(id), FOREIGN KEY(enterprise_id) REFERENCES organizations(id),
 CHECK(school_id<>enterprise_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE network_sender_fences (
 organization_id VARCHAR(36) PRIMARY KEY, version BIGINT NOT NULL DEFAULT 1,
 FOREIGN KEY(organization_id) REFERENCES organizations(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE network_connections (
 id VARCHAR(36) PRIMARY KEY, school_id VARCHAR(36) NOT NULL, enterprise_id VARCHAR(36) NOT NULL,
 sender_id VARCHAR(36) NOT NULL, receiver_id VARCHAR(36) NOT NULL,
 state VARCHAR(24) NOT NULL, version BIGINT NOT NULL DEFAULT 1,
 submission_no INT NOT NULL DEFAULT 1, policy_version VARCHAR(64) NOT NULL,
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
ALTER TABLE network_connection_pairs ADD CONSTRAINT fk_net_pair_latest
 FOREIGN KEY(latest_request_id) REFERENCES network_connections(id);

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

CREATE TABLE network_check_contexts (
 id VARCHAR(36) PRIMARY KEY, application_id VARCHAR(36) NULL, verification_id VARCHAR(36) NULL,
 input_kind VARCHAR(16) NOT NULL, input_version BIGINT NOT NULL, submission_no INT NULL,
 fingerprint CHAR(64) NOT NULL, policy_version VARCHAR(64) NOT NULL, input_json JSON NOT NULL,
 current_generation INT NOT NULL DEFAULT 0, created_at DATETIME(6) NOT NULL,
 UNIQUE(application_id,input_kind,input_version), UNIQUE(verification_id,submission_no),
 FOREIGN KEY(application_id) REFERENCES organization_applications(id),
 FOREIGN KEY(verification_id) REFERENCES enterprise_verifications(id),
 CHECK((application_id IS NOT NULL)+(verification_id IS NOT NULL)=1),
 CHECK(input_kind IN ('DRAFT','SUBMISSION')),
 CHECK((input_kind='DRAFT' AND application_id IS NOT NULL AND submission_no IS NULL)
  OR (input_kind='SUBMISSION' AND submission_no IS NOT NULL AND submission_no>=1)),
 CHECK(input_version BETWEEN 1 AND 9007199254740991)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE network_check_jobs (
 id VARCHAR(36) PRIMARY KEY, context_id VARCHAR(36) NOT NULL, generation INT NOT NULL,
 state VARCHAR(16) NOT NULL, attempt_count INT NOT NULL DEFAULT 0,
 next_attempt_at DATETIME(6) NOT NULL, lease_token VARCHAR(36) NULL, lease_until DATETIME(6) NULL,
 created_at DATETIME(6) NOT NULL, completed_at DATETIME(6) NULL,
 UNIQUE(context_id,generation), FOREIGN KEY(context_id) REFERENCES network_check_contexts(id),
 CHECK(state IN ('PENDING','PROCESSING','COMPLETED','FAILED')), CHECK(attempt_count BETWEEN 0 AND 4),
 CHECK(generation>=1), INDEX ix_net_checks_due(state,next_attempt_at,id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE network_check_attempts (
 id VARCHAR(36) PRIMARY KEY, job_id VARCHAR(36) NOT NULL, attempt_no INT NOT NULL,
 lease_token VARCHAR(36) NOT NULL, started_at DATETIME(6) NOT NULL,
 UNIQUE(job_id,attempt_no), FOREIGN KEY(job_id) REFERENCES network_check_jobs(id), CHECK(attempt_no BETWEEN 1 AND 4)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE network_check_results (
 attempt_id VARCHAR(36) PRIMARY KEY, finished_at DATETIME(6) NOT NULL,
 retrieved_at DATETIME(6) NULL, result_json JSON NOT NULL, result_sha256 CHAR(64) NOT NULL,
 error_code VARCHAR(80) NULL, provenance VARCHAR(32) NOT NULL,
 FOREIGN KEY(attempt_id) REFERENCES network_check_attempts(id),
 CHECK(provenance IN ('LIVE','MOCK','MANUAL','LEGACY_UNKNOWN'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE network_legacy_check_snapshots (
 legacy_check_id VARCHAR(36) PRIMARY KEY, context_id VARCHAR(36) NOT NULL,
 sanitized_result_json JSON NOT NULL, source_completed_at DATETIME(6) NULL,
 imported_at DATETIME(6) NOT NULL, provenance VARCHAR(32) NOT NULL,
 FOREIGN KEY(legacy_check_id) REFERENCES verification_tax_checks(id),
 FOREIGN KEY(context_id) REFERENCES network_check_contexts(id),
 CHECK(provenance IN ('LIVE','MOCK','LEGACY_UNKNOWN'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE network_review_cases (
 id VARCHAR(36) PRIMARY KEY, requester_id VARCHAR(36) NOT NULL, assigned_reviewer_id VARCHAR(36) NULL,
 application_id VARCHAR(36) NULL, connection_id VARCHAR(36) NULL, organization_id VARCHAR(36) NULL,
 state VARCHAR(24) NOT NULL DEFAULT 'DRAFT', version BIGINT NOT NULL DEFAULT 1,
 draft_json JSON NOT NULL, current_sequence INT NOT NULL DEFAULT 0,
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

CREATE TABLE network_emergency_restrictions (
 id VARCHAR(36) PRIMARY KEY, account_id VARCHAR(36) NULL, mandate_id VARCHAR(36) NULL, organization_id VARCHAR(36) NULL,
 version BIGINT NOT NULL DEFAULT 1, restriction_state VARCHAR(16) NOT NULL DEFAULT 'ACTIVE',
 review_state VARCHAR(16) NOT NULL DEFAULT 'PENDING', reason VARCHAR(1000) NOT NULL, evidence_json JSON NOT NULL,
 target_version BIGINT NOT NULL, applied_by VARCHAR(36) NOT NULL, reviewed_by VARCHAR(36) NULL,
 applied_at DATETIME(6) NOT NULL, review_due_at DATETIME(6) NOT NULL, reviewed_at DATETIME(6) NULL,
 lifted_at DATETIME(6) NULL, lift_decision_id VARCHAR(36) NULL, review_case_id VARCHAR(36) NULL,
 FOREIGN KEY(account_id) REFERENCES users(id), FOREIGN KEY(mandate_id) REFERENCES organization_mandates(id),
 FOREIGN KEY(organization_id) REFERENCES organizations(id), FOREIGN KEY(applied_by) REFERENCES users(id),
 FOREIGN KEY(reviewed_by) REFERENCES users(id), FOREIGN KEY(review_case_id) REFERENCES network_review_cases(id),
 CHECK((account_id IS NOT NULL)+(mandate_id IS NOT NULL)+(organization_id IS NOT NULL)=1),
 CHECK(restriction_state IN ('ACTIVE','LIFTED')), CHECK(review_state IN ('PENDING','REVIEWED','OVERDUE')),
 CHECK(reviewed_by IS NULL OR reviewed_by<>applied_by),
 CHECK(review_due_at=DATE_ADD(applied_at,INTERVAL 24 HOUR)),
 INDEX ix_net_emergency_due(review_state,review_due_at,id),
 INDEX ix_net_emergency_org(organization_id,restriction_state),
 INDEX ix_net_emergency_mandate(mandate_id,restriction_state),
 INDEX ix_net_emergency_account(account_id,restriction_state)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE network_sensitive_decisions (
 id VARCHAR(36) PRIMARY KEY, action VARCHAR(40) NOT NULL,
 application_id VARCHAR(36) NULL, organization_id VARCHAR(36) NULL, mandate_id VARCHAR(36) NULL, restriction_id VARCHAR(36) NULL,
 state VARCHAR(16) NOT NULL DEFAULT 'PROPOSED', version BIGINT NOT NULL DEFAULT 1,
 plan_json JSON NOT NULL, snapshot_json JSON NOT NULL, snapshot_sha256 CHAR(64) NOT NULL,
 maker_user_id VARCHAR(36) NOT NULL, checker_user_id VARCHAR(36) NULL,
 reason VARCHAR(1000) NOT NULL, evidence_json JSON NOT NULL, effect_ref VARCHAR(36) NULL,
 created_at DATETIME(6) NOT NULL, expires_at DATETIME(6) NOT NULL, applied_at DATETIME(6) NULL,
 FOREIGN KEY(application_id) REFERENCES organization_applications(id), FOREIGN KEY(organization_id) REFERENCES organizations(id),
 FOREIGN KEY(mandate_id) REFERENCES organization_mandates(id), FOREIGN KEY(restriction_id) REFERENCES network_emergency_restrictions(id),
 FOREIGN KEY(maker_user_id) REFERENCES users(id), FOREIGN KEY(checker_user_id) REFERENCES users(id),
 CHECK((application_id IS NOT NULL)+(organization_id IS NOT NULL)+(mandate_id IS NOT NULL)+(restriction_id IS NOT NULL)=1),
 CHECK((action='APPLICATION_DECISION' AND application_id IS NOT NULL)
  OR (action='SUSPEND_ORGANIZATION' AND organization_id IS NOT NULL)
  OR (action='REVOKE_PRIMARY_MANDATE' AND mandate_id IS NOT NULL)
  OR (action='LIFT_EMERGENCY_RESTRICTION' AND restriction_id IS NOT NULL)),
 CHECK(state IN ('PROPOSED','APPLIED','DECLINED','CANCELLED','STALE','EXPIRED')),
 CHECK(checker_user_id IS NULL OR checker_user_id<>maker_user_id),
 CHECK(expires_at>created_at), CHECK(version BETWEEN 1 AND 9007199254740991),
 INDEX ix_net_sensitive_queue(state,created_at,id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
ALTER TABLE network_emergency_restrictions ADD CONSTRAINT fk_net_lift_decision
 FOREIGN KEY(lift_decision_id) REFERENCES network_sensitive_decisions(id);

CREATE TABLE network_decision_events (
 id VARCHAR(36) PRIMARY KEY, decision_id VARCHAR(36) NULL, restriction_id VARCHAR(36) NULL,
 event_type VARCHAR(64) NOT NULL, actor_id VARCHAR(36) NULL, metadata_json JSON NOT NULL, occurred_at DATETIME(6) NOT NULL,
 FOREIGN KEY(decision_id) REFERENCES network_sensitive_decisions(id), FOREIGN KEY(restriction_id) REFERENCES network_emergency_restrictions(id),
 FOREIGN KEY(actor_id) REFERENCES users(id), CHECK((decision_id IS NOT NULL)+(restriction_id IS NOT NULL)=1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE network_notifications (
 id VARCHAR(36) PRIMARY KEY, event_id VARCHAR(36) NOT NULL, dedupe_key VARCHAR(200) NOT NULL,
 recipient_user_id VARCHAR(36) NOT NULL, scope_org_id VARCHAR(36) NULL,
 target_type VARCHAR(64) NOT NULL, target_id VARCHAR(36) NOT NULL, event_type VARCHAR(80) NOT NULL,
 template_key VARCHAR(80) NOT NULL, safe_arguments_json JSON NOT NULL,
 created_at DATETIME(6) NOT NULL, read_at DATETIME(6) NULL,
 UNIQUE(dedupe_key,recipient_user_id), FOREIGN KEY(recipient_user_id) REFERENCES users(id),
 FOREIGN KEY(scope_org_id) REFERENCES organizations(id), INDEX ix_net_notification_user(recipient_user_id,created_at,id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE network_notification_outbox (
 id VARCHAR(36) PRIMARY KEY, notification_id VARCHAR(36) NOT NULL,
 state VARCHAR(16) NOT NULL DEFAULT 'QUEUED', attempt_count INT NOT NULL DEFAULT 0,
 lease_token VARCHAR(36) NULL, lease_until DATETIME(6) NULL, next_attempt_at DATETIME(6) NOT NULL,
 recipient_email VARCHAR(254) NOT NULL, created_at DATETIME(6) NOT NULL,
 UNIQUE(notification_id), FOREIGN KEY(notification_id) REFERENCES network_notifications(id),
 CHECK(state IN ('QUEUED','SENDING','SENT','FAILED','CANCELLED')), CHECK(attempt_count BETWEEN 0 AND 4),
 INDEX ix_net_mail_due(state,next_attempt_at,id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Reuse existing internship_submissions, internship_submission_files, internship_submission_reviews.
-- No CREATE/ALTER of these tables here. V29/convergence already reserves ordered file references.
-- Extend enum/CHECK registries and resource adapters for the three new File Service contexts at implementation.
-- Policy/checklist/history JSON columns are constrained by schemas + service invariants; no JSON bypass DTO.
-- All target FK types/collations/index lengths must be reconciled against actual lineage before migration.
