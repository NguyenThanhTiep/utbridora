# Desktop audit fixes and notification integration

This change combines the notification center from 10 December with the desktop audit fixes from 11 December. Menu names, grants, passwords and existing business records are preserved. Mobile-specific layout changes are outside this patch.

## Correctness and recovery

- Draft identities include the current viewer, route, assignment and explicitly identified business resource. Student profile drafts also include the school and term. Successful writes remove the submitted snapshot and preserve edits made while the request was running.
- Repeated controls can declare `data-draft-row` and `data-draft-field`. Row identities must belong to the resource, not its current DOM position. Ambiguous controls without a stable identity are excluded from automatic restoration. Persisted availability ranges keep their original row identity while edited or when another range is removed; recovery does not invent rows absent from the server form.
- Changing terms or leaving a dirty profile requires confirmation. Background proposal and partner reads preserve mounted editors and focus. A changed proposal version blocks writes until refreshed; revoked access removes protected content.
- API requests have a 30-second deadline covering CSRF, headers and response bodies. A timed-out write has an uncertain outcome and is never retried automatically. Existing version checks and idempotency keys remain authoritative.
- Verification errors identify the rejected registration/contact controls and focus the first invalid input. Reference-load failures can be retried without discarding the form.

## Case labels

`GET /api/v1/t3/case-labels?caseIds=<uuid,...>` accepts at most 50 IDs. Each ID passes the existing `WorkspaceRuntime.caseRef` authority check before metadata is read. Requests cannot select a different user or organization through this endpoint.

Labels contain case ID, authorized enterprise/term/state context and optional name/student code. Identity fields are obtained through the existing profile projection and its current sharing-field ceiling; absent, expired or revoked sharing leaves those fields empty. No email, phone, CV, private file, raw share identifier or new grant is returned.

The report picker reads labels in bounded batches, resets them when scope changes and retains a short case code when identity is withheld. Notification deep links still select the intended case without performing a business command.

## Presentation and loading

- Page-local cooperation counts identify their scope and distinguish loading/error from a confirmed zero.
- Desktop demand description height is independent of the skill column. The redundant inner skill-search frame is removed; desktop date buttons have a consistent compact target.
- Calendar dates use local calendar arithmetic. The current day is marked in the DOM and styled by external CSS, compatible with the strict CSP.
- Anonymous chat/meeting participant labels remain stable during roster reordering. Agreement timelines do not infer revision history from delivery counts.
- Routes and meeting media load on demand. The LiveKit SDK and stage are deferred until joining. Reports declare their stylesheet dependencies explicitly, so direct navigation does not depend on another route having loaded first.
- Repository Nginx allows HTTPS/WSS connections to LiveKit Cloud and blob media while retaining the rest of the strict policy. Other media hosts require a reviewed environment policy.

The broad CSS-maintenance observation from the audit is not a reproduced defect and does not justify a repository-wide stylesheet rewrite. The deferred SDK can still exceed the bundle warning threshold; the warning is retained.

## Validation and release scope

Regression tests cover term isolation, disabled-control cleanup, in-flight edits, request deadlines, background refresh, authority changes, notification navigation, repeated row identities and allowed/withheld case labels. `CaseLabelsTest` checks authorization order and field ceilings. `T3OperationsIT` exercises the real HTTP/MySQL Mentor chain and its revocation; `NotificationCenterIT` uses isolated MySQL and captured SMTP.

Notification migration and runtime activation are described in [NOTIFICATION_CENTER.md](../NOTIFICATION_CENTER.md). Publishing source does not enable production mail workers or deploy the VPS. Real SMTP delivery and two-device Cloud media acceptance remain environment checks.
