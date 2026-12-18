-- Add a scope catalogue without rewriting existing school templates or evaluation snapshots.
CREATE TABLE internship_mentor_template_scopes (
 template_id VARCHAR(36) NOT NULL PRIMARY KEY,
 enterprise_org_id VARCHAR(36) NOT NULL,
 school_org_id VARCHAR(36) NOT NULL,
 term_id VARCHAR(36) NOT NULL,
 group_id VARCHAR(36) NOT NULL,
 case_id VARCHAR(36) NULL,
 name VARCHAR(160) NOT NULL,
 latest_version BIGINT NOT NULL,
 created_by VARCHAR(36) NOT NULL,
 created_at DATETIME(6) NOT NULL,
 FOREIGN KEY(template_id,latest_version) REFERENCES internship_rubric_templates(id,template_version),
 FOREIGN KEY(enterprise_org_id) REFERENCES organizations(id),
 FOREIGN KEY(school_org_id) REFERENCES organizations(id),
 FOREIGN KEY(term_id) REFERENCES terms(id),
 FOREIGN KEY(group_id) REFERENCES internship_groups(id),
 FOREIGN KEY(case_id) REFERENCES internship_cases(id),
 FOREIGN KEY(created_by) REFERENCES users(id),
 CHECK(latest_version BETWEEN 1 AND 9007199254740991),
 INDEX ix_mentor_template_scope(enterprise_org_id,school_org_id,term_id,group_id,case_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
