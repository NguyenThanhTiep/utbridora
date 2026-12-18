ALTER TABLE collaboration_messages
    ADD COLUMN recalled_version BIGINT NULL,
    ADD INDEX ix_collaboration_recalls (conversation_id, recalled_version);

ALTER TABLE collaboration_conversations
    ADD COLUMN pinned_message_id VARCHAR(36) NULL,
    ADD COLUMN last_recall_version BIGINT NOT NULL DEFAULT 0,
    ADD CONSTRAINT fk_collaboration_pinned_message FOREIGN KEY (pinned_message_id) REFERENCES collaboration_messages(id);
