# Explicit primary execution — additive contract

Existing approval and governed mandate amendment requests accept three optional fields together:

| Field | Meaning |
|---|---|
| `directPermissionCodes` | Whole set of explicitly approved owner execution capabilities |
| `directProfileReadFields` | Independent student-profile field mask; nonempty iff direct student-profile read is selected |
| `directScope` | `NONE`, `ACTIVE_TERMS` for school, or `ORGANIZATION` for enterprise |

Partial presence is rejected with `MANDATE_PLAN_INVALID`. Empty capabilities require `NONE`. School direct capabilities exclude `school:delegation:manage`; root delegation remains a separate mandate operation. Enterprise direct capabilities are `SCREENING_MANAGE`, `SCREENING_TEMPLATE_MANAGE`, `FREELANCE_PROJECT_MANAGE`. Interviewing and assessment remain plan assignments.

Absent fields preserve an existing mandate's direct plan during amendments; they never infer school execution from its ceiling. New UI submits all fields. Existing enterprise semantics are preserved until explicitly configured. Mutation of an active mandate requires independent maker/checker, source snapshot/version fencing, audit and session invalidation.

School execution is materialized only from an Admin-approved plan into durable per-term authority rows with `execution_mandate_id`. The representative cannot mutate these rows through native delegation endpoints. The owner gate revalidates the mandate, explicit capability, same subject/school, active term, validity, membership and emergency restrictions. Masks remain independent of the delegable field ceiling. No new role is introduced.

V65 adds metadata with empty defaults and a unique execution-mandate/term reference. It creates no grants for existing data. Previously installed migrations are unchanged.
