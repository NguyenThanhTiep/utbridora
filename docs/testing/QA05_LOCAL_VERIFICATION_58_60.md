# QA05 local verification: Week 1–3

**Environment:** Windows, Temurin JDK 21.0.13.1, Docker Desktop 29.10.2, Testcontainers MySQL 8.4.

**Command:**

```powershell
.\mvnw.cmd -B '-Dit.test=BusinessModulesIT,DemandIT,Week2WorkflowIT,EnterpriseProposalIT,InternshipRuntimeIT' '-Dfrontend.e2e=true' '-Dt5.week3.browser=true' test-compile failsafe:integration-test failsafe:verify
```

**Result:** `BUILD SUCCESS`; 136 tests, 0 failures, 0 errors, 0 skipped.

| Scope | Suites | Result |
|---|---|---:|
| Week 1: verification and demand flows | `BusinessModulesIT`, `DemandIT` (real Demand browser flow enabled) | 38 passed |
| Week 2: workflow and browser runtime | `BusinessModulesIT`, `Week2WorkflowIT` (real browser flow enabled) | 21 passed |
| Week 3: proposal, Placement and internship runtime | `EnterpriseProposalIT`, `InternshipRuntimeIT` (Week 3 browser flow enabled) | 97 passed |

The combined run contains 136 unique tests; `BusinessModulesIT` is shared by the Week 1 and Week 2 scopes. Full local console output was written to the ignored file `target/qa05-58-60-current-run.log`.

These are local test results. They do not prove a Jenkins build or Jira transition. The shared `Jenkinsfile` currently maps the QA05 suites for UCCT-53/54/55 only. A PASS from a generic BASIC run would not cover the Week 1–3 suites above. Jenkins build #7 was still In Progress when checked and repeatedly resumed after controller restarts. The latest successful Jenkins run (#6) only detected UCCT-54 and logged that automatic PASS-to-Done was disabled.

No Jira status was changed by this verification.
