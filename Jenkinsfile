// UTBridora CI/CD - Jira-aware multibranch pipeline (UCCT-*).
// Runs on the existing Windows agent. No webhook secrets in source.
def runCiCommand(String command, String logFile, String stepName, String failureVariable) {
    int code = bat(returnStatus: true, script: """@echo off
call ${command} > "${logFile}" 2>&1
set "CI_EXIT=%ERRORLEVEL%"
type "${logFile}"
exit /b %CI_EXIT%
""")
    if (code != 0) {
        if (failureVariable == 'CI_BE_FAILURE') {
            env.CI_BE_FAILURE = "${stepName} (exit code: ${code})"
        } else if (failureVariable == 'CI_FE_FAILURE') {
            env.CI_FE_FAILURE = "${stepName} (exit code: ${code})"
        }
        error("${stepName} failed with exit code ${code}")
    }
}

pipeline {
    agent {
        label 'utbridora-windows'
    }

    options {
        disableConcurrentBuilds()
        skipDefaultCheckout(true)
    }

    stages {
        stage('Check Windows Agent') {
            steps {
                script {
                    env.CI_STAGE = 'Check Windows Agent'
                    env.CI_CHECKOUT_DONE = 'false'
                    env.CI_BE_FAILURE = ''
                    env.CI_FE_FAILURE = ''
                    env.JIRA_ISSUE_KEY = ''
                }
                bat 'whoami'
                bat 'java -version'
                bat 'git --version'
                bat 'node --version'
                bat 'npm.cmd --version'
            }
        }

        stage('Checkout GitHub') {
            steps {
                script { env.CI_STAGE = 'Checkout GitHub' }
                deleteDir()
                checkout scm
                script { env.CI_CHECKOUT_DONE = 'true' }
                echo "Git Branch: ${env.BRANCH_NAME}"
                bat 'git log -1 --oneline'
            }
        }

        stage('Detect Jira Task') {
            steps {
                script {
                    env.CI_STAGE = 'Detect Jira Task'
                    env.JIRA_ISSUE_KEY = powershell(
                        returnStdout: true,
                        script: '''
                            $pattern = '(?<![A-Z0-9])UCCT-[0-9]+(?![A-Z0-9])'
                            $branchName = [string]$env:BRANCH_NAME
                            $branchKeys = @(
                                [regex]::Matches($branchName, $pattern) |
                                ForEach-Object { $_.Value } |
                                Select-Object -Unique
                            )

                            $commit = git log -1 --format=%B
                            $commitKeys = @(
                                [regex]::Matches(
                                    ($commit -join ' '), $pattern
                                ) |
                                ForEach-Object { $_.Value } |
                                Select-Object -Unique
                            )

                            if ($branchKeys.Count -eq 1) {
                                Write-Output $branchKeys[0]
                            }
                            elseif (
                                $branchKeys.Count -eq 0 -and
                                $commitKeys.Count -eq 1
                            ) {
                                Write-Output $commitKeys[0]
                            }
                        '''
                    ).trim()

                    if (env.JIRA_ISSUE_KEY) {
                        echo "Jira Task: ${env.JIRA_ISSUE_KEY}"
                    } else {
                        echo 'Khong xac dinh duoc Jira Task'
                    }
                }
            }
        }

        stage('Backend Testing') {
            steps {
                script {
                    env.CI_STAGE = 'Backend Testing'
                    catchError(buildResult: 'FAILURE', stageResult: 'FAILURE') {
                        runCiCommand(
                            'mvnw.cmd "-Dtest=Basic*Test" test',
                            'ci-backend.log',
                            'Backend: Maven Basic tests',
                            'CI_BE_FAILURE'
                        )
                    }
                }
            }
        }

        stage('Frontend Testing') {
            steps {
                script {
                    env.CI_STAGE = 'Frontend Testing'
                    dir('web-demo') {
                        catchError(buildResult: 'FAILURE', stageResult: 'FAILURE') {
                            runCiCommand('npm.cmd ci', 'ci-npm.log',
                                'Frontend: npm ci', 'CI_FE_FAILURE')
                            runCiCommand('npm.cmd run codecept:install', 'ci-codecept-install.log',
                                'Frontend: CodeceptJS install', 'CI_FE_FAILURE')
                            runCiCommand('npm.cmd run test:codecept:headless', 'ci-codecept-test.log',
                                'Frontend: CodeceptJS tests', 'CI_FE_FAILURE')
                        }
                    }
                    env.CI_STAGE = 'Test report publication'
                }
            }
        }
    }

    post {
        always {
            script {
                if (env.CI_CHECKOUT_DONE == 'true') {
                    catchError(buildResult: 'FAILURE') {
                        junit testResults: 'target/surefire-reports/TEST-vn.utbridora.auth.basic.*.xml',
                              skipPublishingChecks: true
                    }
                    catchError(buildResult: 'FAILURE') {
                        junit testResults: 'web-demo/test-results/codecept/junit.xml',
                              skipPublishingChecks: true
                    }
                    archiveArtifacts artifacts: 'web-demo/test-results/codecept/*.failed.png',
                                     allowEmptyArchive: true
                }

                if (env.JIRA_ISSUE_KEY && env.CI_CHECKOUT_DONE == 'true') {
                    // Integration errors must not be mistaken for failed tests.
                    try {
                        jiraSendBuildInfo(
                            site: 'ut-team-mwffa3g4.atlassian.net',
                            branch: env.JIRA_ISSUE_KEY
                        )
                    } catch (Exception e) {
                        echo 'Warning: Jira build info could not be published. Check Jenkins logs.'
                    }
                } else {
                    echo 'Bo qua gui Jira Build Info: chua xac dinh Task'
                }
            }
        }

        unsuccessful {
            script {
                // Only identified Jira work items may generate new Bugs.
                // Branch selection is configured once in the Multibranch job.
                if (env.JIRA_ISSUE_KEY &&
                    env.CI_CHECKOUT_DONE == 'true' &&
                    (currentBuild.currentResult in ['FAILURE', 'UNSTABLE'])) {

                    env.CI_FINAL_STATUS = currentBuild.currentResult
                    echo 'Build/test unsuccessful - Sending detailed Jira Bug webhook'

                    withCredentials([
                        string(
                            credentialsId: 'utbridora-jira-test-webhook-url',
                            variable: 'JIRA_WEBHOOK_URL'
                        ),
                        string(
                            credentialsId: 'utbridora-jira-test-webhook-secret',
                            variable: 'JIRA_WEBHOOK_SECRET'
                        )
                    ]) {
                        powershell '''
                            $ErrorActionPreference = 'Stop'
                            $nl = [Environment]::NewLine

                            # Limit text and omit lines likely to contain credentials.
                            function Safe-Text([string]$text, [int]$limit = 700) {
                                if ([string]::IsNullOrWhiteSpace($text)) {
                                    return ''
                                }

                                $lines = @($text -split ([string][char]10) | ForEach-Object {
                                    $line = [string]$_
                                    if ($line -match '(?i)password|passwd|secret|token|authorization|api.?key|cookie|credential|bearer|jdbc:|private.key|connection.string') {
                                        '[Sensitive line omitted]'
                                    } else {
                                        $line.Trim()
                                    }
                                })

                                $result = ($lines -join $nl).Trim()
                                # Redact the actual bound webhook URL/token as an extra precaution.
                                foreach ($value in @($env:JIRA_WEBHOOK_URL, $env:JIRA_WEBHOOK_SECRET)) {
                                    if (-not [string]::IsNullOrEmpty($value)) {
                                        $result = $result.Replace($value, '[REDACTED]')
                                    }
                                }
                                if ($result.Length -gt $limit) {
                                    $result = $result.Substring(0, $limit) + ' ...'
                                }
                                return $result
                            }

                            # Parse JUnit XML without counting nested suites twice.
                            function Read-JunitReports($files, [string]$module) {
                                $total = 0
                                $failed = 0
                                $skipped = 0
                                $parsed = 0
                                $details = @()
                                $warnings = @()

                                foreach ($file in @($files)) {
                                    if ($null -eq $file) { continue }
                                    try {
                                        $settings = New-Object System.Xml.XmlReaderSettings
                                        $settings.DtdProcessing = [System.Xml.DtdProcessing]::Prohibit
                                        $settings.XmlResolver = $null
                                        $doc = New-Object System.Xml.XmlDocument
                                        $doc.XmlResolver = $null
                                        $reader = [System.Xml.XmlReader]::Create($file.FullName, $settings)
                                        try { $doc.Load($reader) } finally { $reader.Dispose() }

                                        $parsed++
                                        $cases = $doc.SelectNodes("//*[local-name()='testcase']")
                                        foreach ($case in $cases) {
                                            $total++
                                            $failure = $case.SelectSingleNode("./*[local-name()='failure' or local-name()='error']")
                                            $skip = $case.SelectSingleNode("./*[local-name()='skipped']")

                                            if ($null -ne $failure) {
                                                $failed++
                                                if ($details.Count -lt 5) {
                                                    $class = Safe-Text ($case.GetAttribute('classname')) 180
                                                    $name = Safe-Text ($case.GetAttribute('name')) 180
                                                    $fileName = Safe-Text ($case.GetAttribute('file')) 180
                                                    $errorType = Safe-Text ($failure.GetAttribute('type')) 100
                                                    $message = Safe-Text ($failure.GetAttribute('message')) 500
                                                    $stack = Safe-Text ($failure.InnerText) 700

                                                    $entry = "[$module] $class / $name"
                                                    if ($fileName) { $entry += "$nl    File: $fileName" }
                                                    if ($errorType) { $entry += "$nl    Type: $errorType" }
                                                    if ($message) { $entry += "$nl    Message: $message" }
                                                    if ($stack) { $entry += "$nl    Detail: $stack" }
                                                    $details += $entry
                                                }
                                            } elseif ($null -ne $skip) {
                                                $skipped++
                                            }
                                        }
                                    }
                                    catch {
                                        $warnings += "[$module] Could not parse report: $($file.Name)"
                                    }
                                }

                                if ($failed -gt $details.Count) {
                                    $details += "[$module] $($failed - $details.Count) additional failures; see Jenkins test report."
                                }

                                return @{
                                    module = $module
                                    reports = $parsed
                                    total = $total
                                    passed = $total - $failed - $skipped
                                    failed = $failed
                                    skipped = $skipped
                                    details = $details
                                    warnings = $warnings
                                }
                            }

                            # Fallback for compile/install/startup errors when no test case was reported.
                            # Only selected diagnostic lines are sent, never the complete console log.
                            function Get-LogHints($paths) {
                                $hints = @()
                                foreach ($path in $paths) {
                                    if (Test-Path -LiteralPath $path) {
                                        $diagnosticLines = @(Get-Content -LiteralPath $path -Tail 500 |
                                            Where-Object {
                                                $_ -match '(?i)(ERROR|npm (err!|error)|error TS[0-9]+|compilation failure|exception|assertion|failed to|cannot find module|not recognized)' -and
                                                $_ -notmatch '(?i)password|passwd|secret|token|authorization|api.?key|cookie|credential|bearer|jdbc:|private.key|connection.string'
                                            } |
                                            Select-Object -Last 5)
                                        foreach ($line in $diagnosticLines) {
                                            $clean = Safe-Text $line 300
                                            if ($clean) { $hints += $clean }
                                        }
                                    }
                                }
                                return ($hints | Select-Object -Last 5)
                            }

                            $beFiles = @()
                            $feFiles = @()
                            if ($env:CI_CHECKOUT_DONE -eq 'true') {
                                $beFiles = @(Get-ChildItem -Path 'target/surefire-reports/TEST-vn.utbridora.auth.basic.*.xml' -File -ErrorAction SilentlyContinue)
                                $feFiles = @(Get-Item -LiteralPath 'web-demo/test-results/codecept/junit.xml' -ErrorAction SilentlyContinue)
                            }

                            $be = Read-JunitReports $beFiles 'BACKEND'
                            $fe = Read-JunitReports $feFiles 'FRONTEND'
                            $stats = @()
                            foreach ($r in @($be, $fe)) {
                                if ($r.reports -gt 0 -and $r.total -gt 0) {
                                    $stats += "$($r.module): Total=$($r.total), Passed=$($r.passed), Failed=$($r.failed), Skipped=$($r.skipped)"
                                } else {
                                    $stats += "$($r.module): No usable test results available."
                                }
                            }

                            $errorLines = @('TEST RESULTS', ($stats -join $nl))
                            $errorLines += $be.warnings
                            $errorLines += $fe.warnings

                            if ($env:CI_BE_FAILURE) {
                                $errorLines += "Failed step: $env:CI_BE_FAILURE"
                                if ($be.failed -eq 0 -and $env:CI_CHECKOUT_DONE -eq 'true') {
                                    $errorLines += @(Get-LogHints @('ci-backend.log'))
                                }
                            }
                            if ($env:CI_FE_FAILURE) {
                                $errorLines += "Failed step: $env:CI_FE_FAILURE"
                                if ($fe.failed -eq 0 -and $env:CI_CHECKOUT_DONE -eq 'true') {
                                    $errorLines += @(Get-LogHints @(
                                        'web-demo/ci-npm.log',
                                        'web-demo/ci-codecept-install.log',
                                        'web-demo/ci-codecept-test.log'
                                    ))
                                }
                            }

                            $caseDetails = @($be.details) + @($fe.details)
                            if ($caseDetails.Count -gt 0) {
                                $errorLines += 'FAILED TEST CASES'
                                $errorLines += $caseDetails
                            } elseif (-not $env:CI_BE_FAILURE -and -not $env:CI_FE_FAILURE) {
                                $errorLines += "Last pipeline stage: $env:CI_STAGE. No failed test case was recorded; check the console or report publication."
                            }

                            $errorText = Safe-Text ($errorLines -join $nl) 12000

                            $body = @{
                                jobName = $env:JOB_NAME
                                buildNumber = $env:BUILD_NUMBER
                                status = $env:CI_FINAL_STATUS
                                error = $errorText
                                buildUrl = $env:BUILD_URL
                                jiraTask = $env:JIRA_ISSUE_KEY
                                branchName = $env:BRANCH_NAME
                                backendTotal = $be.total
                                backendPassed = $be.passed
                                backendFailed = $be.failed
                                backendSkipped = $be.skipped
                                frontendTotal = $fe.total
                                frontendPassed = $fe.passed
                                frontendFailed = $fe.failed
                                frontendSkipped = $fe.skipped
                            } | ConvertTo-Json -Compress -Depth 5

                            $headers = @{
                                'X-Automation-Webhook-Token' = $env:JIRA_WEBHOOK_SECRET
                            }

                            try {
                                $response = Invoke-WebRequest `
                                    -Uri $env:JIRA_WEBHOOK_URL `
                                    -Method Post `
                                    -Headers $headers `
                                    -ContentType 'application/json; charset=utf-8' `
                                    -Body ([System.Text.Encoding]::UTF8.GetBytes($body)) `
                                    -UseBasicParsing `
                                    -TimeoutSec 30 `
                                    -MaximumRedirection 0

                                Write-Host "Jira webhook HTTP status: $($response.StatusCode)"
                            }
                            catch {
                                Write-Host "Jira webhook error: $($_.Exception.GetType().FullName)"
                                if ($_.Exception.Response) {
                                    Write-Host "HTTP Status: $([int]$_.Exception.Response.StatusCode)"
                                }
                                exit 1
                            }
                        '''
                    }
                } else {
                    echo 'Skip automatic Jira Bug: no unique Jira key, checkout incomplete, or status is outside the configured scope.'
                }
            }
        }

        success {
            echo 'All tests passed - No Jira Bug created'
        }
    }
}
