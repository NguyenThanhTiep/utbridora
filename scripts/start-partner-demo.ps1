param([switch]$SkipBuild,[switch]$Stop,[switch]$Offline,[switch]$CheckPrerequisites,[string]$StateDirectory)
$ErrorActionPreference='Stop'
$demoRepoRoot=(Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$demoState=Join-Path $demoRepoRoot '.local-data/partner-demo-20261130'
if($StateDirectory){$demoState=[IO.Path]::GetFullPath($StateDirectory)}
elseif($demoRepoRoot -match '[\\/]\.work[\\/]organization-onboarding-partners-20261129[\\/]repo$'){
    # Keep this machine's existing isolated database credentials when using the original worktree.
    $demoWorkspaceRoot=(Resolve-Path -LiteralPath (Join-Path $demoRepoRoot '../../..')).Path
    $demoLegacyState=Join-Path $demoWorkspaceRoot '.local-data/partner-demo-20261130'
    if(Test-Path -LiteralPath (Join-Path $demoLegacyState 'access.private.json')){$demoState=$demoLegacyState}
}
$demoProject='utbridora-partner-demo-20261130'
$demoCompose=Join-Path $demoRepoRoot 'compose.partner-demo.yaml'
$demoJava=if($env:JAVA_HOME -and (Test-Path -LiteralPath (Join-Path $env:JAVA_HOME 'bin/java.exe'))){Join-Path $env:JAVA_HOME 'bin/java.exe'}else{(Get-Command java.exe -ErrorAction Stop).Source}
$demoMaven=Join-Path $demoRepoRoot 'mvnw.cmd'
$demoJavaPreference=$ErrorActionPreference
try{$ErrorActionPreference='Continue';$demoJavaVersion=(& $demoJava -version 2>&1 | Out-String);$demoJavaExit=$LASTEXITCODE}finally{$ErrorActionPreference=$demoJavaPreference}
if($demoJavaExit -ne 0 -or $demoJavaVersion -notmatch 'version "21[\.\"]'){throw 'Install JDK 21 and set JAVA_HOME or PATH to its bin directory.'}
foreach($demoTool in @('docker','node.exe','npm.cmd')){if(-not (Get-Command $demoTool -ErrorAction SilentlyContinue)){throw "Required tool missing: $demoTool"}}
if(-not (Test-Path -LiteralPath $demoMaven)){throw 'Maven Wrapper is missing from this checkout.'}
if($CheckPrerequisites){Write-Output 'Prerequisites found: JDK 21, Node/npm, Docker CLI, Maven Wrapper. Docker engine/images, dependencies and ports are checked when starting.';Write-Output "Private demo state: $demoState";exit}
New-Item -ItemType Directory -Path $demoState -Force | Out-Null
$demoConfig=Join-Path $demoState 'access.private.json'
function New-DemoSecret { $b=New-Object byte[] 32;$r=[Security.Cryptography.RandomNumberGenerator]::Create();try{$r.GetBytes($b);return 'Demo7!'+[Convert]::ToBase64String($b)}finally{$r.Dispose()} }
function Docker-Demo([string[]]$Arguments) { $old=$ErrorActionPreference;try{$ErrorActionPreference='Continue';$result=& docker @Arguments;if($LASTEXITCODE-ne 0){throw 'Isolated demo Docker operation failed'};return $result}finally{$ErrorActionPreference=$old} }
if(-not (Test-Path -LiteralPath $demoConfig)){
    if($Stop){throw 'No private demo configuration exists here; nothing was stopped.'}
    $demoExistingVolumes=@(Docker-Demo @('volume','ls','--filter',"label=com.docker.compose.project=$demoProject",'--format','{{.Name}}'))
    if($demoExistingVolumes.Count -gt 0){throw 'Demo volumes already exist but access.private.json is missing. Restore that private file or select its StateDirectory. No credentials were regenerated; no reset attempted.'}
    @{project=$demoProject;dbPassword=(New-DemoSecret);rootPassword=(New-DemoSecret);demoPassword=(New-DemoSecret);adminEmail='admin@partner-demo.example.test';adminPassword=(New-DemoSecret);mailKey=(New-DemoSecret).Substring(6)} | ConvertTo-Json | Set-Content -LiteralPath $demoConfig -Encoding UTF8
}
$demoAccess=Get-Content -LiteralPath $demoConfig -Raw | ConvertFrom-Json
if($demoAccess.project-ne $demoProject){throw 'Private demo configuration scope mismatch'}
$demoLogin=@(
 'LOCAL DEMO ONLY - generated credentials; do not commit or share.',
 'Open http://127.0.0.1:15179/dang-nhap',
 'Discovery student: utb20261128.sv000001@demo.utbridora.test',
 'Pending representative: utb20261128.tdt.canbo@demo.utbridora.test',
 'Verified school representative: utb20261128.ctu.canbo@demo.utbridora.test',
 'Verified enterprise representative: utb20261128.bk.dieuphoi@demo.utbridora.test',
 "Password for dataset accounts: $($demoAccess.demoPassword)",
 "Admin: $($demoAccess.adminEmail)",
 "Admin password: $($demoAccess.adminPassword)",
 'These passwords belong to this machine and this isolated demo database.'
)
$demoLogin | Set-Content -LiteralPath (Join-Path $demoState 'LOGIN.private.txt') -Encoding UTF8
$demoComposeEnv=Join-Path $demoState 'compose.env'
@("PARTNER_DEMO_DB_PASSWORD=$($demoAccess.dbPassword)","PARTNER_DEMO_ROOT_PASSWORD=$($demoAccess.rootPassword)") | Set-Content -LiteralPath $demoComposeEnv -Encoding ASCII
$demoDc=@('compose','--project-name',$demoProject,'--env-file',$demoComposeEnv,'-f',$demoCompose)
if($Stop){
    foreach($name in @('backend','frontend')){ $pidFile=Join-Path $demoState ($name+'.pid');if(Test-Path -LiteralPath $pidFile){$demoChildPid=[int](Get-Content -LiteralPath $pidFile);$child=Get-CimInstance Win32_Process -Filter "ProcessId=$demoChildPid";if($child -and (($name-eq 'backend' -and $child.CommandLine.Contains('utbridora-auth-foundation')) -or ($name-eq 'frontend' -and $child.CommandLine.Contains('15179')))){Stop-Process -Id $demoChildPid}} }
    Docker-Demo ($demoDc+@('stop')) | Out-Null
    Write-Output 'Stopped only the isolated partner demo; all volumes retained.';exit
}
if(-not $SkipBuild){
    Push-Location $demoRepoRoot
    $demoPreviousJavaHome=$env:JAVA_HOME
    try { $env:JAVA_HOME=Split-Path -Parent (Split-Path -Parent $demoJava);$demoBuildArguments=@('-DskipTests','package');if($Offline){$demoBuildArguments=@('-o')+$demoBuildArguments};& $demoMaven @demoBuildArguments *> (Join-Path $demoState 'build.log');if($LASTEXITCODE-ne 0){throw 'Build failed; inspect private demo build.log'} } finally {$env:JAVA_HOME=$demoPreviousJavaHome;Pop-Location}
}
if(-not (Test-Path -LiteralPath (Join-Path $demoRepoRoot 'web-demo/node_modules/vite/bin/vite.js'))){
    if($Offline){throw 'Frontend dependencies are missing. Run npm ci in web-demo while online first.'}
    Push-Location (Join-Path $demoRepoRoot 'web-demo')
    try{& npm.cmd ci *> (Join-Path $demoState 'npm-ci.log');if($LASTEXITCODE-ne 0){throw 'Frontend install failed; inspect private npm-ci.log'}}finally{Pop-Location}
}
$demoJar=(Get-Item -LiteralPath (Join-Path $demoRepoRoot 'target/utbridora-auth-foundation-0.2.0-SNAPSHOT.jar')).FullName
Docker-Demo ($demoDc+@('up','-d','--wait','--wait-timeout','180','mysql','mailpit','scanner')) | Out-Null
$demoContainer=(Docker-Demo ($demoDc+@('ps','-q','mysql')) | Select-Object -Last 1).Trim()
$demoLabels=(Docker-Demo @('inspect','--format','{{json .Config.Labels}}',$demoContainer)) | ConvertFrom-Json
$demoLabel=$demoLabels.'com.docker.compose.project'
if($demoLabel-ne $demoProject){throw 'Refusing a database outside the demo Compose project'}
$demoServer=('SELECT @@server_uuid;' | & docker exec -i $demoContainer sh -c 'MYSQL_PWD=$MYSQL_PASSWORD mysql -h127.0.0.1 -u$MYSQL_USER -N -s -Dutbridora')
if($LASTEXITCODE-ne 0){throw 'Could not read isolated database identity'}
$demoServer=$demoServer.Trim()
if($demoServer-notmatch '^[0-9a-f-]{36}$'){throw 'Invalid demo server identity'}
$demoVariables=@{
 DB_URL='jdbc:mysql://127.0.0.1:13379/utbridora?connectionTimeZone=UTC&forceConnectionTimeZoneToSession=true&rewriteBatchedStatements=true';DB_USER='bridora';DB_PASSWORD=$demoAccess.dbPassword;
 DEMO_PASSWORD=$demoAccess.demoPassword;DATASET_EMAIL_MODE='test';DATASET_GMAIL_BASE='';DATASET_IMPORT_APPROVAL='EMPTY_SCHEMA_ONLY_20261128';SPRING_FLYWAY_LOCATIONS='classpath:db/migration';
 SPRING_PROFILES_ACTIVE='local';SPRING_CONFIG_IMPORT='optional:file:./no-shared-env.properties';SERVER_ADDRESS='127.0.0.1';SERVER_PORT='18097';APP_PUBLIC_URL='http://127.0.0.1:15179';COOKIE_SECURE='false';
 BOOTSTRAP_ADMIN_EMAIL=$demoAccess.adminEmail;BOOTSTRAP_ADMIN_PASSWORD=$demoAccess.adminPassword;APP_DEMO_LOCAL_ENABLED='false';APP_DEMO_PORTABLE_ENABLED='false';APP_DEMO_DATASET_ENABLED='false';
 APP_DEMO_PARTNER_ENABLED='true';APP_DEMO_PARTNER_EXPECTED_SERVER_UUID=$demoServer;APP_PARTNER_DIRECTORY_ENABLED='true';APP_PARTNER_NETWORK_ENABLED='true';APP_PARTNER_NETWORK_ACTIVITY_ENABLED='true';APP_PARTNER_NETWORK_WORKER_ENABLED='false';
 APP_ONBOARDING_MAIL_WORKER_ENABLED='false';APP_ONBOARDING_CHECK_WORKER_ENABLED='false';APP_ONBOARDING_IMPORT_WORKER_ENABLED='false';APP_ONBOARDING_ACTIVATION_EVENTS_ENABLED='false';APP_PARTNER_DIRECTORY_CAMPAIGN_DISPATCH_ENABLED='false';
 APP_ONBOARDING_MAIL_KEY_ID='local-partner-demo';APP_ONBOARDING_MAIL_KEYS=('{"local-partner-demo":"'+$demoAccess.mailKey+'"}');FILE_STORAGE_ROOT=(Join-Path $demoState 'files');FILE_SCAN_ENABLED='true';FILE_SCAN_HOST='127.0.0.1';FILE_SCAN_PORT='13380';
 TAX_VERIFICATION_MODE='mock';TAX_AUTOMATIC_CHECK_ENABLED='false';TAX_LIVE_APP_ID='';TAX_LIVE_APP_SECRET='';MAIL_HOST='127.0.0.1';MAIL_PORT='11079';MAIL_AUTH='false';MAIL_STARTTLS='false';DEBUG='false';LOGGING_LEVEL_ROOT='INFO';LOGGING_LEVEL_ORG_SPRINGFRAMEWORK_JDBC='INFO';LOGGING_LEVEL_ORG_SPRINGFRAMEWORK_JDBC_CORE='INFO';LOGGING_LEVEL_ORG_SPRINGFRAMEWORK_BOOT='INFO';
 API_PROXY_TARGET='http://127.0.0.1:18097'
}
$demoPrevious=@{};foreach($key in $demoVariables.Keys){$demoPrevious[$key]=[Environment]::GetEnvironmentVariable($key,'Process');[Environment]::SetEnvironmentVariable($key,$demoVariables[$key],'Process')}
try {
    $existingPidFile=Join-Path $demoState 'backend.pid'
    if(Test-Path -LiteralPath $existingPidFile){$existingChild=Get-CimInstance Win32_Process -Filter ('ProcessId='+[int](Get-Content -LiteralPath $existingPidFile));if($existingChild -and $existingChild.CommandLine.Contains($demoJar)){Write-Output 'Partner demo already running at http://127.0.0.1:15179/mang-luoi-doi-tac';return}}
    Push-Location $demoState
    try {
        $demoImportPreference=$ErrorActionPreference
        try{$ErrorActionPreference='Continue'; & $demoJava '-Xmx1536m' '-Dloader.main=vn.utbridora.auth.bootstrap.DatasetImportCli' '-cp' $demoJar 'org.springframework.boot.loader.launch.PropertiesLauncher' '--partner-demo' *> (Join-Path $demoState 'import.log');$demoImportExit=$LASTEXITCODE}finally{$ErrorActionPreference=$demoImportPreference}
        if($demoImportExit-ne 0){throw 'Dataset import refused or failed; inspect private import.log. No reset attempted.'}
    } finally {Pop-Location}
    $backend=Start-Process -FilePath $demoJava -ArgumentList @('-Xmx1536m','-jar',('"'+$demoJar+'"')) -WorkingDirectory $demoState -RedirectStandardOutput (Join-Path $demoState 'backend.log') -RedirectStandardError (Join-Path $demoState 'backend.err.log') -WindowStyle Hidden -PassThru
    $backend.Id | Set-Content -LiteralPath (Join-Path $demoState 'backend.pid')
    $frontend=Start-Process -FilePath (Get-Command node.exe).Source -ArgumentList @('node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','15179','--strictPort') -WorkingDirectory (Join-Path $demoRepoRoot 'web-demo') -RedirectStandardOutput (Join-Path $demoState 'frontend.log') -RedirectStandardError (Join-Path $demoState 'frontend.err.log') -WindowStyle Hidden -PassThru
    $frontend.Id | Set-Content -LiteralPath (Join-Path $demoState 'frontend.pid')
    Write-Output 'Demo processes started. Preparation progress: .local-data/partner-demo-20261130/backend.log'
    Write-Output 'Open after PARTNER_DEMO_READY: http://127.0.0.1:15179/mang-luoi-doi-tac'
    Write-Output 'Generated credentials stay in .local-data/partner-demo-20261130/access.private.json; do not commit or share.'
    Write-Output "Login guide: $(Join-Path $demoState 'LOGIN.private.txt')"
} finally {foreach($key in $demoPrevious.Keys){[Environment]::SetEnvironmentVariable($key,$demoPrevious[$key],'Process')}}
