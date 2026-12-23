pipeline {
    agent any

    tools {
        jdk 'JDK-21'
    }

    options {
        timestamps()
        disableConcurrentBuilds()
        timeout(time: 60, unit: 'MINUTES')
    }

    environment {
        MAVEN_USER_HOME = 'D:\\jenkins\\.m2-qa05'
        PLAYWRIGHT_BROWSERS_PATH = 'D:\\jenkins\\.playwright-qa05'
    }

    stages {
        stage('Resolve Jira task') {
            steps {
                script {
                    def sourceBranch = env.CHANGE_BRANCH ?: env.BRANCH_NAME ?: ''
                    def matcher = sourceBranch =~ /(?:^|\/)(UCCT-(53|54|55))(?:-|$)/
                    if (!matcher.find()) {
                        error("Branch '${sourceBranch}' must contain UCCT-53, UCCT-54 or UCCT-55 (test/UCCT-53-description or qa05/UCCT-53-description)")
                    }
                    env.JIRA_ISSUE_KEY = matcher.group(1)
                    switch (env.JIRA_ISSUE_KEY) {
                        case 'UCCT-53':
                            env.T5_TASK = 'T5-10 Placement scope, search and summary'
                            env.IT_CLASSES = 'EnterpriseProposalIT'
                            break
                        case 'UCCT-54':
                            env.T5_TASK = 'T5-11 concurrency, capacity, cancel and outbox idempotency'
                            env.IT_CLASSES = 'EnterpriseProposalIT,InternshipRuntimeIT'
                            break
                        case 'UCCT-55':
                            env.T5_TASK = 'T5-12 Placement UI state, stale version and retry'
                            env.IT_CLASSES = 'EnterpriseProposalIT,InternshipRuntimeIT'
                            break
                    }
                    echo "Jira task: ${env.JIRA_ISSUE_KEY}; ${env.T5_TASK}; backend suites: ${env.IT_CLASSES}"
                }
            }
        }

        stage('Backend Maven unit and integration tests') {
            steps {
                bat label: 'Run task-scoped Maven verification', script: """
                    call mvnw.cmd -B "-Dit.test=${env.IT_CLASSES}" "-Dfrontend.e2e=true" "-Dt5.week3.browser=true" verify
                    exit /b %ERRORLEVEL%
                """
            }
        }

        stage('Prepare isolated Placement UI test service') {
            steps {
                powershell(label: 'Check local UI test port', script: '''
                    $ErrorActionPreference = 'Stop'
                    $client = [System.Net.Sockets.TcpClient]::new()
                    try {
                      $client.Connect('127.0.0.1', 5178)
                      throw 'Port 5178 is already in use. Stop the other local UI service before running Playwright.'
                    } catch [System.Net.Sockets.SocketException] {
                      Write-Host 'Port 5178 is free. Playwright will start and health-check the isolated Vite fixture server.'
                    } finally { $client.Dispose() }
                ''')
            }
        }

        stage('Placement UI Playwright tests') {
            steps {
                dir('web-demo') {
                    bat label: 'Install frontend dependencies', script: 'call npm.cmd ci'
                    bat label: 'Install Playwright Chromium', script: 'call npx.cmd playwright install chromium'
                    bat label: 'Run Placement UI regression with JUnit output', script: 'set "E2E_PORT=5178" && set "E2E_REPORT_FILE=test-results/TEST-placement-week4.xml" && set "API_PROXY_TARGET=http://127.0.0.1:9" && call npx.cmd playwright test tests/placement-week4.ui.spec.ts'
                }
            }
        }
    }

    post {
        always {
            script {
                def resultPath = 'qa05-junit-summary.json'
                powershell(label: 'Summarize Maven and Playwright XML', returnStatus: true, script: '''
                    $ErrorActionPreference = 'Stop'
                    $searchRoots = @('target/surefire-reports','target/failsafe-reports','web-demo/test-results')
                    $files = @()
                    foreach ($root in $searchRoots) {
                      if (Test-Path -LiteralPath $root) {
                        $files += Get-ChildItem -LiteralPath $root -Filter '*.xml' -File -Recurse -ErrorAction SilentlyContinue
                      }
                    }
                    $result = [ordered]@{ files = 0; tests = 0; failures = 0; errors = 0; skipped = 0; failedTests = @(); reportErrors = @() }
                    foreach ($file in $files) {
                      try {
                        [xml]$doc = Get-Content -LiteralPath $file.FullName -Raw
                        $suites = @($doc.SelectNodes('//testsuite'))
                        if ($suites.Count -eq 0) { continue }
                        $result.files++
                        foreach ($suite in $suites) {
                          $result.tests += [int]$suite.GetAttribute('tests')
                          $result.failures += [int]$suite.GetAttribute('failures')
                          $result.errors += [int]$suite.GetAttribute('errors')
                          $result.skipped += [int]$suite.GetAttribute('skipped')
                        }
                        foreach ($case in @($doc.SelectNodes('//testcase'))) {
                          foreach ($problem in @($case.SelectNodes('./failure|./error'))) {
                            $kind = $problem.LocalName
                            $detail = (($problem.GetAttribute('message') + ' ' + $problem.InnerText) -replace '\\s+', ' ').Trim()
                            if ($detail.Length -gt 400) { $detail = $detail.Substring(0,400) + '…' }
                            $result.failedTests += [ordered]@{
                              test = (($case.GetAttribute('classname') + '.' + $case.GetAttribute('name')).Trim('.'))
                              kind = $kind
                              summary = $detail
                            }
                          }
                        }
                      } catch {
                        $result.reportErrors += [ordered]@{ file = $file.Name; summary = $_.Exception.Message }
                      }
                    }
                    $result | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath 'qa05-junit-summary.json' -Encoding utf8
                ''')

                def junitState = [files: 0, tests: 0, failures: 0, errors: 0, skipped: 0, failedTests: [], reportErrors: []]
                if (fileExists(resultPath)) {
                    def parsed = readJSON file: resultPath
                    junitState = [files: parsed.files as int, tests: parsed.tests as int, failures: parsed.failures as int, errors: parsed.errors as int, skipped: parsed.skipped as int, failedTests: parsed.failedTests ?: [], reportErrors: parsed.reportErrors ?: []]
                }

                junit allowEmptyResults: true, testResults: 'target/surefire-reports/TEST-*.xml,target/failsafe-reports/TEST-*.xml,web-demo/test-results/TEST-*.xml'
                archiveArtifacts artifacts: 'target/surefire-reports/**,target/failsafe-reports/**,web-demo/test-results/**,web-demo/playwright-report/**,qa05-junit-summary.json', allowEmptyArchive: true

                def outcome = 'BLOCKED'
                if (junitState.failures > 0) outcome = 'TEST_FAILED'
                else if (junitState.errors > 0 || junitState.reportErrors.size() > 0 || currentBuild.currentResult == 'FAILURE') outcome = 'TEST_ERROR'
                else if (currentBuild.currentResult == 'SUCCESS' && junitState.files > 0) outcome = 'PASS'

                def branch = env.CHANGE_BRANCH ?: env.BRANCH_NAME ?: '(unknown)'
                def taskKey = env.JIRA_ISSUE_KEY ?: '(branch missing a supported Jira key)'
                def failedLines = junitState.failedTests.collect { "${it.kind}: ${it.test} — ${it.summary}" }
                def failureSummary = failedLines ? failedLines.join('\n').take(3000) : (outcome == 'TEST_ERROR' ? 'No assertion failure was recorded. Check Jenkins agent, compiler, Docker/Testcontainers, browser and XML report logs.' : 'No failed test case recorded.')
                def report = "[QA05_${outcome}]\nTask: ${taskKey}\nQA task: ${env.T5_TASK ?: '(not resolved)'}\nBuild: ${env.BUILD_URL ?: '(build URL unavailable)'}\nBranch: ${branch}\nCommit: ${env.GIT_COMMIT ?: '(not available)'}\nJUnit XML: ${junitState.files}; tests: ${junitState.tests}; assertion failures: ${junitState.failures}; errors: ${junitState.errors}; skipped: ${junitState.skipped}\nFailure details:\n${failureSummary}\n"

                if (env.JIRA_ISSUE_KEY && env.JIRA_BASE_URL) {
                    try {
                        withCredentials([usernamePassword(credentialsId: 'jira-api', usernameVariable: 'JIRA_USER', passwordVariable: 'JIRA_TOKEN')]) {
                            withEnv(["QA_RESULT_TEXT=${report}", "QA_ISSUE_KEY=${env.JIRA_ISSUE_KEY}"]) {
                                powershell(label: 'Comment build and retest result on Jira task', script: '''
                                    $ErrorActionPreference = 'Stop'
                                    $base = $env:JIRA_BASE_URL.TrimEnd('/')
                                    $pair = "{0}:{1}" -f $env:JIRA_USER, $env:JIRA_TOKEN
                                    $encoded = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($pair))
                                    $headers = @{ Authorization = "Basic $encoded"; Accept = 'application/json' }
                                    $body = @{ body = $env:QA_RESULT_TEXT } | ConvertTo-Json -Depth 4
                                    Invoke-RestMethod -Method Post -Uri "$base/rest/api/2/issue/$($env:QA_ISSUE_KEY)/comment" -Headers $headers -ContentType 'application/json; charset=utf-8' -Body $body | Out-Null
                                ''')
                            }
                        }
                    } catch (err) {
                        echo "Could not comment on Jira task: ${err.getMessage()}"
                        currentBuild.result = 'UNSTABLE'
                    }
                } else {
                    echo 'Jira comment skipped: configure JIRA_BASE_URL and use a supported Jira key in the branch name.'
                }

                if (outcome == 'TEST_FAILED' && env.JIRA_ISSUE_KEY) {
                    withCredentials([string(credentialsId: 'jira-automation-webhook', variable: 'JIRA_AUTOMATION_WEBHOOK')]) {
                        withEnv(["QA_OUTCOME=${outcome}", "QA_FAILURE_COUNT=${junitState.failures}", "QA_ERROR_COUNT=${junitState.errors}", "QA_ISSUE_KEY=${taskKey}", "QA_TASK_NAME=${env.T5_TASK ?: ''}", "QA_BRANCH=${branch}", "QA_COMMIT=${env.GIT_COMMIT ?: ''}", "QA_BUILD_URL=${env.BUILD_URL ?: ''}"]) {
                            powershell(label: 'Send assertion details to Jira Automation', script: '''
                                $ErrorActionPreference = 'Stop'
                                $summary = Get-Content -LiteralPath 'qa05-junit-summary.json' -Raw | ConvertFrom-Json
                                $failed = @($summary.failedTests | Where-Object { $_.kind -eq 'failure' } | ForEach-Object {
                                  [ordered]@{ testName = [string]$_.test; message = [string]$_.summary }
                                })
                                $canonical = ($failed.testName | Sort-Object -Unique) -join '|'
                                $sha = [System.Security.Cryptography.SHA256]::Create()
                                try {
                                  $digest = $sha.ComputeHash([Text.Encoding]::UTF8.GetBytes("$($env:QA_ISSUE_KEY)|$canonical"))
                                  $fingerprint = [BitConverter]::ToString($digest).Replace('-', '').Substring(0,16).ToLowerInvariant()
                                }
                                finally { $sha.Dispose() }
                                $errorSummary = ($failed | ForEach-Object { "$($_.testName): $($_.message)" }) -join ' | '
                                if ($errorSummary.Length -gt 3000) { $errorSummary = $errorSummary.Substring(0,3000) }
                                $payload = @{
                                  event = 'QA05_TEST_RESULT'
                                  issueKey = $env:QA_ISSUE_KEY
                                  taskName = $env:QA_TASK_NAME
                                  outcome = $env:QA_OUTCOME
                                  failureCount = [int]$env:QA_FAILURE_COUNT
                                  errorCount = [int]$env:QA_ERROR_COUNT
                                  failedTests = $failed
                                  errorSummary = $errorSummary
                                  failureFingerprint = $fingerprint
                                  buildUrl = $env:QA_BUILD_URL
                                  branch = $env:QA_BRANCH
                                  commit = $env:QA_COMMIT
                                } | ConvertTo-Json -Depth 7
                                Invoke-RestMethod -Method Post -Uri $env:JIRA_AUTOMATION_WEBHOOK -ContentType 'application/json' -Body $payload | Out-Null
                            ''')
                        }
                    }
                } else {
                    echo "Jira Automation webhook not sent: outcome=${outcome}; only XML assertion failures create/update Bugs."
                }
            }
        }
    }
}
