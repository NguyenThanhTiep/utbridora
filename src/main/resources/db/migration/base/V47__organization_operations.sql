-- Additive batch 2: no historical roles, proofs or organization states are backfilled.
ALTER TABLE academic_catalog_entries MODIFY name VARCHAR(200) NOT NULL;
ALTER TABLE academic_catalog_entries DROP CHECK ck_academic_status;
ALTER TABLE academic_catalog_entries ADD CONSTRAINT ck_academic_status_v47 CHECK(status IN ('ACTIVE','INACTIVE','DEPRECATED'));
CREATE TABLE network_emergency_restrictions (
 id VARCHAR(36) PRIMARY KEY, account_id VARCHAR(36) NULL, mandate_id VARCHAR(36) NULL, organization_id VARCHAR(36) NULL,
 version BIGINT NOT NULL DEFAULT 1, restriction_state VARCHAR(16) NOT NULL DEFAULT 'ACTIVE',
 review_state VARCHAR(16) NOT NULL DEFAULT 'PENDING', reason VARCHAR(1000) NOT NULL, evidence_json JSON NOT NULL,
 target_version BIGINT NOT NULL, applied_by VARCHAR(36) NOT NULL, reviewed_by VARCHAR(36) NULL,
 applied_at DATETIME(6) NOT NULL, review_due_at DATETIME(6) NOT NULL, reviewed_at DATETIME(6) NULL,
 lifted_at DATETIME(6) NULL, lift_decision_id VARCHAR(36) NULL, review_case_id VARCHAR(36) NULL,
 FOREIGN KEY(account_id) REFERENCES users(id), FOREIGN KEY(mandate_id) REFERENCES organization_mandates(id),
 FOREIGN KEY(organization_id) REFERENCES organizations(id), FOREIGN KEY(applied_by) REFERENCES users(id),
 FOREIGN KEY(reviewed_by) REFERENCES users(id),
 CHECK((account_id IS NOT NULL)+(mandate_id IS NOT NULL)+(organization_id IS NOT NULL)=1),
 CHECK(restriction_state IN ('ACTIVE','LIFTED')), CHECK(review_state IN ('PENDING','REVIEWED','OVERDUE')),
 CHECK(reviewed_by IS NULL OR reviewed_by<>applied_by),
 CHECK(review_due_at=DATE_ADD(applied_at,INTERVAL 24 HOUR)),
 INDEX ix_net_emergency_due(review_state,review_due_at,id),
 INDEX ix_net_emergency_org(organization_id,restriction_state),
 INDEX ix_net_emergency_mandate(mandate_id,restriction_state),
 INDEX ix_net_emergency_account(account_id,restriction_state)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE network_sensitive_decisions (
 id VARCHAR(36) PRIMARY KEY, action VARCHAR(40) NOT NULL,
 application_id VARCHAR(36) NULL, organization_id VARCHAR(36) NULL, mandate_id VARCHAR(36) NULL, restriction_id VARCHAR(36) NULL,
 state VARCHAR(16) NOT NULL DEFAULT 'PROPOSED', version BIGINT NOT NULL DEFAULT 1,
 plan_json JSON NOT NULL, snapshot_json JSON NOT NULL, snapshot_sha256 CHAR(64) NOT NULL,
 maker_user_id VARCHAR(36) NOT NULL, checker_user_id VARCHAR(36) NULL,
 reason VARCHAR(1000) NOT NULL, evidence_json JSON NOT NULL, effect_ref VARCHAR(36) NULL,
 created_at DATETIME(6) NOT NULL, expires_at DATETIME(6) NOT NULL, applied_at DATETIME(6) NULL,
 FOREIGN KEY(application_id) REFERENCES organization_applications(id), FOREIGN KEY(organization_id) REFERENCES organizations(id),
 FOREIGN KEY(mandate_id) REFERENCES organization_mandates(id), FOREIGN KEY(restriction_id) REFERENCES network_emergency_restrictions(id),
 FOREIGN KEY(maker_user_id) REFERENCES users(id), FOREIGN KEY(checker_user_id) REFERENCES users(id),
 CHECK((application_id IS NOT NULL)+(organization_id IS NOT NULL)+(mandate_id IS NOT NULL)+(restriction_id IS NOT NULL)=1),
 CHECK((action='APPLICATION_DECISION' AND application_id IS NOT NULL)
  OR (action='SUSPEND_ORGANIZATION' AND organization_id IS NOT NULL)
  OR (action='REVOKE_PRIMARY_MANDATE' AND mandate_id IS NOT NULL)
  OR (action='LIFT_EMERGENCY_RESTRICTION' AND restriction_id IS NOT NULL)),
 CHECK(state IN ('PROPOSED','APPLIED','DECLINED','CANCELLED','STALE','EXPIRED')),
 CHECK(checker_user_id IS NULL OR checker_user_id<>maker_user_id),
 CHECK(expires_at>created_at), CHECK(version BETWEEN 1 AND 9007199254740991),
 INDEX ix_net_sensitive_queue(state,created_at,id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE network_decision_events (
 id VARCHAR(36) PRIMARY KEY, decision_id VARCHAR(36) NULL, restriction_id VARCHAR(36) NULL,
 event_type VARCHAR(64) NOT NULL, actor_id VARCHAR(36) NULL, metadata_json JSON NOT NULL, occurred_at DATETIME(6) NOT NULL,
 FOREIGN KEY(decision_id) REFERENCES network_sensitive_decisions(id), FOREIGN KEY(restriction_id) REFERENCES network_emergency_restrictions(id),
 FOREIGN KEY(actor_id) REFERENCES users(id), CHECK((decision_id IS NOT NULL)+(restriction_id IS NOT NULL)=1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
ALTER TABLE network_emergency_restrictions ADD CONSTRAINT fk_net_lift_decision FOREIGN KEY(lift_decision_id) REFERENCES network_sensitive_decisions(id);
ALTER TABLE network_emergency_restrictions ADD COLUMN conclusion VARCHAR(32) NULL, ADD COLUMN overdue_at DATETIME(6) NULL;
CREATE TABLE organization_emergency_grants(user_id VARCHAR(36) NOT NULL, permission_code VARCHAR(100) NOT NULL, valid_until DATETIME(6) NOT NULL, decision_ref VARCHAR(120) NOT NULL, PRIMARY KEY(user_id,permission_code), FOREIGN KEY(user_id) REFERENCES users(id), FOREIGN KEY(permission_code) REFERENCES permissions(code)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
INSERT INTO permissions(code,resource,action,description) VALUES('organization:admin:review','organization_admin','review','Organization lifecycle review');
INSERT INTO role_permissions VALUES('ADMIN','organization:admin:review');
INSERT INTO permissions(code,resource,action,description) VALUES('organization:admin:suspend','organization_admin','suspend','Organization lifecycle suspend');
INSERT INTO role_permissions VALUES('ADMIN','organization:admin:suspend');
INSERT INTO permissions(code,resource,action,description) VALUES('organization:admin:restore','organization_admin','restore','Organization lifecycle restore');
INSERT INTO role_permissions VALUES('ADMIN','organization:admin:restore');
INSERT INTO permissions(code,resource,action,description) VALUES('school:mandate:admin:manage','school_mandate_admin','manage','Organization lifecycle manage');
INSERT INTO role_permissions VALUES('ADMIN','school:mandate:admin:manage');
INSERT INTO permissions(code,resource,action,description) VALUES('organization:mandate:admin:manage','organization_mandate_admin','manage','Organization lifecycle manage');
INSERT INTO role_permissions VALUES('ADMIN','organization:mandate:admin:manage');
INSERT INTO permissions(code,resource,action,description) VALUES('organization:members:manage','organization_members','manage','Organization lifecycle manage');
INSERT INTO role_permissions VALUES('SCHOOL_STAFF','organization:members:manage');
INSERT INTO role_permissions VALUES('ENTERPRISE','organization:members:manage');
INSERT INTO permissions(code,resource,action,description) VALUES('school:term:manage','school_term','manage','Organization lifecycle manage');
INSERT INTO role_permissions VALUES('SCHOOL_STAFF','school:term:manage');
INSERT INTO permissions(code,resource,action,description) VALUES('school:catalog:manage','school_catalog','manage','Organization lifecycle manage');
INSERT INTO role_permissions VALUES('SCHOOL_STAFF','school:catalog:manage');
INSERT INTO permissions(code,resource,action,description) VALUES('school:delegation:root_issue','school_delegation','root_issue','Organization lifecycle root_issue');
INSERT INTO role_permissions VALUES('SCHOOL_STAFF','school:delegation:root_issue');
INSERT INTO permissions(code,resource,action,description) VALUES('organization:sensitive:propose','organization_sensitive','propose','Organization lifecycle propose');
INSERT INTO role_permissions VALUES('ADMIN','organization:sensitive:propose');
INSERT INTO permissions(code,resource,action,description) VALUES('organization:sensitive:confirm','organization_sensitive','confirm','Organization lifecycle confirm');
INSERT INTO role_permissions VALUES('ADMIN','organization:sensitive:confirm');
INSERT INTO permissions(code,resource,action,description) VALUES('organization:emergency:restrict','organization_emergency','restrict','Organization lifecycle restrict');
INSERT INTO role_permissions VALUES('ADMIN','organization:emergency:restrict');
INSERT INTO permissions(code,resource,action,description) VALUES('organization:emergency:review','organization_emergency','review','Organization lifecycle review');
INSERT INTO role_permissions VALUES('ADMIN','organization:emergency:review');
