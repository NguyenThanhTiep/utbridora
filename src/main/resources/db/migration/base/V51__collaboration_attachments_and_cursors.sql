-- Additive collaboration adapters only; no roles, permissions or worker flags changed.
ALTER TABLE collaboration_messages MODIFY text VARCHAR(4000) NULL;
ALTER TABLE collaboration_messages ADD resource_type VARCHAR(40) NULL, ADD resource_id VARCHAR(36) NULL;
CREATE TABLE collaboration_message_files (
 message_id VARCHAR(36) NOT NULL,
 file_id VARCHAR(36) NOT NULL,
 PRIMARY KEY(message_id,file_id),
 FOREIGN KEY(message_id) REFERENCES collaboration_messages(id),
 FOREIGN KEY(file_id) REFERENCES files(id)
) ENGINE=InnoDB;
-- Metadata receipts only. No message/profile snapshots. Content retention remains unchanged.
CREATE TABLE collaboration_page_cursors (
 id VARCHAR(36) NOT NULL PRIMARY KEY,
 fingerprint CHAR(64) NOT NULL UNIQUE,
 subject_id VARCHAR(36) NOT NULL,
 security_version BIGINT NOT NULL,
 cursor_kind VARCHAR(20) NOT NULL,
 scope_id VARCHAR(40) NOT NULL,
 query_filter VARCHAR(40) NOT NULL,
 anchor_value VARCHAR(192) NOT NULL,
 expires_at DATETIME(6) NOT NULL,
 FOREIGN KEY(subject_id) REFERENCES users(id),
 INDEX ix_collaboration_cursor_expiry(expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
