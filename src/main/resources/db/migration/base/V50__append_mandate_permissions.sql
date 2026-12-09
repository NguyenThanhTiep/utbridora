ALTER TABLE network_sensitive_decisions
    DROP CHECK network_sensitive_decisions_chk_2,
    ADD CONSTRAINT ck_network_sensitive_decision_target CHECK (
        (action = 'APPLICATION_DECISION' AND application_id IS NOT NULL)
        OR (action = 'SUSPEND_ORGANIZATION' AND organization_id IS NOT NULL)
        OR (action IN ('REVOKE_PRIMARY_MANDATE', 'ADD_MANDATE_PERMISSIONS') AND mandate_id IS NOT NULL)
        OR (action = 'LIFT_EMERGENCY_RESTRICTION' AND restriction_id IS NOT NULL)
    );
