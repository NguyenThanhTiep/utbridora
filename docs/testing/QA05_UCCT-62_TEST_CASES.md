# UCCT-62 — Demand snapshot and current membership authorization

Owner: QA05 (Phan Nguyên Khôi). Shared branch: test/basic-be-fe-20261219.

## Acceptance cases

| ID | Input / action | Expected result |
|---|---|---|
| 62-01 | Capture exact Demand revision/hash and expiration | Authorized text from requested snapshot only; stale/expired reference rejected |
| 62-02 | Wrong organization, revoked session, suspended membership or global role | Deny without disclosing foreign organizations or persisting changes |
| 62-03 | Missing authoritative reference catalog; stale criteria revision | Deny missing catalog/invalid mutation; no demo fallback |
| 62-04 | Valid draft and replay; edit unchanged criteria | One creation, correct version behavior |

Source: docs/guides/WEEK5_STABILIZATION.md, T5-14.

Jenkins suites: `DemandSemanticSnapshotsTest`, `DemandReferenceConfigurationTest`, `PortalOrganizationServiceTest`, `DemandServiceTest`.

Evidence: pending fresh Jenkins execution. Assertion failures are routed through Jira Automation; infrastructure errors remain blocked.
