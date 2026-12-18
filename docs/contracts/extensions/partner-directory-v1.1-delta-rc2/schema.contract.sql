-- TARGET DESIGN ONLY, NOT AN EXECUTABLE OR NUMBERED FLYWAY MIGRATION.
-- Requires the network-v1 partner profile target schema. No DB connection is used.
-- Final migration must adapt to clean/base/converged lineage without rewriting old SQL.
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
-- Nullable pointer permits bootstrap without circular, immediate MySQL FK violations.
-- Insert profile (pointer NULL), insert initial empty set, set pointer=1 in one TX.
-- Feature gate requires every initialized profile pointer=release_version at commit.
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
-- Use existing operation ledger/audit/outbox/quota store; DO NOT duplicate identity or mail tables.
-- Source artifacts/release entries must resolve exact typed refs in service before commit/read.
-- No INSERT for organizations, profile opt-ins, invitations, demo data or capability grants here.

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
