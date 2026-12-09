-- Additive foundation only. HTTP feature remains OFF unless explicitly enabled.
CREATE TABLE collaboration_conversations (
 id VARCHAR(36) NOT NULL PRIMARY KEY,
 owner_type VARCHAR(32) NOT NULL,
 owner_id VARCHAR(36) NOT NULL,
 version BIGINT NOT NULL DEFAULT 1,
 latest_sequence BIGINT NOT NULL DEFAULT 0,
 created_at DATETIME(6) NOT NULL,
 UNIQUE(owner_type,owner_id),
 CHECK(version BETWEEN 1 AND 9007199254740991),
 CHECK(latest_sequence BETWEEN 0 AND 9007199254740991)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
INSERT INTO collaboration_conversations(id,owner_type,owner_id,created_at)
 SELECT UUID(),'GROUP',id,UTC_TIMESTAMP(6) FROM internship_groups;
CREATE TABLE collaboration_messages (
 id VARCHAR(36) NOT NULL PRIMARY KEY,
 conversation_id VARCHAR(36) NOT NULL,
 sequence BIGINT NOT NULL,
 client_message_id VARCHAR(36) NOT NULL,
 sender_id VARCHAR(36) NOT NULL,
 text VARCHAR(4000) NOT NULL,
 reply_to_message_id VARCHAR(36) NULL,
 payload_hash VARCHAR(64) NOT NULL,
 created_at DATETIME(6) NOT NULL,
 UNIQUE(conversation_id,sequence),
 UNIQUE(conversation_id,sender_id,client_message_id),
 FOREIGN KEY(conversation_id) REFERENCES collaboration_conversations(id),
 FOREIGN KEY(sender_id) REFERENCES users(id),
 FOREIGN KEY(reply_to_message_id) REFERENCES collaboration_messages(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE collaboration_message_mentions (
 message_id VARCHAR(36) NOT NULL,
 user_id VARCHAR(36) NOT NULL,
 PRIMARY KEY(message_id,user_id),
 FOREIGN KEY(message_id) REFERENCES collaboration_messages(id),
 FOREIGN KEY(user_id) REFERENCES users(id)
) ENGINE=InnoDB;
CREATE TABLE collaboration_message_commands (
 conversation_id VARCHAR(36) NOT NULL,
 sender_id VARCHAR(36) NOT NULL,
 operation_key VARCHAR(128) COLLATE utf8mb4_bin NOT NULL,
 payload_hash VARCHAR(64) NOT NULL,
 message_id VARCHAR(36) NOT NULL,
 PRIMARY KEY(conversation_id,sender_id,operation_key),
 FOREIGN KEY(message_id) REFERENCES collaboration_messages(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE collaboration_read_cursors (
 conversation_id VARCHAR(36) NOT NULL,
 user_id VARCHAR(36) NOT NULL,
 through_sequence BIGINT NOT NULL DEFAULT 0,
 version BIGINT NOT NULL DEFAULT 0,
 updated_at DATETIME(6) NOT NULL,
 PRIMARY KEY(conversation_id,user_id),
 FOREIGN KEY(conversation_id) REFERENCES collaboration_conversations(id),
 FOREIGN KEY(user_id) REFERENCES users(id),
 CHECK(through_sequence BETWEEN 0 AND 9007199254740991),
 CHECK(version BETWEEN 0 AND 9007199254740991)
) ENGINE=InnoDB;
CREATE TABLE collaboration_notifications (
 id VARCHAR(36) NOT NULL PRIMARY KEY,
 event_id VARCHAR(36) NOT NULL,
 recipient_id VARCHAR(36) NOT NULL,
 conversation_id VARCHAR(36) NOT NULL,
 safe_title VARCHAR(160) NOT NULL,
 created_at DATETIME(6) NOT NULL,
 read_at DATETIME(6) NULL,
 version BIGINT NOT NULL DEFAULT 0,
 UNIQUE(event_id,recipient_id),
 FOREIGN KEY(recipient_id) REFERENCES users(id),
 FOREIGN KEY(conversation_id) REFERENCES collaboration_conversations(id),
 INDEX ix_collaboration_inbox(recipient_id,created_at,id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE collaboration_notification_preferences (
 user_id VARCHAR(36) NOT NULL PRIMARY KEY,
 important_email BOOLEAN NOT NULL,
 chat_digest BOOLEAN NOT NULL,
 version BIGINT NOT NULL,
 FOREIGN KEY(user_id) REFERENCES users(id)
) ENGINE=InnoDB;
-- Durable recipient metadata. Random event ids are subject/generation-bound replay cursors.
CREATE TABLE collaboration_recipient_events (
 sequence BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
 id VARCHAR(36) NOT NULL UNIQUE,
 event_id VARCHAR(36) NOT NULL,
 recipient_id VARCHAR(36) NOT NULL,
 recipient_security_version BIGINT NOT NULL,
 conversation_id VARCHAR(36) NOT NULL,
 event_type VARCHAR(40) NOT NULL,
 resource_version BIGINT NOT NULL,
 created_at DATETIME(6) NOT NULL,
 UNIQUE(event_id,recipient_id,event_type),
 INDEX ix_collaboration_recipient_event(recipient_id,sequence),
 FOREIGN KEY(recipient_id) REFERENCES users(id),
 FOREIGN KEY(conversation_id) REFERENCES collaboration_conversations(id)
) ENGINE=InnoDB;
