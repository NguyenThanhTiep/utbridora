CREATE TABLE assistant_learning_logs (
  id VARCHAR(36) PRIMARY KEY,
  scope VARCHAR(24) NOT NULL,
  current_screen VARCHAR(100) NULL,
  query_text VARCHAR(400) NOT NULL,
  predicted_intent VARCHAR(64) NOT NULL,
  confidence DOUBLE NOT NULL,
  event_kind VARCHAR(24) NOT NULL CHECK (event_kind IN ('LOW_CONFIDENCE', 'CLARIFY', 'HELPFUL', 'NOT_HELPFUL')),
  created_at DATETIME(6) NOT NULL,
  INDEX ix_assistant_learning_kind_time (event_kind, created_at DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
