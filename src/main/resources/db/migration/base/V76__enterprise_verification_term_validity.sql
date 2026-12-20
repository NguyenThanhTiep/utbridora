-- Per-term / time-bounded enterprise-school verification validity.
-- Keeps existing APPROVED rows (valid_until IS NULL) backwards-compatible while enabling
-- per-term expiry, automatic EXPIRED state, and 1-click renewal via previous_verification_id.
ALTER TABLE enterprise_verifications
  ADD COLUMN verified_term_id VARCHAR(36) NULL AFTER decision_ref,
  ADD COLUMN valid_until DATETIME(6) NULL AFTER verified_term_id,
  DROP CHECK ck_ev_state,
  ADD CONSTRAINT ck_ev_state CHECK (state IN ('DRAFT','SUBMITTED','NEEDS_CHANGES','APPROVED','REJECTED','EXPIRED')),
  DROP INDEX uk_ev_current,
  DROP COLUMN open_marker,
  ADD COLUMN open_marker INT GENERATED ALWAYS AS (CASE WHEN state NOT IN ('REJECTED','EXPIRED') THEN 1 ELSE NULL END) STORED,
  ADD CONSTRAINT uk_ev_current UNIQUE (enterprise_org_id, school_org_id, open_marker),
  ADD INDEX ix_ev_valid_until (state, valid_until);
