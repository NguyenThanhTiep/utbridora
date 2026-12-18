param(
    [ValidateSet('start','stop','status','logs')][string]$Action='start',
    [ValidatePattern('^utbridora-partner-docker-[a-z0-9-]+$')][string]$ProjectName='utbridora-partner-docker-20261130',
    [ValidateRange(1024,65535)][int]$HttpPort=8080,
    [ValidateRange(1024,65535)][int]$MailPort=18189,
    [switch]$SkipBuild
)
$ErrorActionPreference='Stop'
$dockerDemoRoot=(Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$dockerDemoLocalData=Join-Path $dockerDemoRoot '.local-data'
$dockerDemoProjectFile=Join-Path $dockerDemoLocalData 'partner-demo-project.txt'
# A workstation can select an existing demo without changing the project used by other checkouts.
if(-not $PSBoundParameters.ContainsKey('ProjectName') -and (Test-Path -LiteralPath $dockerDemoProjectFile -PathType Leaf)){
    $ProjectName=(Get-Content -LiteralPath $dockerDemoProjectFile -Raw).Trim()
    if($ProjectName -cnotmatch '^utbridora-partner-docker-[a-z0-9-]+$'){throw 'Invalid project name in .local-data/partner-demo-project.txt.'}
    $selectedAccess=Join-Path $dockerDemoLocalData ($ProjectName+'/access.private.json')
    if(-not (Test-Path -LiteralPath $selectedAccess -PathType Leaf)){throw 'The selected demo has no private configuration. Restore it or select an initialized project.'}
}
$dockerDemoState=Join-Path $dockerDemoLocalData $ProjectName
$dockerDemoEnv=Join-Path $dockerDemoState 'compose.env'
$dockerDemoAccess=Join-Path $dockerDemoState 'access.private.json'
function Invoke-PartnerDocker([string[]]$DockerArguments){
    $dockerDemoPreference=$ErrorActionPreference
    try{$ErrorActionPreference='Continue';& docker @DockerArguments;if($LASTEXITCODE -ne 0){throw 'Docker operation failed; inspect the output above. No reset was attempted.'}}finally{$ErrorActionPreference=$dockerDemoPreference}
}
function New-PartnerDockerSecret {
    $random=[Security.Cryptography.RandomNumberGenerator]::Create()
    try{$bytes=New-Object byte[] 32;$random.GetBytes($bytes);return 'Demo7!'+[Convert]::ToBase64String($bytes)}finally{$random.Dispose()}
}
if(-not (Get-Command docker -ErrorAction SilentlyContinue)){throw 'Install Docker Desktop and enable Linux containers. Java, Maven and Node are not required on the host.'}
$dockerDemoEngine=(Invoke-PartnerDocker @('info','--format','{{.OSType}}') | Select-Object -Last 1)
if($dockerDemoEngine -ne 'linux'){throw 'Start Docker Desktop in Linux containers mode.'}
if($HttpPort -eq $MailPort){throw 'HTTP and Mailpit ports must be different.'}
if(-not (Test-Path -LiteralPath $dockerDemoAccess)){
    if($Action -ne 'start'){throw 'This demo has not been initialized here. Run start first.'}
    $dockerDemoVolumes=@(Invoke-PartnerDocker @('volume','ls','--filter',"label=com.docker.compose.project=$ProjectName",'--format','{{.Name}}'))
    if($dockerDemoVolumes.Count -gt 0){throw 'Existing demo volumes found but the private config is missing. Restore access.private.json; do not regenerate passwords or delete volumes.'}
    New-Item -ItemType Directory -Path $dockerDemoState -Force | Out-Null
    @{project=$ProjectName;dbPassword=(New-PartnerDockerSecret);rootPassword=(New-PartnerDockerSecret);demoPassword=(New-PartnerDockerSecret);adminPassword=(New-PartnerDockerSecret);mailKey=(New-PartnerDockerSecret).Substring(6);httpPort=$HttpPort;mailPort=$MailPort} | ConvertTo-Json | Set-Content -LiteralPath $dockerDemoAccess -Encoding UTF8
}
$dockerDemoConfig=Get-Content -LiteralPath $dockerDemoAccess -Raw | ConvertFrom-Json
if($dockerDemoConfig.project -ne $ProjectName){throw 'Demo private configuration scope mismatch.'}
$dockerDemoNextHttpPort=$dockerDemoConfig.httpPort
$dockerDemoNextMailPort=$dockerDemoConfig.mailPort
if($PSBoundParameters.ContainsKey('HttpPort')){$dockerDemoNextHttpPort=$HttpPort}
if($PSBoundParameters.ContainsKey('MailPort')){$dockerDemoNextMailPort=$MailPort}
if($dockerDemoNextHttpPort -eq $dockerDemoNextMailPort){throw 'HTTP and Mailpit ports must be different.'}
$dockerDemoPortChanged=($dockerDemoNextHttpPort -ne $dockerDemoConfig.httpPort -or $dockerDemoNextMailPort -ne $dockerDemoConfig.mailPort)
if($dockerDemoPortChanged){
    if($Action -ne 'start'){throw 'Use start with explicit -HttpPort / -MailPort to change ports. Data and passwords are retained.'}
    foreach($candidatePort in @($dockerDemoNextHttpPort,$dockerDemoNextMailPort)){
        if($candidatePort -in @($dockerDemoConfig.httpPort,$dockerDemoConfig.mailPort)){continue}
        $portProbe=[Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback,[int]$candidatePort)
        try{$portProbe.Start()}catch{throw "Local port $candidatePort is occupied. Stop the conflicting service or choose another port; no data was changed."}finally{$portProbe.Stop()}
    }
    $dockerDemoConfig.httpPort=$dockerDemoNextHttpPort
    $dockerDemoConfig.mailPort=$dockerDemoNextMailPort
    $dockerDemoConfig | ConvertTo-Json | Set-Content -LiteralPath $dockerDemoAccess -Encoding UTF8
}
$dockerDemoRevision='unknown'
if(Get-Command git -ErrorAction SilentlyContinue){$dockerDemoRevision=(& git -c "safe.directory=$dockerDemoRoot" -C $dockerDemoRoot rev-parse HEAD 2>$null);if($LASTEXITCODE -ne 0){$dockerDemoRevision='unknown'}}
@(
 "PARTNER_DOCKER_PROJECT=$ProjectName",
 "PARTNER_DOCKER_HTTP_PORT=$($dockerDemoConfig.httpPort)",
 "PARTNER_DOCKER_MAIL_PORT=$($dockerDemoConfig.mailPort)",
 "PARTNER_DOCKER_SOURCE_REVISION=$dockerDemoRevision",
 "PARTNER_DOCKER_DB_PASSWORD=$($dockerDemoConfig.dbPassword)",
 "PARTNER_DOCKER_ROOT_PASSWORD=$($dockerDemoConfig.rootPassword)",
 "PARTNER_DOCKER_ACCOUNT_PASSWORD=$($dockerDemoConfig.demoPassword)",
 "PARTNER_DOCKER_ADMIN_PASSWORD=$($dockerDemoConfig.adminPassword)",
 "PARTNER_DOCKER_MAIL_KEY=$($dockerDemoConfig.mailKey)"
) | Set-Content -LiteralPath $dockerDemoEnv -Encoding ASCII
@(
 'LOCAL DOCKER DEMO ONLY - do not commit or share generated credentials.',
 "Open http://localhost:$($dockerDemoConfig.httpPort)/dang-nhap",
 'Discovery student: utb20261128.sv000001@demo.utbridora.test',
 'Pending representative: utb20261128.tdt.canbo@demo.utbridora.test',
 'Verified school representative: utb20261128.ctu.canbo@demo.utbridora.test',
 'Verified enterprise representative: utb20261128.bk.dieuphoi@demo.utbridora.test',
 "Password for dataset accounts: $($dockerDemoConfig.demoPassword)",
 'Admin: admin@partner-docker.example.test',
 "Admin password: $($dockerDemoConfig.adminPassword)"
) | Set-Content -LiteralPath (Join-Path $dockerDemoState 'LOGIN.private.txt') -Encoding UTF8
$dockerDemoCompose=@('compose','--project-name',$ProjectName)
# Reuse configured tax credentials without copying them into generated login/config files.
# This stack's database identity and passwords always take precedence.
$dockerDemoLocalEnv=Join-Path $dockerDemoRoot '.env.local'
if(Test-Path -LiteralPath $dockerDemoLocalEnv){$dockerDemoCompose+=@('--env-file',$dockerDemoLocalEnv)}
$dockerDemoCompose+=@('--env-file',$dockerDemoEnv,'-f',(Join-Path $dockerDemoRoot 'compose.partner-docker.yaml'))
$dockerDemoPrevious=@{}
try{
    # Compose host environment must not override this stack's private env file.
    foreach($line in Get-Content -LiteralPath $dockerDemoEnv){$key=$line.Split('=')[0];$dockerDemoPrevious[$key]=[Environment]::GetEnvironmentVariable($key,'Process');[Environment]::SetEnvironmentVariable($key,$null,'Process')}
    Invoke-PartnerDocker ($dockerDemoCompose+@('config','--quiet'))
    switch($Action){
      'start'{
        if(-not $SkipBuild){Invoke-PartnerDocker ($dockerDemoCompose+@('build','backend','frontend'))}
        Invoke-PartnerDocker ($dockerDemoCompose+@('up','-d','--wait','--wait-timeout','1200'))
        Write-Host "Docker demo ready: http://localhost:$($dockerDemoConfig.httpPort)/mang-luoi-doi-tac"
        Write-Host '2000 students, 2080 dataset accounts, 25 mock verified / 10 pending organizations, 18 early / 25 full profiles.'
        Write-Host "Generated login instructions: $(Join-Path $dockerDemoState 'LOGIN.private.txt')"
      }
      'stop'{Invoke-PartnerDocker ($dockerDemoCompose+@('stop'));Write-Host 'Only this Docker demo stopped. All volumes retained.'}
      'status'{Invoke-PartnerDocker ($dockerDemoCompose+@('ps','--all'))}
      'logs'{Invoke-PartnerDocker ($dockerDemoCompose+@('logs','--tail=80','--follow','dataset-init','backend','frontend'))}
    }
}finally{foreach($key in $dockerDemoPrevious.Keys){[Environment]::SetEnvironmentVariable($key,$dockerDemoPrevious[$key],'Process')}}
exit 0
