-- Additive only. Existing project/offer/agreement snapshots keep their original policy.
CREATE TABLE freelance_selection_attempts (
 application_id VARCHAR(36) PRIMARY KEY,version BIGINT NOT NULL DEFAULT 1,
 started_at DATETIME(6) NOT NULL,submit_by DATETIME(6) NOT NULL,
 answer_json JSON NULL,submitted_at DATETIME(6) NULL,
 FOREIGN KEY(application_id) REFERENCES freelance_applications(id)
) ENGINE=InnoDB;
CREATE TABLE freelance_selection_results (
 id VARCHAR(36) PRIMARY KEY,application_id VARCHAR(36) NOT NULL,result_no INT NOT NULL,
 scores_json JSON NOT NULL,total100 DECIMAL(5,2) NOT NULL,outcome VARCHAR(8) NOT NULL,
 feedback VARCHAR(2000) NOT NULL,meeting_id VARCHAR(36) NULL,meeting_schedule_version BIGINT NULL,
 evaluated_by VARCHAR(36) NOT NULL,created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
 FOREIGN KEY(application_id) REFERENCES freelance_applications(id),FOREIGN KEY(evaluated_by) REFERENCES users(id),
 FOREIGN KEY(meeting_id) REFERENCES workspace_meetings(id),UNIQUE(application_id,result_no),
 CHECK(outcome IN ('PASS','FAIL')),CHECK(total100 BETWEEN 0 AND 100)
) ENGINE=InnoDB;
ALTER TABLE freelance_deliveries ADD milestone_no INT NOT NULL DEFAULT 0;
CREATE TABLE freelance_quality_feedback (
 id VARCHAR(36) PRIMARY KEY,agreement_id VARCHAR(36) NOT NULL,side VARCHAR(16) NOT NULL,
 scores_json JSON NOT NULL,comment VARCHAR(2000) NOT NULL,created_by VARCHAR(36) NOT NULL,
 share_evidence BOOLEAN NOT NULL DEFAULT false,created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
 FOREIGN KEY(agreement_id) REFERENCES freelance_agreements(id),FOREIGN KEY(created_by) REFERENCES users(id),
 UNIQUE(agreement_id,side),CHECK(side IN ('STUDENT','ENTERPRISE'))
) ENGINE=InnoDB;
