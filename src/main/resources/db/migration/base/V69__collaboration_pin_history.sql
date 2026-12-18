CREATE TABLE collaboration_pin_events (
 conversation_id VARCHAR(36) NOT NULL,
 version BIGINT NOT NULL,
 message_id VARCHAR(36) NOT NULL,
 actor_id VARCHAR(36) NOT NULL,
 is_pin BOOLEAN NOT NULL,
 after_sequence BIGINT NOT NULL,
 created_at DATETIME(6) NOT NULL,
 PRIMARY KEY (conversation_id, version),
 INDEX ix_collaboration_pin_timeline (conversation_id, after_sequence, version),
 FOREIGN KEY (conversation_id) REFERENCES collaboration_conversations(id),
 FOREIGN KEY (message_id) REFERENCES collaboration_messages(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Earlier releases recorded these transitions in the workflow audit log.
INSERT INTO collaboration_pin_events(conversation_id, version, message_id, actor_id, is_pin, after_sequence, created_at)
SELECT target.conversation_id,
       CAST(JSON_UNQUOTE(JSON_EXTRACT(a.metadata_json, '$.version')) AS UNSIGNED),
       target.id, a.actor_id, a.action = 'COLLABORATION_MESSAGE_PINNED',
       GREATEST(target.sequence, COALESCE((
           SELECT MAX(m.sequence) FROM collaboration_messages m
           WHERE m.conversation_id = target.conversation_id AND m.created_at <= a.created_at
       ), 0)), a.created_at
FROM audit_logs a
JOIN collaboration_messages target ON target.id = a.resource_id
WHERE a.action IN ('COLLABORATION_MESSAGE_PINNED', 'COLLABORATION_MESSAGE_UNPINNED')
  AND a.result = 'SUCCESS'
  AND a.actor_id IS NOT NULL
  AND JSON_UNQUOTE(JSON_EXTRACT(a.metadata_json, '$.conversationId')) = target.conversation_id
  AND JSON_TYPE(JSON_EXTRACT(a.metadata_json, '$.version')) = 'INTEGER';
