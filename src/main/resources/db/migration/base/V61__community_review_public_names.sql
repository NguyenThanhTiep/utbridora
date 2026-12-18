ALTER TABLE partner_community_reviews
  ADD COLUMN organization_id VARCHAR(36) NULL,
  ADD COLUMN public_name VARCHAR(200) NULL,
  ADD CONSTRAINT fk_community_review_organization FOREIGN KEY (organization_id)
    REFERENCES organizations(id) ON DELETE SET NULL;
