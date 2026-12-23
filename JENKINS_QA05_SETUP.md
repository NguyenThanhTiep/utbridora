# Jenkins QA05 – shared test branch

## Repository and commit convention

QA05 pushes to one shared branch: `test/basic-be-fe-20261219`. Do not create a separate `test/UCCT-XX-*` branch. Jenkins resolves task keys from commit messages on the shared branch; the branch name itself is not a task key.

| Jira task | Scope | Backend suite selected by Jenkins | UI suite |
|---|---|---|---|
| UCCT-53 | T5-10 Placement list, search, summary and scope | `EnterpriseProposalIT` | `web-demo/tests/placement-week4.ui.spec.ts` |
| UCCT-54 | T5-11 race, capacity, cancel and outbox idempotency | `EnterpriseProposalIT`, `InternshipRuntimeIT` | `web-demo/tests/placement-week4.ui.spec.ts` |
| UCCT-55 | T5-12 Placement UI state, version conflict and retry | `EnterpriseProposalIT`, `InternshipRuntimeIT` | `web-demo/tests/placement-week4.ui.spec.ts` |

Put the Jira key at the start of each commit subject so Jenkins detects it in the commit range:

```text
UCCT-53 test: Placement list search and summary scope
UCCT-54 test: Placement race capacity cancel and outbox
UCCT-55 test: Placement UI version conflict and retry
```

The pipeline recognizes these keys, runs the existing Basic/Codecept checks, then runs the mapped Maven Failsafe suite and Placement Playwright spec. It publishes their JUnit XML into Jenkins and the existing Jira reporting path. Test failure is classified from assertion failures; setup/compiler/Docker/browser errors remain errors and are not product Bugs.

The Maven integration tests and Playwright spec already existed on the shared branch before the QA05 task branch was compared. The QA05 changes add an explicit task-to-suite map and pipeline stages; they do not replace the team's shared commit parser or reporter.

## Push workflow

```powershell
git fetch origin
git switch test/basic-be-fe-20261219
git pull --ff-only origin test/basic-be-fe-20261219
# Commit the pipeline and T5-10 coverage with the matching Jira key.
git add Jenkinsfile web-demo/package.json
git add -p JENKINS_QA05_SETUP.md docs/testing/QA05_T5_WEEK4_TEST_CASES.md
git commit -m "UCCT-53 test: Placement list search and summary scope"
# Commit the T5-11 task-specific coverage/evidence separately.
git add -p docs/testing/QA05_T5_WEEK4_TEST_CASES.md
git commit -m "UCCT-54 test: Placement race capacity cancel and outbox"
# Commit the T5-12 UI coverage/evidence separately.
git add -p docs/testing/QA05_T5_WEEK4_TEST_CASES.md JENKINS_QA05_SETUP.md
git commit -m "UCCT-55 test: Placement UI version conflict and retry"
git push origin test/basic-be-fe-20261219
```

Separate commits preserve per-task attribution. The pipeline scans new commits since the last successful build and supports multiple keys for successful build reporting. On a failed build with more than one Jira key in the commit range, the existing reporter intentionally holds Bug creation because it cannot safely choose one Jira parent. For per-task automatic Bug routing, push one task commit at a time and let its build finish before pushing the next task, or coordinate a multi-parent reporting change with the CI/Jira owners.

## Jenkins environment and existing integrations

- The shared Jenkinsfile requires the Windows agent label `utbridora-windows`, JDK 21, Git, Node/npm, Maven wrapper dependencies, Docker Desktop/Engine, and Chromium.
- `npm ci` uses the `allowScripts` entry for `esbuild@0.28.2`; Playwright installs Chromium as part of the existing frontend setup.
- The shared Jira reporter is gated by `UTBRIDORA_JIRA_REPORTER=true` on `test/basic-be-fe-20261219`. Assertion failures POST to `jira-automation-webhook` with `utbridora-jira-test-webhook-secret` in the `X-Automation-Webhook-Token` header; Jira Automation creates or updates a Bug only for `TEST_FAILED`. PASS and TEST_ERROR/BLOCKED results are comments on the uniquely identified source Task through `jira-api` plus `JIRA_BASE_URL`; TEST_ERROR/BLOCKED never creates a product Bug. PASS comments leave workflow transition to QA confirmation. Keep all credential values out of Git and build logs.
- Failure webhook payload includes both the Jira Flow keys (`issueKey`, `outcome`, `failureCount`, `summary`, `errorSummary`, `buildUrl`, `branch`, `commit`) and legacy keys (`jiraTask`, `status`, `error`, `branchName`, `commitSha`, report counts).
- The QA05 stages are conditional on UCCT-53/54/55 appearing in new commit messages or confirmed retest parameters. Other team builds keep the current Basic, Codecept and Freelance paths.
- Configure the local/team multibranch job to include exactly `^test/basic-be-fe-20261219$`; the old per-task branch filter will not discover this branch.

## Local commands

```powershell
# Backend suites matching a QA05 task (UCCT-54/55 command includes both classes).
.\mvnw.cmd -B "-Dit.test=EnterpriseProposalIT,InternshipRuntimeIT" test-compile failsafe:integration-test failsafe:verify

Push-Location web-demo
npm.cmd ci
npx.cmd playwright install chromium
$env:E2E_PORT = '5178'
$env:E2E_REPORT_FILE = 'test-results/TEST-placement-week4.xml'
$env:API_PROXY_TARGET = 'http://127.0.0.1:9'
npx.cmd playwright test tests/placement-week4.ui.spec.ts
Pop-Location
```

Use only `EnterpriseProposalIT` for UCCT-53. The browser suite starts its own Vite fixture at `127.0.0.1:5178` with a closed API target, so it does not depend on the demo backend or Jenkins port. Jenkins fails fast if port 5178 is already in use.

## Local verification

The shared branch was fetched from GitHub before these changes. The QA05 source branch had no differences in `EnterpriseProposalIT`, `InternshipRuntimeIT`, or `placement-week4.ui.spec.ts`; those files already contain the listed regression cases on the shared branch. Record local verification results in the final section of `docs/testing/QA05_T5_WEEK4_TEST_CASES.md` after testing this branch.
