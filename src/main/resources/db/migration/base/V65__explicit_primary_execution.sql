-- Existing mandates retain their approved ceilings; no existing holder receives direct rights.
ALTER TABLE organization_mandates
 ADD direct_permissions_json JSON NOT NULL DEFAULT (JSON_ARRAY()),
 ADD direct_profile_fields_json JSON NOT NULL DEFAULT (JSON_ARRAY()),
 ADD direct_scope VARCHAR(24) NOT NULL DEFAULT 'NONE',
 ADD direct_configured BOOLEAN NOT NULL DEFAULT FALSE,
 ADD CONSTRAINT ck_mandate_direct_scope CHECK(direct_scope IN ('NONE','ACTIVE_TERMS','ORGANIZATION'));

-- Durable, term-scoped authority references for imports, profile sharing and downstream jobs.
-- These rows are issued only by an approved Admin decision, never by the representative to themself.
ALTER TABLE school_delegations
 ADD execution_mandate_id VARCHAR(36) NULL,
 ADD CONSTRAINT fk_sd_execution_mandate FOREIGN KEY(execution_mandate_id) REFERENCES organization_mandates(id),
 ADD CONSTRAINT ck_sd_execution_root CHECK(execution_mandate_id IS NULL OR
   (parent_id IS NULL AND root_kind='MANDATE' AND execution_mandate_id=root_mandate_id)),
 ADD UNIQUE KEY uk_sd_execution_term(execution_mandate_id,term_id);
