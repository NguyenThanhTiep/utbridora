CREATE TABLE org_verification_policies (
 policy_version VARCHAR(64) PRIMARY KEY, data_mode VARCHAR(16) NOT NULL,
 rules_json JSON NOT NULL, policy_sha256 CHAR(64) NOT NULL, created_at DATETIME(6) NOT NULL,
 CHECK(data_mode IN ('DEMO','OPERATIONAL'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE org_onboarding_challenges (
 id VARCHAR(36) PRIMARY KEY, claim_id VARCHAR(36) NOT NULL,
 expected_user_id VARCHAR(36) NULL, token_id VARCHAR(36) NOT NULL,
 purpose VARCHAR(32) NOT NULL, generation BIGINT NOT NULL,
 state VARCHAR(16) NOT NULL, version BIGINT NOT NULL DEFAULT 1,
 created_at DATETIME(6) NOT NULL, expires_at DATETIME(6) NOT NULL,
 consumed_at DATETIME(6) NULL,
 UNIQUE(token_id), UNIQUE(claim_id,purpose,generation),
 FOREIGN KEY(claim_id) REFERENCES invitation_claims(id),
 FOREIGN KEY(expected_user_id) REFERENCES users(id),
 FOREIGN KEY(token_id) REFERENCES one_time_tokens(id),
 CHECK(purpose IN ('ORG_EMAIL_VERIFY','ORG_MEMBER_INVITE')),
 CHECK(state IN ('PENDING','CONSUMED','REVOKED','EXPIRED')),
 CHECK(version BETWEEN 1 AND 9007199254740991), CHECK(generation>=1),
 CHECK(expires_at>created_at), INDEX ix_org_challenge_expiry(state,expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE org_email_proofs (
 id VARCHAR(36) PRIMARY KEY, user_id VARCHAR(36) NOT NULL,
 email_canonical VARCHAR(254) NOT NULL, challenge_id VARCHAR(36) NOT NULL,
 verified_at DATETIME(6) NOT NULL,
 UNIQUE(user_id,email_canonical), UNIQUE(challenge_id),
 FOREIGN KEY(user_id) REFERENCES users(id),
 FOREIGN KEY(challenge_id) REFERENCES org_onboarding_challenges(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE organization_identity_keys (
 id VARCHAR(36) PRIMARY KEY, organization_id VARCHAR(36) NOT NULL,
 organization_type VARCHAR(16) NOT NULL, namespace VARCHAR(32) NOT NULL,
 normalized_code VARCHAR(64) COLLATE utf8mb4_bin NOT NULL,
 state VARCHAR(16) NOT NULL, created_at DATETIME(6) NOT NULL,
 UNIQUE(organization_type,namespace,normalized_code),
 FOREIGN KEY(organization_id) REFERENCES organizations(id),
 CHECK(organization_type IN ('UNIVERSITY','ENTERPRISE')),
 CHECK(namespace IN ('SCHOOL_AUTHORITY_CODE','ENTERPRISE_REG_CODE','INTERNAL_REFERENCE')),
 CHECK(state IN ('CURRENT','ALIAS')),
 INDEX ix_org_keys_owner(organization_id,state)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE organization_applications (
 id VARCHAR(36) PRIMARY KEY, owner_user_id VARCHAR(36) NOT NULL,
 purpose VARCHAR(32) NOT NULL, organization_type VARCHAR(16) NOT NULL,
 target_organization_id VARCHAR(36) NULL, reviewed_org_version BIGINT NULL, previous_application_id VARCHAR(36) NULL,
 nominee_email VARCHAR(254) NULL, nominee_user_id VARCHAR(36) NULL,
 state VARCHAR(20) NOT NULL, version BIGINT NOT NULL DEFAULT 1,
 submission_no INT NOT NULL DEFAULT 0,
 identity_fingerprint CHAR(64) NOT NULL, data_json JSON NOT NULL,
 policy_version VARCHAR(64) NOT NULL, missing_fields_json JSON NOT NULL,
 public_reason_code VARCHAR(64) NULL,
 active_slot CHAR(64) GENERATED ALWAYS AS (
  CASE WHEN state IN ('DRAFT','SUBMITTED','NEEDS_CHANGES')
   THEN SHA2(CONCAT(owner_user_id,'|',purpose,'|',identity_fingerprint),256) ELSE NULL END
 ) STORED,
 created_at DATETIME(6) NOT NULL, updated_at DATETIME(6) NOT NULL,
 submitted_at DATETIME(6) NULL, decided_at DATETIME(6) NULL,
 UNIQUE(active_slot), FOREIGN KEY(owner_user_id) REFERENCES users(id),
 FOREIGN KEY(target_organization_id) REFERENCES organizations(id),
 FOREIGN KEY(previous_application_id) REFERENCES organization_applications(id),
 FOREIGN KEY(nominee_user_id) REFERENCES users(id),
 FOREIGN KEY(policy_version) REFERENCES org_verification_policies(policy_version),
 CHECK(purpose IN ('NEW_ORGANIZATION','JOIN_REPRESENTATIVE','CHANGE_REPRESENTATIVE','CHANGE_IDENTITY','RESTORE')),
 CHECK(organization_type IN ('UNIVERSITY','ENTERPRISE')),
 CHECK(state IN ('DRAFT','SUBMITTED','NEEDS_CHANGES','APPROVED','REJECTED','WITHDRAWN','EXPIRED')),
 CHECK(version BETWEEN 1 AND 9007199254740991), CHECK(submission_no>=0),
 CHECK(purpose<>'CHANGE_REPRESENTATIVE' OR nominee_email IS NOT NULL),
 INDEX ix_org_app_queue(state,created_at,id), INDEX ix_org_app_owner(owner_user_id,created_at,id),
 INDEX ix_org_app_target(target_organization_id,purpose,state)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE org_application_evidence (
 application_id VARCHAR(36) NOT NULL, file_id VARCHAR(36) NOT NULL,
 category VARCHAR(32) NOT NULL,
 PRIMARY KEY(application_id,file_id), FOREIGN KEY(application_id) REFERENCES organization_applications(id),
 FOREIGN KEY(file_id) REFERENCES files(id),
 CHECK(category IN ('REGISTRATION','REPRESENTATIVE_AUTHORITY','CONTACT','RESTORE_REMEDIATION'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE org_application_submissions (
 application_id VARCHAR(36) NOT NULL, submission_no INT NOT NULL,
 application_version BIGINT NOT NULL, snapshot_json JSON NOT NULL,
 snapshot_sha256 CHAR(64) NOT NULL, submitted_by VARCHAR(36) NOT NULL,
 nominee_consent_version BIGINT NULL, submitted_at DATETIME(6) NOT NULL,
 PRIMARY KEY(application_id,submission_no), FOREIGN KEY(application_id) REFERENCES organization_applications(id),
 FOREIGN KEY(submitted_by) REFERENCES users(id), CHECK(submission_no>=1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE org_submission_evidence (
 application_id VARCHAR(36) NOT NULL, submission_no INT NOT NULL,
 file_id VARCHAR(36) NOT NULL, category VARCHAR(32) NOT NULL,
 PRIMARY KEY(application_id,submission_no,file_id),
 FOREIGN KEY(application_id,submission_no) REFERENCES org_application_submissions(application_id,submission_no),
 FOREIGN KEY(file_id) REFERENCES files(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE org_application_history (
 id VARCHAR(36) PRIMARY KEY, application_id VARCHAR(36) NOT NULL,
 application_version BIGINT NOT NULL, submission_no INT NOT NULL,
 actor_id VARCHAR(36) NULL, action VARCHAR(64) NOT NULL,
 from_state VARCHAR(20) NULL, to_state VARCHAR(20) NOT NULL,
 decision_ref VARCHAR(120) NULL, public_reason_code VARCHAR(64) NULL,
 private_note TEXT NULL, occurred_at DATETIME(6) NOT NULL,
 FOREIGN KEY(application_id) REFERENCES organization_applications(id), FOREIGN KEY(actor_id) REFERENCES users(id),
 UNIQUE(application_id,application_version,action), INDEX ix_org_history(application_id,occurred_at,id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE org_review_checks (
 application_id VARCHAR(36) NOT NULL, submission_no INT NOT NULL,
 check_code VARCHAR(64) NOT NULL, result VARCHAR(20) NOT NULL,
 source_reference VARCHAR(500) NOT NULL, checked_by VARCHAR(36) NOT NULL,
 checked_at DATETIME(6) NOT NULL,
 PRIMARY KEY(application_id,submission_no,check_code),
 FOREIGN KEY(application_id,submission_no) REFERENCES org_application_submissions(application_id,submission_no),
 FOREIGN KEY(checked_by) REFERENCES users(id), CHECK(result IN ('PASS','FAIL','NOT_APPLICABLE'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE org_nomination_consents (
 application_id VARCHAR(36) PRIMARY KEY, nominee_user_id VARCHAR(36) NOT NULL,
 accepted BOOLEAN NOT NULL, version BIGINT NOT NULL DEFAULT 1,
 updated_at DATETIME(6) NOT NULL,
 FOREIGN KEY(application_id) REFERENCES organization_applications(id),
 FOREIGN KEY(nominee_user_id) REFERENCES users(id), CHECK(version BETWEEN 1 AND 9007199254740991)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE organization_mandates (
 id VARCHAR(36) PRIMARY KEY, organization_id VARCHAR(36) NOT NULL,
 subject_user_id VARCHAR(36) NOT NULL, kind VARCHAR(32) NOT NULL,
 state VARCHAR(16) NOT NULL, version BIGINT NOT NULL DEFAULT 1,
 source_application_id VARCHAR(36) NOT NULL, source_submission_no INT NOT NULL,
 granted_by VARCHAR(36) NOT NULL, decision_ref VARCHAR(120) NOT NULL,
 valid_from DATETIME(6) NOT NULL, valid_until DATETIME(6) NOT NULL,
 permission_ceiling_json JSON NOT NULL, profile_field_ceiling_json JSON NOT NULL,
 revoked_at DATETIME(6) NULL, revoked_by VARCHAR(36) NULL, reason_code VARCHAR(64) NULL,
 primary_slot VARCHAR(36) GENERATED ALWAYS AS (CASE WHEN state='ACTIVE' THEN organization_id ELSE NULL END) STORED,
 UNIQUE(primary_slot), FOREIGN KEY(organization_id) REFERENCES organizations(id),
 FOREIGN KEY(subject_user_id) REFERENCES users(id), FOREIGN KEY(granted_by) REFERENCES users(id),
 FOREIGN KEY(source_application_id,source_submission_no) REFERENCES org_application_submissions(application_id,submission_no),
 CHECK(kind IN ('SCHOOL_PRIMARY','ENTERPRISE_PRIMARY')), CHECK(state IN ('ACTIVE','REVOKED')),
 CHECK(version BETWEEN 1 AND 9007199254740991), CHECK(valid_from<valid_until),
 INDEX ix_org_mandate_subject(subject_user_id,organization_id,state,valid_until)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE org_member_invitations (
 id VARCHAR(36) PRIMARY KEY, organization_id VARCHAR(36) NOT NULL,
 issuer_id VARCHAR(36) NOT NULL, issuer_mandate_id VARCHAR(36) NOT NULL,
 issuer_mandate_version BIGINT NOT NULL, email_canonical VARCHAR(254) NOT NULL,
 role VARCHAR(32) NOT NULL, invitee_user_id VARCHAR(36) NULL,
 state VARCHAR(16) NOT NULL, version BIGINT NOT NULL DEFAULT 1,
 token_id VARCHAR(36) NULL, created_at DATETIME(6) NOT NULL, expires_at DATETIME(6) NOT NULL,
 accepted_at DATETIME(6) NULL,
 active_slot CHAR(64) GENERATED ALWAYS AS (CASE WHEN state='PENDING' THEN SHA2(CONCAT(organization_id,'|',email_canonical,'|',role),256) ELSE NULL END) STORED,
 UNIQUE(active_slot), FOREIGN KEY(organization_id) REFERENCES organizations(id),
 FOREIGN KEY(issuer_id) REFERENCES users(id), FOREIGN KEY(issuer_mandate_id) REFERENCES organization_mandates(id),
 FOREIGN KEY(invitee_user_id) REFERENCES users(id), FOREIGN KEY(token_id) REFERENCES one_time_tokens(id),
 CHECK(role IN ('SCHOOL_STAFF','ENTERPRISE')), CHECK(state IN ('PENDING','ACCEPTED','DECLINED','REVOKED','EXPIRED')),
 CHECK(version BETWEEN 1 AND 9007199254740991), CHECK(created_at<expires_at),
 INDEX ix_org_invite_recipient(email_canonical,state,expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE org_notification_outbox (
 id VARCHAR(36) PRIMARY KEY, event_id VARCHAR(36) NOT NULL,
 recipient_user_id VARCHAR(36) NULL, recipient_email VARCHAR(254) NOT NULL, application_id VARCHAR(36) NULL,
 template_code VARCHAR(64) NOT NULL, payload_json JSON NULL,
 state VARCHAR(16) NOT NULL, attempt_count INT NOT NULL DEFAULT 0, retry_cycles INT NOT NULL DEFAULT 0,
 version BIGINT NOT NULL DEFAULT 1, next_attempt_at DATETIME(6) NULL,
 lease_owner VARCHAR(100) NULL, lease_until DATETIME(6) NULL,
 created_at DATETIME(6) NOT NULL, sent_at DATETIME(6) NULL,
 UNIQUE(event_id,recipient_email,template_code), FOREIGN KEY(recipient_user_id) REFERENCES users(id),
 FOREIGN KEY(application_id) REFERENCES organization_applications(id),
 CHECK(state IN ('QUEUED','SENDING','RETRY_WAIT','SENT','FAILED','CANCELLED')),
 CHECK(attempt_count BETWEEN 0 AND 4), CHECK(retry_cycles BETWEEN 0 AND 3), INDEX ix_org_notification_dispatch(state,next_attempt_at,id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE org_notification_attempts (
 notification_id VARCHAR(36) NOT NULL, retry_cycle INT NOT NULL,
 attempt_no INT NOT NULL, outcome VARCHAR(16) NOT NULL,
 error_class VARCHAR(64) NULL, attempted_at DATETIME(6) NOT NULL,
 PRIMARY KEY(notification_id,retry_cycle,attempt_no),
 FOREIGN KEY(notification_id) REFERENCES org_notification_outbox(id),
 CHECK(retry_cycle BETWEEN 0 AND 3), CHECK(attempt_no BETWEEN 1 AND 4),
 CHECK(outcome IN ('ACKNOWLEDGED','RETRYABLE','FAILED'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE org_lifecycle_history (
 id VARCHAR(36) PRIMARY KEY, organization_id VARCHAR(36) NOT NULL,
 organization_version BIGINT NOT NULL, application_id VARCHAR(36) NULL,
 actor_id VARCHAR(36) NOT NULL, action VARCHAR(32) NOT NULL,
 from_state VARCHAR(16) NOT NULL, to_state VARCHAR(16) NOT NULL,
 decision_ref VARCHAR(120) NOT NULL, reason_code VARCHAR(64) NOT NULL,
 occurred_at DATETIME(6) NOT NULL,
 UNIQUE(organization_id,organization_version), FOREIGN KEY(organization_id) REFERENCES organizations(id),
 FOREIGN KEY(application_id) REFERENCES organization_applications(id), FOREIGN KEY(actor_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE academic_catalog_revisions (
 term_id VARCHAR(36) NOT NULL, catalog_version VARCHAR(64) NOT NULL,
 snapshot_json JSON NOT NULL, snapshot_sha256 CHAR(64) NOT NULL,
 actor_id VARCHAR(36) NOT NULL, created_at DATETIME(6) NOT NULL,
 PRIMARY KEY(term_id,catalog_version), FOREIGN KEY(term_id) REFERENCES terms(id), FOREIGN KEY(actor_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

ALTER TABLE organizations
 ADD COLUMN version BIGINT NOT NULL DEFAULT 1,
 ADD COLUMN data_mode VARCHAR(16) NOT NULL DEFAULT 'LEGACY',
 ADD CONSTRAINT ck_org_lifecycle_version CHECK(version BETWEEN 1 AND 9007199254740991),
 ADD CONSTRAINT ck_org_lifecycle_mode CHECK(data_mode IN ('LEGACY','DEMO','OPERATIONAL'));

ALTER TABLE school_delegations
 ADD COLUMN root_kind VARCHAR(16) NOT NULL DEFAULT 'LEGACY',
 ADD COLUMN root_mandate_id VARCHAR(36) NULL,
 ADD CONSTRAINT fk_sd_root_mandate FOREIGN KEY(root_mandate_id) REFERENCES organization_mandates(id),
 ADD CONSTRAINT ck_sd_root_kind CHECK(root_kind IN ('LEGACY','MANDATE')),
 ADD CONSTRAINT ck_sd_root_link CHECK((root_kind='LEGACY' AND root_mandate_id IS NULL) OR (root_kind='MANDATE' AND root_mandate_id IS NOT NULL));

ALTER TABLE invitation_claims ADD COLUMN org_invitation_id VARCHAR(36) NULL,
 ADD CONSTRAINT fk_claim_org_invitation FOREIGN KEY(org_invitation_id) REFERENCES org_member_invitations(id);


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


CREATE TABLE org_request_limits (scope_hash CHAR(64) NOT NULL,event_id VARCHAR(36) NOT NULL,occurred_at DATETIME(6) NOT NULL,PRIMARY KEY(scope_hash,event_id),INDEX ix_org_limit_time(scope_hash,occurred_at)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE org_limit_fences (scope_hash CHAR(64) PRIMARY KEY) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
INSERT INTO org_verification_policies VALUES ('ORG-DEMO-1','DEMO','{"id":"ORG-DEMO-1","mode":"DEMO","immutable":true,"requiredEvidence":["REGISTRATION","REPRESENTATIVE_AUTHORITY"],"restoreAdditionalEvidence":["RESTORE_REMEDIATION"],"requiredChecks":["IDENTITY_MATCH","REPRESENTATIVE_AUTHORITY","CONTACT_CONFIRMED","EVIDENCE_CLEAN","DUPLICATE_RESOLVED"],"restoreAdditionalChecks":["RESTORE_REMEDIATED"],"authority":"Independent global admin; operational owner must record approval-policy reference before enabling public operational registration","automaticLegalLookup":false}','472fd54177f425ae8d9a8971a24075198b3a05eee88b0eeb32122793ab6219ad',UTC_TIMESTAMP(6));
INSERT INTO org_verification_policies VALUES ('ORG-OPERATIONAL-1','OPERATIONAL','{"id":"ORG-OPERATIONAL-1","mode":"OPERATIONAL","immutable":true,"requiredEvidence":["REGISTRATION","REPRESENTATIVE_AUTHORITY"],"restoreAdditionalEvidence":["RESTORE_REMEDIATION"],"requiredChecks":["IDENTITY_MATCH","REPRESENTATIVE_AUTHORITY","CONTACT_CONFIRMED","EVIDENCE_CLEAN","DUPLICATE_RESOLVED"],"restoreAdditionalChecks":["RESTORE_REMEDIATED"],"authority":"Independent global admin; operational owner must record approval-policy reference before enabling public operational registration","automaticLegalLookup":false}','0ffab135d773adfd361796a3150edacddac4049601799f3574e54872d9baa103',UTC_TIMESTAMP(6));
INSERT INTO org_verification_policies VALUES ('ORG-DEMO-2','DEMO','{"id":"ORG-DEMO-2","mode":"DEMO","immutable":true,"requiredEvidence":["REGISTRATION","REPRESENTATIVE_AUTHORITY"],"restoreAdditionalEvidence":["RESTORE_REMEDIATION"],"requiredChecks":["IDENTITY_MATCH","REPRESENTATIVE_AUTHORITY","CONTACT_CONFIRMED","EVIDENCE_CLEAN","DUPLICATE_RESOLVED"],"restoreAdditionalChecks":["RESTORE_REMEDIATED"],"authority":"Independent global admin; operational owner must record approval-policy reference before enabling public operational registration","automaticLegalLookup":true}','ba3adf794350fdb48f593c2a3a993c80dc405339f71f69cc40927d8e5a901208',UTC_TIMESTAMP(6));
INSERT INTO org_verification_policies VALUES ('ORG-OPERATIONAL-2','OPERATIONAL','{"id":"ORG-OPERATIONAL-2","mode":"OPERATIONAL","immutable":true,"requiredEvidence":["REGISTRATION","REPRESENTATIVE_AUTHORITY"],"restoreAdditionalEvidence":["RESTORE_REMEDIATION"],"requiredChecks":["IDENTITY_MATCH","REPRESENTATIVE_AUTHORITY","CONTACT_CONFIRMED","EVIDENCE_CLEAN","DUPLICATE_RESOLVED"],"restoreAdditionalChecks":["RESTORE_REMEDIATED"],"authority":"Independent global admin; operational owner must record approval-policy reference before enabling public operational registration","automaticLegalLookup":true}','dda0af93eb3e093938f7b9be6107d235492f8a642f7234931473acbebda7b0b5',UTC_TIMESTAMP(6));
