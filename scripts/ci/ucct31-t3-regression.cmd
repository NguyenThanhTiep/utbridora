@echo off
setlocal
pushd "%~dp0..\.." || exit /b 1
set "SUITE_FAILED=0"

call mvnw.cmd -B "-Dtest=**/internship/**/*Test,PlacementOutboxWorkerTest,EvaluationWorkflowAuditTest" test
if errorlevel 1 set "SUITE_FAILED=1"

call :run_playwright
if errorlevel 1 set "SUITE_FAILED=1"

docker info --format "{{.OSType}}" | findstr /x /c:"linux" >nul
if errorlevel 1 (
    echo T3 integration tests blocked: Linux Docker Engine is unavailable.
    set "SUITE_FAILED=1"
) else (
    call mvnw.cmd -B "-Dfrontend.e2e=true" "-Dit.test=InternshipRuntimeIT,MentorOnboardingIT,Week2WorkflowIT,T307SchemaUpgradeIT,T307SubmissionRuntimeIT,T308CommentRuntimeIT,T308ReportRuntimeIT,T308SchemaUpgradeIT,T309WorkflowBrowserIT,T310EvaluationRuntimeIT,T310SchemaUpgradeIT,T311GradeRuntimeIT,T311SchemaUpgradeIT,T312EvaluationBrowserIT,FileScanningIT" test-compile failsafe:integration-test failsafe:verify
    if errorlevel 1 set "SUITE_FAILED=1"
)

popd
exit /b %SUITE_FAILED%

:run_playwright
pushd web-demo || exit /b 1
set "UI_FAILED=0"
call npm.cmd ci
if errorlevel 1 goto :playwright_setup_failed
call npx.cmd playwright install chromium
if errorlevel 1 goto :playwright_setup_failed

set "E2E_REPORT_FILE=../target/t3-fixture-browser.xml"
call npx.cmd playwright test tests/internship.ui.spec.ts tests/internship.unit.spec.ts tests/internship-uiux-dev07.spec.ts tests/internship-week3.ui.spec.ts tests/internship-week4.ui.spec.ts
if errorlevel 1 set "UI_FAILED=1"
set "E2E_REPORT_FILE="

set "PLAYWRIGHT_JUNIT_OUTPUT_FILE=../target/t3-ui-unit.xml"
call npx.cmd playwright test --config playwright.unit.config.ts --reporter=list,junit internship-evaluation internship-workflow
if errorlevel 1 set "UI_FAILED=1"
set "PLAYWRIGHT_JUNIT_OUTPUT_FILE="
popd
exit /b %UI_FAILED%

:playwright_setup_failed
popd
exit /b 1
