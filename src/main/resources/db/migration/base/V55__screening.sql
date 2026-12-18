-- New capabilities are ceilings only. No account, mandate, assignment, quota or historical requirement is seeded.
INSERT IGNORE INTO permissions(code,resource,action,description) VALUES
 ('SCREENING_MANAGE','screening','manage','Explicit scoped screening mandate/assignment'),
 ('SCREENING_DELEGATE','screening','delegate','Explicit mandate to delegate screening'),
 ('SCREENING_TEMPLATE_MANAGE','screening_template','manage','Explicit enterprise/school template authority'),
 ('SCREENING_INTERVIEW','screening','interview','Assigned interviewer'),
 ('SCREENING_ASSESS','screening','assess','Assigned manual assessor');
INSERT IGNORE INTO role_permissions(role,permission_code) VALUES
 ('ENTERPRISE','SCREENING_MANAGE'),('ENTERPRISE','SCREENING_DELEGATE'),('ENTERPRISE','SCREENING_TEMPLATE_MANAGE'),
 ('ENTERPRISE','SCREENING_INTERVIEW'),('ENTERPRISE','SCREENING_ASSESS');
CREATE TABLE screening_templates (
 id VARCHAR(36) PRIMARY KEY, enterprise_org_id VARCHAR(36) NOT NULL, school_org_id VARCHAR(36) NOT NULL,
 creator_id VARCHAR(36) NOT NULL, state VARCHAR(16) NOT NULL DEFAULT 'DRAFT', version BIGINT NOT NULL DEFAULT 1,
 title VARCHAR(160) NOT NULL, instructions TEXT NOT NULL, duration_minutes INT NULL,
 answer_mode VARCHAR(16) NOT NULL, criteria_json JSON NOT NULL, created_at DATETIME(6) NOT NULL,
 CHECK(state IN ('DRAFT','PUBLISHED')), CHECK(answer_mode IN ('TEXT','URL','FILES')),
 CHECK(duration_minutes IS NULL OR duration_minutes BETWEEN 15 AND 480),
 FOREIGN KEY(enterprise_org_id) REFERENCES organizations(id), FOREIGN KEY(school_org_id) REFERENCES organizations(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE screening_plans (
 id VARCHAR(36) PRIMARY KEY, cooperation_id VARCHAR(36) NOT NULL, enterprise_org_id VARCHAR(36) NOT NULL,
 school_org_id VARCHAR(36) NOT NULL, term_id VARCHAR(36) NOT NULL, creator_id VARCHAR(36) NOT NULL,
 method VARCHAR(16) NOT NULL, state VARCHAR(16) NOT NULL DEFAULT 'DRAFT', version BIGINT NOT NULL DEFAULT 1,
 opens_at DATETIME(6) NOT NULL, activity_closes_at DATETIME(6) NOT NULL,
 decision_due_at DATETIME(6) NOT NULL, closes_at DATETIME(6) NOT NULL,
 template_id VARCHAR(36) NULL, template_version BIGINT NULL, rubric_json JSON NOT NULL,
 active_slot VARCHAR(36) NULL UNIQUE, created_at DATETIME(6) NOT NULL,
 CHECK(method IN ('INTERVIEW','WRITTEN')), CHECK(state IN ('DRAFT','PUBLISHED','CLOSED','CANCELLED')),
 CHECK(opens_at<activity_closes_at AND DATE_ADD(activity_closes_at,INTERVAL 30 MINUTE)<=decision_due_at AND decision_due_at<=closes_at),
 FOREIGN KEY(cooperation_id) REFERENCES cooperations(id), FOREIGN KEY(template_id) REFERENCES screening_templates(id),
 INDEX ix_screen_plan_scope(enterprise_org_id,school_org_id,cooperation_id,state)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE screening_assignments (
 id VARCHAR(36) PRIMARY KEY, plan_id VARCHAR(36) NOT NULL, user_id VARCHAR(36) NOT NULL,
 root_mandate_id VARCHAR(36) NOT NULL, granted_by VARCHAR(36) NOT NULL,
 capabilities_json JSON NOT NULL, effective_from DATETIME(6) NOT NULL, effective_until DATETIME(6) NOT NULL,
 active BOOLEAN NOT NULL DEFAULT true, version BIGINT NOT NULL DEFAULT 1,
 decision_ref VARCHAR(120) NOT NULL, revoked_reason VARCHAR(64) NULL, revoked_ref VARCHAR(120) NULL,
 CHECK(effective_from<effective_until), FOREIGN KEY(plan_id) REFERENCES screening_plans(id),
 FOREIGN KEY(user_id) REFERENCES users(id), FOREIGN KEY(root_mandate_id) REFERENCES organization_mandates(id),
 INDEX ix_screen_assignment(plan_id,user_id,active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE screening_requirements (
 proposal_item_id VARCHAR(36) PRIMARY KEY, origin_plan_id VARCHAR(36) NOT NULL, origin_plan_version BIGINT NOT NULL,
 required_plan_id VARCHAR(36) NOT NULL, current_case_id VARCHAR(36) NULL, version BIGINT NOT NULL DEFAULT 1,
 FOREIGN KEY(proposal_item_id) REFERENCES proposal_items(id), FOREIGN KEY(origin_plan_id) REFERENCES screening_plans(id),
 FOREIGN KEY(required_plan_id) REFERENCES screening_plans(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE screening_cases (
 id VARCHAR(36) PRIMARY KEY, plan_id VARCHAR(36) NOT NULL, proposal_item_id VARCHAR(36) NOT NULL,
 round_no INT NOT NULL, student_user_id VARCHAR(36) NOT NULL, method VARCHAR(16) NOT NULL,
 state VARCHAR(32) NOT NULL DEFAULT 'INVITED', version BIGINT NOT NULL DEFAULT 1,
 latest_allowed_at DATETIME(6) NOT NULL, source_stamp CHAR(64) NOT NULL, created_at DATETIME(6) NOT NULL,
 published_result_id VARCHAR(36) NULL, draft_result_id VARCHAR(36) NULL,
 UNIQUE(proposal_item_id,round_no), FOREIGN KEY(plan_id) REFERENCES screening_plans(id),
 FOREIGN KEY(proposal_item_id) REFERENCES proposal_items(id), FOREIGN KEY(student_user_id) REFERENCES users(id),
 INDEX ix_screen_case_student(student_user_id,id), INDEX ix_screen_case_plan(plan_id,id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
ALTER TABLE screening_requirements ADD FOREIGN KEY(current_case_id) REFERENCES screening_cases(id);
CREATE TABLE screening_attempts (
 id VARCHAR(36) PRIMARY KEY, screening_case_id VARCHAR(36) NOT NULL UNIQUE, template_id VARCHAR(36) NOT NULL,
 template_version BIGINT NOT NULL, state VARCHAR(32) NOT NULL, version BIGINT NOT NULL DEFAULT 1,
 started_at DATETIME(6) NOT NULL, submit_by DATETIME(6) NOT NULL, draft_json JSON NULL,
 submitted_at DATETIME(6) NULL, latest_submission_version BIGINT NOT NULL DEFAULT 0,
 supplement_due_at DATETIME(6) NULL, supplement_comment VARCHAR(2000) NULL,
 FOREIGN KEY(screening_case_id) REFERENCES screening_cases(id), FOREIGN KEY(template_id) REFERENCES screening_templates(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE screening_submissions (
 id VARCHAR(36) PRIMARY KEY, attempt_id VARCHAR(36) NOT NULL, version_no BIGINT NOT NULL,
 answer_json JSON NOT NULL, submitted_at DATETIME(6) NOT NULL, UNIQUE(attempt_id,version_no),
 FOREIGN KEY(attempt_id) REFERENCES screening_attempts(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE screening_submission_files (
 submission_id VARCHAR(36) NOT NULL, file_id VARCHAR(36) NOT NULL, PRIMARY KEY(submission_id,file_id),
 FOREIGN KEY(submission_id) REFERENCES screening_submissions(id), FOREIGN KEY(file_id) REFERENCES files(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE screening_results (
 id VARCHAR(36) PRIMARY KEY, screening_case_id VARCHAR(36) NOT NULL, revision INT NOT NULL,
 version BIGINT NOT NULL DEFAULT 1, outcome VARCHAR(8) NOT NULL, feedback VARCHAR(2000) NOT NULL,
 internal_note VARCHAR(2000) NULL, published_at DATETIME(6) NULL, supersedes_result_id VARCHAR(36) NULL,
 correction_reason VARCHAR(2000) NULL, reason_code VARCHAR(64) NULL, decision_ref VARCHAR(120) NULL,
 UNIQUE(screening_case_id,revision), FOREIGN KEY(screening_case_id) REFERENCES screening_cases(id),
 FOREIGN KEY(supersedes_result_id) REFERENCES screening_results(id), CHECK(outcome IN ('PASS','FAIL'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
ALTER TABLE screening_cases ADD FOREIGN KEY(published_result_id) REFERENCES screening_results(id), ADD FOREIGN KEY(draft_result_id) REFERENCES screening_results(id);
CREATE TABLE screening_attendance (
 id VARCHAR(36) PRIMARY KEY, screening_case_id VARCHAR(36) NOT NULL, meeting_id VARCHAR(36) NOT NULL,
 schedule_version BIGINT NOT NULL, outcome VARCHAR(16) NOT NULL, note VARCHAR(2000) NOT NULL,
 actor_id VARCHAR(36) NOT NULL, created_at DATETIME(6) NOT NULL,
 UNIQUE(screening_case_id,meeting_id,schedule_version), FOREIGN KEY(screening_case_id) REFERENCES screening_cases(id),
 FOREIGN KEY(meeting_id) REFERENCES workspace_meetings(id), CHECK(outcome IN ('HELD','NO_SHOW'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE screening_events (
 id VARCHAR(36) PRIMARY KEY, resource_type VARCHAR(32) NOT NULL, resource_id VARCHAR(36) NOT NULL,
 event_type VARCHAR(48) NOT NULL, version BIGINT NOT NULL, actor_id VARCHAR(36) NULL,
 reason_code VARCHAR(64) NULL, decision_ref VARCHAR(120) NULL, created_at DATETIME(6) NOT NULL,
 INDEX ix_screen_event(resource_type,resource_id,version)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
