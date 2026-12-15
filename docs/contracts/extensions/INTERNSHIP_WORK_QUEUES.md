# Internship work queues and batch UX — 14 December 2026

Additive read APIs supporting the user's requested internship UX and multi-student processing. Frozen SRS/Contract baseline bytes remain unchanged. No migration, role, grant or worker change.

`GET /api/v1/t3/case-directory?mode=school|hr|mentor&termId=UUID&page=0&size=25`

Returns `WorkspaceRuntime.Page<Item>`; size 1–50, deterministic case ID order. Each item contains caseId, schoolOrgId, termId, enterpriseOrgId, displayName, studentCode, enterpriseName, state, version, startDate, endDate. School access requires current school delegation for that term; HR/Mentor require the selected, current complete assignment chain, and exact enterprise/school/term/group/case restrictions. Includes authorized ungrouped and terminal cases. Students cannot enumerate this directory. School names/codes use existing academic roster field masks; enterprise labels use existing case authority and current sharing/consent masks. No account-name fallback, email or profile content. Private/no-store.

`GET /api/v1/t3/case-directory/{caseId}/coordination-owners`

School coordination managers only, after exact case authorization. Returns userId/displayName for current authorized staff/HR/Mentor candidates, revalidated through `OperationsAccess.owner`; no students or emails. The mutation still validates the chosen owner independently.

`GET /api/v1/t3/cases/{caseId}/close/readiness`

Requires current school `t3:cases:close`. Returns caseId/version, active, endDateReached, allTasksCompleted, allReportsReviewed, evaluationPublished, ready, endDate. Reuses the closure service's actual gate calculation; does not create a proof, event or lifecycle transition. The existing close mutation independently rechecks every gate and version. An end date in the future is not shortened for the demo.

## User actions and transport

The directory loads up to 5,000 authorized results in 50-row server pages, displays 25 per UI page and explicitly distinguishes selection of a page from all filtered loaded results. If truncated, it reports the limit and asks for a narrower term/assignment. Search only uses authorized returned labels and case references. Scope/user/filter changes clear selection. Expired sessions clear directory/queue content.

School can publish selected SUBMITTED evaluations and approve/activate selected placements; normal completion uses readiness previews and skips ineligible cases. HR can add/move selected group members and record hiring interest. Mentor can assign a task to the whole current group, submit valid saved draft evaluations and review submitted reports for an explicitly selected week, with a shared comment only after reviewing the displayed per-student content. No automatic scoring, student consent, cancellation or early termination batch.

All mutations reuse existing canonical endpoints. A batch is a sequence of individually authorized/versioned/idempotent commands, not a new transaction spanning students. Preview is read only and execution requires explicit acknowledgment. Group versions are refreshed immediately before each first dispatch because earlier rows change those versions. An uncertain command retains its exact payload/key, stops the queue and retries the same command. Definite failures are not blindly retried; successful rows remain committed. Loss of authority stops following commands and clears labels. No data or idempotency keys are persisted in browser storage. Batch controls do not confer extra authority.

Individual grade entry, evidence checking, student agreement and exceptional early closure continue to require a responsible actor's specific decision. Organization/term visibility policies already apply to many cases and remain separate from publication. Existing intake CSV/selection and group auto-distribution retain their preview/confirm flow.
