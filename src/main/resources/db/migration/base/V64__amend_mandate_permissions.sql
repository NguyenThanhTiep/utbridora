-- New governed whole-set amendment. Existing decisions, mandates and memberships are unchanged.
ALTER TABLE network_sensitive_decisions
    DROP CHECK ck_network_sensitive_decision_target,
    ADD CONSTRAINT ck_network_sensitive_decision_target CHECK (
        (action = 'APPLICATION_DECISION' AND application_id IS NOT NULL)
        OR (action = 'SUSPEND_ORGANIZATION' AND organization_id IS NOT NULL)
        OR (action IN ('REVOKE_PRIMARY_MANDATE', 'ADD_MANDATE_PERMISSIONS', 'AMEND_MANDATE_PERMISSIONS') AND mandate_id IS NOT NULL)
        OR (action = 'LIFT_EMERGENCY_RESTRICTION' AND restriction_id IS NOT NULL)
    );
