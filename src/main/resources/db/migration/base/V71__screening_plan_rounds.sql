-- Existing plans/cases keep their original method, source, result and obligation.
-- Additional rounds are explicit; no old plan receives an extra requirement.
CREATE TABLE screening_plan_rounds (
 plan_id VARCHAR(36) NOT NULL,
 round_no INT NOT NULL,
 title VARCHAR(160) NOT NULL,
 method VARCHAR(16) NOT NULL,
 template_id VARCHAR(36) NULL,
 template_version BIGINT NULL,
 rubric_json JSON NOT NULL,
 created_at DATETIME(6) NOT NULL,
 PRIMARY KEY(plan_id,round_no),
 FOREIGN KEY(plan_id) REFERENCES screening_plans(id),
 FOREIGN KEY(template_id) REFERENCES screening_templates(id),
 CHECK(round_no BETWEEN 2 AND 5),
 CHECK(method IN ('INTERVIEW','WRITTEN'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

ALTER TABLE screening_cases
 ADD COLUMN plan_round_no INT NOT NULL DEFAULT 1,
 ADD INDEX ix_screen_case_round(plan_id,proposal_item_id,plan_round_no,round_no),
 ADD CONSTRAINT chk_screen_case_plan_round CHECK(plan_round_no BETWEEN 1 AND 5);
