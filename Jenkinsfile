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
                    def matcher = sourceBranch =~ /([A-Z][A-Z0-9]+-\d+)/
                    if (!matcher.find()) {
                        error("Branch '${sourceBranch}' must contain its Jira task key, for example qa05/UCCT-15-placement")
                    }
                    env.JIRA_ISSUE_KEY = matcher.group(1)
                    echo "Jira task: ${env.JIRA_ISSUE_KEY}"
                }
            }
        }

        stage('QA05 backend integration') {
            steps {
                bat label: 'Run Placement scope, concurrency and outbox integration tests', script: """
                    call mvnw.cmd -B "-Dit.test=EnterpriseProposalIT,InternshipRuntimeIT,Week2WorkflowIT,Week3MigrationIT" "-Dfrontend.e2e=true" "-Dt5.week3.browser=true" verify
                    exit /b %ERRORLEVEL%
                """
            }
        }

        stage('QA05 Placement UI') {
            steps {
                dir('web-demo') {
                    bat label: 'Install frontend dependencies', script: 'call npm.cmd ci'
                    bat label: 'Install Playwright Chromium', script: 'call npx.cmd playwright install chromium'
                    bat label: 'Run Placement UI regression', script: 'set PLAYWRIGHT_JUNIT_OUTPUT_FILE=%WORKSPACE%\\web-demo\\test-results\\TEST-placement-week4.xml && call npx.cmd playwright test tests/placement-week4.ui.spec.ts --reporter=line,junit'
                }
            }
        }
    }

    post {
        always {
            script {
                // A Bug is eligible only when JUnit records an assertion failure.
                // Setup errors, missing reports and Testcontainers failures are reported as blocked, never as product Bugs.
                def junitState = [files: 0, tests: 0, failures: 0, errors: 0, skipped: 0]
                powershell(label: 'Classify JUnit results', returnStatus: true, script: '''
                    $ErrorActionPreference = 'Stop'
                    $files = Get-ChildItem -Path target/surefire-reports,target/failsafe-reports,web-demo/test-results -Filter 'TEST-*.xml' -File -Recurse -ErrorAction SilentlyContinue
                    $result = [ordered]@{ files = 0; tests = 0; failures = 0; errors = 0; skipped = 0 }
                    foreach ($file in $files) {
                      try {
                        [xml]$doc = Get-Content -LiteralPath $file.FullName -Raw
                        foreach ($suite in @($doc.SelectNodes('//testsuite'))) {
                          $result.files++
                          $result.tests += [int]$suite.tests
                          $result.failures += [int]$suite.failures
                          $result.errors += [int]$suite.errors
                          $result.skipped += [int]$suite.skipped
                        }
                      } catch { Write-Host "Unreadable JUnit file: $($file.FullName)" }
                    }
                    $result | ConvertTo-Json -Compress | Set-Content -LiteralPath qa05-junit-summary.json -Encoding utf8
                ''')
                if (fileExists('qa05-junit-summary.json')) {
                    def parsed = readJSON file: 'qa05-junit-summary.json'
                    junitState = [files: parsed.files as int, tests: parsed.tests as int, failures: parsed.failures as int, errors: parsed.errors as int, skipped: parsed.skipped as int]
                }

                junit allowEmptyResults: true, testResults: 'target/surefire-reports/TEST-*.xml,target/failsafe-reports/TEST-*.xml,web-demo/test-results/**/results.xml'
                archiveArtifacts artifacts: 'target/surefire-reports/**,target/failsafe-reports/**,web-demo/test-results/**,web-demo/playwright-report/**,qa05-junit-summary.json', allowEmptyArchive: true

                def outcome = 'BLOCKED'
                if (junitState.failures > 0) outcome = 'TEST_FAILED'
                else if (currentBuild.currentResult == 'SUCCESS' && junitState.files > 0) outcome = 'PASS'
                else if (junitState.errors > 0 || currentBuild.currentResult == 'FAILURE') outcome = 'TEST_ERROR'

                def branch = env.CHANGE_BRANCH ?: env.BRANCH_NAME ?: '(unknown)'
                def taskKey = env.JIRA_ISSUE_KEY ?: '(branch has no Jira key)'
                def report = "[QA05_${outcome}]\nTask: ${taskKey}\nBuild: ${env.BUILD_URL ?: '(build URL unavailable)'}\nBranch: ${branch}\nCommit: ${env.GIT_COMMIT ?: '(not available)'}\nJUnit suites: ${junitState.files}; tests: ${junitState.tests}; assertion failures: ${junitState.failures}; errors: ${junitState.errors}; skipped: ${junitState.skipped}\n"

                if (env.JIRA_ISSUE_KEY && env.JIRA_BASE_URL) {
                    try {
                        withCredentials([usernamePassword(credentialsId: 'jira-api', usernameVariable: 'JIRA_USER', passwordVariable: 'JIRA_TOKEN')]) {
                            withEnv(["QA_RESULT_TEXT=${report}", "QA_ISSUE_KEY=${env.JIRA_ISSUE_KEY}"]) {
                                powershell(label: 'Comment result on Jira task', script: '''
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
                    echo 'Jira comment skipped: configure JIRA_BASE_URL and a Jira key in the branch name.'
                }

                if (outcome == 'TEST_FAILED') {
                    withCredentials([string(credentialsId: 'jira-automation-webhook', variable: 'JIRA_AUTOMATION_WEBHOOK')]) {
                        withEnv(["QA_OUTCOME=${outcome}", "QA_FAILURE_COUNT=${junitState.failures}", "QA_ERROR_COUNT=${junitState.errors}", "QA_ISSUE_KEY=${taskKey}", "QA_BRANCH=${branch}", "QA_COMMIT=${env.GIT_COMMIT ?: ''}", "QA_BUILD_URL=${env.BUILD_URL ?: ''}"]) {
                            powershell(label: 'Send genuine test failure to Jira Automation', script: '''
                                $ErrorActionPreference = 'Stop'
                                $payload = @{
                                  event = 'QA05_TEST_RESULT'
                                  outcome = $env:QA_OUTCOME
                                  issueKey = $env:QA_ISSUE_KEY
                                  failureCount = [int]$env:QA_FAILURE_COUNT
                                  errorCount = [int]$env:QA_ERROR_COUNT
                                  branch = $env:QA_BRANCH
                                  commit = $env:QA_COMMIT
                                  buildUrl = $env:QA_BUILD_URL
                                } | ConvertTo-Json -Depth 5
                                Invoke-RestMethod -Method Post -Uri $env:JIRA_AUTOMATION_WEBHOOK -ContentType 'application/json' -Body $payload | Out-Null
                            ''')
                        }
                    }
                } else {
                    echo "Jira Automation webhook not sent: outcome=${outcome}; only assertion failures qualify for Bug creation."
                }
            }
        }
    }
}
