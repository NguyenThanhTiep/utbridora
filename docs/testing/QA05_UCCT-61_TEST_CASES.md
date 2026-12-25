# UCCT-61 — Placement outbox wire schema and ACK retry

Owner: QA05 (Phan Nguyên Khôi). Shared branch: test/basic-be-fe-20261219.

## Acceptance cases

| ID | Input / action | Expected result |
|---|---|---|
| 61-01 | Payload malformed, field missing (including nullable), extra, fractional, coerced, mismatched event ID or null | DLQ with INVALID_SCHEMA; consumer not called |
| 61-02 | Valid delivery, nullable fields and committed version | Consumer called; ACK committed version recorded |
| 61-03 | ACK for unrelated event or without applied version | Delivery remains pending and retries |

Source: docs/guides/WEEK5_STABILIZATION.md, T5-13. Scope is strict event schema and ACK validation (Week 5 regression).

Jenkins suite: `PlacementOutboxWorkerTest`.

Evidence: pending fresh Jenkins execution. Any failed assertion must be reported through Jira Automation, while infrastructure errors remain blocked.
