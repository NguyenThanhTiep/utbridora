# UCCT-64 — Cooperation history and Matching reporting rights

Owner: QA05 (Phan Nguyên Khôi). Shared branch: test/basic-be-fe-20261219.

## Acceptance cases

| ID | Input / action | Expected result |
|---|---|---|
| 64-01 | 26 submissions and paginated history | Immutable snapshot, latest decision per submission, correct totals |
| 64-02 | Foreign school, revoked delegation, enterprise/admin read history | Access denied under school/term authority |
| 64-03 | Admin Matching statistics filters and invalid dates | From inclusive, until exclusive; correct aggregate and authorization |
| 64-04 | Old response after filter change or 403 | Clear outdated/forbidden data; preserve correct zero state |

Source: docs/guides/BE_FE_ROUND3.md. `CooperationReportingIT` exercises MySQL and real Chromium with frontend.e2e enabled; `cooperation-reporting.ui.spec.ts` verifies fixture UI.

Evidence: pending fresh Jenkins execution. Assertion failures are routed through Jira Automation; infrastructure errors remain blocked.
