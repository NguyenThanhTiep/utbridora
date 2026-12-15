-- Old plans explicitly retain per-round invitations. No enrollment is inferred.
ALTER TABLE screening_plans
 ADD COLUMN progression_mode VARCHAR(24) NOT NULL DEFAULT 'EACH_ROUND',
 ADD CONSTRAINT chk_screening_progression CHECK(progression_mode IN ('EACH_ROUND','AUTO','MANAGER'));

CREATE TABLE screening_plan_enrollments (
 plan_id VARCHAR(36) NOT NULL,
 proposal_item_id VARCHAR(36) NOT NULL,
 invitation_case_id VARCHAR(36) NOT NULL,
 state VARCHAR(16) NOT NULL DEFAULT 'INVITED',
 accepted_snapshot CHAR(64) NULL,
 accepted_plan_version BIGINT NULL,
 accepted_at DATETIME(6) NULL,
 version BIGINT NOT NULL DEFAULT 1,
 PRIMARY KEY(plan_id,proposal_item_id),
 FOREIGN KEY(plan_id) REFERENCES screening_plans(id),
 FOREIGN KEY(proposal_item_id) REFERENCES proposal_items(id),
 FOREIGN KEY(invitation_case_id) REFERENCES screening_cases(id),
 CHECK(state IN ('INVITED','ACCEPTED','STOPPED'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Append-only agreement evidence. Reconfirming new requirements retains the old agreement.
CREATE TABLE screening_plan_acceptances (
 id VARCHAR(36) NOT NULL PRIMARY KEY,
 plan_id VARCHAR(36) NOT NULL,
 proposal_item_id VARCHAR(36) NOT NULL,
 screening_case_id VARCHAR(36) NOT NULL,
 student_user_id VARCHAR(36) NOT NULL,
 plan_version BIGINT NOT NULL,
 snapshot_hash CHAR(64) NOT NULL,
 snapshot_json JSON NOT NULL,
 accepted_at DATETIME(6) NOT NULL,
 FOREIGN KEY(plan_id) REFERENCES screening_plans(id),
 FOREIGN KEY(proposal_item_id) REFERENCES proposal_items(id),
 FOREIGN KEY(screening_case_id) REFERENCES screening_cases(id),
 FOREIGN KEY(student_user_id) REFERENCES users(id),
 INDEX ix_screening_agreement(plan_id,proposal_item_id,accepted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
