# Jenkins CI – QA05 / Phan Nguyên Khôi

## QA05 task branches

| Jira task | Scope | Branch name supported |
|---|---|---|
| UCCT-53 | T5-10 – placement list/search/summary scope | `test/UCCT-53-t5-10-placement` |
| UCCT-54 | T5-11 – race/capacity/cancel/outbox idempotency | `test/UCCT-54-t5-11-placement` |
| UCCT-55 | T5-12 – UI state/version conflict/retry | `test/UCCT-55-t5-12-placement-ui` |

The Jenkinsfile accepts `test/UCCT-<key>-...`, compatible `qa05/UCCT-<key>-...`, and a developer `fix/...` branch if it retains the source UCCT-53/54/55 key. Its task map runs `EnterpriseProposalIT` for UCCT-53, adds `InternshipRuntimeIT` for UCCT-54/55, and runs the Placement Playwright suite for all three as a UI regression gate. Jenkins comments and failure webhooks are routed to the UCCT task key parsed from the branch.

Create each branch from the current QA05 integration branch after its Jenkinsfile changes have been pushed:

```powershell
git fetch origin
git switch qa05/UCCT-2-jenkins-jira
git pull --ff-only origin qa05/UCCT-2-jenkins-jira

git switch -c test/UCCT-53-t5-10-placement qa05/UCCT-2-jenkins-jira
git push -u origin test/UCCT-53-t5-10-placement

git switch -c test/UCCT-54-t5-11-placement qa05/UCCT-2-jenkins-jira
git push -u origin test/UCCT-54-t5-11-placement

git switch -c test/UCCT-55-t5-12-placement-ui qa05/UCCT-2-jenkins-jira
git push -u origin test/UCCT-55-t5-12-placement-ui
```

Keep the UCCT task key in a developer fix branch during retest too (for example `fix/UCCT-53-bug-123`). This lets Jenkins rerun and report against the correct QA task.

## Jenkins agent prerequisites

1. Configure a **full JDK 21** Jenkins tool named exactly `JDK-21` (must include `bin/javac.exe`; the JRE used to start the controller is insufficient for Maven builds).
2. Install Git and Node.js/npm on the agent. Use a Windows agent for the current `bat`/PowerShell pipeline, or port the steps before switching to Linux.
3. Install Docker Desktop/Engine and make it available to the agent. The targeted Maven integration tests use Testcontainers and require a working Docker daemon.
4. Create Jenkins Username/Password credential ID `jira-api` using a Jira service account and API token. Configure `JIRA_BASE_URL` at controller or job level. Never put the token in Git or a build parameter.
5. Create Secret Text credential ID `jira-automation-webhook` containing the secret URL from Jira Automation's incoming-webhook trigger. Keep the URL out of source and console output.
6. Create a Multibranch Pipeline for repository `NguyenThanhTiep/utbridora`, use GitHub checkout credentials and discover QA branches with regex `^(test|qa05|fix)/UCCT-(53|54|55)-.*$`. This excludes the unrelated integration branch `qa05/UCCT-2-jenkins-jira` while allowing Dev fix branches to retain their QA task key. Enable branch indexing on push. `test/` is the preferred tester naming convention.
7. Jenkins running only at localhost cannot receive GitHub Cloud webhooks. For local Jenkins use periodic branch indexing (for example every 2 minutes); configure a secure externally reachable HTTPS endpoint before enabling a GitHub push webhook.

On Windows the pipeline uses `D:\jenkins\.m2-qa05` and `D:\jenkins\.playwright-qa05` as caches. Check agent readiness with `java -version`, `javac -version`, `node --version`, `npm --version`, `git --version`, and `docker info`.

## Pipeline steps and local UI service

Each supported branch runs Maven `verify`, which executes unit tests plus the selected Failsafe integration suites. Playwright runs `web-demo/tests/placement-week4.ui.spec.ts` with JUnit output. The UI suite uses mocked API routes, not the production backend or the Jenkins controller URL.

Playwright's `web-demo/playwright.config.ts` owns the local UI fixture service: it starts Vite on `127.0.0.1:5178`, waits up to 30 seconds for readiness, and stops it after the suite. `reuseExistingServer` is false and `API_PROXY_TARGET` points to the closed port `127.0.0.1:9` so fixture tests cannot silently attach to the demo backend. Jenkins checks that 5178 is free before starting the suite. The UI test does not depend on `localhost:8080`, `9090`, or `9091`.

Equivalent local commands on a configured Windows agent:

```powershell
# UCCT-53 / T5-10
.\mvnw.cmd -B '-Dit.test=EnterpriseProposalIT' '-Dfrontend.e2e=true' '-Dt5.week3.browser=true' verify

# UCCT-54 / T5-11
.\mvnw.cmd -B '-Dit.test=EnterpriseProposalIT,InternshipRuntimeIT' '-Dfrontend.e2e=true' '-Dt5.week3.browser=true' verify

# UCCT-55 / T5-12
.\mvnw.cmd -B '-Dit.test=EnterpriseProposalIT,InternshipRuntimeIT' '-Dfrontend.e2e=true' '-Dt5.week3.browser=true' verify

Push-Location web-demo
npm.cmd ci
npx.cmd playwright install chromium
$env:E2E_PORT = '5178'
$env:E2E_REPORT_FILE = 'test-results/TEST-placement-week4.xml'
$env:API_PROXY_TARGET = 'http://127.0.0.1:9'
npx.cmd playwright test tests/placement-week4.ui.spec.ts
Pop-Location
```

