-- Additive, opt-in domain. No mandate/delegation, Placement, consent or worker is fabricated.
INSERT IGNORE INTO permissions(code,resource,action,description) VALUES
 ('FREELANCE_PROJECT_MANAGE','freelance','manage','Requires an effective enterprise mandate or scoped assignment'),
 ('FREELANCE_PROJECT_DELEGATE','freelance','delegate','Explicit effective enterprise mandate'),
 ('PROJECT_REVIEW','freelance','review','Requires current school delegation chain'),
 ('DELIVERY_OPERATE','workspace_mail','operate','Metadata and bounded retry only');
INSERT IGNORE INTO role_permissions(role,permission_code) VALUES ('ENTERPRISE','FREELANCE_PROJECT_MANAGE'),('ENTERPRISE','FREELANCE_PROJECT_DELEGATE'),('SCHOOL_STAFF','PROJECT_REVIEW'),('ADMIN','DELIVERY_OPERATE');
CREATE TABLE freelance_projects (
 id VARCHAR(36) PRIMARY KEY, enterprise_org_id VARCHAR(36) NOT NULL, school_org_id VARCHAR(36) NOT NULL,
 cooperation_id VARCHAR(36) NOT NULL, term_id VARCHAR(36) NOT NULL, created_by VARCHAR(36) NOT NULL,
 current_revision INT NOT NULL DEFAULT 1, published_revision INT NULL, version BIGINT NOT NULL DEFAULT 1,
 pending_count INT NOT NULL DEFAULT 0, accepted_count INT NOT NULL DEFAULT 0, capacity INT NOT NULL,
 created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
 FOREIGN KEY(enterprise_org_id) REFERENCES organizations(id), FOREIGN KEY(school_org_id) REFERENCES organizations(id),
 FOREIGN KEY(cooperation_id) REFERENCES cooperations(id), FOREIGN KEY(term_id) REFERENCES terms(id), FOREIGN KEY(created_by) REFERENCES users(id),
 CHECK(capacity BETWEEN 1 AND 20), CHECK(pending_count>=0 AND accepted_count>=0 AND pending_count+accepted_count<=capacity), CHECK(version BETWEEN 1 AND 9007199254740991)
) ENGINE=InnoDB;
CREATE TABLE freelance_project_revisions (
 project_id VARCHAR(36) NOT NULL, revision INT NOT NULL, state VARCHAR(32) NOT NULL DEFAULT 'DRAFT', terms_json JSON NOT NULL,
 review_comment VARCHAR(2000) NULL, reviewed_by VARCHAR(36) NULL, decision_ref VARCHAR(120) NULL,
 created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), PRIMARY KEY(project_id,revision), FOREIGN KEY(project_id) REFERENCES freelance_projects(id),
 CHECK(state IN ('DRAFT','UNDER_REVIEW','NEEDS_CHANGES','APPROVED','REJECTED','PUBLISHED','RECRUITMENT_CLOSED','CANCELLED'))
) ENGINE=InnoDB;
CREATE TABLE freelance_project_assignments (
 id VARCHAR(36) PRIMARY KEY, project_id VARCHAR(36) NOT NULL,user_id VARCHAR(36) NOT NULL,root_mandate_id VARCHAR(36) NOT NULL,
 granted_by VARCHAR(36) NOT NULL,effective_from DATETIME(6) NOT NULL,effective_until DATETIME(6) NOT NULL,decision_ref VARCHAR(120) NOT NULL,
 active BOOLEAN NOT NULL DEFAULT true,version BIGINT NOT NULL DEFAULT 1, FOREIGN KEY(project_id) REFERENCES freelance_projects(id),
 FOREIGN KEY(user_id) REFERENCES users(id),FOREIGN KEY(root_mandate_id) REFERENCES organization_mandates(id),FOREIGN KEY(granted_by) REFERENCES users(id),CHECK(effective_from<effective_until)
) ENGINE=InnoDB;
CREATE TABLE freelance_application_drafts (
 id VARCHAR(36) PRIMARY KEY,project_id VARCHAR(36) NOT NULL,project_revision INT NOT NULL,student_user_id VARCHAR(36) NOT NULL,
 expires_at DATETIME(6) NOT NULL,consumed BOOLEAN NOT NULL DEFAULT false,
 FOREIGN KEY(project_id,project_revision) REFERENCES freelance_project_revisions(project_id,revision),FOREIGN KEY(student_user_id) REFERENCES users(id)
) ENGINE=InnoDB;
CREATE TABLE freelance_applications (
 id VARCHAR(36) PRIMARY KEY,project_id VARCHAR(36) NOT NULL,project_revision INT NOT NULL,student_user_id VARCHAR(36) NOT NULL,
 state VARCHAR(32) NOT NULL DEFAULT 'APPLIED',version BIGINT NOT NULL DEFAULT 1,message VARCHAR(2000) NOT NULL,
 shared_fields_json JSON NOT NULL,selected_snapshot_json JSON NOT NULL,sharing_active BOOLEAN NOT NULL DEFAULT true,
 purpose VARCHAR(32) NOT NULL DEFAULT 'FREELANCE_SELECTION',live_slot VARCHAR(80) NULL UNIQUE,first_offered_at DATETIME(6) NULL,
 created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), FOREIGN KEY(project_id,project_revision) REFERENCES freelance_project_revisions(project_id,revision),
 FOREIGN KEY(student_user_id) REFERENCES users(id),CHECK(purpose='FREELANCE_SELECTION'),
 CHECK(state IN ('APPLIED','SELECTED_PENDING_CONFIRM','ACCEPTED','DECLINED','REJECTED','WITHDRAWN','OFFER_EXPIRED')),
 INDEX ix_freelance_apps(project_id,id),INDEX ix_freelance_own(student_user_id,id)
) ENGINE=InnoDB;
CREATE TABLE freelance_application_files (
 application_id VARCHAR(36) NOT NULL,file_id VARCHAR(36) NOT NULL UNIQUE,PRIMARY KEY(application_id,file_id),
 FOREIGN KEY(application_id) REFERENCES freelance_applications(id),FOREIGN KEY(file_id) REFERENCES files(id)
) ENGINE=InnoDB;
CREATE TABLE freelance_offers (
 id VARCHAR(36) PRIMARY KEY,application_id VARCHAR(36) NOT NULL,offer_number INT NOT NULL,version BIGINT NOT NULL DEFAULT 1,
 state VARCHAR(16) NOT NULL DEFAULT 'PENDING',terms_json JSON NOT NULL,confirm_by DATETIME(6) NOT NULL,
 reason_code VARCHAR(64) NULL,decision_ref VARCHAR(120) NULL,created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
 live_slot VARCHAR(36) NULL UNIQUE,FOREIGN KEY(application_id) REFERENCES freelance_applications(id),UNIQUE(application_id,offer_number),
 CHECK(state IN ('PENDING','ACCEPTED','DECLINED','EXPIRED','REVOKED'))
) ENGINE=InnoDB;
CREATE TABLE freelance_agreements (
 id VARCHAR(36) PRIMARY KEY,application_id VARCHAR(36) NOT NULL UNIQUE,project_id VARCHAR(36) NOT NULL,project_revision INT NOT NULL,
 offer_id VARCHAR(36) NOT NULL UNIQUE,student_user_id VARCHAR(36) NOT NULL,accepted_by VARCHAR(36) NOT NULL,
 terms_json JSON NOT NULL,milestone_json JSON NOT NULL,state VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',version BIGINT NOT NULL DEFAULT 1,
 latest_delivery_version INT NOT NULL DEFAULT 0,created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
 FOREIGN KEY(application_id) REFERENCES freelance_applications(id),FOREIGN KEY(offer_id) REFERENCES freelance_offers(id),
 FOREIGN KEY(project_id,project_revision) REFERENCES freelance_project_revisions(project_id,revision),FOREIGN KEY(student_user_id) REFERENCES users(id),CHECK(student_user_id=accepted_by)
) ENGINE=InnoDB;
CREATE TABLE freelance_events (
 id VARCHAR(36) PRIMARY KEY,project_id VARCHAR(36) NOT NULL,resource_type VARCHAR(24) NOT NULL,resource_id VARCHAR(36) NOT NULL,
 resource_version BIGINT NOT NULL,event_type VARCHAR(40) NOT NULL,actor_id VARCHAR(36) NULL,reason_code VARCHAR(64) NULL,decision_ref VARCHAR(120) NULL,
 created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),FOREIGN KEY(project_id) REFERENCES freelance_projects(id)
) ENGINE=InnoDB;
CREATE TABLE freelance_notifications (
 id VARCHAR(36) PRIMARY KEY,event_id VARCHAR(36) NOT NULL,recipient_id VARCHAR(36) NOT NULL,read_at DATETIME(6) NULL,
 created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),UNIQUE(event_id,recipient_id),FOREIGN KEY(event_id) REFERENCES freelance_events(id),FOREIGN KEY(recipient_id) REFERENCES users(id)
) ENGINE=InnoDB;
CREATE TABLE workspace_mail_deliveries (
 id VARCHAR(36) PRIMARY KEY,event_id VARCHAR(36) NOT NULL,recipient_id VARCHAR(36) NOT NULL,recipient_security_version BIGINT NOT NULL,
 state VARCHAR(16) NOT NULL DEFAULT 'QUEUED',attempt_count INT NOT NULL DEFAULT 0,fence BIGINT NOT NULL DEFAULT 0,
 lease_token VARCHAR(36) NULL,lease_until DATETIME(6) NULL,next_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
 error_code VARCHAR(64) NULL,version BIGINT NOT NULL DEFAULT 1,created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
 UNIQUE(event_id,recipient_id),FOREIGN KEY(event_id) REFERENCES freelance_events(id),FOREIGN KEY(recipient_id) REFERENCES users(id),
 CHECK(state IN ('QUEUED','LEASED','SENT','FAILED','SUPPRESSED')),CHECK(attempt_count BETWEEN 0 AND 5),INDEX ix_workspace_mail_claim(state,next_at)
) ENGINE=InnoDB;
