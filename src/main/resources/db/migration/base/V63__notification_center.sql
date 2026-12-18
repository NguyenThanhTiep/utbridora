-- Additive inbox and delivery ledger. Existing workflow, authority and private data stay intact.
CREATE TABLE notification_center_settings (
 id TINYINT NOT NULL PRIMARY KEY,
 started_at DATETIME(6) NOT NULL,
 reminder_cursor VARCHAR(36) NULL,
 report_cursor VARCHAR(36) NULL,
 CHECK(id=1)
) ENGINE=InnoDB;
INSERT INTO notification_center_settings VALUES(1,UTC_TIMESTAMP(6),NULL,NULL);
CREATE TABLE notification_center_items (
 sequence BIGINT NOT NULL AUTO_INCREMENT UNIQUE,
 id VARCHAR(36) NOT NULL PRIMARY KEY,
 recipient_id VARCHAR(36) NOT NULL,
 event_key VARCHAR(240) COLLATE utf8mb4_bin NOT NULL,
 source_type VARCHAR(32) NOT NULL,
 source_id VARCHAR(36) NOT NULL,
 category VARCHAR(32) NOT NULL,
 resource_type VARCHAR(48) NOT NULL,
 resource_id VARCHAR(36) NOT NULL,
 owner_type VARCHAR(32) NULL,
 owner_id VARCHAR(36) NULL,
 school_org_id VARCHAR(36) NULL,
 enterprise_org_id VARCHAR(36) NULL,
 term_id VARCHAR(36) NULL,
 title VARCHAR(240) NOT NULL,
 message VARCHAR(600) NOT NULL,
 created_at DATETIME(6) NOT NULL,
 read_at DATETIME(6) NULL,
 version BIGINT NOT NULL DEFAULT 1,
 UNIQUE(recipient_id,event_key),
 FOREIGN KEY(recipient_id) REFERENCES users(id),
 INDEX ix_notification_center_self(recipient_id,sequence),
 INDEX ix_notification_center_unread(recipient_id,read_at,sequence)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE notification_center_sources (
 source_type VARCHAR(32) NOT NULL,
 source_id VARCHAR(36) NOT NULL,
 processed_at DATETIME(6) NOT NULL,
 PRIMARY KEY(source_type,source_id)
) ENGINE=InnoDB;
CREATE TABLE notification_center_mail (
 id VARCHAR(36) NOT NULL PRIMARY KEY,
 notification_id VARCHAR(36) NOT NULL,
 recipient_id VARCHAR(36) NOT NULL,
 bucket_key VARCHAR(240) COLLATE utf8mb4_bin NOT NULL UNIQUE,
 state VARCHAR(16) NOT NULL DEFAULT 'QUEUED',
 attempts INT NOT NULL DEFAULT 0,
 next_at DATETIME(6) NOT NULL,
 lease_token VARCHAR(36) NULL,
 lease_until DATETIME(6) NULL,
 fence BIGINT NOT NULL DEFAULT 0,
 last_error VARCHAR(48) NULL,
 sent_at DATETIME(6) NULL,
 created_at DATETIME(6) NOT NULL,
 FOREIGN KEY(notification_id) REFERENCES notification_center_items(id),
 FOREIGN KEY(recipient_id) REFERENCES users(id),
 CHECK(state IN ('QUEUED','LEASED','SENT','FAILED','SUPPRESSED')),
 INDEX ix_notification_center_mail_dispatch(state,next_at)
) ENGINE=InnoDB;
CREATE TABLE notification_reminder_policies (
 scope_key VARCHAR(100) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY,
 before_minutes_json JSON NOT NULL,
 overdue_minutes INT NOT NULL DEFAULT 0,
 version BIGINT NOT NULL DEFAULT 1,
 updated_by VARCHAR(36) NULL,
 updated_at DATETIME(6) NULL,
 CHECK(overdue_minutes BETWEEN 0 AND 10080)
) ENGINE=InnoDB;
INSERT INTO notification_reminder_policies(scope_key,before_minutes_json,overdue_minutes,version) VALUES('GLOBAL',JSON_ARRAY(1440,60),0,1);
INSERT IGNORE INTO core_locks(lock_name) VALUES('NOTIFICATION_CENTER_PROJECTION');
