// UTBridora CI/CD v6.8 Bridge - V6.7 + conservative Vite 5178 recovery and cleanup.
// Default BRIDGE_LIVE requires Python LIVE and the four old Jira flows disabled.
// BRIDGE_DRY_RUN previews changes and never advances the durable commit cursor.
// LEGACY explicitly restores the V6.5 native webhook/build-info behavior.
// AUTO_RETEST_OPEN_JIRA is opt-in, uses existing jira-api credential only on primary shared branch.
// Query open Task/Bug keys; require reachable history and reviewed scope or unambiguous test plan.
// Unknown scopes remain open; never assume BASIC covers every issue. Normal V6.3 path unchanged.
// QUICK: existing Windows tests and Jira behavior. FULL: also runs Freelance on the shared branch
// and requires all actual GitHub Actions verify.yml jobs for this exact checkout to succeed.
// GitHub executes the Core jobs on its isolated Linux runners; never impersonate GITHUB_ACTIONS
// or run the official scanner smoke test on the developer Docker daemon.
// FULL reuses the push workflow result; it does NOT dispatch/rerun GitHub Actions.
// Bridge uses utbridora-bridge-secret; legacy QA PASS and Bug FAIL retain their old credentials.
// Pinned FULL is read-only for Jira; optional Jira REST comments reuse existing jira-api if available.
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

// Compatibility with both existing failure URL credential names. Never retry a
// report once its body was entered; duplicate webhooks must not be sent.
def withFailureWebhook(Closure body) {
    boolean entered = false
    try {
        withCredentials([
            string(credentialsId: 'utbridora-jira-test-webhook-url', variable: 'JIRA_WEBHOOK_URL'),
            string(credentialsId: 'utbridora-jira-test-webhook-secret', variable: 'JIRA_WEBHOOK_SECRET')
        ]) {
            entered = true
            body()
        }
    } catch (Exception e) {
        if (entered || !(e instanceof org.jenkinsci.plugins.credentialsbinding.impl.CredentialNotFoundException)) { throw e }
        echo 'Using existing alternate failure URL credential ID.'
        withCredentials([
            string(credentialsId: 'jira-automation-webhook', variable: 'JIRA_WEBHOOK_URL'),
            string(credentialsId: 'utbridora-jira-test-webhook-secret', variable: 'JIRA_WEBHOOK_SECRET')
        ]) {
            body()
        }
    }
}

// Only use the Bridge on the same Windows agent as the Python process.
// Verify the server mode before any Bridge event; never silently fall back to native webhooks.
def withBridgeWebhook(String route, Closure body) {
    if (!(route in ['commit', 'build-success', 'qa-pass', 'test-failure'])) {
        error('Invalid Python Bridge route.')
    }
    if (!(env.CI_AUTOMATION_MODE in ['BRIDGE_DRY_RUN', 'BRIDGE_LIVE'])) {
        error('Python Bridge is not selected.')
    }
    withEnv([
        'JIRA_WEBHOOK_URL=http://127.0.0.1:8765/' + route,
        'JIRA_WEBHOOK_HEADER=X-Automation-Secret',
        'CI_BRIDGE_DRY=' + (env.CI_AUTOMATION_MODE == 'BRIDGE_DRY_RUN' ? 'true' : 'false')
    ]) {
        withCredentials([string(credentialsId: 'utbridora-bridge-secret', variable: 'JIRA_WEBHOOK_SECRET')]) {
            powershell '''
                $ErrorActionPreference = 'Stop'
                $health = Invoke-RestMethod -Uri 'http://127.0.0.1:8765/health' -Method Get -UseBasicParsing -TimeoutSec 10 -MaximumRedirection 0
                $expectedDry = $env:CI_BRIDGE_DRY -eq 'true'
                if ($health.status -ne 'ready' -or $health.dry_run -isnot [bool] -or $health.dry_run -ne $expectedDry) {
                    throw 'Python Bridge mode mismatch. No event sent. Check start.bat / start-live.bat.'
                }
                Write-Host ('Python Bridge ready; dry_run=' + $health.dry_run)
            '''
            body()
        }
    }
}

def withQaAutomation(Closure body) {
    if (env.CI_AUTOMATION_MODE != 'LEGACY') {
        withBridgeWebhook('qa-pass', body)
    } else {
        withEnv(['JIRA_WEBHOOK_HEADER=X-Automation-Webhook-Token']) {
            withCredentials([
                string(credentialsId: 'utbridora-jira-pass-webhook-url', variable: 'JIRA_WEBHOOK_URL'),
                string(credentialsId: 'utbridora-jira-pass-webhook-secret', variable: 'JIRA_WEBHOOK_SECRET')
            ]) {
                body()
            }
        }
    }
}

def withFailureAutomation(Closure body) {
    if (env.CI_AUTOMATION_MODE != 'LEGACY') {
        withBridgeWebhook('test-failure', body)
    } else {
        withEnv(['JIRA_WEBHOOK_HEADER=X-Automation-Webhook-Token']) {
            withFailureWebhook(body)
        }
    }
}

