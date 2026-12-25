# UCCT-63 — Protected statistics UI scope and demand-version reset

Owner: QA05 (Phan Nguyên Khôi). Shared branch: test/basic-be-fe-20261219.

## Acceptance cases

| ID | Input / action | Expected result |
|---|---|---|
| 63-01 | Enterprise requests protected Matching release | Render permitted bands only; reject raw-count payload |
| 63-02 | Demand version changes after protected release | Clear previous release; new request uses current version |
| 63-03 | Authorization/scope changes during pending UI work | Do not show stale or unauthorized result |

Source: docs/guides/WEEK5_STABILIZATION.md, T5-15. Existing `cooperation-portal.ui.spec.ts` includes the protected-release and Week 5 version-change regression. Execute the UI suite; route interception verifies frontend behavior.

Evidence: pending fresh Jenkins execution. Assertion failures are routed through Jira Automation; infrastructure errors remain blocked.
