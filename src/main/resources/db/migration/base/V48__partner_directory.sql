-- Additive Batch3 directory storage. No legacy profiles, consent, role grants or demo rows are imported.
INSERT INTO permissions(code,resource,action,description) VALUES
 ('partner:profile:manage','partner_profile','manage','Manage partner profile with current exact mandate'),
 ('partner:directory:read','partner_directory','read','Read verified partner directory with current exact mandate'),
 ('partner:connection:manage','partner_connection','manage','Connection authority ceiling; feature remains off until Batch4'),
 ('partner:publication-campaign:manage','partner_publication_campaign','manage','Explicit purpose-bound operator grant required');
INSERT INTO role_permissions(role,permission_code) VALUES
 ('SCHOOL_STAFF','partner:profile:manage'),('ENTERPRISE','partner:profile:manage'),
 ('SCHOOL_STAFF','partner:directory:read'),('ENTERPRISE','partner:directory:read'),
 ('SCHOOL_STAFF','partner:connection:manage'),('ENTERPRISE','partner:connection:manage');
-- These catalog ceilings do not amend any current mandate or grant campaign power to ADMIN.
CREATE TABLE partner_reference_catalog (
 id VARCHAR(36) PRIMARY KEY, kind VARCHAR(24) NOT NULL, namespace VARCHAR(64) NOT NULL,
 code VARCHAR(64) NOT NULL, label VARCHAR(200) NOT NULL, source_label VARCHAR(200) NOT NULL,
 source_version VARCHAR(64) NOT NULL, organization_id VARCHAR(36) NULL,
 scope_key VARCHAR(36) GENERATED ALWAYS AS (COALESCE(organization_id,'GLOBAL')) STORED,
 early_allowed BOOLEAN NOT NULL DEFAULT FALSE, active BOOLEAN NOT NULL DEFAULT TRUE,
 FOREIGN KEY(organization_id) REFERENCES organizations(id),
 CHECK(kind IN ('LOCATION','SECTOR','MAJOR_MAPPING')),
 CHECK(NOT early_allowed OR organization_id IS NULL),
 UNIQUE(namespace,code,scope_key),
 INDEX ix_partner_reference_scope(active,organization_id,kind,namespace,code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
-- Owner-maintained source projection, initially empty; never infer sectors from skill labels.
CREATE TABLE partner_profiles (
 id VARCHAR(36) PRIMARY KEY, organization_id VARCHAR(36) NOT NULL,
 draft_version BIGINT NOT NULL DEFAULT 1, draft_json JSON NULL,
 published_version BIGINT NULL, publication_sequence BIGINT NOT NULL DEFAULT 0,
 created_at DATETIME(6) NOT NULL, updated_at DATETIME(6) NOT NULL,
 UNIQUE(organization_id), FOREIGN KEY(organization_id) REFERENCES organizations(id),
 CHECK(draft_version BETWEEN 1 AND 9007199254740991),
 CHECK(publication_sequence BETWEEN 0 AND 9007199254740991)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE partner_publications (
 profile_id VARCHAR(36) NOT NULL, version BIGINT NOT NULL,
 organization_version BIGINT NOT NULL, data_json JSON NOT NULL,
 snapshot_sha256 CHAR(64) NOT NULL, published_by VARCHAR(36) NOT NULL,
 published_at DATETIME(6) NOT NULL, PRIMARY KEY(profile_id,version),
 FOREIGN KEY(profile_id) REFERENCES partner_profiles(id), FOREIGN KEY(published_by) REFERENCES users(id),
 CHECK(version BETWEEN 1 AND 9007199254740991)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
ALTER TABLE partner_profiles ADD CONSTRAINT fk_partner_current_publication
 FOREIGN KEY(id,published_version) REFERENCES partner_publications(profile_id,version);

CREATE TABLE partner_publication_files (
 profile_id VARCHAR(36) NOT NULL, publication_version BIGINT NOT NULL,
 slot VARCHAR(8) NOT NULL, file_id VARCHAR(36) NOT NULL,
 PRIMARY KEY(profile_id,publication_version,slot),
 UNIQUE(profile_id,publication_version,file_id),
 FOREIGN KEY(profile_id,publication_version) REFERENCES partner_publications(profile_id,version),
 FOREIGN KEY(file_id) REFERENCES files(id), CHECK(slot IN ('LOGO','COVER'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;


ALTER TABLE partner_profiles ADD COLUMN release_version BIGINT NOT NULL DEFAULT 1;
ALTER TABLE partner_profiles ADD COLUMN current_release_version BIGINT NULL;
ALTER TABLE partner_profiles ADD CONSTRAINT ck_partner_release_version
 CHECK(release_version BETWEEN 1 AND 9007199254740991);
ALTER TABLE partner_profiles ADD CONSTRAINT ck_partner_release_pointer
 CHECK(current_release_version IS NULL OR current_release_version=release_version);

CREATE TABLE partner_profile_previews (
 id VARCHAR(36) PRIMARY KEY, profile_id VARCHAR(36) NOT NULL,
 actor_id VARCHAR(36) NOT NULL, source_kind VARCHAR(24) NOT NULL,
 draft_version BIGINT NOT NULL, publication_version BIGINT NULL,
 release_version BIGINT NOT NULL, organization_version BIGINT NOT NULL,
 authority_sha256 CHAR(64) NOT NULL, preview_sha256 CHAR(64) NOT NULL,
 policy_version VARCHAR(64) NOT NULL, projection_version VARCHAR(64) NOT NULL,
 canonical_json JSON NOT NULL, created_at DATETIME(6) NOT NULL, valid_until DATETIME(6) NOT NULL,
 FOREIGN KEY(profile_id) REFERENCES partner_profiles(id), FOREIGN KEY(actor_id) REFERENCES users(id),
 CHECK(source_kind IN ('DRAFT','CURRENT_PUBLICATION')),
 CHECK(source_kind<>'CURRENT_PUBLICATION' OR publication_version IS NOT NULL),
 CHECK(draft_version BETWEEN 1 AND 9007199254740991),
 CHECK(release_version BETWEEN 1 AND 9007199254740991),
 CHECK(organization_version BETWEEN 1 AND 9007199254740991),
 CHECK(publication_version IS NULL OR publication_version BETWEEN 1 AND 9007199254740991),
 CHECK(valid_until>created_at), INDEX ix_partner_preview_expiry(valid_until,id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE partner_audience_release_sets (
 profile_id VARCHAR(36) NOT NULL, release_version BIGINT NOT NULL,
 publication_version BIGINT NULL, actor_id VARCHAR(36) NULL,
 authority_sha256 CHAR(64) NULL, preview_sha256 CHAR(64) NULL,
 policy_version VARCHAR(64) NOT NULL, projection_version VARCHAR(64) NOT NULL,
 provenance VARCHAR(32) NOT NULL, occurred_at DATETIME(6) NOT NULL,
 original_granted_at DATETIME(6) NULL,
 PRIMARY KEY(profile_id,release_version), UNIQUE(profile_id,release_version,publication_version),
 FOREIGN KEY(profile_id,publication_version) REFERENCES partner_publications(profile_id,version),
 FOREIGN KEY(profile_id) REFERENCES partner_profiles(id), FOREIGN KEY(actor_id) REFERENCES users(id),
 CHECK(provenance IN ('EXPLICIT_COMMAND','LEGACY_FULL_MAPPING')),
 CHECK(release_version BETWEEN 1 AND 9007199254740991),
 CHECK(publication_version IS NULL OR publication_version BETWEEN 1 AND 9007199254740991),
 CHECK(provenance<>'EXPLICIT_COMMAND' OR (actor_id IS NOT NULL AND authority_sha256 IS NOT NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE partner_audience_release_entries (
 profile_id VARCHAR(36) NOT NULL, release_version BIGINT NOT NULL,
 audience VARCHAR(40) NOT NULL, groups_json JSON NOT NULL,
 grant_source_release_version BIGINT NOT NULL,
 metric_keys_json JSON NOT NULL, artifact_refs_json JSON NOT NULL,
 projection_sha256 CHAR(64) NOT NULL,
 PRIMARY KEY(profile_id,release_version,audience),
 FOREIGN KEY(profile_id,release_version) REFERENCES partner_audience_release_sets(profile_id,release_version),
 FOREIGN KEY(profile_id,grant_source_release_version) REFERENCES partner_audience_release_sets(profile_id,release_version),
 CHECK(grant_source_release_version BETWEEN 1 AND release_version),
 CHECK(audience IN ('VERIFIED_PARTNER','EMAIL_VERIFIED_DISCOVERY')),
 CHECK(JSON_TYPE(groups_json)='ARRAY'), CHECK(JSON_TYPE(metric_keys_json)='ARRAY'),
 CHECK(JSON_TYPE(artifact_refs_json)='ARRAY')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
ALTER TABLE partner_profiles ADD CONSTRAINT fk_partner_current_release
 FOREIGN KEY(id,current_release_version) REFERENCES partner_audience_release_sets(profile_id,release_version);

CREATE TABLE partner_activity_artifacts (
 id VARCHAR(36) PRIMARY KEY, organization_id VARCHAR(36) NOT NULL,
 metric_key VARCHAR(80) NOT NULL, definition_version VARCHAR(64) NOT NULL,
 source_owner VARCHAR(32) NOT NULL, source_watermark VARCHAR(200) NOT NULL,
 source_sha256 CHAR(64) NOT NULL, coverage VARCHAR(64) NOT NULL,
 as_of DATETIME(6) NOT NULL, created_at DATETIME(6) NOT NULL,
 artifact_json JSON NOT NULL, artifact_sha256 CHAR(64) NOT NULL,
 FOREIGN KEY(organization_id) REFERENCES organizations(id),
 UNIQUE(organization_id,metric_key,definition_version,artifact_sha256),
 INDEX ix_partner_artifact_source(organization_id,metric_key,as_of)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE partner_publication_campaigns (
 id VARCHAR(36) PRIMARY KEY, version BIGINT NOT NULL DEFAULT 1,
 state VARCHAR(16) NOT NULL, purpose VARCHAR(64) NOT NULL, label VARCHAR(100) NOT NULL,
 created_by VARCHAR(36) NOT NULL, created_at DATETIME(6) NOT NULL, expires_at DATETIME(6) NOT NULL,
 FOREIGN KEY(created_by) REFERENCES users(id), CHECK(state IN ('DRAFT','ACTIVE','CLOSED')),
 CHECK(purpose='PARTNER_DIRECTORY_VOLUNTARY_PUBLICATION'), CHECK(expires_at>created_at),
 CHECK(version BETWEEN 1 AND 9007199254740991)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE partner_publication_invitations (
 id VARCHAR(36) PRIMARY KEY, campaign_id VARCHAR(36) NOT NULL, organization_id VARCHAR(36) NOT NULL,
 audience VARCHAR(40) NOT NULL, state VARCHAR(16) NOT NULL, version BIGINT NOT NULL DEFAULT 1,
 created_by VARCHAR(36) NOT NULL, created_at DATETIME(6) NOT NULL,
 expires_at DATETIME(6) NOT NULL, last_action_at DATETIME(6) NOT NULL,
 UNIQUE(campaign_id,organization_id,audience), FOREIGN KEY(campaign_id) REFERENCES partner_publication_campaigns(id),
 FOREIGN KEY(organization_id) REFERENCES organizations(id), FOREIGN KEY(created_by) REFERENCES users(id),
 CHECK(audience='EMAIL_VERIFIED_DISCOVERY'),
 CHECK(state IN ('QUEUED','INVITED','VIEWED','DEFERRED','DECLINED','EXPIRED','COMPLETED','CANCELLED')),
 CHECK(version BETWEEN 1 AND 9007199254740991), CHECK(expires_at>created_at),
 INDEX ix_partner_invite_expiry(state,expires_at,id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE partner_campaign_optouts (
 campaign_id VARCHAR(36) NOT NULL, organization_id VARCHAR(36) NOT NULL,
 audience VARCHAR(40) NOT NULL, actor_id VARCHAR(36) NOT NULL, opted_out_at DATETIME(6) NOT NULL,
 PRIMARY KEY(campaign_id,organization_id,audience),
 FOREIGN KEY(campaign_id) REFERENCES partner_publication_campaigns(id),
 FOREIGN KEY(organization_id) REFERENCES organizations(id), FOREIGN KEY(actor_id) REFERENCES users(id),
 CHECK(audience='EMAIL_VERIFIED_DISCOVERY')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE partner_campaign_operator_grants (
 user_id VARCHAR(36) NOT NULL, permission_code VARCHAR(100) NOT NULL,
 purpose VARCHAR(64) NOT NULL, state VARCHAR(16) NOT NULL, version BIGINT NOT NULL DEFAULT 1,
 granted_by VARCHAR(36) NOT NULL, decision_ref VARCHAR(120) NOT NULL,
 valid_from DATETIME(6) NOT NULL, valid_until DATETIME(6) NOT NULL,
 PRIMARY KEY(user_id,permission_code), FOREIGN KEY(user_id) REFERENCES users(id),
 FOREIGN KEY(granted_by) REFERENCES users(id), FOREIGN KEY(permission_code) REFERENCES permissions(code),
 CHECK(permission_code='partner:publication-campaign:manage'),
 CHECK(purpose='PARTNER_DIRECTORY_VOLUNTARY_PUBLICATION'),
 CHECK(state IN ('ACTIVE','REVOKED')), CHECK(version BETWEEN 1 AND 9007199254740991),
 CHECK(valid_from<valid_until)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE partner_invitation_recipients (
 invitation_id VARCHAR(36) NOT NULL, user_id VARCHAR(36) NOT NULL, channel VARCHAR(16) NOT NULL,
 notification_id VARCHAR(36) NOT NULL, PRIMARY KEY(invitation_id,user_id,channel), UNIQUE(notification_id),
 FOREIGN KEY(invitation_id) REFERENCES partner_publication_invitations(id), FOREIGN KEY(user_id) REFERENCES users(id),
 FOREIGN KEY(notification_id) REFERENCES org_notification_outbox(id), CHECK(channel='EMAIL')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Private worker scheduling metadata only; no invitation state/version or reminder is created.
ALTER TABLE partner_publication_invitations ADD COLUMN dispatch_checked_at DATETIME(6) NULL;
CREATE INDEX ix_partner_invitation_dispatch ON partner_publication_invitations(state,dispatch_checked_at,created_at,id);

-- Internal committed publication events, not email. Current readers use source rows directly.
-- No worker sends or invents a recipient from these records; retain for reconciliation/projection consumers.
CREATE TABLE partner_publication_event_outbox (
 event_id VARCHAR(36) PRIMARY KEY, profile_id VARCHAR(36) NOT NULL,
 release_version BIGINT NOT NULL, event_type VARCHAR(80) NOT NULL,
 safe_arguments_json JSON NOT NULL, created_at DATETIME(6) NOT NULL,
 UNIQUE(profile_id,release_version,event_type),
 FOREIGN KEY(profile_id,release_version) REFERENCES partner_audience_release_sets(profile_id,release_version),
 CHECK(event_type IN ('PROFILE_PUBLICATION_CREATED','PROFILE_RELEASE_REPLACED','PROFILE_GROUPS_WITHDRAWN','PROFILE_UNPUBLISHED'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

