-- Isolated subset fixture only, NOT a Flyway/production migration.
CREATE TABLE IF NOT EXISTS users(id VARCHAR(36) PRIMARY KEY);
CREATE TABLE IF NOT EXISTS internship_cohorts(id VARCHAR(36) PRIMARY KEY,enterprise_org_id VARCHAR(36),school_org_id VARCHAR(36),term_id VARCHAR(36),code VARCHAR(64),name VARCHAR(200),version BIGINT);
CREATE TABLE IF NOT EXISTS internship_groups(id VARCHAR(36) PRIMARY KEY,cohort_id VARCHAR(36),code VARCHAR(64),version BIGINT,name VARCHAR(100));
CREATE TABLE IF NOT EXISTS internship_cases(id VARCHAR(36) PRIMARY KEY,placement_id VARCHAR(36),student_user_id VARCHAR(36),school_org_id VARCHAR(36),enterprise_org_id VARCHAR(36),term_id VARCHAR(36),state VARCHAR(32),version BIGINT);
CREATE TABLE IF NOT EXISTS internship_cohort_cases(case_id VARCHAR(36) PRIMARY KEY,cohort_id VARCHAR(36),group_id VARCHAR(36) NULL);
CREATE TABLE IF NOT EXISTS internship_grouping_plans(id VARCHAR(36) PRIMARY KEY,cohort_id VARCHAR(36),cohort_version BIGINT,groups_json JSON,expires_at DATETIME(6));
CREATE TABLE IF NOT EXISTS internship_group_history(id VARCHAR(36) PRIMARY KEY,cohort_id VARCHAR(36),case_id VARCHAR(36),from_group_id VARCHAR(36),to_group_id VARCHAR(36),reason_code VARCHAR(64),changed_at DATETIME(6));
