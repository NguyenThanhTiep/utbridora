// UTBridora CI/CD - Jira-aware multibranch pipeline (UCCT-*).
// Basic: stable per-test SHA-256. Freelance: reviewed root-cause SHA-256.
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

    parameters {
        booleanParam(name: 'RUN_FREELANCE', defaultValue: false, description: 'Also run Freelance suite for other Jira tasks (UCCT-35 runs automatically).')
        booleanParam(name: 'REVIEW_FREELANCE_JIRA', defaultValue: false, description: 'Enable same-build manual review before sending verified UCCT-35 Freelance Bugs.')
    }

    stages {
        stage('Check Windows Agent') {
            steps {
                script {
                    env.CI_STAGE = 'Check Windows Agent'
                    env.CI_CHECKOUT_DONE = 'false'
                    env.CI_BE_FAILURE = ''
                    env.CI_FE_FAILURE = ''
                    env.CI_FE_PREP_DONE = 'false'
                    env.CI_FL_STARTED = 'false'
                    env.CI_FL_APPROVED = 'false'
                    env.CI_FL_SHA = ''
                    env.CI_FL_CANDIDATES = ''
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
                            env.CI_FE_PREP_DONE = 'true'
                            runCiCommand('npm.cmd run test:codecept:headless', 'ci-codecept-test.log',
                                'Frontend: CodeceptJS tests', 'CI_FE_FAILURE')
                        }
                    }
                    env.CI_STAGE = 'Test report publication'
                }
            }
        }

        stage('Freelance Integration Testing') {
            when {
                expression {
                    env.BRANCH_NAME == 'test/basic-be-fe-20261219' &&
                    (env.JIRA_ISSUE_KEY == 'UCCT-35' || params.RUN_FREELANCE == true)
                }
            }
            steps {
                script {
                    env.CI_STAGE = 'Freelance Integration Testing'
                    if (env.CI_FE_PREP_DONE != 'true') {
                        error('Freelance blocked: frontend dependencies/Chromium were not prepared.')
                    }
                    if (!fileExists('src/test/java/vn/utbridora/auth/ExploratoryFreelanceIT.java') ||
                        !fileExists('web-demo/tests/qa-exploratory.spec.ts')) {
                        error('Freelance blocked: both handoff test files must exist in this commit.')
                    }
                    env.CI_FL_SHA = bat(returnStdout: true, script: '@git rev-parse HEAD').trim()
                    echo "Freelance evidence: build #${env.BUILD_NUMBER}, SHA ${env.CI_FL_SHA}"

                    // Remove old evidence before the harness; the checkout is also clean.
                    powershell '''
                        $ErrorActionPreference = 'Stop'
                        foreach ($path in @(
                            'target/qa-exploratory-browser.xml',
                            'target/qa-exploratory-browser.log',
                            'target/failsafe-reports',
                            'target/ci-freelance-evidence.json',
                            'web-demo/test-results/qa-exploratory-browser'
                        )) {
                            if (Test-Path -LiteralPath $path) {
                                Remove-Item -LiteralPath $path -Recurse -Force
                            }
                        }
                        New-Item -ItemType Directory -Path 'target' -Force | Out-Null
                        @("build=$env:BUILD_NUMBER", "sha=$env:CI_FL_SHA", "url=$env:BUILD_URL") |
                            Set-Content -LiteralPath 'target/ci-freelance-run.properties' -Encoding UTF8
                        $engine = docker info --format '{{.OSType}}' 
                        if ($LASTEXITCODE -ne 0 -or ($engine -join '').Trim() -ne 'linux') {
                            throw 'Freelance blocked: Linux Docker Engine unavailable.'
                        }
                        $listener = @(Get-NetTCPConnection -LocalPort 5188 -State Listen -ErrorAction SilentlyContinue)
                        if ($listener.Count -gt 0) {
                            throw 'Freelance blocked: Vite port 5188 is in use.'
                        }
                    '''
                    env.CI_FL_STARTED = 'true'
                    int flCode = bat(returnStatus: true, script: '''@echo off
call mvnw.cmd -B "-Dit.test=ExploratoryFreelanceIT" test-compile failsafe:integration-test failsafe:verify > "ci-freelance.log" 2>&1
set "CI_EXIT=%ERRORLEVEL%"
exit /b %CI_EXIT%
''')
                    env.CI_FL_EXIT = flCode.toString()
                    echo "Freelance Maven exit code: ${flCode}"

                    // Classify only the reviewed assertions, not arbitrary JUnit failures.
                    env.CI_FL_CANDIDATES = powershell(returnStdout: true, script: '''
                        $ErrorActionPreference = 'Stop'
                        function Read-SafeXml([string]$path) {
                            $settings = New-Object System.Xml.XmlReaderSettings
                            $settings.DtdProcessing = [System.Xml.DtdProcessing]::Prohibit
                            $settings.XmlResolver = $null
                            $doc = New-Object System.Xml.XmlDocument
                            $doc.XmlResolver = $null
                            $reader = [System.Xml.XmlReader]::Create((Resolve-Path -LiteralPath $path).Path, $settings)
                            try { $doc.Load($reader) } finally { $reader.Dispose() }
                            return ,$doc
                        }
                        function Hash-File([string]$path) {
                            return (Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash.ToLowerInvariant()
                        }
                        # The handoff is LF; Git on Windows may check out CRLF.
                        # Normalize only line endings so content modifications still invalidate approval.
                        function Hash-Source([string]$path) {
                            $content = [System.IO.File]::ReadAllText((Resolve-Path -LiteralPath $path).Path, [System.Text.Encoding]::UTF8)
                            $content = $content.Replace(([string][char]13 + [string][char]10), [string][char]10)
                            $sha = [System.Security.Cryptography.SHA256]::Create()
                            try {
                                return ([System.BitConverter]::ToString($sha.ComputeHash([System.Text.Encoding]::UTF8.GetBytes($content)))).Replace('-', '').ToLowerInvariant()
                            } finally { $sha.Dispose() }
                        }
                        $browserPath = 'target/qa-exploratory-browser.xml' 
                        $javaPath = 'src/test/java/vn/utbridora/auth/ExploratoryFreelanceIT.java'
                        $specPath = 'web-demo/tests/qa-exploratory.spec.ts'
                        $manifest = 'target/ci-freelance-evidence.json'
                        $definitions = @{
                            'FREELANCE-01' = @{
                                qa = 'UT-QA-FL-001'
                                root = 'qa-43f467ae4c36638a440d56d4'
                                fingerprint = '8eaa1082581df3cfd6fdfce9ddeadf3e3395a5c7639f728f22a9df7d9b648140'
                                symptom = 'Unicode title: API/DB accepts 90 code points; UI retains 80.'
                                screenshot = 'unicode-project-title.png'
                                line = '40'
                            }
                            'FREELANCE-02' = @{
                                qa = 'UT-QA-FL-002'
                                root = 'qa-6b2bf3feca4c9e58d927e912'
                                fingerprint = '29aa9e111390897cb283101fd1fc8ade9583a4fc5bacddc040cdb2543878df36'
                                symptom = 'Reference fee: UI rounds the exact decimal value stored by API/DB.'
                                screenshot = 'reference-fee.png'
                                line = '60'
                            }
                            'FREELANCE-03' = @{
                                qa = 'UT-QA-FL-003'
                                root = 'qa-0f601206022ffcc7e89b8540'
                                fingerprint = 'b4f135add5613e97d517ceb372df7f315f22a9e3f0d9c41f223436df11d833e7'
                                symptom = 'Refresh loses open page-two draft detail despite accessible API.'
                                screenshot = 'page-two-refresh.png'
                                line = '83'
                            }
                        }
                        function Is-KnownAssertion($case, [string]$id) {
                            $failure = $case.SelectSingleNode("./*[local-name()='failure']")
                            if ($null -eq $failure -or $null -ne $case.SelectSingleNode("./*[local-name()='error' or local-name()='skipped']")) { return $false }
                            $text = [string]$failure.GetAttribute('message') + ' ' + [string]$failure.InnerText
                            $text = $text -replace ([string][char]27 + '[[][0-9;]*m'), ''
                            if ($text -notmatch ('qa-exploratory[.]spec[.]ts:' + $definitions[$id].line + ':[0-9]+')) { return $false }
                            switch ($id) {
                                'FREELANCE-01' { return ($text -match 'A title accepted and stored by the API fits in the project title field' -and $text -match 'toBe' -and $text -match 'Expected:[ ]*90' -and $text -match 'Received:[ ]*80') }
                                'FREELANCE-02' { return ($text -match 'toBe' -and $text -match 'Expected:[ ]*"9999999999999999,99"' -and $text -match 'Received:[ ]*"[^"]+"') }
                                'FREELANCE-03' { return ($text -match 'Refreshing an open draft must retain its detail while the draft remains accessible' -and $text -match 'toBeVisible') }
                                default { return $false }
                            }
                        }
                        try {
                            if ($env:CI_FL_SHA -notmatch '^[a-f0-9]{40}$') { throw 'Invalid checkout SHA' }
                            $head = (git rev-parse HEAD | Out-String).Trim()
                            if ($LASTEXITCODE -ne 0 -or $head -ne $env:CI_FL_SHA) { throw 'Checkout SHA changed' }
                            # A changed handoff must never authorize the old failure classifier.
                            # A complete all-pass run, however, does not need that classifier.
                            # Verify the test sources still match this build's checkout.
                            git diff --quiet HEAD -- $javaPath $specPath
                            if ($LASTEXITCODE -ne 0) { throw 'Test sources changed after checkout' }
                            $javaHash = Hash-Source $javaPath
                            $specHash = Hash-Source $specPath
                            $matchesHandoff = ($javaHash -eq '86ffe2c9ebe775dfde91fb235d9f228f1e417dcc9a1f41fc5671b1ef067993af' -and
                                               $specHash -eq '8fd5e4f3bfe8b996346030a1bfc1a15aafdc45a896363969b779fc0825761463')
                            Write-Host "Freelance source SHA256: java=$javaHash spec=$specHash matchesHandoff=$matchesHandoff"
                            $harness = @(Get-ChildItem -Path 'target/failsafe-reports/TEST-*ExploratoryFreelanceIT.xml' -File)
                            if ($harness.Count -ne 1) { throw 'Missing or ambiguous Failsafe report' }
                            $harnessXml = Read-SafeXml $harness[0].FullName
                            $hcases = @($harnessXml.SelectNodes("//*[local-name()='testcase']"))
                            if ($hcases.Count -ne 1 -or $hcases[0].GetAttribute('name') -ne 'exploratoryBrowserCasesUseRealHttpAndMySql') {
                                throw 'Unexpected Failsafe case count or name'
                            }
                            $browserXml = Read-SafeXml $browserPath
                            $cases = @($browserXml.SelectNodes("//*[local-name()='testcase']"))
                            if ($cases.Count -ne 8) { throw 'Expected 8 Chromium results (4 cases x 2)' }
                            $groups = @{}
                            foreach ($case in $cases) {
                                $match = [regex]::Match($case.GetAttribute('name'), 'FREELANCE-0[1-4]')
                                if (-not $match.Success) { throw 'Unexpected browser test name' }
                                $id = $match.Value
                                if (-not $groups.ContainsKey($id)) { $groups[$id] = @() }
                                $groups[$id] += $case
                                if ($null -ne $case.SelectSingleNode("./*[local-name()='error' or local-name()='skipped']")) { throw 'Blocked/error/skipped browser result' }
                            }
                            foreach ($id in @('FREELANCE-01','FREELANCE-02','FREELANCE-03','FREELANCE-04')) {
                                if (@($groups[$id]).Count -ne 2) { throw 'Missing repeat result' }
                            }
                            if (@($groups['FREELANCE-04'] | Where-Object { $null -ne $_.SelectSingleNode("./*[local-name()='failure']") }).Count -ne 0) {
                                throw 'Control case FREELANCE-04 did not pass twice'
                            }
                            $browserFailures = @($cases | Where-Object { $null -ne $_.SelectSingleNode("./*[local-name()='failure']") })
                            if (-not $matchesHandoff -and $browserFailures.Count -gt 0) {
                                throw 'Test source hashes changed and browser failures exist: review classifier before reporting'
                            }
                            $candidates = @()
                            foreach ($id in @('FREELANCE-01','FREELANCE-02','FREELANCE-03')) {
                                $failed = @($groups[$id] | Where-Object { $null -ne $_.SelectSingleNode("./*[local-name()='failure']") })
                                if ($failed.Count -eq 0) { continue }
                                if ($failed.Count -ne 2 -or @($failed | Where-Object { -not (Is-KnownAssertion $_ $id) }).Count -ne 0) {
                                    throw ('Unverified or inconsistent assertion: ' + $id)
                                }
                                $shots = @(Get-ChildItem -Path 'web-demo/test-results/qa-exploratory-browser' -File -Recurse -Filter $definitions[$id].screenshot -ErrorAction SilentlyContinue)
                                if ($shots.Count -lt 2) { throw ('Missing screenshot evidence: ' + $id) }
                                $d = $definitions[$id]
                                $candidates += @{
                                    fingerprint = $d.fingerprint
                                    testName = $d.qa + ' / ' + $id
                                    detail = $d.symptom + ' Reproduced 2/2; control PASS 2/2. Reviewed handoff ID: ' + $d.root
                                }
                            }
                            $hfailure = $hcases[0].SelectSingleNode("./*[local-name()='failure']")
                            if ($null -ne $hcases[0].SelectSingleNode("./*[local-name()='error' or local-name()='skipped']")) { throw 'Harness error/skipped' }
                            if ($candidates.Count -gt 0) {
                                if ($env:CI_FL_EXIT -eq '0' -or $null -eq $hfailure -or $hfailure.GetAttribute('message') -notmatch 'See QA Playwright JUnit and screenshots') {
                                    throw 'Harness did not confirm browser-only failure'
                                }
                            } elseif ($env:CI_FL_EXIT -ne '0' -or $null -ne $hfailure) { throw 'Non-product failure in harness' }
                            @{
                                build = $env:BUILD_NUMBER
                                sha = $env:CI_FL_SHA
                                buildUrl = $env:BUILD_URL
                                javaSourceHash = $javaHash
                                specSourceHash = $specHash
                                sourceMatchesHandoff = $matchesHandoff
                                browserTotal = $cases.Count
                                browserFailed = $browserFailures.Count
                                browserHash = Hash-File $browserPath
                                harnessPath = $harness[0].FullName
                                harnessHash = Hash-File $harness[0].FullName
                                candidates = $candidates
                            } | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath $manifest -Encoding UTF8
                            if ($candidates.Count -gt 0) {
                                Write-Output (($candidates | ForEach-Object { $_.testName }) -join ', ')
                            } else {
                                if (-not $matchesHandoff) {
                                    Write-Host 'Freelance PASS with updated test sources; old failure classifier not authorized.'
                                }
                                Write-Host 'Freelance validated: 8/8 browser cases PASS; harness PASS; no Jira Bug.'
                            }
                        } catch {
                            Write-Host ('Freelance evidence rejected: ' + $_.Exception.Message)
                            if (Test-Path -LiteralPath $manifest) { Remove-Item -LiteralPath $manifest -Force }
                            exit 0
                        }
                    ''').trim()

                    // Archive before offering approval, so reviewer can inspect this exact build.
                    archiveArtifacts artifacts: 'target/ci-freelance-run.properties,ci-freelance.log,target/qa-exploratory-browser.xml,target/qa-exploratory-browser.log,target/failsafe-reports/TEST-*ExploratoryFreelanceIT.xml,target/ci-freelance-evidence.json,web-demo/test-results/qa-exploratory-browser/**/*.png',
                                     allowEmptyArchive: true
                    if (!fileExists('target/ci-freelance-evidence.json')) {
                        error('Freelance evidence missing or not qualified; no Freelance Jira Bug will be sent.')
                    }
                    if (env.CI_FL_CANDIDATES) {
                        echo "Freelance candidates: ${env.CI_FL_CANDIDATES}"
                        if (params.REVIEW_FREELANCE_JIRA == true && env.JIRA_ISSUE_KEY == 'UCCT-35') {
                            try {
                                timeout(time: 15, unit: 'MINUTES') {
                                    input message: "Review build #${env.BUILD_NUMBER}, SHA ${env.CI_FL_SHA}, archived JUnit/screenshots, fixture/API and Jira duplicate search. Approve ALL listed product bugs for UCCT-35 only if verified: ${env.CI_FL_CANDIDATES}", ok: 'Approve verified Jira reporting'
                                }
                                env.CI_FL_APPROVED = 'true'
                            } catch (Exception e) {
                                echo 'Freelance Jira reporting not approved; evidence remains archived.'
                            }
                        } else {
                            echo 'Freelance Jira reporting held for review; use REVIEW_FREELANCE_JIRA on a reviewed UCCT-35 build.'
                        }
                    }
                    if (flCode != 0) {
                        error("Freelance integration test failed (exit code ${flCode}); inspect archived evidence.")
                    }
                }
            }
        }
    }

    post {
        always {
            script {
                if (env.CI_CHECKOUT_DONE == 'true') {
                    catchError(buildResult: 'FAILURE') {
                        junit testResults: 'target/surefire-reports/TEST-vn.utbridora.auth.*Basic*Test.xml',
                              skipPublishingChecks: true
                    }
                    catchError(buildResult: 'FAILURE') {
                        junit testResults: 'web-demo/test-results/codecept/junit.xml',
                              skipPublishingChecks: true
                    }
                    if (env.CI_FL_STARTED == 'true' && fileExists('target/qa-exploratory-browser.xml')) {
                        catchError(buildResult: 'FAILURE') {
                            junit testResults: 'target/qa-exploratory-browser.xml',
                                  skipPublishingChecks: true
                        }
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
                    echo 'Build/test unsuccessful - Checking failed test cases for Jira reporting'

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

                            # A test identity is independent of build, commit, machine and Jira task.
                            # Use an unambiguous JSON tuple; do not include changing error/stack text.
                            function Get-TestFingerprint([string]$module, [string]$class, [string]$name) {
                                $identity = ConvertTo-Json -InputObject @('utbridora-test-v1', $module, $class.Trim(), $name.Trim()) -Compress
                                $sha = [System.Security.Cryptography.SHA256]::Create()
                                try {
                                    $bytes = [System.Text.Encoding]::UTF8.GetBytes($identity)
                                    return ([System.BitConverter]::ToString($sha.ComputeHash($bytes))).Replace('-', '').ToLowerInvariant()
                                } finally {
                                    $sha.Dispose()
                                }
                            }

                            # Parse JUnit XML without counting nested suites twice.
                            function Read-JunitReports($files, [string]$module) {
                                $total = 0
                                $failed = 0
                                $skipped = 0
                                $parsed = 0
                                $failures = @()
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
                                                $rawClass = [string]$case.GetAttribute('classname')
                                                $rawName = [string]$case.GetAttribute('name')
                                                if ([string]::IsNullOrWhiteSpace($rawClass)) {
                                                    $suite = $case.SelectSingleNode("ancestor::*[local-name()='testsuite'][1]")
                                                    if ($null -ne $suite) { $rawClass = [string]$suite.GetAttribute('name') }
                                                }
                                                if ([string]::IsNullOrWhiteSpace($rawName)) {
                                                    $warnings += "[$module] Failed test has no name; see Jenkins test report."
                                                    continue
                                                }

                                                $fingerprint = Get-TestFingerprint $module $rawClass $rawName
                                                $class = Safe-Text $rawClass 180
                                                $name = Safe-Text $rawName 180
                                                $fileName = Safe-Text ($case.GetAttribute('file')) 180
                                                $errorType = Safe-Text ($failure.GetAttribute('type')) 100
                                                $message = Safe-Text ($failure.GetAttribute('message')) 500
                                                $stack = Safe-Text ($failure.InnerText) 700

                                                $entry = "[$module] $class / $name"
                                                if ($fileName) { $entry += "$nl    File: $fileName" }
                                                if ($errorType) { $entry += "$nl    Type: $errorType" }
                                                if ($message) { $entry += "$nl    Message: $message" }
                                                if ($stack) { $entry += "$nl    Detail: $stack" }
                                                $failures += @{
                                                    fingerprint = $fingerprint
                                                    testName = Safe-Text ("[$module] $class / $name") 180
                                                    detail = $entry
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

                                return @{
                                    module = $module
                                    reports = $parsed
                                    total = $total
                                    passed = $total - $failed - $skipped
                                    failed = $failed
                                    skipped = $skipped
                                    failures = $failures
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
                                $beFiles = @(Get-ChildItem -Path 'target/surefire-reports/TEST-vn.utbridora.auth.*Basic*Test.xml' -File -ErrorAction SilentlyContinue)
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

                            $failedCases = @($be.failures) + @($fe.failures)
                            # Do not attribute unrelated Basic failures to the Freelance handoff task.
                            if ($env:JIRA_ISSUE_KEY -eq 'UCCT-35') {
                                $failedCases = @()
                                if ($env:CI_FL_APPROVED -eq 'true' -and $env:CI_FL_STARTED -eq 'true' -and $env:BRANCH_NAME -eq 'test/basic-be-fe-20261219') {
                                    try {
                                        $proof = Get-Content -LiteralPath 'target/ci-freelance-evidence.json' -Raw | ConvertFrom-Json
                                        $head = (git rev-parse HEAD | Out-String).Trim()
                                        if ($LASTEXITCODE -ne 0 -or $proof.sourceMatchesHandoff -ne $true -or
                                            $proof.sha -ne $env:CI_FL_SHA -or $head -ne $proof.sha -or
                                            $proof.build -ne $env:BUILD_NUMBER -or $proof.buildUrl -ne $env:BUILD_URL -or
                                            (Get-FileHash -LiteralPath 'target/qa-exploratory-browser.xml' -Algorithm SHA256).Hash.ToLowerInvariant() -ne $proof.browserHash -or
                                            (Get-FileHash -LiteralPath $proof.harnessPath -Algorithm SHA256).Hash.ToLowerInvariant() -ne $proof.harnessHash) {
                                            throw 'Evidence changed or does not match this build/SHA'
                                        }
                                        $allowed = @(
                                            '8eaa1082581df3cfd6fdfce9ddeadf3e3395a5c7639f728f22a9df7d9b648140',
                                            '29aa9e111390897cb283101fd1fc8ade9583a4fc5bacddc040cdb2543878df36',
                                            'b4f135add5613e97d517ceb372df7f315f22a9e3f0d9c41f223436df11d833e7'
                                        )
                                        foreach ($candidate in @($proof.candidates)) {
                                            if ($allowed -notcontains $candidate.fingerprint) { throw 'Unexpected Freelance fingerprint' }
                                        }
                                        $failedCases = @($proof.candidates)
                                        $errorLines = @('FREELANCE VERIFIED PRODUCT ASSERTION', "Commit SHA: $($proof.sha)", "Jenkins build: $($proof.build)", 'Reviewed browser evidence: 4 cases x 2 repeats; control PASS 2/2. See Jenkins artifacts.')
                                    } catch {
                                        Write-Host ('Freelance Jira evidence check rejected: ' + $_.Exception.Message)
                                        $failedCases = @()
                                    }
                                }
                            }
                            if ($failedCases.Count -eq 0) {
                                # No reliable testcase identity: keep the build failed and logs
                                # available locally, but do not create a misleading product Bug.
                                Write-Host 'No identifiable failed JUnit testcase; no automatic Jira Bug sent.'
                                exit 0
                            }

                            $headers = @{
                                'X-Automation-Webhook-Token' = $env:JIRA_WEBHOOK_SECRET
                            }

                            # A repeated testcase within one build is reported just once.
                            # Jira Automation handles matching across different Jenkins installations.
                            $sentFingerprints = @{}
                            $sendErrors = 0
                            foreach ($caseFailure in $failedCases) {
                                $fingerprint = [string]$caseFailure.fingerprint
                                if ($sentFingerprints.ContainsKey($fingerprint)) { continue }
                                $sentFingerprints[$fingerprint] = $true

                                $caseLines = @($errorLines) + @(
                                    'FAILED TEST CASE',
                                    $caseFailure.detail
                                )
                                $errorText = Safe-Text ($caseLines -join $nl) 12000
                                $body = @{
                                    jobName = $env:JOB_NAME
                                    buildNumber = $env:BUILD_NUMBER
                                    status = $env:CI_FINAL_STATUS
                                    error = $errorText
                                    buildUrl = $env:BUILD_URL
                                    jiraTask = $env:JIRA_ISSUE_KEY
                                    branchName = $env:BRANCH_NAME
                                    bugFingerprint = $fingerprint
                                    testName = $caseFailure.testName
                                    commitSha = $env:GIT_COMMIT
                                    backendTotal = $be.total
                                    backendPassed = $be.passed
                                    backendFailed = $be.failed
                                    backendSkipped = $be.skipped
                                    frontendTotal = $fe.total
                                    frontendPassed = $fe.passed
                                    frontendFailed = $fe.failed
                                    frontendSkipped = $fe.skipped
                                } | ConvertTo-Json -Compress -Depth 5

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

                                    Write-Host "Jira webhook HTTP status: $($response.StatusCode) fingerprint: $fingerprint"
                                }
                                catch {
                                    $sendErrors++
                                    Write-Host "Jira webhook error: $($_.Exception.GetType().FullName) fingerprint: $fingerprint"
                                    if ($_.Exception.Response) {
                                        Write-Host "HTTP Status: $([int]$_.Exception.Response.StatusCode)"
                                    }
                                }
                            }
                            Write-Host "Unique failed tests reported/attempted: $($sentFingerprints.Count); webhook errors: $sendErrors"
                            if ($sendErrors -gt 0) { exit 1 }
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
