# School matching AI retirement — 18 December 2026

The product owner requested removal of the **Gợi ý AI** feature from `/school/matching` before the next deployment. This supersedes the earlier advisory implementation decision for future releases. Frozen SRS, contract extensions and migration history remain historical records.

The matching workspace now goes directly from filters to deterministic matching results. Authorized school users still inspect eligibility, choose students and nominate them through the existing version, capacity and idempotency checks. Existing advisory grants do not restore the panel or grant nomination access.

The public advisory service and inference worker have been removed. Authenticated legacy create, metadata and items requests return HTTP `410` with `AI_ADVISORY_RETIRED`, without loading an advisory, making snapshots, creating jobs or calling an AI provider. Session validation, CSRF and default-deny rules still apply. Legacy advisory permissions are no longer offered by the UI permission catalog/help. The backend permission registry and historical mandate ceilings retain their codes for compatibility; those codes cannot restore retired functionality.

Advisory gauges, dashboard panel and queue-delay alert branch have been removed; the normal matching latency alert remains. Other AI functions, semantic shadow processing, providers and unrelated workers keep their existing behavior.

No database migration, account update or data import is required for this retirement. Historical advisory tables, audit records and privacy retention/hold cleanup remain. Retention cannot invoke inference. `AI_ADVISORY_ENABLED`, `AI_ADVISORY_WORKER_ENABLED` and their `APP_MATCHING_ADVISORY_*` equivalents no longer enable the removed service/worker; do not reintroduce them in deployment templates.

Build backend from a clean target so old compiled service/worker classes cannot enter the new JAR. Build the frontend and update monitoring assets from this source change as part of the next release. An older code/config bundle does not contain this removal. Deploy only after selecting and checking the actual new main revision, retaining current VPS business data, files, rights, credentials and unrelated worker/provider settings.

This decision records a source change. It does not execute a deployment, restart local Docker or modify a VPS.
