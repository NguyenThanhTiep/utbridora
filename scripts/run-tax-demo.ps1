param(
    [ValidateSet('plan','apply')][string]$Action='plan',
    [ValidatePattern('^utbridora-partner-docker-[a-z0-9-]+$')][string]$ProjectName='utbridora-partner-docker-20261130'
)
$ErrorActionPreference='Stop'
$taxRoot=(Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$taxState=Join-Path $taxRoot ('.local-data/'+$ProjectName)
function Invoke-TaxDocker([string[]]$Arguments){
    $taxPreference=$ErrorActionPreference
    try{$ErrorActionPreference='Continue';$result=& docker @Arguments;if($LASTEXITCODE -ne 0){throw 'Docker preflight/seed failed. No database reset was attempted.'};return $result}finally{$ErrorActionPreference=$taxPreference}
}
if($Action -eq 'plan'){
    Write-Host 'LOCAL MOCK ONLY: 8 synthetic verification cases, uploaded PDFs, real scanner and MOCK worker; 2 explicit simulated school decisions.'
    Write-Host 'Run .\run-tax-demo.cmd apply after .\run-partner-demo.cmd start. No database dump, reset or live tax calls.'
    Get-Content -LiteralPath (Join-Path $PSScriptRoot 'tax-demo/scenarios.json') -Encoding UTF8
    exit 0
}
$taxConfig=Get-Content -LiteralPath (Join-Path $taxState 'access.private.json') -Raw | ConvertFrom-Json
if($taxConfig.project -ne $ProjectName){throw 'Private demo scope mismatch.'}
$taxContainers=@{}
foreach($service in @('backend','mysql','scanner')){
    $items=@((Invoke-TaxDocker @('ps','--filter',"label=com.docker.compose.project=$ProjectName",'--filter',"label=com.docker.compose.service=$service",'--format','{{.ID}}')))
    if($items.Count -ne 1){throw "Expected one running $service in the selected local demo. Run run-partner-demo.cmd start first."}
    $item=(Invoke-TaxDocker @('inspect',$items[0]) | Out-String | ConvertFrom-Json)[0]
    if($item.State.Health.Status -ne 'healthy'){throw "Demo $service is not healthy."}
    $taxContainers[$service]=$item
}
$taxBackend=$taxContainers.backend
$taxEnv=@{}
foreach($line in $taxBackend.Config.Env){$parts=$line.Split('=',2);$taxEnv[$parts[0]]=$parts[1]}
$taxMysqlEnv=@{}
foreach($line in $taxContainers.mysql.Config.Env){$parts=$line.Split('=',2);$taxMysqlEnv[$parts[0]]=$parts[1]}
if($taxMysqlEnv.MYSQL_DATABASE -ne 'utbridora' -or $taxMysqlEnv.MYSQL_USER -ne 'bridora' -or $taxEnv.DB_USER -ne 'bridora' -or -not $taxEnv.DB_PASSWORD -or $taxMysqlEnv.MYSQL_PASSWORD -ne $taxEnv.DB_PASSWORD){throw 'The database preflight must inspect the same schema/user used by this backend.'}
foreach($key in $taxEnv.Keys){
    if($taxEnv[$key] -and ($key -match '^APP_COOPERATION_TAX' -or $key -in @('SPRING_CONFIG_LOCATION','SPRING_CONFIG_ADDITIONAL_LOCATION','SPRING_PROFILES_INCLUDE','SPRING_DATASOURCE_URL','_JAVA_OPTIONS'))){throw 'Unexpected environment override; cannot prove the local MOCK source/database.'}
}
if($taxEnv.PARTNER_DEMO_DOCKER_RUNTIME -ne 'true' -or $taxEnv.SPRING_PROFILES_ACTIVE -ne 'local' -or $taxEnv.TAX_VERIFICATION_MODE -ne 'mock' -or $taxEnv.FILE_SCAN_ENABLED -ne 'true' -or $taxEnv.DB_URL -ne 'jdbc:mysql://mysql:3306/utbridora?connectionTimeZone=UTC&forceConnectionTimeZoneToSession=true&rewriteBatchedStatements=true' -or $taxEnv.SPRING_CONFIG_IMPORT -ne 'optional:file:/data/partner-demo/partner-demo.properties' -or $taxEnv.TAX_LIVE_APP_ID -or $taxEnv.TAX_LIVE_APP_SECRET -or $taxEnv.SPRING_APPLICATION_JSON -or $taxEnv.JAVA_TOOL_OPTIONS -or $taxEnv.JDK_JAVA_OPTIONS -or $taxBackend.Config.Cmd.Count -gt 0){throw 'Unexpected backend source, database or configuration override; refusing to seed.'}
$taxProperties=Invoke-TaxDocker @('exec',$taxBackend.Id,'cat','/data/partner-demo/partner-demo.properties')
$taxServer=$null
$taxAutomatic=$taxEnv.TAX_AUTOMATIC_CHECK_ENABLED -eq 'true'
foreach($line in $taxProperties){
    if($line -match '^\s*(#.*)?$'){continue}
    if($line -match '^app\.demo\.partner\.expected-server-uuid=([a-f0-9-]{36})$'){$taxServer=$Matches[1];continue}
    if($line -eq 'app.cooperation.tax-verification.automatic.enabled=true'){$taxAutomatic=$true;continue}
    throw 'Unrecognized imported demo property; refusing to assume MOCK configuration.'
}
if(-not $taxAutomatic -or -not $taxServer){throw 'MOCK worker is disabled. Rebuild/start the updated partner demo; this command does not rewrite runtime configuration.'}
# Read-only proof, bound to the actual server. No SQL seed or permission changes.
$taxSql="SET SESSION TRANSACTION READ ONLY; START TRANSACTION WITH CONSISTENT SNAPSHOT; SELECT JSON_OBJECT('server',@@server_uuid,'owned',(SELECT COUNT(*) FROM partner_demo_scope WHERE id=1 AND scope_id='PARTNER_DEMO_20261130' AND server_uuid=@@server_uuid),'students',(SELECT COUNT(*) FROM student_profiles),'orgs',(SELECT COUNT(*) FROM organizations),'prepared',(SELECT COUNT(*) FROM partner_demo_steps WHERE step_key='ALL_DONE')); COMMIT;"
$taxProof=($taxSql | & docker exec -i $taxContainers.mysql.Id sh -c 'MYSQL_PWD="$MYSQL_PASSWORD" exec mysql --user="$MYSQL_USER" --database="$MYSQL_DATABASE" --batch --raw --skip-column-names --default-character-set=utf8mb4' | Out-String).Trim() | ConvertFrom-Json
if($LASTEXITCODE -ne 0 -or $taxProof.server -ne $taxServer -or $taxProof.owned -ne 1 -or $taxProof.students -ne 2000 -or $taxProof.orgs -ne 35 -or $taxProof.prepared -ne 1){throw 'Expected the owned, fully prepared 2000-student / 35-organization demo.'}
$taxSeedState=Join-Path $taxState 'tax-demo'
New-Item -ItemType Directory -Path $taxSeedState -Force | Out-Null
$taxPrevious=@{}
try{
    foreach($key in @('TAX_DEMO_PASSWORD','TAX_DEMO_SERVER')){$taxPrevious[$key]=[Environment]::GetEnvironmentVariable($key,'Process')}
    $env:TAX_DEMO_PASSWORD=$taxConfig.demoPassword
    $env:TAX_DEMO_SERVER=$taxServer
    # Join only this backend's network namespace; no published port or database mount.
    Invoke-TaxDocker @('run','--rm','--network',"container:$($taxBackend.Id)",'--read-only','--cap-drop=ALL','--security-opt=no-new-privileges:true','--memory=256m','--cpus=1','--env','TAX_DEMO_PASSWORD','--env','TAX_DEMO_SERVER','--mount',"type=bind,source=$(Join-Path $PSScriptRoot 'tax-demo'),target=/seed,readonly",'--mount',"type=bind,source=$taxSeedState,target=/state",'node:24-alpine','node','/seed/seed.cjs','--apply')
    Write-Host "MST demo ready: http://localhost:$($taxConfig.httpPort)/school/verifications"
    Write-Host "Private resume journal: $taxSeedState (retain this directory). Guide: docs/demo/tax-verification/README.md"
}finally{
    foreach($key in $taxPrevious.Keys){
        if($null -eq $taxPrevious[$key]){Remove-Item -LiteralPath "Env:$key" -ErrorAction SilentlyContinue}
        else{[Environment]::SetEnvironmentVariable($key,$taxPrevious[$key],'Process')}
    }
}