// Only retire a loopback Vite listener whose command line names the Vite entry
// script inside this build's leased workspace. Do not kill an arbitrary node.exe,
// a different workspace, an unidentified process, or a non-loopback service.
def vitePortGuardScript() {
    return '''
        function Ensure-CiVitePort5178 {
            $port = 5178
            $listeners = @(Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue)
            if ($listeners.Count -eq 0) { return $true }
            # Allow a completed test runner a short grace period for normal shutdown.
            for ($i = 0; $i -lt 5; $i++) {
                Start-Sleep -Seconds 1
                $listeners = @(Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue)
                if ($listeners.Count -eq 0) { return $true }
            }
            $owners = @($listeners | Select-Object -ExpandProperty OwningProcess -Unique)
            if ($owners.Count -ne 1 -or @($listeners | Where-Object { $_.LocalAddress -notin @('127.0.0.1','::1') }).Count -gt 0) {
                Write-Host 'Vite guard: 5178 has ambiguous or non-loopback listeners; leaving untouched.'
                return $false
            }
            $ownerId = [int]$owners[0]
            try {
                if (-not $env:WORKSPACE -or -not (Test-Path -LiteralPath $env:WORKSPACE -PathType Container)) {
                    Write-Host 'Vite guard: no verified workspace; leaving listener untouched.'
                    return $false
                }
                $workspace = [IO.Path]::GetFullPath($env:WORKSPACE).Replace([char]92,[char]47).TrimEnd('/')
                $prefix = $workspace + '/web-demo/node_modules/'
                $entryPaths = @(($prefix + 'vite/bin/vite.js'), ($prefix + '.bin/../vite/bin/vite.js'))
                $proc = Get-CimInstance Win32_Process -Filter "ProcessId = $ownerId" -ErrorAction Stop
                if ($null -eq $proc -or $proc.Name -ne 'node.exe' -or -not $proc.CommandLine -or -not $proc.CreationDate) {
                    Write-Host "Vite guard: PID $ownerId not identifiable as workspace Vite; leaving untouched."
                    return $false
                }
                $line = $proc.CommandLine.Replace([char]92,[char]47) -replace '/+', '/'
                $owned = $false
                foreach ($entryPath in $entryPaths) {
                    $pattern = '(?i)(^|[ "' + [char]9 + '])' + [regex]::Escape($entryPath) + '($|[ "' + [char]9 + '])'
                    if ($line -match $pattern) { $owned = $true; break }
                }
                if (-not $owned) {
                    Write-Host "Vite guard: PID $ownerId belongs to another or unknown workspace; leaving untouched."
                    return $false
                }
                # Also refuse a process listening on other ports. Recheck identity and
                # ownership immediately before stopping it. Hold a process handle.
                $handle = [System.Diagnostics.Process]::GetProcessById($ownerId)
                try {
                    $null = $handle.Handle
                    $current = Get-CimInstance Win32_Process -Filter "ProcessId = $ownerId" -ErrorAction Stop
                    $sockets = @(Get-NetTCPConnection -OwningProcess $ownerId -State Listen -ErrorAction SilentlyContinue)
                    $currentOwners = @(Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue)
                    if ($null -eq $current -or $handle.HasExited -or
                        $current.CreationDate -ne $proc.CreationDate -or $current.CommandLine -cne $proc.CommandLine -or
                        $sockets.Count -eq 0 -or @($sockets | Where-Object { $_.LocalPort -ne $port -or $_.LocalAddress -notin @('127.0.0.1','::1') }).Count -gt 0 -or
                        $currentOwners.Count -eq 0 -or @($currentOwners | Where-Object { $_.OwningProcess -ne $ownerId -or $_.LocalAddress -notin @('127.0.0.1','::1') }).Count -gt 0) {
                        Write-Host "Vite guard: PID $ownerId changed or serves other sockets; leaving untouched."
                        return $false
                    }
                    Write-Host "Vite guard: stopping leftover workspace Vite PID $ownerId on 5178."
                    $handle.Kill()
                    $null = $handle.WaitForExit(5000)
                } finally { $handle.Dispose() }
            } catch {
                Write-Host ('Vite guard: could not safely retire listener: ' + $_.Exception.Message)
            }
            $remaining = @(Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue)
            if ($remaining.Count -gt 0) {
                Write-Host 'Vite guard: port 5178 remains busy; will not run tests against unknown server.'
                return $false
            }
            Write-Host 'Vite guard: port 5178 released.'
            return $true
        }

    '''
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
        choice(name: 'CI_TEST_MODE', choices: ['QUICK', 'FULL'], description: 'QUICK = existing V5 tests on push. FULL = QUICK + Freelance (shared branch) + all 8 GitHub verify.yml checks for the exact checked-out SHA. Does not rerun Actions.')
        choice(name: 'JIRA_AUTOMATION_MODE', choices: ['BRIDGE_LIVE', 'BRIDGE_DRY_RUN', 'LEGACY'], description: 'Default LIVE: start-live.bat and old flows disabled. DRY_RUN previews only. LEGACY restores native webhooks.')
        booleanParam(name: 'AUTO_RETEST_OPEN_JIRA', defaultValue: false, description: 'Primary shared-branch controller only: query active Jira Task/Bug keys with jira-api; run known scopes; unknown scopes stay open. Do not combine with manual retest keys or pinned SHA.')
        string(name: 'CI_TARGET_SHA', defaultValue: '', description: 'Optional full 40-character SHA on the shared branch, FULL only. Read-only acceptance: no Jira transitions or Bug publishing.')
        string(name: 'JIRA_RETEST_KEYS', defaultValue: '', description: 'Optional comma-separated UCCT keys to retest without a new commit; must occur in reachable history.')
        choice(name: 'JIRA_RETEST_SUITE', choices: ['AUTO', 'SCOPED', 'BASIC', 'FREELANCE', 'UNIT'], description: 'For manually selected keys, choose the suite that verifies their actual fixes (SCOPED runs discovered Unit/IT/Playwright tests).')
        booleanParam(name: 'CONFIRM_RETEST_SCOPE', defaultValue: false, description: 'Confirm the selected suite covers every manually listed issue. Required for auto-close eligibility.')
        string(name: 'JIRA_BUG_PARENT', defaultValue: '', description: 'Optional single detected UCCT parent for Basic failure reporting when several commits are present.')
        booleanParam(name: 'RUN_FREELANCE', defaultValue: false, description: 'Also run Freelance suite for other Jira tasks (mapped Freelance keys run automatically).')
        booleanParam(name: 'REVIEW_FREELANCE_JIRA', defaultValue: false, description: 'Enable same-build manual review before sending verified UCCT-35 Freelance Bugs.')
    }

    stages {
        stage('Check Windows Agent') {
            steps {
                script {
                    env.CI_STAGE = 'Check Windows Agent'
                    env.CI_TEST_MODE = params.CI_TEST_MODE == 'FULL' ? 'FULL' : 'QUICK'
                    env.CI_FULL_PASS = 'false'
                    env.CI_AUTOMATION_MODE = params.JIRA_AUTOMATION_MODE ?: 'BRIDGE_LIVE'
                    if (!(env.CI_AUTOMATION_MODE in ['BRIDGE_DRY_RUN', 'BRIDGE_LIVE', 'LEGACY'])) {
                        error('Invalid JIRA_AUTOMATION_MODE.')
                    }
                    echo ('Jira automation mode: ' + env.CI_AUTOMATION_MODE)
                    env.CI_TARGET_SHA = (params.CI_TARGET_SHA ?: '').trim().toLowerCase()
                    env.CI_PINNED = env.CI_TARGET_SHA ? 'true' : 'false'
                    if (env.CI_PINNED == 'true') {
                        if (env.CI_TEST_MODE != 'FULL' || !(env.CI_TARGET_SHA ==~ /[a-f0-9]{40}/)) {
                            error('CI_TARGET_SHA requires FULL and a complete 40-character hexadecimal SHA.')
                        }
                        if (env.BRANCH_NAME != 'test/basic-be-fe-20261219') {
                            error('Pinned acceptance is restricted to the shared testing branch.')
                        }
                        if (params.REVIEW_FREELANCE_JIRA == true) {
                            error('Pinned acceptance cannot publish reviewed Jira Bugs. Use a normal build instead.')
                        }
                    }
                    echo "UTBridora CI V6.8 Bridge mode: ${env.CI_TEST_MODE}"
                    env.CI_OPEN_SCAN = params.AUTO_RETEST_OPEN_JIRA == true ? 'true' : 'false'
                    env.CI_OPEN_KEYS = ''
                    env.CI_OPEN_BUG_KEYS = ''
                    if (env.CI_OPEN_SCAN == 'true' &&
                        (env.CI_PINNED == 'true' || (params.JIRA_RETEST_KEYS ?: '').trim() ||
                         (params.JIRA_BUG_PARENT ?: '').trim() || params.REVIEW_FREELANCE_JIRA == true ||
                         (params.JIRA_RETEST_SUITE ?: 'AUTO') != 'AUTO')) {
                        error('AUTO_RETEST_OPEN_JIRA requires AUTO suite, no manual keys/parent, no pinned SHA and no manual Freelance review.')
                    }
                    env.CI_CHECKOUT_DONE = 'false'
                    env.CI_BE_FAILURE = ''
                    env.CI_FE_FAILURE = ''
                    env.CI_FE_PREP_DONE = 'false'
                    env.CI_FL_STARTED = 'false'
                    env.CI_FL_APPROVED = 'false'
                    env.CI_FL_SHA = ''
                    env.CI_FL_CANDIDATES = ''
                    env.JIRA_ISSUE_KEY = ''
                    env.CI_JIRA_KEYS = ''
                    env.CI_JIRA_BASIC_KEYS = ''
                    env.CI_JIRA_FL_KEYS = ''
                    env.CI_JIRA_SCOPED_MARKED_KEYS = ''
                    env.CI_QA05_KEYS = ''
                    env.CI_QA05_IT_CLASSES = ''
                    env.CI_QA05_PASS = 'false'
                    env.CI_SCOPED_KEYS = ''
                    env.CI_SCOPED_PASS_KEYS = ''
                    env.CI_JIRA_PRIMARY = 'false'
                    env.CI_BASIC_PASS = 'false'
                    env.CI_FL_PASS = 'false'
                    env.CI_FL_REVIEW_PARENT = 'false'
                    env.CI_PREVIOUS_SHA = ''
                    env.CI_CHECKOUT_SHA = ''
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
                script {
                    // Clear malformed counted Git overrides (Khoi). For a pinned run use
                    // a separate read-only Git clone, not Jenkins SCM build-data/changelog.
                    if (env.CI_PINNED == 'true') {
                        env.GIT_CONFIG_COUNT = '0'
                        powershell '''
                            $ErrorActionPreference = 'Stop'
                            $sha = [string]$env:CI_TARGET_SHA
                            if ($sha -notmatch '^[a-f0-9]{40}$') { throw 'Invalid target SHA' }
                            $branch = 'test/basic-be-fe-20261219'
                            git clone --no-tags --no-checkout --single-branch --branch $branch https://github.com/NguyenThanhTiep/utbridora.git .
                            if ($LASTEXITCODE -ne 0) { throw 'Could not fetch shared branch for pinned acceptance' }
                            $ref = 'refs/remotes/origin/' + $branch
                            git merge-base --is-ancestor $sha $ref
                            if ($LASTEXITCODE -ne 0) { throw 'Target SHA is not reachable from the shared branch' }
                            git checkout --detach $sha
                            if ($LASTEXITCODE -ne 0) { throw 'Could not check out target SHA' }
                            $actual = (git rev-parse HEAD | Out-String).Trim()
                            if ($LASTEXITCODE -ne 0 -or $actual -ne $sha) { throw 'Pinned checkout SHA mismatch' }
                        '''
                        env.CI_CHECKOUT_SHA = bat(returnStdout: true, script: '@git rev-parse HEAD').trim()
                        if (env.CI_CHECKOUT_SHA != env.CI_TARGET_SHA) { error('Pinned SHA mismatch') }
                        env.GIT_COMMIT = env.CI_CHECKOUT_SHA
                        env.CI_PREVIOUS_SHA = ''
                        env.CI_JIRA_PRIMARY = 'false'
                        echo ('Pinned FULL: ' + env.CI_CHECKOUT_SHA + '; Jira publication disabled for acceptance.')
                    } else {
                        def checkoutInfo = checkout scm
                        // Khoi: counted override may be malformed after checkout.
                        env.GIT_CONFIG_COUNT = '0'
                        env.CI_CHECKOUT_SHA = bat(returnStdout: true, script: '@git rev-parse HEAD').trim()
                        env.CI_PREVIOUS_SHA = checkoutInfo?.GIT_PREVIOUS_SUCCESSFUL_COMMIT ?: env.GIT_PREVIOUS_SUCCESSFUL_COMMIT ?: checkoutInfo?.GIT_PREVIOUS_COMMIT ?: env.GIT_PREVIOUS_COMMIT ?: ''
                        env.CI_JIRA_PRIMARY = (env.UTBRIDORA_JIRA_REPORTER == 'true' && env.BRANCH_NAME == 'test/basic-be-fe-20261219') ? 'true' : 'false'
                    }
                    env.CI_CHECKOUT_DONE = 'true'
                    echo ('Checked-out SHA: ' + env.CI_CHECKOUT_SHA)
                }
                echo "Git Branch: ${env.BRANCH_NAME}"
                bat 'git log -1 --oneline'
            }
        }

        stage('Python Bridge - Commit event') {
            when { expression { return env.CI_JIRA_PRIMARY == 'true' && env.CI_AUTOMATION_MODE != 'LEGACY' } }
            steps {
                script {
                    // Only advance the durable cursor after all commits have been accepted in LIVE.
                    // Jenkins checkout/build success is not an Automation delivery acknowledgement.
                    // Keep state outside the deleted workspace (one primary Windows agent).
                    try {
                        withBridgeWebhook('commit') {
                            powershell '''
                                $ErrorActionPreference = 'Stop'
                                $head = [string]$env:CI_CHECKOUT_SHA
                                if ($head -notmatch '^[a-f0-9]{40}$') { throw 'Invalid commit SHA' }
                                $actual = (git rev-parse HEAD | Out-String).Trim()
                                if ($LASTEXITCODE -ne 0 -or $actual -ne $head) { throw 'Checkout SHA mismatch' }
                                $stateDir = 'C:/JenkinsAgent/automation-state'
                                $cursorFile = Join-Path $stateDir 'UCCT-shared-branch-commit.cursor'
                                $bootstrapSince = '2026-12-31T00:00:00+07:00'
                                $base = ''
                                if (Test-Path -LiteralPath $cursorFile) {
                                    $base = (Get-Content -Raw -LiteralPath $cursorFile).Trim()
                                    if ($base -notmatch '^[a-f0-9]{40}$') {
                                        throw 'Invalid persistent commit cursor. Inspect it before continuing.'
                                    }
                                }
                                if ($base -eq $head) {
                                    Write-Host 'Bridge commit sync: current SHA already acknowledged.'
                                    exit 0
                                }
                                $range = $false
                                if ($base) {
                                    git cat-file -e "$base^{commit}" 2>$null
                                    if ($LASTEXITCODE -eq 0) {
                                        git merge-base --is-ancestor $base $head 2>$null
                                        $range = ($LASTEXITCODE -eq 0)
                                    }
                                }
                                if ($range) {
                                    Write-Host ('Bridge commit sync: durable cursor ' + $base.Substring(0,8) + ' -> ' + $head.Substring(0,8))
                                    $shas = @(git rev-list --reverse --no-merges "$base..$head")
                                } else {
                                    # First rollout or history rewritten: reconcile from the confirmed
                                    # quota-outage date, never from arbitrary old checkout history.
                                    Write-Host ('Bridge commit sync: bootstrap/reconcile since ' + $bootstrapSince)
                                    $shas = @(git rev-list --reverse --no-merges "--since-as-filter=$bootstrapSince" $head)
                                }
                                if ($LASTEXITCODE -ne 0) { throw 'Cannot read commit range' }
                                $errors = 0
                                $accepted = 0
                                foreach ($sha in $shas) {
                                    if ($sha -notmatch '^[a-f0-9]{40}$') { throw 'Invalid SHA in commit range' }
                                    $parents = (git show -s --format=%P $sha | Out-String).Trim()
                                    if ($LASTEXITCODE -ne 0) { throw 'Cannot read commit parents' }
                                    $parentCount = @($parents -split ' ' | Where-Object { $_ }).Count
                                    if ($parentCount -gt 1) { continue }
                                    $message = (git show -s --format=%B $sha | Out-String).Trim()
                                    if ($LASTEXITCODE -ne 0) { throw 'Cannot read commit message' }
                                    if ($message -cnotmatch 'UCCT-[0-9]+') { continue }
                                    $body = @{ commits = @(@{sha=$sha; message=$message; parentCount=$parentCount}) } | ConvertTo-Json -Compress -Depth 6
                                    try {
                                        $response = Invoke-RestMethod -Uri $env:JIRA_WEBHOOK_URL -Method Post -Headers @{ 'X-Automation-Secret' = $env:JIRA_WEBHOOK_SECRET } -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes($body)) -UseBasicParsing -TimeoutSec 120 -MaximumRedirection 0
                                        $expectedDry = $env:CI_BRIDGE_DRY -eq 'true'
                                        if ($response.status -eq 'duplicate' -and -not $expectedDry) {
                                            # The Python SQLite ledger already accepted this event.
                                        } elseif ($response.status -ne 'ok' -or $response.dry_run -isnot [bool] -or $response.dry_run -ne $expectedDry) {
                                            throw 'Bridge did not acknowledge the requested mode'
                                        }
                                        $accepted++
                                        Write-Host ('Bridge commit ' + $sha.Substring(0,8) + ': ' + ($response | ConvertTo-Json -Compress -Depth 6))
                                    } catch {
                                        $errors++
                                        Write-Host ('Bridge commit delivery failed: ' + $sha.Substring(0,8) + '; cursor will not advance. Check Python log.')
                                    }
                                }
                                Write-Host ('Bridge commit sync: acknowledged=' + $accepted + '; errors=' + $errors)
                                if ($errors -gt 0) {
                                    Write-Host 'Bridge commit sync: retained previous cursor, will retry on next build.'
                                    exit 1
                                }
                                if ($env:CI_BRIDGE_DRY -eq 'true') {
                                    Write-Host 'Bridge commit sync: DRY RUN; cursor unchanged.'
                                    exit 0
                                }
                                New-Item -ItemType Directory -Force -Path $stateDir | Out-Null
                                $tmp = Join-Path $stateDir ('UCCT-cursor-' + [Guid]::NewGuid().ToString('N') + '.tmp')
                                try {
                                    [System.IO.File]::WriteAllText($tmp, $head, [Text.Encoding]::ASCII)
                                    if ([System.IO.File]::Exists($cursorFile)) {
                                        [System.IO.File]::Replace($tmp, $cursorFile, $null)
                                    } else {
                                        [System.IO.File]::Move($tmp, $cursorFile)
                                    }
                                } finally {
                                    if (Test-Path -LiteralPath $tmp) { Remove-Item -LiteralPath $tmp -Force }
                                }
                                Write-Host ('Bridge commit sync: cursor saved ' + $head.Substring(0,8))
                            '''
                        }
                    } catch (Exception e) {
                        echo 'Warning: commit Bridge incomplete. The previous successful cursor is retained; missed commits will retry on next build. CI tests continue.'
                    }
                }
            }
        }

        stage('Discover active Jira work items') {
            when { expression { return env.CI_OPEN_SCAN == 'true' } }
            steps {
                script {
                    env.CI_STAGE = 'Discover active Jira work items'
                    if (env.CI_JIRA_PRIMARY != 'true') {
                        error('Open Jira retest is restricted to the configured primary shared-branch controller.')
                    }
                    try {
                        withCredentials([usernamePassword(credentialsId: 'jira-api', usernameVariable: 'JIRA_API_USER', passwordVariable: 'JIRA_API_TOKEN')]) {
                            powershell '''
                                $ErrorActionPreference = 'Stop'
                                $baseUrl = 'https://ut-team-mwffa3g4.atlassian.net'
                                if ($env:JIRA_BASE_URL -and ([string]$env:JIRA_BASE_URL).TrimEnd('/') -ne $baseUrl) { throw 'Unexpected Jira origin' }
                                $auth = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes(("{0}:{1}" -f $env:JIRA_API_USER, $env:JIRA_API_TOKEN)))
                                $headers = @{ Authorization = "Basic $auth"; Accept = 'application/json' }
                                $jql = 'project = UCCT AND issuetype IN (Task, Bug) AND status IN ("In Progress", "Testing", "Ready For Test") ORDER BY key ASC'
                                $next = ''; $seen = @{}; $items = @{}; $complete = $false
                                # Bounded pagination. Fail closed if the result is incomplete.
                                for ($page = 0; $page -lt 100; $page++) {
                                    $request = @{ jql = $jql; maxResults = 100; fields = @('issuetype', 'status') }
                                    if ($next) { $request.nextPageToken = $next }
                                    $response = Invoke-RestMethod -Uri ($baseUrl + '/rest/api/3/search/jql') -Method Post -Headers $headers -ContentType 'application/json; charset=utf-8' -Body ($request | ConvertTo-Json -Compress -Depth 5) -UseBasicParsing -TimeoutSec 30 -MaximumRedirection 0
                                    if ($null -eq $response -or $null -eq $response.issues) { throw 'Invalid Jira search response' }
                                    foreach ($item in @($response.issues)) {
                                        $key = [string]$item.key
                                        $type = [string]$item.fields.issuetype.name
                                        $status = [string]$item.fields.status.name
                                        if ($key -notmatch '^UCCT-[0-9]+$' -or $type -notin @('Task','Bug') -or $status -notin @('In Progress','Testing','Ready For Test')) { throw 'Unexpected Jira search result' }
                                        $items[$key] = $type
                                    }
                                    $next = [string]$response.nextPageToken
                                    if (-not $next) {
                                        if ($response.isLast -eq $false) { throw 'Incomplete Jira page' }
                                        $complete = $true; break
                                    }
                                    if ($response.isLast -eq $true -or $seen.ContainsKey($next)) { throw 'Invalid Jira page token' }
                                    $seen[$next] = $true
                                }
                                if (-not $complete) { throw 'Jira search page limit reached' }
                                New-Item -ItemType Directory -Force 'target/ci-jira-scan' | Out-Null
                                $keys = @($items.Keys | Sort-Object)
                                $bugs = @($keys | Where-Object { $items[$_] -eq 'Bug' })
                                @{ sha = $env:CI_CHECKOUT_SHA; keys = $keys; bugs = $bugs } | ConvertTo-Json -Depth 5 | Set-Content -Encoding UTF8 'target/ci-jira-scan/discovered.json'
                                Write-Host ('Active Jira keys: ' + ($keys -join ','))
                            '''
                        }
                    } catch (Exception e) {
                        error('Open Jira retest discovery failed. Check primary jira-api credential, project Browse permission, Jira network/API and query. No automatic closure from this scan.')
                    }
                    def found = powershell(returnStdout: true, script: '''
                        $ErrorActionPreference = 'Stop'
                        $data = Get-Content -Raw -LiteralPath 'target/ci-jira-scan/discovered.json' | ConvertFrom-Json
                        if ($data.sha -ne $env:CI_CHECKOUT_SHA) { throw 'Scan SHA mismatch' }
                        Write-Output ('keys=' + (@($data.keys) -join ','))
                        Write-Output ('bugs=' + (@($data.bugs) -join ','))
                    ''').trim().readLines()
                    if (found.size() != 2 || !found[0].startsWith('keys=') || !found[1].startsWith('bugs=')) { error('Invalid Jira scan output') }
                    env.CI_OPEN_KEYS = found[0].substring(5)
                    env.CI_OPEN_BUG_KEYS = found[1].substring(5)
                }
            }
        }

        stage('Detect Jira Task') {
            steps {
                script {
                    env.CI_STAGE = 'Detect Jira Task'
                    // Keep manual input in environment variables, never interpolate it into shell code.
                    env.CI_MANUAL_KEYS = params.JIRA_RETEST_KEYS ?: ''
                    env.CI_MANUAL_SUITE = params.JIRA_RETEST_SUITE ?: 'AUTO'
                    env.CI_MANUAL_CONFIRMED = params.CONFIRM_RETEST_SCOPE == true ? 'true' : 'false'
                    env.CI_MANUAL_PARENT = params.JIRA_BUG_PARENT ?: ''
                    def detection = powershell(returnStdout: true, script: '''
                        $ErrorActionPreference = 'Stop'
                        $pattern = '(?<![A-Z0-9])UCCT-[0-9]+(?![A-Z0-9])'
                        function Keys([string]$text) {
                            [regex]::Matches($text, $pattern) | ForEach-Object { $_.Value } | Select-Object -Unique
                        }
                        $head = (git rev-parse HEAD | Out-String).Trim()
                        if ($LASTEXITCODE -ne 0 -or $head -notmatch '^[a-f0-9]{40}$' -or $head -ne $env:CI_CHECKOUT_SHA) { throw 'Invalid checkout SHA' }
                        $base = [string]$env:CI_PREVIOUS_SHA
                        $range = $false
                        if ($base -match '^[a-f0-9]{40}$') {
                            git merge-base --is-ancestor $base $head 2>$null
                            $range = ($LASTEXITCODE -eq 0)
                        }
                        if ($range -and $base -ne $head) {
                            $messages = @(git log --format=%B "$base..$head")
                            if ($LASTEXITCODE -ne 0) { throw 'Cannot read commit range' }
                        } else {
                            # No usable baseline or rebuild of same SHA: inspect HEAD only.
                            $messages = @(git log -1 --format=%B $head)
                            if ($LASTEXITCODE -ne 0) { throw 'Cannot read HEAD message' }
                        }
                        $detected = @(Keys ((@($env:BRANCH_NAME) + $messages) -join [string][char]10))
                        $manual = @()
                        if (-not [string]::IsNullOrWhiteSpace($env:CI_MANUAL_KEYS)) {
                            $manual = @(([string]$env:CI_MANUAL_KEYS).ToUpperInvariant() -split '[,; ]+' | Where-Object { $_ } | Select-Object -Unique)
                            if (@($manual | Where-Object { $_ -notmatch '^UCCT-[0-9]+$' }).Count -gt 0) { throw 'Invalid JIRA_RETEST_KEYS' }
                            $history = @(git log --format=%B $head)
                            if ($LASTEXITCODE -ne 0) { throw 'Cannot verify manual Jira keys against history' }
                            $known = @(Keys (($history + @($env:BRANCH_NAME)) -join [string][char]10))
                            foreach ($key in $manual) { if ($known -notcontains $key) { throw ('Retest key not found in checkout history: ' + $key) } }
                            if ($env:CI_MANUAL_CONFIRMED -ne 'true' -or $env:CI_MANUAL_SUITE -notin @('SCOPED','BASIC','FREELANCE','UNIT')) { throw 'Select the correct retest suite and confirm scope for manual keys' }
                        }
                        if ($env:CI_MANUAL_SUITE -eq 'BASIC' -and @($manual | Where-Object { $_ -in @('UCCT-35','UCCT-36') }).Count -gt 0) { throw 'UCCT-35/36 require FREELANCE retest suite' }
                        $all = @($detected + $manual | Select-Object -Unique)
                        $scopeMessages = $messages
                        if ($env:CI_OPEN_SCAN -eq 'true') {
                            $open = @($env:CI_OPEN_KEYS -split ',' | Where-Object { $_ })
                            $bugs = @($env:CI_OPEN_BUG_KEYS -split ',' | Where-Object { $_ })
                            $history = @(git log --format=%B $head)
                            if ($LASTEXITCODE -ne 0) { throw 'Cannot read history for active Jira scan' }
                            $known = @(Keys ($history -join [string][char]10))
                            # Open Bug requires an explicit reviewed BASIC/FREELANCE/SCOPED marker;
                            # a mere issue key or a generic test commit is not a verified fix.
                            $scopeMessages = @()
                            $all = @()
                            foreach ($key in $open) {
                                if ($known -notcontains $key) { continue }
                                $marker = '^CI-RETEST: ' + [regex]::Escape($key) + ' (BASIC|FREELANCE|SCOPED)$'
                                $markers = @($history | Where-Object { $_ -match $marker } | Select-Object -Unique)
                                if ($markers.Count -gt 1) { continue }
                                if ($bugs -contains $key -and $markers.Count -ne 1) { continue }
                                # Explicit contradictory marker cannot override known Freelance mapping.
                                if ($key -in @('UCCT-35','UCCT-36') -and $markers -contains ('CI-RETEST: ' + $key + ' BASIC')) { continue }
                                $all += $key
                                $scopeMessages += $markers
                            }
                        }
                        $basic = @()
                        $fl = @()
                        $scopedMarked = @()
                        # Known UTBridora scopes: handoff task and Unicode title regression.
                        foreach ($key in @('UCCT-35','UCCT-36')) { if ($all -contains $key) { $fl += $key } }
                        # A reviewed commit can explicitly declare which suite covers its Jira fix.
                        # Syntax (on its own line): CI-RETEST: UCCT-123 BASIC, FREELANCE or SCOPED.
                        foreach ($line in $scopeMessages) {
                            if ($line -match '^CI-RETEST: (UCCT-[0-9]+) (BASIC|FREELANCE|SCOPED)$') {
                                $key = $Matches[1]; $suite = $Matches[2]
                                if ($all -contains $key) {
                                    if ($suite -eq 'BASIC') { $basic += $key }
                                    elseif ($suite -eq 'FREELANCE') { $fl += $key }
                                    else { $scopedMarked += $key }
                                }
                            }
                        }
                        if ($env:CI_MANUAL_SUITE -eq 'BASIC') { $basic += $manual }
                        if ($env:CI_MANUAL_SUITE -eq 'FREELANCE') { $fl += $manual }
                        # Never mark known Freelance work covered by Basic alone.
                        $basic = @($basic | Where-Object { $_ -notin @('UCCT-35','UCCT-36') } | Select-Object -Unique)
                        $fl = @($fl | Select-Object -Unique)
                        $scopedMarked = @($scopedMarked | Where-Object { $_ -notin @('UCCT-35','UCCT-36') } | Select-Object -Unique)
                        $parent = ([string]$env:CI_MANUAL_PARENT).Trim().ToUpperInvariant()
                        if ($parent) {
                            if ($parent -notmatch '^UCCT-[0-9]+$' -or $all -notcontains $parent) { throw 'JIRA_BUG_PARENT must be one detected Jira key' }
                        } elseif ($all.Count -eq 1) { $parent = $all[0] }
                        # Five lines with explicit prefixes retain empty fields when Jenkins trims output.
                        Write-Output ('keys=' + ($all -join ','))
                        Write-Output ('basic=' + ($basic -join ','))
                        Write-Output ('freelance=' + ($fl -join ','))
                        Write-Output ('parent=' + $parent)
                        Write-Output ('scopedMarked=' + ($scopedMarked -join ','))
                    ''').trim()
                    def fields = detection.readLines()
                    if (fields.size() != 5 || !fields[0].startsWith('keys=') || !fields[1].startsWith('basic=') || !fields[2].startsWith('freelance=') || !fields[3].startsWith('parent=') || !fields[4].startsWith('scopedMarked=')) {
                        error('Invalid Jira detection output')
                    }
                    env.CI_JIRA_KEYS = fields[0].substring(5)
                    env.CI_JIRA_BASIC_KEYS = fields[1].substring(6)
                    env.CI_JIRA_FL_KEYS = fields[2].substring(10)
                    env.JIRA_ISSUE_KEY = fields[3].substring(7)
                    env.CI_JIRA_SCOPED_MARKED_KEYS = fields[4].substring(13)
                    def qa05Keys = env.CI_JIRA_KEYS.tokenize(',').findAll { it in ['UCCT-53', 'UCCT-54', 'UCCT-55'] }
                    env.CI_QA05_KEYS = qa05Keys.unique().join(',')
                    env.CI_JIRA_BASIC_KEYS = (env.CI_JIRA_BASIC_KEYS.tokenize(',') + qa05Keys).unique().join(',')
                    def qa05Suites = []
                    if (qa05Keys.any { it in ['UCCT-53', 'UCCT-54', 'UCCT-55'] }) {
                        qa05Suites.add('EnterpriseProposalIT')
                    }
                    if (qa05Keys.any { it in ['UCCT-54', 'UCCT-55'] }) {
                        qa05Suites.add('InternshipRuntimeIT')
                    }
                    env.CI_QA05_IT_CLASSES = qa05Suites.unique().join(',')
                    env.CI_FL_REVIEW_PARENT = env.CI_JIRA_KEYS.tokenize(',').contains('UCCT-35') ? 'true' : 'false'
                    echo "Detected Jira keys: ${env.CI_JIRA_KEYS ?: '(none)'}"
                    echo "Retest scopes: Basic=${env.CI_JIRA_BASIC_KEYS}; Freelance=${env.CI_JIRA_FL_KEYS}; ScopedMarker=${env.CI_JIRA_SCOPED_MARKED_KEYS}"
                    echo "QA05 Placement tasks: ${env.CI_QA05_KEYS ?: '(none)'}; integration suites: ${env.CI_QA05_IT_CLASSES ?: '(none)'}"
                    echo "Basic Bug parent: ${env.JIRA_ISSUE_KEY ?: '(ambiguous or absent - hold reporting)'}"
                    echo "Primary Jira publisher: ${env.CI_JIRA_PRIMARY}"
                }
            }
        }

        stage('Plan Jira QA scoped retests') {
            when { expression { return (env.CI_JIRA_KEYS ?: '') != '' } }
            steps {
                script {
                    env.CI_STAGE = 'Plan Jira QA scoped retests'
                    // Automatically plans Unit (*Test/*Tests), Integration (*IT/*ITCase),
                    // and Playwright (*.spec.ts) tests for any conventional QA commit (UCCT-N test: ...)
                    // or explicit CI-TEST-* / CI-RETEST: UCCT-N SCOPED markers without editing Jenkinsfile.
                    env.CI_SCOPED_KEYS = powershell(returnStdout: true, script: '''
                        $ErrorActionPreference = 'Stop'
                        $head = (git rev-parse HEAD | Out-String).Trim()
                        if ($LASTEXITCODE -ne 0 -or $head -ne $env:CI_CHECKOUT_SHA) { throw 'Checkout SHA mismatch' }
                        $manual = @(([string]$env:CI_MANUAL_KEYS).ToUpperInvariant() -split '[,; ]+' | Where-Object { $_ })
                        $scopedMarkedKeys = @($env:CI_JIRA_SCOPED_MARKED_KEYS -split ',' | Where-Object { $_ })
                        function Resolve-JavaTestClass([string]$token, [string]$kind) {
                            $clean = $token.Trim()
                            if ($clean -notmatch '^[A-Za-z_][A-Za-z0-9_]*(?:[.][A-Za-z_][A-Za-z0-9_]*)*$') { return $null }
                            $isUnit = ($kind -eq 'UNIT')
                            $namePattern = if ($isUnit) { '(?:Test|Tests)$' } else { '^(?:IT[A-Za-z0-9_]*|[A-Za-z_][A-Za-z0-9_]*(?:IT|ITCase))$' }
                            $simple = ($clean -split '[.]')[-1]
                            if ($simple -notmatch $namePattern) { return $null }
                            if ($clean.Contains('.')) {
                                $rel = 'src/test/java/' + $clean.Replace('.', '/') + '.java'
                                if (Test-Path -LiteralPath $rel -PathType Leaf) { return $clean }
                                return $null
                            }
                            $matches = @(Get-ChildItem -Path 'src/test/java' -Recurse -File -Filter ($simple + '.java') -ErrorAction SilentlyContinue)
                            if ($matches.Count -ne 1) { return $null }
                            $root = (Resolve-Path -LiteralPath 'src/test/java').Path.TrimEnd('\\','/')
                            $relPath = $matches[0].FullName.Substring($root.Length).TrimStart('\\','/').Replace('\\','/')
                            return $relPath -replace '[.]java$', '' -replace '/', '.'
                        }
                        function Test-HarnessDrivenSpec([string]$fullPath) {
                            $norm = $fullPath.Replace('\\','/')
                            if ($norm -match '(?:^|/)qa-exploratory[.]spec[.]ts$|(?:^|/)advisory[.]ui[.]spec[.]ts$|-(?:runtime|live)[.]spec[.]ts$') {
                                return $true
                            }
                            $text = Get-Content -Raw -LiteralPath $fullPath -ErrorAction SilentlyContinue
                            if ([string]::IsNullOrEmpty($text)) { return $false }
                            return ($text -match 'test[.]beforeEach[(][^)]*[)]\\s*=>\\s*test[.]skip[(]|Requires private [A-Za-z0-9_]+IT|Run [A-Za-z0-9_]+IT to start|Missing disposable .* fixture')
                        }
                        $plan = [ordered]@{}
                        $summaryLines = @()
                        foreach ($key in @($env:CI_JIRA_KEYS -split ',' | Where-Object { $_ })) {
                            if ($key -notmatch '^UCCT-[0-9]+$') { throw 'Invalid Jira key' }
                            $isScopedMarked = $scopedMarkedKeys -contains $key
                            # In backlog mode, do not infer scoped tests for an unmarked Bug or an already mapped BASIC/FREELANCE key.
                            if ($env:CI_OPEN_SCAN -eq 'true' -and -not $isScopedMarked -and
                                (($env:CI_OPEN_BUG_KEYS -split ',') -contains $key -or
                                 ($env:CI_JIRA_BASIC_KEYS -split ',') -contains $key -or
                                 ($env:CI_JIRA_FL_KEYS -split ',') -contains $key)) { continue }
                            $isManualUnit = $env:CI_MANUAL_SUITE -eq 'UNIT' -and $manual -contains $key
                            $isManualScoped = $env:CI_MANUAL_SUITE -eq 'SCOPED' -and $manual -contains $key
                            $isManual = $isManualUnit -or $isManualScoped
                            if ($key -in @('UCCT-35','UCCT-36','UCCT-53','UCCT-54','UCCT-55')) {
                                if ($isManual) { throw "Use existing mapped suite for $key" }
                                continue
                            }
                            # Known mismatched login/registration commit keys: require reviewed scope.
                            if (-not $isManual -and -not $isScopedMarked -and $key -in @('UCCT-40','UCCT-41','UCCT-42')) { continue }
                            if (-not $isManual -and $manual -contains $key) { continue }
                            $rows = @(git log --no-merges --format='%H%x09%s' --grep=$key $head)
                            if ($LASTEXITCODE -ne 0) { throw "Cannot inspect history for $key" }
                            $unit = @(); $it = @(); $pw = @(); $pwUnit = @()
                            $commits = @(); $ambiguous = $false; $sawHarnessSpec = $false
                            foreach ($row in $rows) {
                                $parts = $row -split [char]9,2
                                if ($parts.Count -ne 2 -or $parts[0] -notmatch '^[a-f0-9]{40}$') { continue }
                                $sha = $parts[0]
                                $subject = $parts[1]
                                $bodyLines = @(git log -1 --format=%B $sha)
                                if ($LASTEXITCODE -ne 0) { throw "Cannot inspect commit body $sha" }
                                $commitHasScopedMarker = (@($bodyLines | Where-Object { $_ -match ('^CI-RETEST:\\s*' + [regex]::Escape($key) + '\\s+SCOPED\\s*$') }).Count -gt 0)
                                $explicitAdded = $false
                                foreach ($bLine in $bodyLines) {
                                    if ($bLine -match ('^CI-TEST-(UNIT|IT|PW|PW-UNIT):\\s*' + [regex]::Escape($key) + '\\s+(.+)$')) {
                                        $mKind = $Matches[1]
                                        $tokens = @($Matches[2] -split '[,; ]+' | Where-Object { $_ })
                                        if ($tokens.Count -eq 0) { $ambiguous = $true; continue }
                                        foreach ($tok in $tokens) {
                                            if ($mKind -eq 'UNIT') {
                                                $resolved = Resolve-JavaTestClass $tok 'UNIT'
                                                if ($resolved) { $unit += $resolved; $explicitAdded = $true } else { $ambiguous = $true }
                                            } elseif ($mKind -eq 'IT') {
                                                $resolved = Resolve-JavaTestClass $tok 'IT'
                                                if ($resolved) { $it += $resolved; $explicitAdded = $true } else { $ambiguous = $true }
                                            } elseif ($mKind -eq 'PW') {
                                                $normTok = $tok.Trim().Replace('\\','/')
                                                if ($normTok -match '^tests/(?:[A-Za-z0-9_.-]+/)*[A-Za-z0-9_.-]+[.]spec[.]ts$' -and
                                                    $normTok -notmatch '^tests/unit/' -and
                                                    (Test-Path -LiteralPath ('web-demo/' + $normTok) -PathType Leaf)) {
                                                    $pw += $normTok; $explicitAdded = $true
                                                } else { $ambiguous = $true }
                                            } elseif ($mKind -eq 'PW-UNIT') {
                                                $normTok = $tok.Trim().Replace('\\','/')
                                                if ($normTok -match '^tests/unit/(?:[A-Za-z0-9_.-]+/)*[A-Za-z0-9_.-]+[.]spec[.]ts$' -and
                                                    (Test-Path -LiteralPath ('web-demo/' + $normTok) -PathType Leaf)) {
                                                    $pwUnit += $normTok; $explicitAdded = $true
                                                } else { $ambiguous = $true }
                                            }
                                        }
                                    }
                                }
                                if ($explicitAdded) { $commits += $sha }

                                $keys = @([regex]::Matches($subject,'(?<![A-Z0-9])UCCT-[0-9]+(?![A-Z0-9])') | ForEach-Object { $_.Value } | Select-Object -Unique)
                                $keyEsc = [regex]::Escape($key)
                                $leadingKeysMatch = [regex]::Match($subject, '^[[]?(UCCT-[0-9]+(?:[ ,/+&-]+UCCT-[0-9]+)*)[]]?(?: +|:)')
                                if (-not $leadingKeysMatch.Success) { continue }
                                $leadingKeys = @([regex]::Matches($leadingKeysMatch.Groups[1].Value, 'UCCT-[0-9]+') | ForEach-Object { $_.Value } | Select-Object -Unique)
                                if ($leadingKeys -notcontains $key) { continue }
                                $isTestSubject = ($subject -match '^[[]?UCCT-[0-9]+(?:[ ,/+&-]+UCCT-[0-9]+)*[]]?(?: +test(?:[(][^)]*[)])?:|: *test(?:[^A-Za-z0-9_]|$))')
                                if (-not $isManual -and -not $commitHasScopedMarker -and -not $isTestSubject) { continue }
                                # Reject subjects mentioning stray unrelated keys outside the leading key prefix.
                                if ($keys.Count -ne $leadingKeys.Count) { $ambiguous = $true; continue }
                                $paths = @(git diff-tree --root --no-commit-id --name-only --no-renames -r $sha)
                                if ($LASTEXITCODE -ne 0) { throw "Cannot inspect commit $sha" }
                                $commitFound = 0
                                foreach ($path in $paths) {
                                    if ($path -match '^src/test/java/((?:[A-Za-z_][A-Za-z0-9_]*/)*[A-Za-z_][A-Za-z0-9_]*(?:Test|Tests))[.]java$') {
                                        $class = $Matches[1].Replace('/','.')
                                        if (Test-Path -LiteralPath $path -PathType Leaf) { $unit += $class; $commitFound++ }
                                        else { $ambiguous = $true }
                                    } elseif ($path -match '^src/test/java/((?:[A-Za-z_][A-Za-z0-9_]*/)*(?:IT[A-Za-z0-9_]*|[A-Za-z_][A-Za-z0-9_]*(?:IT|ITCase)))[.]java$') {
                                        $class = $Matches[1].Replace('/','.')
                                        if (Test-Path -LiteralPath $path -PathType Leaf) { $it += $class; $commitFound++ }
                                        else { $ambiguous = $true }
                                    } elseif ($path -match '^src/test/java/.*[.]java$|^src/test/resources/') {
                                        # Test helper, fixture or resource file alongside executable test classes.
                                    } elseif ($path -match '^web-demo/tests/unit/((?:[A-Za-z0-9_.-]+/)*[A-Za-z0-9_.-]+[.]spec[.]ts)$') {
                                        if (Test-Path -LiteralPath $path -PathType Leaf) { $pwUnit += ('tests/unit/' + $Matches[1]); $commitFound++ }
                                        else { $ambiguous = $true }
                                    } elseif ($path -match '^web-demo/tests/((?:[A-Za-z0-9_.-]+/)*[A-Za-z0-9_.-]+[.]spec[.]ts)$') {
                                        if (Test-Path -LiteralPath $path -PathType Leaf) {
                                            if (Test-HarnessDrivenSpec $path) {
                                                $sawHarnessSpec = $true
                                            } else {
                                                $pw += ('tests/' + $Matches[1]); $commitFound++
                                            }
                                        } else { $ambiguous = $true }
                                    } elseif ($path -match '^web-demo/qa/') {
                                        $sawHarnessSpec = $true
                                    } elseif ($path -match '^web-demo/playwright(?:[.][A-Za-z0-9_-]+)?[.]config[.]ts$|^web-demo/tests/(?:helpers|fixtures|navigation)/|^web-demo/tests/tsconfig[.]json$') {
                                        # Playwright config, fixture or helper support file.
                                    } elseif ($path -match '^docs/|[.]md$') {
                                        # Documentation or QA checklist.
                                    } elseif (-not $isManual -and -not $commitHasScopedMarker) {
                                        $ambiguous = $true
                                    }
                                }
                                if ($commitFound -gt 0 -or $sawHarnessSpec) { $commits += $sha }
                            }
                            $unit = @($unit | Sort-Object -Unique)
                            $it = @($it | Sort-Object -Unique)
                            $pw = @($pw | Sort-Object -Unique)
                            $pwUnit = @($pwUnit | Sort-Object -Unique)
                            $commits = @($commits | Sort-Object -Unique)
                            if ($sawHarnessSpec -and $it.Count -eq 0) { $ambiguous = $true }
                            if ($isManualUnit) {
                                if ($ambiguous -or $unit.Count -eq 0 -or $it.Count -gt 0 -or $pw.Count -gt 0 -or $pwUnit.Count -gt 0) {
                                    throw "UNIT scope for $key is missing or contains non-unit tests; use SCOPED suite instead"
                                }
                            }
                            $totalTargets = $unit.Count + $it.Count + $pw.Count + $pwUnit.Count
                            if ($ambiguous -or $totalTargets -eq 0) {
                                if ($isManual) { throw "Scoped QA plan for $key is missing or ambiguous; inspect actual tests or add CI-TEST-* markers" }
                                continue
                            }
                            $plan[$key] = [ordered]@{
                                unit = @($unit)
                                it = @($it)
                                pw = @($pw)
                                pwUnit = @($pwUnit)
                                commits = @($commits)
                            }
                            $summaryParts = @()
                            if ($unit.Count -gt 0) { $summaryParts += ('UNIT=' + ($unit -join ';')) }
                            if ($it.Count -gt 0) { $summaryParts += ('IT=' + ($it -join ';')) }
                            if ($pw.Count -gt 0) { $summaryParts += ('PW=' + ($pw -join ';')) }
                            if ($pwUnit.Count -gt 0) { $summaryParts += ('PW_UNIT=' + ($pwUnit -join ';')) }
                            $summaryLines += ("$key [" + ($summaryParts -join ' | ') + ']')
                        }
                        New-Item -ItemType Directory -Force 'target/ci-jira-scoped' | Out-Null
                        @{ sha = $head; issues = $plan } | ConvertTo-Json -Depth 8 | Set-Content -Encoding UTF8 'target/ci-jira-scoped/plan.json'
                        ($summaryLines -join [Environment]::NewLine) | Set-Content -Encoding UTF8 'target/ci-jira-scoped/plan-summary.txt'
                        Write-Output (@($plan.Keys) -join ',')
                    ''').trim()
                    echo ('Scoped Jira QA keys: ' + (env.CI_SCOPED_KEYS ?: '(none)'))
                    if (env.CI_SCOPED_KEYS && fileExists('target/ci-jira-scoped/plan-summary.txt')) {
                        echo ("Scoped Jira QA plan:\n" + readFile('target/ci-jira-scoped/plan-summary.txt').trim())
                    }
                }
            }
        }

        stage('Report active Jira retest coverage') {
            when { expression { return env.CI_OPEN_SCAN == 'true' } }
            steps {
                script {
                    def active = env.CI_OPEN_KEYS.tokenize(',')
                    def mapped = (env.CI_JIRA_BASIC_KEYS.tokenize(',') + env.CI_JIRA_FL_KEYS.tokenize(',') + env.CI_SCOPED_KEYS.tokenize(',')).unique()
                    def pending = active.findAll { !mapped.contains(it) }
                    echo ('Active Jira scan - mapped scopes: ' + (mapped.join(',') ?: '(none)'))
                    echo ('Active Jira scan - no verified scope, leave open: ' + (pending.join(',') ?: '(none)'))
                    writeFile file: 'target/ci-jira-scan/coverage.txt', text: "SHA: ${env.CI_CHECKOUT_SHA}\nMapped: ${mapped.join(',')}\nNo verified scope: ${pending.join(',')}\n"
                    archiveArtifacts artifacts: 'target/ci-jira-scan/discovered.json,target/ci-jira-scan/coverage.txt', allowEmptyArchive: false
                    // Unknown scope does not participate in status changes or failure attribution.
                    env.CI_JIRA_KEYS = mapped.join(',')
                    // A single unambiguous BASIC/QA05 or Scoped Task may own a Bug for its own scope.
                    // Basic failures are still guarded in post/unsuccessful so scoped-only tasks never own unrelated Basic Bugs.
                    env.JIRA_ISSUE_KEY = mapped.size() == 1 &&
                        (env.CI_JIRA_BASIC_KEYS.tokenize(',').contains(mapped[0]) || env.CI_SCOPED_KEYS.tokenize(',').contains(mapped[0])) &&
                        !env.CI_OPEN_BUG_KEYS.tokenize(',').contains(mapped[0]) ? mapped[0] : ''
                }
            }
        }

        stage('Backend Testing') {
            steps {
                script {
                    env.CI_STAGE = 'Backend Testing'
                    powershell '''
                        if (Test-Path -LiteralPath 'target/surefire-reports') { Remove-Item -LiteralPath 'target/surefire-reports' -Recurse -Force -ErrorAction Stop }
                    '''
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

        stage('QA05 Placement Integration Testing') {
            when {
                expression { return (env.CI_QA05_KEYS ?: '') != '' }
            }
            steps {
                script {
                    env.CI_STAGE = 'QA05 Placement Integration Testing'
                    powershell '''
                        $ErrorActionPreference = 'Stop'
                        foreach ($path in @('target/failsafe-reports', 'target/ci-qa05-failsafe')) {
                            if (Test-Path -LiteralPath $path) { Remove-Item -LiteralPath $path -Recurse -Force }
                        }
                    '''
                    catchError(buildResult: 'FAILURE', stageResult: 'FAILURE') {
                        runCiCommand(
                            "mvnw.cmd -B \"-Dit.test=${env.CI_QA05_IT_CLASSES}\" test-compile failsafe:integration-test failsafe:verify",
                            'ci-qa05-placement-backend.log',
                            'Backend: QA05 Placement integration tests',
                            'CI_BE_FAILURE'
                        )
                    }
                    // Preserve the QA05 Failsafe XML before Freelance clears its own target reports.
                    powershell '''
                        $ErrorActionPreference = 'Stop'
                        New-Item -ItemType Directory -Path 'target/ci-qa05-failsafe' -Force | Out-Null
                        $reports = @(Get-ChildItem -LiteralPath 'target/failsafe-reports' -Filter 'TEST-*.xml' -File -ErrorAction SilentlyContinue)
                        foreach ($report in $reports) {
                            Copy-Item -LiteralPath $report.FullName -Destination 'target/ci-qa05-failsafe' -Force
                        }
                    '''
                }
            }
        }

        stage('Frontend Testing') {
            steps {
                script {
                    env.CI_STAGE = 'Frontend Testing'
                    powershell '''
                        if (Test-Path -LiteralPath 'web-demo/test-results/codecept') { Remove-Item -LiteralPath 'web-demo/test-results/codecept' -Recurse -Force -ErrorAction Stop }
                    '''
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
                    if (!env.CI_BE_FAILURE && !env.CI_FE_FAILURE && env.CI_FE_PREP_DONE == 'true') {
                        def basicProof = powershell(returnStdout: true, script: '''
                            $ErrorActionPreference = 'Stop'
                            function Check-Reports($files) {
                                $total = 0
                                foreach ($file in $files) {
                                    $settings = New-Object System.Xml.XmlReaderSettings
                                    $settings.DtdProcessing = [System.Xml.DtdProcessing]::Prohibit
                                    $settings.XmlResolver = $null
                                    $doc = New-Object System.Xml.XmlDocument
                                    $doc.XmlResolver = $null
                                    $reader = [System.Xml.XmlReader]::Create($file.FullName, $settings)
                                    try { $doc.Load($reader) } finally { $reader.Dispose() }
                                    $cases = @($doc.SelectNodes("//*[local-name()='testcase']"))
                                    if ($cases.Count -eq 0) { return $false }
                                    foreach ($case in $cases) {
                                        if ($null -ne $case.SelectSingleNode("./*[local-name()='failure' or local-name()='error' or local-name()='skipped']")) { return $false }
                                    }
                                    $total += $cases.Count
                                }
                                return ($total -gt 0)
                            }
                            $be = @(Get-ChildItem 'target/surefire-reports/TEST-vn.utbridora.auth.*Basic*Test.xml' -File -ErrorAction SilentlyContinue)
                            $fe = @(Get-Item 'web-demo/test-results/codecept/junit.xml' -ErrorAction SilentlyContinue)
                            if ((Check-Reports $be) -and (Check-Reports $fe)) { Write-Output 'PASS' } else { Write-Output 'NOT_QUALIFIED' }
                        ''').trim()
                        if (basicProof == 'PASS') { env.CI_BASIC_PASS = 'true' }
                    }
                }
            }
        }

        stage('QA05 Placement Playwright Testing') {
            when {
                expression { return (env.CI_QA05_KEYS ?: '') != '' }
            }
            steps {
                script {
                    env.CI_STAGE = 'QA05 Placement Playwright Testing'
                    powershell(vitePortGuardScript() + '''
                        $ErrorActionPreference = 'Stop'
                        if (Test-Path -LiteralPath 'web-demo/test-results/TEST-placement-week4.xml') {
                            Remove-Item -LiteralPath 'web-demo/test-results/TEST-placement-week4.xml' -Force
                        }
                        if (-not (Ensure-CiVitePort5178)) { throw 'QA05 Playwright fixture port 5178 is already in use.' }
                    ''')
                    dir('web-demo') {
                        catchError(buildResult: 'FAILURE', stageResult: 'FAILURE') {
                            runCiCommand(
                                'set "E2E_PORT=5178" && set "E2E_REPORT_FILE=test-results/TEST-placement-week4.xml" && set "API_PROXY_TARGET=http://127.0.0.1:9" && npx.cmd playwright test tests/placement-week4.ui.spec.ts',
                                'ci-placement-playwright.log',
                                'Frontend: QA05 Placement Playwright tests',
                                'CI_FE_FAILURE'
                            )
                        }
                    }
                    // Copy the report out of Playwright's results directory before another suite starts.
                    powershell '''
                        $ErrorActionPreference = 'Stop'
                        New-Item -ItemType Directory -Path 'target/ci-qa05-playwright' -Force | Out-Null
                        if (Test-Path -LiteralPath 'web-demo/test-results/TEST-placement-week4.xml') {
                            Copy-Item -LiteralPath 'web-demo/test-results/TEST-placement-week4.xml' -Destination 'target/ci-qa05-playwright' -Force
                        }
                    '''

                    if (!env.CI_BE_FAILURE && !env.CI_FE_FAILURE && env.CI_BASIC_PASS == 'true') {
                        def qa05Proof = powershell(returnStdout: true, script: '''
                            $ErrorActionPreference = 'Stop'
                            function Read-Proof($files, [bool]$allowKnownLiveSkips) {
                                $names = @()
                                $total = 0
                                foreach ($file in @($files)) {
                                    $settings = New-Object System.Xml.XmlReaderSettings
                                    $settings.DtdProcessing = [System.Xml.DtdProcessing]::Prohibit
                                    $settings.XmlResolver = $null
                                    $doc = New-Object System.Xml.XmlDocument
                                    $doc.XmlResolver = $null
                                    $reader = [System.Xml.XmlReader]::Create($file.FullName, $settings)
                                    try { $doc.Load($reader) } finally { $reader.Dispose() }
                                    $cases = @($doc.SelectNodes("//*[local-name()='testcase']"))
                                    if ($cases.Count -eq 0) { throw 'QA05 empty JUnit report' }
                                    $passed = 0
                                    foreach ($case in $cases) {
                                        if ($null -ne $case.SelectSingleNode("./*[local-name()='failure' or local-name()='error']")) { throw 'QA05 failed testcase' }
                                        $skip = $case.SelectSingleNode("./*[local-name()='skipped']")
                                        if ($null -ne $skip) {
                                            # The supplied QA05 scope intentionally excludes these two live-browser flows.
                                            if (-not $allowKnownLiveSkips -or $case.GetAttribute('name') -notin @('browserUsesRealSchoolStudentEnterpriseSharingAndPlacementHandoff', 'realHrAndMentorBrowserFlow')) {
                                                throw 'QA05 unexpected skipped testcase'
                                            }
                                        } else { $passed++ }
                                    }
                                    if ($passed -eq 0) { throw 'QA05 report has no executed passing testcases' }
                                    $total += $passed
                                    $names += [string]$doc.DocumentElement.GetAttribute('name')
                                }
                                if ($total -eq 0) { throw 'QA05 reports missing' }
                                return $names
                            }
                            try {
                                $be = @(Get-ChildItem 'target/ci-qa05-failsafe/TEST-*.xml' -File -ErrorAction SilentlyContinue)
                                $fe = @(Get-Item -LiteralPath 'target/ci-qa05-playwright/TEST-placement-week4.xml' -ErrorAction SilentlyContinue)
                                $expected = @($env:CI_QA05_IT_CLASSES -split ',' | Where-Object { $_ })
                                $actual = @(Read-Proof $be $true)
                                if ($actual.Count -ne $expected.Count) { throw 'QA05 integration suite count differs' }
                                foreach ($class in $expected) {
                                    if (@($actual | Where-Object { ($_ -split '[.]')[-1] -ceq $class }).Count -ne 1) {
                                        throw ('QA05 missing or duplicate suite: ' + $class)
                                    }
                                }
                                $null = Read-Proof $fe $false
                                Write-Output 'PASS'
                            } catch {
                                Write-Output 'NOT_QUALIFIED'
                            }
                        ''').trim()
                        if (qa05Proof == 'PASS') {
                            env.CI_QA05_PASS = 'true'
                            echo 'QA05 Placement qualified: expected integration suites and mocked Playwright PASS; two named live-browser skips allowed.'
                        } else {
                            env.CI_BASIC_PASS = 'false'
                            catchError(buildResult: 'FAILURE', stageResult: 'FAILURE') {
                                error('QA05 Placement reports incomplete or failed; no Jira PASS publication.')
                            }
                        }
                    }
                }
            }
        }

        stage('Freelance Integration Testing') {
            when {
                expression {
                    env.BRANCH_NAME == 'test/basic-be-fe-20261219' &&
                    (env.CI_JIRA_FL_KEYS || params.RUN_FREELANCE == true || env.CI_TEST_MODE == 'FULL')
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
                    if (flCode == 0 && !env.CI_FL_CANDIDATES) {
                        env.CI_FL_PASS = 'true'
                    }
                    if (env.CI_FL_CANDIDATES) {
                        echo "Freelance candidates: ${env.CI_FL_CANDIDATES}"
                        if (params.REVIEW_FREELANCE_JIRA == true && env.CI_FL_REVIEW_PARENT == 'true' && env.CI_JIRA_PRIMARY == 'true') {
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

        stage('Scoped Jira QA testing') {
            when { expression { return (env.CI_SCOPED_KEYS ?: '') != '' } }
            steps {
                script {
                    env.CI_STAGE = 'Scoped Jira QA testing'
                    catchError(buildResult: 'FAILURE', stageResult: 'FAILURE') {
                        powershell(vitePortGuardScript() + '''
                            $ErrorActionPreference = 'Stop'
                            $root = 'target/ci-jira-scoped'
                            $plan = Get-Content -Raw -LiteralPath "$root/plan.json" | ConvertFrom-Json
                            if ($plan.sha -ne $env:CI_CHECKOUT_SHA) { throw 'Scoped plan SHA mismatch' }
                            $entries = @($plan.issues.PSObject.Properties)
                            if ($entries.Count -eq 0) { throw 'Empty scoped QA plan' }
                            $unitReports = "$root/unit-reports"
                            $itReports = "$root/it-reports"
                            $itBrowser = "$root/it-browser"
                            $pwReports = "$root/pw-reports"
                            $pwUnitReports = "$root/pw-unit-reports"
                            foreach ($dir in @($unitReports, $itReports, $itBrowser, $pwReports, $pwUnitReports)) {
                                if (Test-Path -LiteralPath $dir) { Remove-Item -LiteralPath $dir -Recurse -Force }
                                New-Item -ItemType Directory -Path $dir -Force | Out-Null
                            }

                            $unitClasses = @($entries | ForEach-Object { @($_.Value.unit) } | Where-Object { $_ } | Sort-Object -Unique)
                            $itClasses = @($entries | ForEach-Object { @($_.Value.it) } | Where-Object { $_ } | Sort-Object -Unique)
                            $beFailed = $false
                            $feFailed = $false
                            $failureNotes = @()

                            if ($unitClasses.Count -gt 0) {
                                if (@($unitClasses | Where-Object { $_ -notmatch '^[A-Za-z_][A-Za-z0-9_]*(?:[.][A-Za-z_][A-Za-z0-9_]*)*$' }).Count -gt 0) {
                                    throw 'Invalid scoped unit selectors'
                                }
                                Write-Host ('Running scoped Java Unit tests: ' + ($unitClasses -join ', '))
                                $reports = 'target/surefire-reports'
                                $backup = "$root/basic-surefire-backup"
                                if (Test-Path -LiteralPath $backup) { Remove-Item -LiteralPath $backup -Recurse -Force }
                                $hadBasicReports = Test-Path -LiteralPath $reports
                                if ($hadBasicReports) { Move-Item -LiteralPath $reports -Destination $backup }
                                $code = 1
                                try {
                                    $command = 'mvnw.cmd -B "-Dtest=' + ($unitClasses -join ',') + '" "-Dsurefire.failIfNoSpecifiedTests=true" test > "target/ci-jira-scoped/unit-maven.log" 2>&1'
                                    & cmd.exe /d /c $command
                                    $code = $LASTEXITCODE
                                } finally {
                                    if (Test-Path -LiteralPath $reports) {
                                        Get-ChildItem -LiteralPath $reports -Filter 'TEST-*.xml' -File -ErrorAction SilentlyContinue |
                                            ForEach-Object { Copy-Item -LiteralPath $_.FullName -Destination $unitReports -Force }
                                        Remove-Item -LiteralPath $reports -Recurse -Force
                                    }
                                    if ($hadBasicReports -and (Test-Path -LiteralPath $backup)) {
                                        Move-Item -LiteralPath $backup -Destination $reports
                                    }
                                }
                                Write-Host "Scoped Java Unit Maven exit code: $code"
                                if ($code -ne 0) {
                                    $beFailed = $true
                                    $failureNotes += "Scoped Java Unit failed (exit code $code)"
                                    if (Test-Path -LiteralPath "$root/unit-maven.log") {
                                        Get-Content -LiteralPath "$root/unit-maven.log" -Tail 40 | ForEach-Object { Write-Host $_ }
                                    }
                                }
                            }

                            if ($itClasses.Count -gt 0) {
                                if (@($itClasses | Where-Object { $_ -notmatch '^[A-Za-z_][A-Za-z0-9_]*(?:[.][A-Za-z_][A-Za-z0-9_]*)*$' }).Count -gt 0) {
                                    throw 'Invalid scoped integration selectors'
                                }
                                if ($env:CI_FE_PREP_DONE -ne 'true') {
                                    $beFailed = $true
                                    $failureNotes += 'Scoped IT blocked: frontend dependencies/Chromium were not prepared.'
                                } else {
                                    $engine = docker info --format '{{.OSType}}'
                                    $dockerOk = ($LASTEXITCODE -eq 0 -and ($engine -join '').Trim() -eq 'linux')
                                    # PublicContentIT allocates its own browser port. Keep the preflight for other harnesses.
                                    $needsPortCheck = @($itClasses | Where-Object { $_ -ne 'vn.utbridora.auth.PublicContentIT' }).Count -gt 0
                                    $portBusy = $needsPortCheck -and (-not (Ensure-CiVitePort5178))
                                    if (-not $dockerOk) {
                                        $beFailed = $true
                                        $failureNotes += 'Scoped IT blocked: Linux Docker Engine unavailable.'
                                    } elseif ($portBusy) {
                                        $beFailed = $true
                                        $failureNotes += 'Scoped IT blocked: Vite port 5178 is already in use.'
                                    } else {
                                        Write-Host ('Running scoped Java Integration/E2E tests: ' + ($itClasses -join ', '))
                                        if (Test-Path -LiteralPath 'target/failsafe-reports') {
                                            Remove-Item -LiteralPath 'target/failsafe-reports' -Recurse -Force
                                        }
                                        $code = 1
                                        try {
                                            $command = 'mvnw.cmd -B "-Dit.test=' + ($itClasses -join ',') + '" "-DfailIfNoTests=true" "-Dfrontend.e2e=true" test-compile failsafe:integration-test failsafe:verify > "target/ci-jira-scoped/it-maven.log" 2>&1'
                                            & cmd.exe /d /c $command
                                            $code = $LASTEXITCODE
                                        } finally {
                                            if (Test-Path -LiteralPath 'target/failsafe-reports') {
                                                Get-ChildItem -LiteralPath 'target/failsafe-reports' -Filter 'TEST-*.xml' -File -ErrorAction SilentlyContinue |
                                                    ForEach-Object { Copy-Item -LiteralPath $_.FullName -Destination $itReports -Force }
                                            }
                                            foreach ($pattern in @('qa-*-browser.*', 'cooperation-reporting-browser.*')) {
                                                Get-ChildItem -LiteralPath 'target' -Filter $pattern -File -ErrorAction SilentlyContinue |
                                                    ForEach-Object { Copy-Item -LiteralPath $_.FullName -Destination $itBrowser -Force }
                                            }
                                        }
                                        Write-Host "Scoped Java IT Maven exit code: $code"
                                        if ($code -ne 0) {
                                            $beFailed = $true
                                            $failureNotes += "Scoped Java IT failed (exit code $code)"
                                            if (Test-Path -LiteralPath "$root/it-maven.log") {
                                                Get-Content -LiteralPath "$root/it-maven.log" -Tail 50 | ForEach-Object { Write-Host $_ }
                                            }
                                        }
                                    }
                                }
                            }

                            foreach ($entry in $entries) {
                                $key = $entry.Name
                                $pwSpecs = @($entry.Value.pw | Where-Object { $_ })
                                if ($pwSpecs.Count -gt 0) {
                                    if (@($pwSpecs | Where-Object { $_ -notmatch '^tests/(?:[A-Za-z0-9_.-]+/)*[A-Za-z0-9_.-]+[.]spec[.]ts$' }).Count -gt 0) {
                                        throw "Invalid scoped Playwright UI selectors for $key"
                                    }
                                    if ($env:CI_FE_PREP_DONE -ne 'true') {
                                        $feFailed = $true
                                        $failureNotes += "Scoped Playwright UI blocked for ${key}: frontend dependencies/Chromium were not prepared."
                                    } elseif (-not (Ensure-CiVitePort5178)) {
                                        $feFailed = $true
                                        $failureNotes += "Scoped Playwright UI blocked for ${key}: port 5178 is already in use."
                                    } else {
                                        Write-Host ("Running scoped Playwright UI tests for ${key}: " + ($pwSpecs -join ', '))
                                        $specArgs = ($pwSpecs | ForEach-Object { '"' + $_ + '"' }) -join ' '
                                        $pwCmd = 'set "E2E_PORT=5178" && set "E2E_REPORT_FILE=../target/ci-jira-scoped/pw-reports/TEST-' + $key + '.xml" && set "API_PROXY_TARGET=http://127.0.0.1:9" && npx.cmd --no-install playwright test ' + $specArgs + ' > "../target/ci-jira-scoped/pw-' + $key + '.log" 2>&1'
                                        Push-Location 'web-demo'
                                        try {
                                            & cmd.exe /d /c $pwCmd
                                            $code = $LASTEXITCODE
                                        } finally {
                                            Pop-Location
                                        }
                                        Write-Host "Scoped Playwright UI exit code for ${key}: $code"
                                        if ($code -ne 0) {
                                            $feFailed = $true
                                            $failureNotes += "Scoped Playwright UI failed for $key (exit code $code)"
                                            if (Test-Path -LiteralPath "$root/pw-$key.log") {
                                                Get-Content -LiteralPath "$root/pw-$key.log" -Tail 40 | ForEach-Object { Write-Host $_ }
                                            }
                                        }
                                    }
                                }

                                $pwUnitSpecs = @($entry.Value.pwUnit | Where-Object { $_ })
                                if ($pwUnitSpecs.Count -gt 0) {
                                    if (@($pwUnitSpecs | Where-Object { $_ -notmatch '^tests/unit/(?:[A-Za-z0-9_.-]+/)*[A-Za-z0-9_.-]+[.]spec[.]ts$' }).Count -gt 0) {
                                        throw "Invalid scoped Playwright unit selectors for $key"
                                    }
                                    if ($env:CI_FE_PREP_DONE -ne 'true') {
                                        $feFailed = $true
                                        $failureNotes += "Scoped Playwright Unit blocked for ${key}: frontend dependencies were not prepared."
                                    } else {
                                        Write-Host ("Running scoped Playwright Unit tests for ${key}: " + ($pwUnitSpecs -join ', '))
                                        $specArgs = ($pwUnitSpecs | ForEach-Object { '"' + $_ + '"' }) -join ' '
                                        $pwuCmd = 'set "PLAYWRIGHT_JUNIT_OUTPUT_FILE=../target/ci-jira-scoped/pw-unit-reports/TEST-' + $key + '.xml" && npx.cmd --no-install playwright test --config playwright.unit.config.ts --reporter=list,junit ' + $specArgs + ' > "../target/ci-jira-scoped/pw-unit-' + $key + '.log" 2>&1'
                                        Push-Location 'web-demo'
                                        try {
                                            & cmd.exe /d /c $pwuCmd
                                            $code = $LASTEXITCODE
                                        } finally {
                                            Pop-Location
                                        }
                                        Write-Host "Scoped Playwright Unit exit code for ${key}: $code"
                                        if ($code -ne 0) {
                                            $feFailed = $true
                                            $failureNotes += "Scoped Playwright Unit failed for $key (exit code $code)"
                                            if (Test-Path -LiteralPath "$root/pw-unit-$key.log") {
                                                Get-Content -LiteralPath "$root/pw-unit-$key.log" -Tail 40 | ForEach-Object { Write-Host $_ }
                                            }
                                        }
                                    }
                                }
                            }

                            $settings = New-Object System.Xml.XmlReaderSettings
                            $settings.DtdProcessing = [System.Xml.DtdProcessing]::Prohibit
                            $settings.XmlResolver = $null
                            function Test-XmlPass([string]$path, [bool]$allowVisualSkip) {
                                $report = Get-Item -LiteralPath $path -ErrorAction SilentlyContinue
                                if (-not $report) { return $false }
                                try {
                                    $xml = New-Object System.Xml.XmlDocument
                                    $xml.XmlResolver = $null
                                    $reader = [System.Xml.XmlReader]::Create($report.FullName, $settings)
                                    try { $xml.Load($reader) } finally { $reader.Dispose() }
                                    $cases = @($xml.SelectNodes("//*[local-name()='testcase']"))
                                    if ($cases.Count -eq 0) { return $false }
                                    $passedCases = 0
                                    foreach ($case in $cases) {
                                        if ($null -ne $case.SelectSingleNode("./*[local-name()='failure' or local-name()='error']")) { return $false }
                                        $skip = $case.SelectSingleNode("./*[local-name()='skipped']")
                                        if ($null -ne $skip) {
                                            $skipText = [string]$skip.GetAttribute('message') + ' ' + [string]$skip.InnerText
                                            if (-not $allowVisualSkip -or $skipText -notmatch 'Visual capture opt-in') { return $false }
                                        } else {
                                            $passedCases++
                                        }
                                    }
                                    return ($passedCases -gt 0)
                                } catch {
                                    return $false
                                }
                            }

                            $passed = @()
                            $suitesByKey = [ordered]@{}
                            foreach ($entry in $entries) {
                                $key = $entry.Name
                                $ok = $true
                                $keySuites = @()
                                $uList = @($entry.Value.unit | Where-Object { $_ })
                                $iList = @($entry.Value.it | Where-Object { $_ })
                                $pList = @($entry.Value.pw | Where-Object { $_ })
                                $puList = @($entry.Value.pwUnit | Where-Object { $_ })
                                if ($uList.Count -gt 0) {
                                    $keySuites += 'UNIT'
                                    foreach ($class in $uList) {
                                        if (-not (Test-XmlPass "$unitReports/TEST-$class.xml" $false)) { $ok = $false }
                                    }
                                }
                                if ($iList.Count -gt 0) {
                                    $keySuites += 'IT'
                                    foreach ($class in $iList) {
                                        if (-not (Test-XmlPass "$itReports/TEST-$class.xml" $false)) { $ok = $false }
                                    }
                                }
                                if ($pList.Count -gt 0) {
                                    $keySuites += 'PW'
                                    if (-not (Test-XmlPass "$pwReports/TEST-$key.xml" $true)) { $ok = $false }
                                }
                                if ($puList.Count -gt 0) {
                                    $keySuites += 'PW_UNIT'
                                    if (-not (Test-XmlPass "$pwUnitReports/TEST-$key.xml" $false)) { $ok = $false }
                                }
                                if ($keySuites.Count -eq 0) { $ok = $false }
                                $suitesByKey[$key] = @($keySuites)
                                if ($ok) { $passed += $key }
                            }
                            @{
                                sha = $env:CI_CHECKOUT_SHA
                                passed = @($passed)
                                expected = @($entries | ForEach-Object { $_.Name })
                                suitesByKey = $suitesByKey
                                beFailed = $beFailed
                                feFailed = $feFailed
                                notes = @($failureNotes)
                            } | ConvertTo-Json -Depth 6 | Set-Content -Encoding UTF8 "$root/proof.json"
                            if ($beFailed -or $feFailed -or $passed.Count -ne $entries.Count) {
                                $reason = if ($failureNotes.Count -gt 0) { $failureNotes -join '; ' } else { 'Missing, skipped or non-PASS scoped Jira QA evidence' }
                                throw $reason
                            }
                            Write-Host ('Verified Scoped Jira QA keys: ' + ($passed -join ','))
                        ''')
                    }
                    if (fileExists('target/ci-jira-scoped/proof.json')) {
                        def proofLines = powershell(returnStdout: true, script: '''
                            $ErrorActionPreference = 'Stop'
                            $p = Get-Content -Raw -LiteralPath 'target/ci-jira-scoped/proof.json' | ConvertFrom-Json
                            if ($p.sha -ne $env:CI_CHECKOUT_SHA) { throw 'Scoped proof SHA mismatch' }
                            Write-Output ('passed=' + (@($p.passed | Where-Object { $_ }) -join ','))
                            Write-Output ('beFailed=' + ([bool]$p.beFailed).ToString().ToLowerInvariant())
                            Write-Output ('feFailed=' + ([bool]$p.feFailed).ToString().ToLowerInvariant())
                        ''').trim().readLines()
                        if (proofLines.size() == 3 && proofLines[0].startsWith('passed=')) {
                            env.CI_SCOPED_PASS_KEYS = proofLines[0].substring(7)
                            if (proofLines[1] == 'beFailed=true' && !env.CI_BE_FAILURE) {
                                env.CI_BE_FAILURE = 'Scoped Jira QA backend/IT tests failed'
                            }
                            if (proofLines[2] == 'feFailed=true' && !env.CI_FE_FAILURE) {
                                env.CI_FE_FAILURE = 'Scoped Jira QA Playwright tests failed'
                            }
                        }
                    }
                    echo ('Verified Scoped Jira QA keys: ' + (env.CI_SCOPED_PASS_KEYS ?: '(none)'))
                }
            }
        }

        stage('FULL - Core platform verification (GitHub Actions)') {
            when { expression { env.CI_TEST_MODE == 'FULL' } }
            steps {
                script {
                    env.CI_STAGE = 'FULL GitHub Actions verification'
                    // Read-only status check. Never send Jira credentials to GitHub.
                    // The push workflow already executes the complete test matrix.
                    // Keep V5 JUnit files intact; store separate provenance/evidence.
                    timeout(time: 46, unit: 'MINUTES') {
                        powershell '''
                            $ErrorActionPreference = 'Stop'
                            $repo = 'NguyenThanhTiep/utbridora'
                            $sha = [string]$env:CI_CHECKOUT_SHA
                            $branch = [string]$env:BRANCH_NAME
                            $evidence = 'target/ci-github-full.json'
                            New-Item -ItemType Directory -Path 'target' -Force | Out-Null
                            $expected = @('contracts','fast','integration (1)','integration (2)','integration (3)','integration (4)','integration (5)','verify')
                            $proof = [ordered]@{
                                mode = 'FULL'
                                pinned = ($env:CI_PINNED -eq 'true')
                                requestedSha = [string]$env:CI_TARGET_SHA
                                classification = 'WAITING'
                                repository = $repo
                                workflow = 'verify.yml'
                                event = 'push'
                                sha = $sha
                                branch = $branch
                                jenkinsBuild = $env:BUILD_NUMBER
                                checkedAtUtc = ''
                                status = 'WAITING'
                                expectedJobs = $expected
                                runId = $null
                                runAttempt = $null
                                runUrl = ''
                                runConclusion = ''
                                jobs = @()
                                reason = ''
                            }
                            function Save-Proof {
                                $proof.checkedAtUtc = [DateTime]::UtcNow.ToString('o')
                                $proof | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath $evidence -Encoding UTF8
                            }
                            function Get-GitHub([string]$path) {
                                Invoke-RestMethod -Uri ('https://api.github.com/repos/' + $repo + $path) -Method Get -Headers @{
                                    'Accept' = 'application/vnd.github+json'
                                    'X-GitHub-Api-Version' = '2022-11-28'
                                    'User-Agent' = 'UTBridora-Jenkins-V6.4'
                                } -TimeoutSec 30 -MaximumRedirection 0 -ErrorAction Stop
                            }
                            try {
                                $head = (git rev-parse HEAD | Out-String).Trim()
                                if ($LASTEXITCODE -ne 0 -or $sha -notmatch '^[a-f0-9]{40}$' -or $head -ne $sha -or -not $branch) {
                                    throw 'Cannot verify the checked-out commit/branch.'
                                }
                                # Prevent a fork/other repository from satisfying the gate.
                                $remote = (git config --get remote.origin.url | Out-String).Trim()
                                if ($LASTEXITCODE -ne 0 -or $remote -notmatch '^(https://github[.]com/|git@github[.]com:|ssh://git@github[.]com/)NguyenThanhTiep/utbridora([.]git)?/?$') {
                                    throw 'FULL gate is configured only for the UTBridora GitHub origin.'
                                }
                                if (-not (Test-Path -LiteralPath '.github/workflows/verify.yml')) {
                                    throw 'Expected workflow verify.yml missing in this checkout.'
                                }
                                $query = '/actions/workflows/verify.yml/runs?event=push&per_page=20&head_sha=' + $sha + '&branch=' + [Uri]::EscapeDataString($branch)
                                $deadline = [DateTime]::UtcNow.AddMinutes(44)
                                Save-Proof
                                while ([DateTime]::UtcNow -lt $deadline) {
                                    $response = Get-GitHub $query
                                    $runs = @($response.workflow_runs | Where-Object {
                                        $_.head_sha -eq $sha -and $_.head_branch -eq $branch -and
                                        $_.event -eq 'push' -and $_.head_repository.full_name -eq $repo
                                    } | Sort-Object run_number -Descending)
                                    if ($runs.Count -gt 0) {
                                        $run = $runs[0]
                                        $proof.runId = $run.id
                                        $proof.runAttempt = $run.run_attempt
                                        $proof.runUrl = 'https://github.com/' + $repo + '/actions/runs/' + $run.id
                                        $proof.runConclusion = [string]$run.conclusion
                                        Write-Host ('GitHub workflow run ' + $run.id + ', attempt ' + $run.run_attempt + ': ' + $run.status + ' ' + $run.conclusion)
                                        Save-Proof
                                        if ($run.status -eq 'completed') {
                                            $jobResponse = Get-GitHub ('/actions/runs/' + $run.id + '/jobs?filter=latest&per_page=100')
                                            $jobs = @($jobResponse.jobs | Where-Object { $_ -and $_.run_id -eq $run.id -and $_.head_sha -eq $sha })
                                            $proof.jobs = @($jobs | ForEach-Object {
                                                [ordered]@{
                                                    name = [string]$_.name
                                                    status = [string]$_.status
                                                    conclusion = [string]$_.conclusion
                                                    url = ('https://github.com/' + $repo + '/actions/runs/' + $run.id + '/job/' + $_.id)
                                                }
                                            })
                                            foreach ($job in $proof.jobs) {
                                                Write-Host ('  ' + $job.name + ': ' + $job.status + ' / ' + $job.conclusion + ' - ' + $job.url)
                                            }
                                            Save-Proof
                                            # Re-read latest run state to avoid accepting a run that began
                                            # another attempt while job results were being collected.
                                            $latest = Get-GitHub ('/actions/runs/' + $run.id)
                                            if ($latest.run_attempt -ne $run.run_attempt -or $latest.status -ne 'completed') {
                                                Write-Host 'GitHub workflow was rerun during verification; checking again.'
                                            } else {
                                                $missing = @($expected | Where-Object {
                                                    $name = $_
                                                    @($jobs | Where-Object { $_.name -ceq $name }).Count -ne 1
                                                })
                                                $bad = @($jobs | Where-Object { $_.status -ne 'completed' -or $_.conclusion -ne 'success' })
                                                if ($latest.head_sha -ne $sha -or $latest.conclusion -ne 'success' -or
                                                    $run.conclusion -ne 'success' -or $missing.Count -gt 0 -or
                                                    $bad.Count -gt 0 -or $jobResponse.total_count -ne $jobs.Count) {
                                                    if ($latest.conclusion -eq 'failure' -or @($bad | Where-Object { $_.conclusion -in @('failure','timed_out','action_required') }).Count -gt 0) {
                                                        $proof.classification = 'CHECK_FAILED'
                                                    } elseif ($latest.conclusion -eq 'cancelled' -or $run.conclusion -eq 'cancelled' -or
                                                        @($bad | Where-Object { $_.conclusion -eq 'cancelled' }).Count -gt 0) {
                                                        $proof.classification = 'CANCELLED'
                                                    } else {
                                                        $proof.classification = 'INCOMPLETE_OR_INVENTORY'
                                                    }
                                                    $proof.reason = 'GitHub verification not qualified: ' + $proof.classification + '. See exact SHA and job links.'
                                                    throw $proof.reason
                                                }
                                                $proof.status = 'PASS'
                                                $proof.classification = 'PASS'
                                                $proof.reason = 'All eight required jobs and every returned job succeeded for checkout SHA.'
                                                Save-Proof
                                                Write-Host ('FULL GitHub verification PASS: ' + $sha + ' ' + $proof.runUrl)
                                                exit 0
                                            }
                                        }
                                    } else {
                                        Write-Host ('Waiting for verify.yml push run: ' + $sha)
                                    }
                                    Start-Sleep -Seconds 120
                                }
                                throw 'No completed matching GitHub workflow within the FULL gate deadline.'
                            } catch {
                                $proof.status = 'NOT_PASSED'
                                if ($proof.classification -eq 'WAITING') { $proof.classification = 'BLOCKED_API_OR_TIMEOUT' }
                                if (-not $proof.reason) {
                                    # Do not expose response bodies or environment details in evidence.
                                    $proof.reason = 'GitHub verification not qualified; see status and job links. API access, timeout, or workflow checks may be the cause.'
                                }
                                Save-Proof
                                Write-Host ('FULL verification blocked/failed: ' + $_.Exception.Message)
                                Write-Host 'GitHub CI failure alone does not identify a product defect. No automatic Bug from the gate.'
                                exit 1
                            }
                        '''
                    }
                    env.CI_FULL_PASS = 'true'
                }
            }
        }

    }

    post {
        always {
            script {
                if (env.CI_CHECKOUT_DONE == 'true') {
                    try {
                        powershell(vitePortGuardScript() + '''
                            $ErrorActionPreference = 'Stop'
                            if (-not (Ensure-CiVitePort5178)) {
                                Write-Host 'Vite guard: end-of-build cleanup left unidentified port owner untouched.'
                            }
                        ''')
                    } catch (Exception e) {
                        echo 'Vite guard: end-of-build cleanup unavailable; test evidence remains unchanged.'
                    }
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
                    if (env.CI_QA05_KEYS) {
                        catchError(buildResult: 'FAILURE') {
                            junit testResults: 'target/ci-qa05-failsafe/TEST-*.xml',
                                  skipPublishingChecks: true
                        }
                        catchError(buildResult: 'FAILURE') {
                            junit testResults: 'target/ci-qa05-playwright/TEST-placement-week4.xml',
                                  skipPublishingChecks: true
                        }
                        archiveArtifacts artifacts: 'ci-qa05-placement-backend.log,web-demo/ci-placement-playwright.log,target/ci-qa05-failsafe/TEST-*.xml,target/ci-qa05-playwright/TEST-placement-week4.xml,web-demo/test-results/TEST-placement-week4/**',
                                         allowEmptyArchive: true
                    }
                    archiveArtifacts artifacts: 'web-demo/test-results/codecept/*.failed.png',
                                     allowEmptyArchive: true
                    if (fileExists('target/ci-jira-scoped/plan.json')) {
                        catchError(buildResult: 'FAILURE') {
                            junit testResults: 'target/ci-jira-scoped/*-reports/TEST-*.xml',
                                  allowEmptyResults: true,
                                  skipPublishingChecks: true
                        }
                        archiveArtifacts artifacts: 'target/ci-jira-scoped/**', allowEmptyArchive: true
                    }
                    if (env.CI_TEST_MODE == 'FULL') {
                        archiveArtifacts artifacts: 'target/ci-github-full.json', allowEmptyArchive: true
                    }
                }

                // Send PASS only for keys with reviewed scope and complete PASS reports.
                // A passing scoped key can still complete independently when Basic (and FULL if selected) passed,
                // even if another unrelated key failed its own scoped suite in the same build.
                if (env.CI_JIRA_PRIMARY == 'true' && env.CI_CHECKOUT_DONE == 'true') {
                    def basicKeys = env.CI_JIRA_BASIC_KEYS.tokenize(',')
                    def freelanceKeys = env.CI_JIRA_FL_KEYS.tokenize(',')
                    def qa05KeysList = (env.CI_QA05_KEYS ?: '').tokenize(',')
                    def scopedKeys = (env.CI_SCOPED_KEYS ?: '').tokenize(',')
                    def scopedPassed = (env.CI_SCOPED_PASS_KEYS ?: '').tokenize(',')
                    def baseGatePassed = (env.CI_BASIC_PASS == 'true' && (env.CI_TEST_MODE != 'FULL' || env.CI_FULL_PASS == 'true'))

                    def passedLegacyKeys = []
                    def qaKeys = []
                    if (baseGatePassed) {
                        for (String key : (basicKeys + freelanceKeys).unique()) {
                            if ((!basicKeys.contains(key) || env.CI_BASIC_PASS == 'true') &&
                                (!freelanceKeys.contains(key) || env.CI_FL_PASS == 'true') &&
                                (!qa05KeysList.contains(key) || env.CI_QA05_PASS == 'true') &&
                                (!scopedKeys.contains(key) || scopedPassed.contains(key))) {
                                passedLegacyKeys.add(key)
                            }
                        }
                        qaKeys = (passedLegacyKeys + scopedPassed).unique().findAll { key ->
                            (!scopedKeys.contains(key) || scopedPassed.contains(key)) &&
                            (!freelanceKeys.contains(key) || env.CI_FL_PASS == 'true') &&
                            (!qa05KeysList.contains(key) || env.CI_QA05_PASS == 'true')
                        }
                        echo "Jira successful retest eligible keys: ${passedLegacyKeys.join(',') ?: '(none)'}"
                        echo ('QA PASS webhook eligible keys: ' + (qaKeys.join(',') ?: '(none)'))
                    }

                    def failedKeys = []
                    if (currentBuild.currentResult in ['FAILURE', 'UNSTABLE']) {
                        failedKeys = env.CI_JIRA_KEYS.tokenize(',').findAll { !qaKeys.contains(it) }
                    }
                    def keys = (currentBuild.currentResult == 'SUCCESS') ? passedLegacyKeys : failedKeys
                    def commentKeys = (qaKeys + failedKeys).unique()

                    // V6.3: a separate task-only flow; never remove the old Bug label gate.
                    if (baseGatePassed && qaKeys) {
                        if (env.UTBRIDORA_JIRA_QA_AUTOCLOSE == 'true') {
                            withEnv(['CI_QA_PASS_KEYS=' + qaKeys.join(',')]) {
                                try {
                                    withQaAutomation {
                                        powershell '''
                                            $ErrorActionPreference = 'Stop'
                                            $errors = 0
                                            $scopedProof = $null
                                            if (Test-Path -LiteralPath 'target/ci-jira-scoped/proof.json') {
                                                $scopedProof = Get-Content -Raw -LiteralPath 'target/ci-jira-scoped/proof.json' | ConvertFrom-Json
                                            }
                                            foreach ($key in @($env:CI_QA_PASS_KEYS -split ',')) {
                                                if ($key -notmatch '^UCCT-[0-9]+$') { throw 'Invalid QA PASS key' }
                                                $suites = @()
                                                if (($env:CI_JIRA_BASIC_KEYS -split ',') -contains $key) { $suites += 'BASIC' }
                                                if (($env:CI_JIRA_FL_KEYS -split ',') -contains $key) { $suites += 'FREELANCE' }
                                                if (($env:CI_QA05_KEYS -split ',') -contains $key) { $suites += 'QA05' }
                                                if (($env:CI_SCOPED_PASS_KEYS -split ',') -contains $key) {
                                                    $scopedSuites = @()
                                                    if ($null -ne $scopedProof -and $null -ne $scopedProof.suitesByKey -and $null -ne $scopedProof.suitesByKey.$key) {
                                                        $scopedSuites = @($scopedProof.suitesByKey.$key | Where-Object { $_ })
                                                    }
                                                    if ($scopedSuites.Count -gt 0) { $suites += $scopedSuites } else { $suites += 'SCOPED' }
                                                }
                                                $suites = @($suites | Select-Object -Unique)
                                                if ($suites.Count -eq 0) { throw 'Missing QA PASS suite' }
                                                $body = @{
                                                    issueKey = $key; outcome = 'TEST_PASSED'; failureCount = 0
                                                    summary = 'QA test suites passed'; errorSummary = ''
                                                    branch = $env:BRANCH_NAME; commit = $env:CI_CHECKOUT_SHA
                                                    event = 'qa-test-passed'; result = 'PASS'; jiraTask = $key
                                                    jobName = $env:JOB_NAME; buildNumber = $env:BUILD_NUMBER
                                                    buildUrl = $env:BUILD_URL; branchName = $env:BRANCH_NAME
                                                    commitSha = $env:CI_CHECKOUT_SHA; suite = ($suites -join ',')
                                                    mode = $env:CI_TEST_MODE
                                                } | ConvertTo-Json -Compress
                                                try {
                                                    $headers = @{}
                                                    $headers[$env:JIRA_WEBHOOK_HEADER] = $env:JIRA_WEBHOOK_SECRET
                                                    $response = Invoke-WebRequest -Uri $env:JIRA_WEBHOOK_URL -Method Post -Headers $headers -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes($body)) -UseBasicParsing -TimeoutSec 120 -MaximumRedirection 0
                                                    if ($env:CI_AUTOMATION_MODE -eq 'LEGACY') {
                                                        Write-Host "QA PASS webhook accepted for $key; verify Jira audit log"
                                                    } else {
                                                        Write-Host "Python Bridge QA PASS $key : $($response.Content)"
                                                    }
                                                } catch {
                                                    $errors++
                                                    Write-Host "QA PASS webhook delivery failed for $key (credentials/network/configuration)"
                                                }
                                            }
                                            if ($errors -gt 0) { exit 1 }
                                        '''
                                    }
                                } catch (Exception e) {
                                    echo 'Warning: QA PASS publication incomplete; check Python log (Bridge) or Jira audit log (LEGACY), mode and credentials.'
                                }
                            }
                        } else {
                            echo 'QA auto-close disabled; set UTBRIDORA_JIRA_QA_AUTOCLOSE=true on primary controller to enable PASS publication.'
                        }
                    }
                    // Built-in success rule is mirrored only for the original verified legacy
                    // build-info keys; the Python rule also requires ci-auto-close + active status.
                    // Do not send broadly detected keys or open-scan backlog to this rule.
                    if (env.CI_AUTOMATION_MODE != 'LEGACY' && keys &&
                        env.CI_OPEN_SCAN != 'true' && currentBuild.currentResult == 'SUCCESS' &&
                        (env.JOB_NAME ?: '').tokenize('/').contains('UTBridora-CI-CD-Auto')) {
                        try {
                            withEnv(['CI_BRIDGE_BUILD_KEYS=' + keys.join(',')]) {
                                withBridgeWebhook('build-success') {
                                    powershell '''
                                        $ErrorActionPreference = 'Stop'
                                        $keys = @($env:CI_BRIDGE_BUILD_KEYS -split ',' | Where-Object { $_ } | Select-Object -Unique)
                                        if (@($keys | Where-Object { $_ -notmatch '^UCCT-[0-9]+$' }).Count -gt 0) { throw 'Invalid build key' }
                                        # The multibranch child JOB_NAME contains a branch suffix;
                                        # the Jira Automation trigger matches the parent job name.
                                        $body = @{
                                            jobName='UTBridora-CI-CD-Auto'; status='SUCCESS'; issueKeys=$keys
                                            buildNumber=$env:BUILD_NUMBER; commitSha=$env:CI_CHECKOUT_SHA
                                            branchName=$env:BRANCH_NAME; sourceJob=$env:JOB_NAME; buildUrl=$env:BUILD_URL
                                        } | ConvertTo-Json -Compress -Depth 5
                                        $response = Invoke-RestMethod -Uri $env:JIRA_WEBHOOK_URL -Method Post -Headers @{ 'X-Automation-Secret' = $env:JIRA_WEBHOOK_SECRET } -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes($body)) -UseBasicParsing -TimeoutSec 120 -MaximumRedirection 0
                                        Write-Host ('Python Bridge build-success: ' + ($response | ConvertTo-Json -Compress -Depth 6))
                                    '''
                                }
                            }
                        } catch (Exception e) {
                            echo 'Warning: Python Bridge build-success delivery failed; check Bridge log, job name, mode and credentials.'
                        }
                    } else if (env.CI_AUTOMATION_MODE != 'LEGACY') {
                        echo 'Bridge build-success skipped: no verified legacy keys, unsuccessful/open-scan build, or parent job name differs.'
                    }

                    if (env.CI_AUTOMATION_MODE == 'BRIDGE_DRY_RUN') {
                        echo 'Bridge DRY RUN: native Jira build-info suppressed.'
                    } else if (keys && env.CI_OPEN_SCAN == 'true' && currentBuild.currentResult == 'SUCCESS') {
                        // The legacy plugin can infer extra commit keys. Backlog auto-close
                        // uses only the explicit per-key PASS webhook.
                        echo 'Open Jira scan: legacy successful build-info omitted; use scoped PASS webhook.'
                    } else if (keys) {
                        try {
                            jiraSendBuildInfo(site: 'ut-team-mwffa3g4.atlassian.net', branch: keys.join('/'))
                        } catch (Exception e) {
                            echo 'Warning: Jira build-info delivery failed; check existing plugin configuration.'
                        }
                    } else {
                        echo 'No eligible legacy build-info keys.'
                    }
                    // Khoi's direct REST comments are optional: missing REST credentials
                    // must never block build-info, QA PASS, or the failure webhook.
                    if (commentKeys && env.CI_AUTOMATION_MODE != 'BRIDGE_DRY_RUN') {
                        env.CI_FINAL_STATUS = currentBuild.currentResult
                        try {
                            withEnv([
                                'CI_JIRA_REPORT_KEYS=' + commentKeys.join(','),
                                'CI_QA_PASS_REPORT_KEYS=' + qaKeys.join(',')
                            ]) {
                            withCredentials([usernamePassword(
                                credentialsId: 'jira-api',
                                usernameVariable: 'JIRA_API_USER',
                                passwordVariable: 'JIRA_API_TOKEN'
                            )]) {
                                powershell '''
                                    $ErrorActionPreference = 'Stop'
                                    $baseUrl = 'https://ut-team-mwffa3g4.atlassian.net'
                                    if ($env:JIRA_BASE_URL -and ([string]$env:JIRA_BASE_URL).TrimEnd('/') -ne $baseUrl) { throw 'JIRA_BASE_URL does not match the configured Jira site' }
                                    $authBytes = [Text.Encoding]::UTF8.GetBytes(("{0}:{1}" -f $env:JIRA_API_USER, $env:JIRA_API_TOKEN))
                                    $authHeader = [Convert]::ToBase64String($authBytes)
                                    $scopedProof = $null
                                    if (Test-Path -LiteralPath 'target/ci-jira-scoped/proof.json') {
                                        $scopedProof = Get-Content -Raw -LiteralPath 'target/ci-jira-scoped/proof.json' | ConvertFrom-Json
                                    }
                                    $passReportKeys = @($env:CI_QA_PASS_REPORT_KEYS -split ',' | Where-Object { $_ })
                                    foreach ($key in @($env:CI_JIRA_REPORT_KEYS -split ',' | Where-Object { $_ })) {
                                        if ($key -notmatch '^UCCT-[0-9]+$') { throw 'Invalid Jira report key' }
                                        $suites = @()
                                        if (($env:CI_JIRA_BASIC_KEYS -split ',') -contains $key) { $suites += 'BASIC' }
                                        if (($env:CI_JIRA_FL_KEYS -split ',') -contains $key) { $suites += 'FREELANCE' }
                                        if (($env:CI_QA05_KEYS -split ',') -contains $key) { $suites += 'QA05 Placement' }
                                        if (($env:CI_SCOPED_KEYS -split ',') -contains $key) {
                                            $scopedSuites = @()
                                            if ($null -ne $scopedProof -and $null -ne $scopedProof.suitesByKey -and $null -ne $scopedProof.suitesByKey.$key) {
                                                $scopedSuites = @($scopedProof.suitesByKey.$key | Where-Object { $_ })
                                            }
                                            if ($scopedSuites.Count -gt 0) { $suites += $scopedSuites } else { $suites += 'SCOPED' }
                                        }
                                        $suites = @($suites | Select-Object -Unique)
                                        $resultText = if ($passReportKeys -contains $key) {
                                            'PASS'
                                        } elseif (($env:CI_SCOPED_KEYS -split ',') -contains $key) {
                                            if ($null -eq $scopedProof -or $scopedProof.sha -ne $env:CI_CHECKOUT_SHA -or $scopedProof.expected -notcontains $key) {
                                                'BLOCKED (missing current scoped report)'
                                            } elseif ($scopedProof.passed -contains $key) {
                                                'BLOCKED (scoped tests passed, required gates incomplete)'
                                            } else {
                                                'Scoped tests failed or incomplete (see target/ci-jira-scoped/proof.json)'
                                            }
                                        } elseif ($env:CI_FINAL_STATUS -eq 'SUCCESS') { 'PASS' } else { [string]$env:CI_FINAL_STATUS }
                                        $commit = if ($env:CI_CHECKOUT_SHA) { $env:CI_CHECKOUT_SHA } else { $env:GIT_COMMIT }
                                        $summary = "Jenkins result: $resultText. Suites: $($suites -join ', ')"
                                        $content = @(
                                            @{ type = 'paragraph'; content = @(@{ type = 'text'; text = $summary }) },
                                            @{ type = 'paragraph'; content = @(@{ type = 'text'; text = "Branch: $($env:BRANCH_NAME); commit: $commit" }) },
                                            @{ type = 'paragraph'; content = @(@{ type = 'text'; text = "Build: $($env:BUILD_URL)" }) }
                                        )
                                        $body = @{ body = @{ type = 'doc'; version = 1; content = $content } } | ConvertTo-Json -Compress -Depth 8
                                        $null = Invoke-RestMethod -Uri "$baseUrl/rest/api/3/issue/$key/comment" -Method Post -Headers @{
                                            Authorization = "Basic $authHeader"
                                            Accept = 'application/json'
                                        } -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes($body)) -UseBasicParsing -TimeoutSec 30 -MaximumRedirection 0
                                        Write-Host "Jira $resultText build comment added to $key"
                                    }
                                '''
                                }
                            }
                        } catch (Exception e) {
                            echo 'Optional Jira REST comment skipped or failed; existing webhook and build-info remain independent.'
                        }
                    }
                } else {
                    echo 'Jira publication disabled on this controller/branch.'
                }
            }
        }

        unsuccessful {
            script {
                // Only identified Jira work items may generate new Bugs.
                // Branch selection is configured once in the Multibranch job.
                if (env.CI_JIRA_PRIMARY == 'true' && (env.JIRA_ISSUE_KEY || env.CI_FL_APPROVED == 'true' || env.CI_SCOPED_KEYS) &&
                    env.CI_CHECKOUT_DONE == 'true' &&
                    !(env.CI_TEST_MODE == 'FULL' && env.CI_BASIC_PASS == 'true' &&
                      env.CI_FL_PASS == 'true' && env.CI_FULL_PASS != 'true') &&
                    (currentBuild.currentResult in ['FAILURE', 'UNSTABLE'])) {

                    env.CI_FINAL_STATUS = currentBuild.currentResult
                    echo 'Build/test unsuccessful - Checking failed test cases for Jira reporting'

                    withFailureAutomation {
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
                                                $rawFailureType = [string]$failure.GetAttribute('type')
                                                $rawFailureText = $rawFailureType + ' ' + [string]$failure.GetAttribute('message') + ' ' + [string]$failure.InnerText
                                                $isPlaywrightExpect = ($rawFailureText -match '(?i)expect[(][^)]*[)][.]')
                                                $isKnownAssertion = ($rawFailureText -match '(?i)Assertion(?:Failed)?Error|ComparisonFailure|AssertionError') -or $isPlaywrightExpect
                                                $isInfraOrSetup = ($rawFailureText -match '(?i)fixture|\\[DEMO\\]|intentional QA|no product defect|beforeAll|beforeEach|afterAll|afterEach|testcontainers|docker engine|connection refused|browser.*(closed|crash)|Test timeout of [0-9]+ms|harness timed out')
                                                if (-not $isPlaywrightExpect -and ($rawFailureText -match '(?i)timed out|timeout')) {
                                                    $isInfraOrSetup = $true
                                                }
                                                if ($failure.LocalName -ne 'failure' -or -not $isKnownAssertion -or $isInfraOrSetup) {
                                                    $warnings += "[$module] Non-assertion or setup-like failure held for manual review."
                                                    continue
                                                }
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
                            $reportParentKey = [string]$env:JIRA_ISSUE_KEY
                            if ($env:CI_CHECKOUT_DONE -eq 'true') {
                                $includeBasicForParent = ($env:CI_OPEN_SCAN -ne 'true') -or (($env:CI_JIRA_BASIC_KEYS -split ',') -contains $reportParentKey)
                                if ($includeBasicForParent) {
                                    $beFiles = @(Get-ChildItem -Path 'target/surefire-reports/TEST-vn.utbridora.auth.*Basic*Test.xml' -File -ErrorAction SilentlyContinue)
                                    $feFiles = @(Get-Item -LiteralPath 'web-demo/test-results/codecept/junit.xml' -ErrorAction SilentlyContinue)
                                }
                                # QA05 results must not be assigned to an unrelated Jira task.
                                $qa05Parent = ($reportParentKey -in @('UCCT-53','UCCT-54','UCCT-55')) -and
                                    (($env:CI_QA05_KEYS -split ',') -contains $reportParentKey)
                                if ($qa05Parent) {
                                    $beFiles += @(Get-ChildItem -Path 'target/ci-qa05-failsafe/TEST-*.xml' -File -ErrorAction SilentlyContinue)
                                    $feFiles += @(Get-Item -LiteralPath 'target/ci-qa05-playwright/TEST-placement-week4.xml' -ErrorAction SilentlyContinue)
                                }
                                # Scoped Jira QA results belong strictly to their planned Jira parent.
                                if ($reportParentKey -and (Test-Path -LiteralPath 'target/ci-jira-scoped/plan.json')) {
                                    try {
                                        $scopedPlan = Get-Content -Raw -LiteralPath 'target/ci-jira-scoped/plan.json' | ConvertFrom-Json
                                        if ($scopedPlan.sha -eq $env:CI_CHECKOUT_SHA -and $null -ne $scopedPlan.issues -and $null -ne $scopedPlan.issues.$reportParentKey) {
                                            $scopedEntry = $scopedPlan.issues.$reportParentKey
                                            foreach ($cls in @($scopedEntry.unit | Where-Object { $_ })) {
                                                $beFiles += @(Get-Item -LiteralPath ("target/ci-jira-scoped/unit-reports/TEST-$cls.xml") -ErrorAction SilentlyContinue)
                                            }
                                            foreach ($cls in @($scopedEntry.it | Where-Object { $_ })) {
                                                $beFiles += @(Get-Item -LiteralPath ("target/ci-jira-scoped/it-reports/TEST-$cls.xml") -ErrorAction SilentlyContinue)
                                            }
                                            $feFiles += @(Get-Item -LiteralPath ("target/ci-jira-scoped/pw-reports/TEST-$reportParentKey.xml") -ErrorAction SilentlyContinue)
                                            $feFiles += @(Get-Item -LiteralPath ("target/ci-jira-scoped/pw-unit-reports/TEST-$reportParentKey.xml") -ErrorAction SilentlyContinue)
                                        }
                                    } catch {
                                        Write-Host 'Could not load scoped Jira QA plan for failure reporting.'
                                    }
                                }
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
                                    $errorLines += @(Get-LogHints @('ci-backend.log', 'ci-qa05-placement-backend.log', 'target/ci-jira-scoped/unit-maven.log', 'target/ci-jira-scoped/it-maven.log'))
                                }
                            }
                            if ($env:CI_FE_FAILURE) {
                                $errorLines += "Failed step: $env:CI_FE_FAILURE"
                                if ($fe.failed -eq 0 -and $env:CI_CHECKOUT_DONE -eq 'true') {
                                    $errorLines += @(Get-LogHints @(
                                        'web-demo/ci-npm.log',
                                        'web-demo/ci-codecept-install.log',
                                        'web-demo/ci-codecept-test.log',
                                        'web-demo/ci-placement-playwright.log',
                                        ("target/ci-jira-scoped/pw-$reportParentKey.log"),
                                        ("target/ci-jira-scoped/pw-unit-$reportParentKey.log")
                                    ))
                                }
                            }

                            $failedCases = @($be.failures) + @($fe.failures)
                            # Do not attribute unrelated Basic failures to the Freelance handoff task.
                            $reportParent = [string]$env:JIRA_ISSUE_KEY
                            if (-not $reportParent) {
                                $failedCases = @()
                                # Even when multiple Jira keys are in one build (e.g. AUTO_RETEST_OPEN_JIRA or multi-task push),
                                # attribute a failed scoped test strictly to its unique owning Task in plan.json.
                                if ($env:CI_CHECKOUT_DONE -eq 'true' -and (Test-Path -LiteralPath 'target/ci-jira-scoped/plan.json')) {
                                    try {
                                        $multiPlan = Get-Content -Raw -LiteralPath 'target/ci-jira-scoped/plan.json' | ConvertFrom-Json
                                        if ($multiPlan.sha -eq $env:CI_CHECKOUT_SHA -and $null -ne $multiPlan.issues) {
                                            $openBugSet = @($env:CI_OPEN_BUG_KEYS -split ',' | Where-Object { $_ })
                                            $classOwners = @{}
                                            foreach ($p in @($multiPlan.issues.PSObject.Properties)) {
                                                foreach ($cls in (@($p.Value.unit) + @($p.Value.it) | Where-Object { $_ } | Select-Object -Unique)) {
                                                    if (-not $classOwners.ContainsKey($cls)) { $classOwners[$cls] = @() }
                                                    $classOwners[$cls] += $p.Name
                                                }
                                            }
                                            foreach ($p in @($multiPlan.issues.PSObject.Properties)) {
                                                $k = [string]$p.Name
                                                if ($k -notmatch '^UCCT-[0-9]+$' -or $openBugSet -contains $k) { continue }
                                                $kBeFiles = @()
                                                foreach ($cls in @($p.Value.unit | Where-Object { $_ })) {
                                                    if (@($classOwners[$cls]).Count -eq 1) {
                                                        $kBeFiles += @(Get-Item -LiteralPath ("target/ci-jira-scoped/unit-reports/TEST-$cls.xml") -ErrorAction SilentlyContinue)
                                                    }
                                                }
                                                foreach ($cls in @($p.Value.it | Where-Object { $_ })) {
                                                    if (@($classOwners[$cls]).Count -eq 1) {
                                                        $kBeFiles += @(Get-Item -LiteralPath ("target/ci-jira-scoped/it-reports/TEST-$cls.xml") -ErrorAction SilentlyContinue)
                                                    }
                                                }
                                                $kFeFiles = @(
                                                    Get-Item -LiteralPath ("target/ci-jira-scoped/pw-reports/TEST-$k.xml") -ErrorAction SilentlyContinue
                                                    Get-Item -LiteralPath ("target/ci-jira-scoped/pw-unit-reports/TEST-$k.xml") -ErrorAction SilentlyContinue
                                                )
                                                $kBe = Read-JunitReports $kBeFiles 'BACKEND'
                                                $kFe = Read-JunitReports $kFeFiles 'FRONTEND'
                                                foreach ($item in (@($kBe.failures) + @($kFe.failures))) {
                                                    $item['parent'] = $k
                                                    $failedCases += $item
                                                }
                                            }
                                        }
                                    } catch {
                                        Write-Host 'Could not evaluate multi-key scoped failure attribution.'
                                    }
                                }
                            }
                            if ($reportParent -eq 'UCCT-36') { $failedCases = @() }
                            if ($reportParent -eq 'UCCT-35' -or $env:CI_FL_APPROVED -eq 'true') {
                                $reportParent = 'UCCT-35'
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
                                # Environment/build errors are comments on their unique source Task,
                                # never product Bugs. Keep the task comment separate from assertions.
                                if (($env:CI_BE_FAILURE -or $env:CI_FE_FAILURE) -and $reportParent -match '^UCCT-[0-9]+$') {
                                    $warningText = Safe-Text (($errorLines -join $nl)) 3000
                                    New-Item -ItemType Directory -Path 'target' -Force | Out-Null
                                    @{ key = $reportParent; detail = $warningText; buildUrl = $env:BUILD_URL; sha = $env:CI_CHECKOUT_SHA } |
                                        ConvertTo-Json -Depth 5 | Set-Content -Encoding UTF8 -LiteralPath 'target/ci-jira-blocked.json'
                                    Write-Host 'TEST_ERROR/BLOCKED: no product Bug created; diagnostic evidence saved.'
                                } else {
                                    Write-Host 'No identifiable assertion failure or unique Jira task; no automatic Jira Bug sent.'
                                }
                                exit 0
                            }

                            $headers = @{}
                            $headers[$env:JIRA_WEBHOOK_HEADER] = $env:JIRA_WEBHOOK_SECRET

                            # A repeated testcase within one build is reported just once.
                            # Jira Automation handles matching across different Jenkins installations.
                            $sentFingerprints = @{}
                            $sendErrors = 0
                            foreach ($caseFailure in $failedCases) {
                                $caseParent = if ($caseFailure.ContainsKey('parent') -and $caseFailure.parent) { [string]$caseFailure.parent } else { $reportParent }
                                if ($caseParent -notmatch '^UCCT-[0-9]+$') { continue }
                                $fingerprint = [string]$caseFailure.fingerprint
                                # UCCT-314 has one cursor defect. Filter only outgoing Bug candidates.
                                # The original JUnit and build outcome still include SD01, SD02 and SD03.
                                $sdTestName = [string]$caseFailure.testName
                                $sdPrefix = '[BACKEND] vn.utbridora.auth.Qa30ScreeningDelegationIT / '
                                if ($caseParent -eq 'UCCT-314' -or $sdTestName.StartsWith($sdPrefix, [StringComparison]::Ordinal)) {
                                    if ($caseParent -ne 'UCCT-314' -or
                                        $sdTestName -cne ($sdPrefix + 'SD01_advancingMemberCursorKeepsAssignmentsOnFirstPage') -or
                                        $fingerprint -cne '33e5690be728673afa18ac49817e64b8e72e2d2c0b5847126fa7b44b41ecb93f') {
                                        Write-Host 'UCCT-314: Jira Bug candidate held; full JUnit remains available.'
                                        continue
                                    }
                                }
                                $payloadBackend = $be
                                $payloadFrontend = $fe
                                $payloadFailureCount = $failedCases.Count
                                if ($caseParent -eq 'UCCT-314') {
                                    $sdReport = @(Get-Item -LiteralPath 'target/ci-jira-scoped/it-reports/TEST-vn.utbridora.auth.Qa30ScreeningDelegationIT.xml' -ErrorAction SilentlyContinue)
                                    $payloadBackend = Read-JunitReports $sdReport 'BACKEND'
                                    if ($payloadBackend.reports -ne 1 -or $payloadBackend.total -ne 5 -or
                                        @($payloadBackend.failures | Where-Object fingerprint -CEQ $fingerprint).Count -ne 1) {
                                        Write-Host 'UCCT-314: Jira Bug candidate held; scoped JUnit proof is missing or inconsistent.'
                                        continue
                                    }
                                    $payloadFrontend = @{total=0; passed=0; failed=0; skipped=0}
                                    $payloadFailureCount = $payloadBackend.failed
                                }
                                $dedupeKey = "$caseParent|$fingerprint"
                                if ($sentFingerprints.ContainsKey($dedupeKey)) { continue }
                                $sentFingerprints[$dedupeKey] = $true

                                $caseLines = @($errorLines) + @(
                                    'FAILED TEST CASE',
                                    $caseFailure.detail
                                )
                                if ($caseParent -eq 'UCCT-314') {
                                    $caseLines += 'SD01 represents the Screening delegation cursor defect. See SD02 and SD03 outcomes in this build''s unmodified scoped JUnit XML.'
                                }
                                $errorText = Safe-Text ($caseLines -join $nl) 12000
                                $failureSummary = Safe-Text ([string]$caseFailure.testName) 240
                                $body = @{
                                    # Current Jira Automation smart values, kept alongside the legacy names below.
                                    issueKey = $caseParent
                                    outcome = 'TEST_FAILED'
                                    failureCount = $payloadFailureCount
                                    summary = $failureSummary
                                    errorSummary = $errorText
                                    branch = $env:BRANCH_NAME
                                    commit = $env:CI_CHECKOUT_SHA
                                    jobName = $env:JOB_NAME
                                    buildNumber = $env:BUILD_NUMBER
                                    status = $env:CI_FINAL_STATUS
                                    error = $errorText
                                    buildUrl = $env:BUILD_URL
                                    jiraTask = $caseParent
                                    branchName = $env:BRANCH_NAME
                                    bugFingerprint = $fingerprint
                                    testName = $caseFailure.testName
                                    commitSha = $env:GIT_COMMIT
                                    backendTotal = $payloadBackend.total
                                    backendPassed = $payloadBackend.passed
                                    backendFailed = $payloadBackend.failed
                                    backendSkipped = $payloadBackend.skipped
                                    frontendTotal = $payloadFrontend.total
                                    frontendPassed = $payloadFrontend.passed
                                    frontendFailed = $payloadFrontend.failed
                                    frontendSkipped = $payloadFrontend.skipped
                                } | ConvertTo-Json -Compress -Depth 5

                                try {
                                    $response = Invoke-WebRequest `
                                        -Uri $env:JIRA_WEBHOOK_URL `
                                        -Method Post `
                                        -Headers $headers `
                                        -ContentType 'application/json; charset=utf-8' `
                                        -Body ([System.Text.Encoding]::UTF8.GetBytes($body)) `
                                        -UseBasicParsing `
                                        -TimeoutSec 120 `
                                        -MaximumRedirection 0

                                    Write-Host "Jira webhook HTTP status: $($response.StatusCode) fingerprint: $fingerprint"
                                    if ($env:CI_AUTOMATION_MODE -ne 'LEGACY') {
                                        Write-Host "Python Bridge failure: $($response.Content)"
                                    }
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
                    if (fileExists('target/ci-jira-blocked.json')) {
                        archiveArtifacts artifacts: 'target/ci-jira-blocked.json', allowEmptyArchive: false
                    }
                    if (fileExists('target/ci-jira-blocked.json') && env.CI_AUTOMATION_MODE != 'BRIDGE_DRY_RUN') {
                        try {
                            withCredentials([usernamePassword(credentialsId: 'jira-api', usernameVariable: 'JIRA_API_USER', passwordVariable: 'JIRA_API_TOKEN')]) {
                                powershell '''
                                    $ErrorActionPreference = 'Stop'
                                    $baseUrl = 'https://ut-team-mwffa3g4.atlassian.net'
                                    if ($env:JIRA_BASE_URL -and ([string]$env:JIRA_BASE_URL).TrimEnd('/') -ne $baseUrl) { throw 'Unexpected Jira origin' }
                                    $proof = Get-Content -Raw -LiteralPath 'target/ci-jira-blocked.json' | ConvertFrom-Json
                                    if ($proof.key -notmatch '^UCCT-[0-9]+$' -or $proof.sha -ne $env:CI_CHECKOUT_SHA) { throw 'Invalid blocked proof' }
                                    $content = @(
                                        @{ type = 'paragraph'; content = @(@{ type = 'text'; text = 'Jenkins result: TEST_ERROR/BLOCKED. No product Bug was created.' }) },
                                        @{ type = 'paragraph'; content = @(@{ type = 'text'; text = [string]$proof.detail }) },
                                        @{ type = 'paragraph'; content = @(@{ type = 'text'; text = ('Build: ' + $proof.buildUrl) }) }
                                    )
                                    $body = @{ body = @{ type = 'doc'; version = 1; content = $content } } | ConvertTo-Json -Compress -Depth 8
                                    $auth = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes(("{0}:{1}" -f $env:JIRA_API_USER, $env:JIRA_API_TOKEN)))
                                    $null = Invoke-RestMethod -Uri ($baseUrl + '/rest/api/3/issue/' + $proof.key + '/comment') -Method Post -Headers @{
                                        Authorization = "Basic $auth"; Accept = 'application/json'
                                    } -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes($body)) -UseBasicParsing -TimeoutSec 30 -MaximumRedirection 0
                                    Write-Host 'Jira TEST_ERROR/BLOCKED comment added.'
                                '''
                            }
                        } catch (Exception e) {
                            echo 'Optional TEST_ERROR/BLOCKED comment skipped; diagnostic artifact retained.'
                        }
                    }
                } else {
                    echo 'Skip automatic Jira Bug: no qualified local failure, no unique Jira key, checkout incomplete, or status outside scope.'
                }
            }
        }

        success {
            echo "All selected tests passed (mode: ${env.CI_TEST_MODE}) - No Jira Bug created"
            script {
                if (env.CI_TEST_MODE == 'QUICK') {
                    echo 'QUICK is not a full GitHub Actions verification; use FULL before final acceptance.'
                }
            }
        }
    }
}
