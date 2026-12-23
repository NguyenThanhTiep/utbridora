pipeline {
    agent { label 'utbridora-windows' }

    options {
        disableConcurrentBuilds()
        skipDefaultCheckout(true)
        timeout(time: 90, unit: 'MINUTES')
    }

    parameters {
        booleanParam(name: 'SEND_JIRA_BUILD', defaultValue: false, description: 'Enable after the Jenkins for Jira connection is ready.')
        booleanParam(name: 'CREATE_JIRA_BUG', defaultValue: true, description: 'Create Jira bugs through the team test webhook when JUnit records failures.')
    }

    environment {
        CI = 'true'
        JIRA_ISSUE_KEY = 'UCCT-31'
        TEST_BRANCH = 'test/UCCT-31-t3-regression'
    }

    stages {
        stage('Checkout') {
            steps {
                script {
                    if (env.BRANCH_NAME != env.TEST_BRANCH) {
                        error('This pipeline requires the UCCT-31 Multibranch job.')
                    }
                }
                deleteDir()
                checkout scm
                bat 'git log -1 --oneline'
            }
        }

        stage('Java unit tests') {
            steps {
                catchError(buildResult: 'FAILURE', stageResult: 'FAILURE', catchInterruptions: false) {
                    bat 'call mvnw.cmd -B "-Dtest=**/internship/**/*Test,PlacementOutboxWorkerTest,EvaluationWorkflowAuditTest" test'
                }
            }
        }

        stage('Playwright fixture and unit tests') {
            steps {
                dir('web-demo') {
                    catchError(buildResult: 'FAILURE', stageResult: 'FAILURE', catchInterruptions: false) {
                        bat '''@echo off
call npm.cmd ci || exit /b 1
call npx.cmd playwright install chromium || exit /b 1
call npx.cmd playwright test tests/internship.ui.spec.ts tests/internship.unit.spec.ts tests/internship-uiux-dev07.spec.ts tests/internship-week3.ui.spec.ts tests/internship-week4.ui.spec.ts
'''
                    }
                    script {
                        if (fileExists('node_modules/@playwright/test/package.json')) {
                            catchError(buildResult: 'FAILURE', stageResult: 'FAILURE', catchInterruptions: false) {
                                withEnv(['PLAYWRIGHT_JUNIT_OUTPUT_FILE=test-results/t3-ui-unit.xml']) {
                                    bat 'call npx.cmd playwright test --config playwright.unit.config.ts --reporter=list,junit internship-evaluation internship-workflow'
                                }
                            }
                        }
                    }
                }
            }
        }

        stage('Integration and browser tests') {
            steps {
                catchError(buildResult: 'FAILURE', stageResult: 'FAILURE', catchInterruptions: false) {
                    bat '''@echo off
docker info >nul || exit /b 1
call mvnw.cmd -B "-Dfrontend.e2e=true" "-Dit.test=InternshipRuntimeIT,MentorOnboardingIT,Week2WorkflowIT,T307SchemaUpgradeIT,T307SubmissionRuntimeIT,T308CommentRuntimeIT,T308ReportRuntimeIT,T308SchemaUpgradeIT,T309WorkflowBrowserIT,T310EvaluationRuntimeIT,T310SchemaUpgradeIT,T311GradeRuntimeIT,T311SchemaUpgradeIT,T312EvaluationBrowserIT,FileScanningIT" test-compile failsafe:integration-test failsafe:verify
'''
                }
            }
        }
    }

    post {
        always {
            script {
                def results = junit testResults: 'target/surefire-reports/TEST-*.xml,target/failsafe-reports/TEST-*.xml,web-demo/test-results/e2e.xml,web-demo/test-results/t3-ui-unit.xml', allowEmptyResults: true, skipPublishingChecks: true
                archiveArtifacts artifacts: 'target/*browser*.xml,target/*browser*.log,web-demo/test-results/**', allowEmptyArchive: true

                if (env.BRANCH_NAME == env.TEST_BRANCH && results.failCount > 0) {
                    currentBuild.result = 'FAILURE'
                    if (params.CREATE_JIRA_BUG) {
                        withCredentials([
                            string(credentialsId: 'utbridora-jira-test-webhook-url', variable: 'JIRA_WEBHOOK_URL'),
                            string(credentialsId: 'utbridora-jira-test-webhook-secret', variable: 'JIRA_WEBHOOK_SECRET')
                        ]) {
                            powershell '''
$ErrorActionPreference = 'Stop'
$reportPaths = @(
    'target/surefire-reports/TEST-*.xml',
    'target/failsafe-reports/TEST-*.xml',
    'web-demo/test-results/e2e.xml',
    'web-demo/test-results/t3-ui-unit.xml'
)
$failedTests = @{}
foreach ($reportPath in $reportPaths) {
    foreach ($report in (Get-ChildItem -Path $reportPath -File -ErrorAction SilentlyContinue)) {
        $document = [System.Xml.XmlDocument]::new()
        $document.Load($report.FullName)
        foreach ($test in $document.SelectNodes('//testcase[failure or error]')) {
            $identity = '{0}::{1}' -f $test.GetAttribute('classname'), $test.GetAttribute('name')
            $failedTests[$identity] = $true
        }
    }
}
if ($failedTests.Count -eq 0) {
    throw 'Jenkins reported failures, but no failing testcase was found in the JUnit reports.'
}

$headers = @{ 'X-Automation-Webhook-Token' = $env:JIRA_WEBHOOK_SECRET }
$hasher = [System.Security.Cryptography.SHA256]::Create()
try {
    foreach ($identity in ($failedTests.Keys | Sort-Object)) {
        # Keep the same fingerprint for a recurring failure in this Jira task.
        $bytes = [System.Text.Encoding]::UTF8.GetBytes("$($env:JIRA_ISSUE_KEY)::$identity")
        $fingerprint = [System.BitConverter]::ToString($hasher.ComputeHash($bytes)).Replace('-', '').ToLowerInvariant()
        $body = @{
            jobName = $env:JOB_NAME
            buildNumber = $env:BUILD_NUMBER
            status = 'FAILURE'
            error = "JUnit testcase failed: $identity"
            buildUrl = $env:BUILD_URL
            jiraTask = $env:JIRA_ISSUE_KEY
            branchName = $env:BRANCH_NAME
            bugFingerprint = $fingerprint
        } | ConvertTo-Json -Compress
        try {
            $response = Invoke-WebRequest -Uri $env:JIRA_WEBHOOK_URL -Method Post -Headers $headers -ContentType 'application/json' -Body $body -UseBasicParsing -TimeoutSec 30 -MaximumRedirection 0
            Write-Host "Jira Automation webhook returned $($response.StatusCode) for $identity."
        } catch {
            throw 'Jira Automation webhook failed. Check the credentials and network from the agent.'
        }
    }
} finally {
    $hasher.Dispose()
}
'''
                        }
                    }
                }

                if (env.BRANCH_NAME == env.TEST_BRANCH && params.SEND_JIRA_BUILD) {
                    jiraSendBuildInfo site: 'ut-team-mwffa3g4.atlassian.net', branch: env.BRANCH_NAME
                }
            }
        }
    }
}
