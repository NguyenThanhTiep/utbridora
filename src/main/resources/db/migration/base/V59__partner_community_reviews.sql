CREATE TABLE partner_community_reviews (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL UNIQUE,
  audience VARCHAR(20) NOT NULL,
  rating TINYINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  message VARCHAR(240) NOT NULL,
  review_status VARCHAR(16) NOT NULL CHECK (review_status IN ('PENDING', 'PUBLISHED', 'REJECTED')),
  version BIGINT NOT NULL DEFAULT 1,
  submitted_at DATETIME(6) NOT NULL,
  published_at DATETIME(6) NULL,
  CONSTRAINT fk_community_review_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX ix_community_review_public (review_status, published_at, id),
  INDEX ix_community_review_queue (review_status, submitted_at, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