The Maven `verify` suites need JDK 21 and Docker; installing/downloading dependencies also needs Maven/npm network access or populated caches. The Playwright spec needs Node/npm and Chromium but its mocked API tests need no backend service.

## Result and failure routing

- PASS: Jenkins comments `[QA05_PASS]`, parsed Jira key, T5 task name, branch, commit, test totals and build URL on UCCT-53/54/55.
- TEST_FAILED: an XML `<failure>` is present. Jenkins collects failed test names and a short message from Surefire/Failsafe/Playwright XML, comments the details on the source Task and posts JSON to Jira Automation: `event`, `issueKey`, `taskName`, `outcome`, `failureCount`, `errorCount`, `failedTests`, `errorSummary`, `failureFingerprint`, `buildUrl`, `branch`, `commit`.
- TEST_ERROR: test XML has `<error>`, or the build fails without an assertion failure (compile, agent, Docker/Testcontainers, browser setup or similar). Jenkins comments a warning on the source task and sends no Bug webhook.
- BLOCKED: no valid test XML/report is available, such as setup or report collection failure. Jenkins comments the blocked result and sends no Bug webhook.
- Retest FAIL sends a new webhook with the same fingerprint for the same failing test set; Automation comments the build on the existing open Bug. Retest PASS is commented on the source task; QA reviews the successful build and manually confirms/closes the Bug. CI does not close Bugs by itself.

## Jira Automation rule: create once, update on retest

Create one rule with these actions and conditions:

1. **Trigger:** Incoming webhook. Store its generated URL in Jenkins credential `jira-automation-webhook`.
2. **Conditions:** `{{webhookData.event}}` equals `QA05_TEST_RESULT`; `{{webhookData.outcome}}` equals `TEST_FAILED`; `{{webhookData.failureCount}}` is greater than `0`; `{{webhookData.issueKey}}` starts with `UCCT-`.
3. **Lookup issues:** query open QA CI Bugs in project UCCT linked to the source task and carrying this failure signature. Use JQL equivalent to:

   ```jql
   project = UCCT AND issuetype = Bug AND statusCategory != Done
   AND labels = qa05-ci
   AND issue in linkedIssues("{{webhookData.issueKey}}")
   AND summary ~ "{{webhookData.failureFingerprint}}"
   ```

4. **If `{{lookupIssues.size}}` is greater than 0:** branch by JQL `key = {{lookupIssues.first.key}}` and add a comment with the new build URL, branch, commit, error summary and failed test names. Keep the existing Bug open; do not create another Bug.
5. **Else:** create one Bug in UCCT with summary containing `{{webhookData.issueKey}}` and `{{webhookData.failureFingerprint}}`, description containing failed tests, `{{webhookData.errorSummary}}`, commit and build URL, and label `qa05-ci`. Then link the created Bug to `{{webhookData.issueKey}}` (for example, `relates to`). Put the same fingerprint in the Bug summary so later lookup finds it.
6. Configure an automation audit log and notify the project owner if issue creation or linking fails. Never create an unlinked Bug when the source task cannot be found.

Manual test defects remain a normal Jira workflow: QA creates/updates them manually. This CI rule only handles XML assertion failures. After a fix, Dev pushes a branch retaining its source QA key; Jenkins retests. A repeated FAIL comments on the open Bug, while PASS updates the Task so QA can review and close the Bug.

## Local verification status

- Installed Temurin JDK 21 and configured Jenkins Global Tool `JDK-21` to `D:\jenkins\tools\temurin-jdk-21\jdk-21.0.13.1+2`.
- Docker Desktop's Linux engine is running after reboot (`docker info`: server 29.10.2). Testcontainers pulled MySQL 8.4 and ClamAV images successfully.
- `npm ci` completed, the required `esbuild` install script was approved, Playwright Chromium was installed, and `npm run build` succeeded.
- `npx playwright test tests/placement-week4.ui.spec.ts` passed 33 tests.
- `mvnw -B -DskipITs test` passed 1,713 tests (0 failures, 0 errors, 1 skipped).
- `mvnw -B -Dit.test=EnterpriseProposalIT -Dfrontend.e2e=true -Dt5.week3.browser=true verify` passed 83 integration tests for UCCT-53.
- `mvnw -B -Dit.test=EnterpriseProposalIT,InternshipRuntimeIT -Dfrontend.e2e=true -Dt5.week3.browser=true verify` passed 97 integration tests for the UCCT-54/55 backend selection (83 EnterpriseProposalIT + 14 InternshipRuntimeIT); all 1,713 unit tests also passed in that build.
- Jenkins is available locally at `http://localhost:9091/`. Multibranch job `QA05-Placement-CI` is connected to the public repository, filters `^(test|qa05|fix)/UCCT-(53|54|55)-.*$`, and scans every 2 minutes. The initial indexing succeeded; no matching task branches exist yet, so Jenkins has no branch builds to run.
- GitHub Cloud cannot send webhooks directly to localhost, so this job uses periodic indexing. Jira reporting/Bug automation still needs the project Jira API credential, `JIRA_BASE_URL`, Jira Automation incoming-webhook secret, and configured Jira Automation rule described above.
- The hosted GitHub-to-Jenkins-to-Jira flow still needs a dedicated run after those credentials/rules are configured. Passing local test suites are not a Jira QA sign-off.
