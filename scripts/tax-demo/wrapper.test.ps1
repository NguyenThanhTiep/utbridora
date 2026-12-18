# No Docker/API/DB operations: a shell function supplies the Docker protocol responses.
$ErrorActionPreference='Stop'
$testRoot=(Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$testProject='utbridora-partner-docker-seed-unit-'+[Guid]::NewGuid().ToString('N')
$testState=Join-Path $testRoot ('.local-data/'+$testProject)
$testServer='00000000-0000-0000-0000-000000000001'
$testMode='mock';$testExtraProperty=$false;$testWrongServer=$false;$global:taxWrapperTestRuns=0
New-Item -ItemType Directory -Path $testState -Force | Out-Null
@{project=$testProject;demoPassword='UNIT-TEST-NOT-A-REAL-CREDENTIAL';httpPort=8080} | ConvertTo-Json | Set-Content (Join-Path $testState 'access.private.json') -Encoding UTF8
function docker {
    $global:LASTEXITCODE=0
    $arguments=@($args)
    switch($arguments[0]){
      'ps'{
        $service=($arguments | Where-Object {$_ -like 'label=com.docker.compose.service=*'}).Split('=')[-1]
        return $service
      }
      'inspect'{
        return ConvertTo-Json -Depth 6 -InputObject @(@{Id=$arguments[1];State=@{Health=@{Status='healthy'}};Config=@{Cmd=@();Env=@('DB_USER=bridora','DB_PASSWORD=unit-test-db-only','MYSQL_DATABASE=utbridora','MYSQL_USER=bridora','MYSQL_PASSWORD=unit-test-db-only','PARTNER_DEMO_DOCKER_RUNTIME=true','SPRING_PROFILES_ACTIVE=local',"TAX_VERIFICATION_MODE=$testMode",'FILE_SCAN_ENABLED=true','TAX_AUTOMATIC_CHECK_ENABLED=true','DB_URL=jdbc:mysql://mysql:3306/utbridora?connectionTimeZone=UTC&forceConnectionTimeZoneToSession=true&rewriteBatchedStatements=true','SPRING_CONFIG_IMPORT=optional:file:/data/partner-demo/partner-demo.properties')}})
      }
      'exec'{
        if($arguments -contains 'cat'){
          if($testExtraProperty){return @("app.demo.partner.expected-server-uuid=$testServer",'app.cooperation.tax-verification.mode=live')}
          return "app.demo.partner.expected-server-uuid=$testServer"
        }
        $server=if($testWrongServer){'00000000-0000-0000-0000-000000000002'}else{$testServer}
        return @{server=$server;owned=1;students=2000;orgs=35;prepared=1} | ConvertTo-Json -Compress
      }
      'run'{
        if($arguments -notcontains 'container:backend' -or $arguments -notcontains '--read-only' -or $arguments -notcontains '--apply'){throw 'Expected scoped container command.'}
        if($arguments -contains $env:TAX_DEMO_PASSWORD -or $env:TAX_DEMO_PASSWORD -ne 'UNIT-TEST-NOT-A-REAL-CREDENTIAL'){throw 'Password must be inherited, not a CLI argument.'}
        $global:taxWrapperTestRuns++;return 'MOCKED_NODE_PROCESS_ONLY'
      }
      default {throw 'Unexpected Docker call.'}
    }
}
function Expect-Refusal([string]$Message){
    $caught=$false
    try{& (Join-Path $testRoot 'scripts/run-tax-demo.ps1') apply -ProjectName $testProject | Out-Null}catch{$caught=$true}
    if(-not $caught -or $global:taxWrapperTestRuns -ne 0){throw $Message}
}
try{
    $testMode='live';Expect-Refusal 'LIVE source was not blocked.'
    $testMode='mock';$testExtraProperty=$true;Expect-Refusal 'Unexpected config import was not blocked.'
    $testExtraProperty=$false;$testWrongServer=$true;Expect-Refusal 'Wrong database server was not blocked.'
    $testWrongServer=$false
    $beforePassword=$env:TAX_DEMO_PASSWORD
    & (Join-Path $testRoot 'scripts/run-tax-demo.ps1') apply -ProjectName $testProject | Out-Null
    if($global:taxWrapperTestRuns -ne 1 -or $env:TAX_DEMO_PASSWORD -ne $beforePassword){throw 'Scoped invocation or environment restoration failed.'}
    $env:TAX_DEMO_PASSWORD='PREEXISTING-UNIT-TEST-VALUE'
    try{
        & (Join-Path $testRoot 'scripts/run-tax-demo.ps1') apply -ProjectName $testProject | Out-Null
        if($global:taxWrapperTestRuns -ne 2 -or $env:TAX_DEMO_PASSWORD -ne 'PREEXISTING-UNIT-TEST-VALUE'){throw 'Existing environment value was not restored.'}
    }finally{
        if($null -eq $beforePassword){Remove-Item -LiteralPath Env:TAX_DEMO_PASSWORD -ErrorAction SilentlyContinue}
        else{$env:TAX_DEMO_PASSWORD=$beforePassword}
    }
    Write-Host 'WRAPPER_MOCK_CHECKS_PASS: LIVE/import/server refusal, scoped invocation and secret restoration.'
}finally{
    # Only files/directories this test created; no recursive removal.
    Remove-Item -LiteralPath (Join-Path $testState 'access.private.json') -Force
    if(Test-Path (Join-Path $testState 'tax-demo')){Remove-Item -LiteralPath (Join-Path $testState 'tax-demo')}
    Remove-Item -LiteralPath $testState
}
