CREATE TABLE internship_name_shares (
    student_user_id VARCHAR(36) NOT NULL,
    school_org_id VARCHAR(36) NOT NULL,
    enterprise_org_id VARCHAR(36) NOT NULL,
    sharing_enabled BOOLEAN NOT NULL,
    version BIGINT NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    PRIMARY KEY (student_user_id, school_org_id, enterprise_org_id),
    FOREIGN KEY (student_user_id) REFERENCES users(id),
    FOREIGN KEY (school_org_id) REFERENCES organizations(id),
    FOREIGN KEY (enterprise_org_id) REFERENCES organizations(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
