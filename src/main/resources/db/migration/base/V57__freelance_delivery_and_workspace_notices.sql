-- Additive Day6 schema; no actual mandate, school delegation, account or worker is enabled.
INSERT IGNORE INTO permissions(code,resource,action,description) VALUES('PROJECT_CANCELLATION_RESOLVE','freelance','resolve','Explicit school delegation; escalated cancellation metadata only');
INSERT IGNORE INTO role_permissions(role,permission_code) VALUES('SCHOOL_STAFF','PROJECT_CANCELLATION_RESOLVE');
CREATE TABLE freelance_deliveries (
 id VARCHAR(36) PRIMARY KEY,agreement_id VARCHAR(36) NOT NULL,version_no INT NOT NULL,artifact_json JSON NOT NULL,
 submitted_by VARCHAR(36) NOT NULL,submitted_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
 FOREIGN KEY(agreement_id) REFERENCES freelance_agreements(id),FOREIGN KEY(submitted_by) REFERENCES users(id),UNIQUE(agreement_id,version_no)
) ENGINE=InnoDB;
CREATE TABLE freelance_delivery_files (
 delivery_id VARCHAR(36) NOT NULL,file_id VARCHAR(36) NOT NULL,PRIMARY KEY(delivery_id,file_id),
 FOREIGN KEY(delivery_id) REFERENCES freelance_deliveries(id),FOREIGN KEY(file_id) REFERENCES files(id)
) ENGINE=InnoDB;
CREATE TABLE freelance_delivery_reviews (
 id VARCHAR(36) PRIMARY KEY,agreement_id VARCHAR(36) NOT NULL,delivery_id VARCHAR(36) NOT NULL UNIQUE,
 decision VARCHAR(24) NOT NULL,comment VARCHAR(2000) NOT NULL,reviewed_by VARCHAR(36) NOT NULL,created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
 FOREIGN KEY(agreement_id) REFERENCES freelance_agreements(id),FOREIGN KEY(delivery_id) REFERENCES freelance_deliveries(id),FOREIGN KEY(reviewed_by) REFERENCES users(id),CHECK(decision IN ('ACCEPT','REQUEST_REVISION'))
) ENGINE=InnoDB;
CREATE TABLE freelance_cancellations (
 id VARCHAR(36) PRIMARY KEY,agreement_id VARCHAR(36) NOT NULL,requested_by VARCHAR(36) NOT NULL,requester_side VARCHAR(16) NOT NULL,
 prior_state VARCHAR(32) NOT NULL,state VARCHAR(16) NOT NULL DEFAULT 'PENDING',version BIGINT NOT NULL DEFAULT 1,
 reason_code VARCHAR(64) NOT NULL,detail VARCHAR(2000) NOT NULL,escalated BOOLEAN NOT NULL DEFAULT false,
 decided_by VARCHAR(36) NULL,decision_ref VARCHAR(120) NULL,comment VARCHAR(2000) NULL,live_slot VARCHAR(36) NULL UNIQUE,
 created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),FOREIGN KEY(agreement_id) REFERENCES freelance_agreements(id),FOREIGN KEY(requested_by) REFERENCES users(id),
 CHECK(state IN ('PENDING','APPROVED','REJECTED')),CHECK(requester_side IN ('STUDENT','ENTERPRISE')),CHECK(prior_state IN ('ACTIVE','DELIVERED','REVISION_REQUIRED','ACCEPTED'))
) ENGINE=InnoDB;
CREATE TABLE workspace_notice_events (
 id VARCHAR(36) PRIMARY KEY,conversation_id VARCHAR(36) NOT NULL,kind VARCHAR(16) NOT NULL,resource_type VARCHAR(32) NOT NULL,resource_id VARCHAR(36) NOT NULL,
 source_version BIGINT NOT NULL,schedule_version BIGINT NULL,recipient_id VARCHAR(36) NOT NULL,bucket_key VARCHAR(100) NOT NULL,
 window_start DATETIME(6) NOT NULL,window_end DATETIME(6) NOT NULL,created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
 FOREIGN KEY(conversation_id) REFERENCES collaboration_conversations(id),FOREIGN KEY(recipient_id) REFERENCES users(id),
 UNIQUE(recipient_id,bucket_key),CHECK(kind IN ('IMPORTANT','DIGEST'))
) ENGINE=InnoDB;
CREATE TABLE workspace_notice_sources (
 notification_id VARCHAR(36) PRIMARY KEY,notice_id VARCHAR(36) NOT NULL,
 FOREIGN KEY(notification_id) REFERENCES collaboration_notifications(id),FOREIGN KEY(notice_id) REFERENCES workspace_notice_events(id)
) ENGINE=InnoDB;
ALTER TABLE workspace_mail_deliveries MODIFY event_id VARCHAR(36) NULL,ADD notice_id VARCHAR(36) NULL,
 ADD FOREIGN KEY(notice_id) REFERENCES workspace_notice_events(id),ADD UNIQUE(notice_id,recipient_id),
 ADD CHECK((event_id IS NULL)<>(notice_id IS NULL));
INSERT IGNORE INTO core_locks(lock_name) VALUES('WORKSPACE_MAIL_PROJECTION');
