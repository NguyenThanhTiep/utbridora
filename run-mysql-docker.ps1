param([ValidateRange(1024,65535)][int]$Port=8080,[switch]$CheckConfiguration)
$ErrorActionPreference='Stop'
$settingsPath=Join-Path $PSScriptRoot '.env.local'
$hostConfiguration=Join-Path $PSScriptRoot '.env.mysql-docker'
if (!(Test-Path -LiteralPath $settingsPath) -or !(Test-Path -LiteralPath $hostConfiguration)) {
    throw 'Missing .env.local or .env.mysql-docker. Restore existing configuration; do not regenerate database credentials.'
}
$settings=@{}
$keys=@('DB_PASSWORD','LOCAL_MYSQL_PORT','LOCAL_SMTP_PORT','SPRING_FLYWAY_LOCATIONS')
# Keep the existing database password in process memory only; never print or duplicate it.
foreach ($line in [IO.File]::ReadAllLines($settingsPath)) {
    if ($line -match '^([A-Z][A-Z0-9_]*)=(.*)$' -and $matches[1] -in $keys) {
        $key=$matches[1]; $value=$matches[2]
        if ($settings.ContainsKey($key)) { throw "Duplicate local setting: $key" }
        $settings[$key]=$value
    }
}
if (!$settings.ContainsKey('LOCAL_MYSQL_PORT')) { $settings['LOCAL_MYSQL_PORT']='3307' }
if (!$settings.ContainsKey('LOCAL_SMTP_PORT')) { $settings['LOCAL_SMTP_PORT']='1026' }
foreach ($key in @('DB_PASSWORD','SPRING_FLYWAY_LOCATIONS')) {
    if ([string]::IsNullOrWhiteSpace($settings[$key])) { throw "Missing local setting: $key" }
}
$mysqlPort=0; $smtpPort=0
if (![int]::TryParse($settings['LOCAL_MYSQL_PORT'],[ref]$mysqlPort) -or $mysqlPort -lt 1024 -or $mysqlPort -gt 65535) { throw 'Invalid MySQL port.' }
if (![int]::TryParse($settings['LOCAL_SMTP_PORT'],[ref]$smtpPort) -or $smtpPort -lt 1024 -or $smtpPort -gt 65535) { throw 'Invalid SMTP port.' }
if ($settings['SPRING_FLYWAY_LOCATIONS'] -ne 'classpath:db/migration/base,classpath:db/legacy/t5') { throw 'Unexpected lineage; verify database history first.' }
$java21='C:\Program Files\Eclipse Adoptium\jdk-21.0.11.10-hotspot'
if (!(Test-Path -LiteralPath (Join-Path $java21 'bin\java.exe'))) { throw 'JDK 21 not found; update java21 in this launcher.' }
$client=[Net.Sockets.TcpClient]::new()
try {
    $connection=$client.ConnectAsync('127.0.0.1',$mysqlPort)
    if (!$connection.Wait(3000) -or !$client.Connected) { throw 'MySQL Docker unreachable. Start the existing stack with run-local.cmd start.' }
} finally { $client.Dispose() }
if ($CheckConfiguration) {
    Write-Host "Configuration OK: MySQL Docker 127.0.0.1:$mysqlPort/utbridora, existing credentials, T5 migrations. File APIs remain owned by Docker BE."
    return
}
$names=@('SPRING_CONFIG_IMPORT','SPRING_FLYWAY_LOCATIONS','SPRING_PROFILES_ACTIVE','SERVER_PORT',
    'DB_URL','DB_USER','DB_PASSWORD','FILE_STORAGE_ROOT','MAIL_HOST','MAIL_PORT','MAIL_USERNAME','MAIL_PASSWORD','MAIL_AUTH','MAIL_STARTTLS',
    'BOOTSTRAP_ADMIN_EMAIL','BOOTSTRAP_ADMIN_PASSWORD','APP_DEMO_LOCAL_ENABLED','APP_PUBLIC_URL','JAVA_HOME','PATH','DEBUG','TRACE')
$previous=@{}
foreach ($name in $names) { $previous[$name]=[Environment]::GetEnvironmentVariable($name,'Process') }
Push-Location $PSScriptRoot
try {
    $env:SPRING_CONFIG_IMPORT='file:'+$hostConfiguration.Replace('\','/')+'[.properties]'
    $env:SPRING_FLYWAY_LOCATIONS=$settings['SPRING_FLYWAY_LOCATIONS']
    $env:SPRING_PROFILES_ACTIVE='default'; $env:SERVER_PORT=[string]$Port
    $env:DB_URL="jdbc:mysql://127.0.0.1:$mysqlPort/utbridora?connectionTimeZone=UTC&forceConnectionTimeZoneToSession=true"
    $env:DB_USER='bridora'; $env:DB_PASSWORD=$settings['DB_PASSWORD']
    # Windows bind mounts cannot satisfy the Linux private-volume ownership rules.
    # FE routes file APIs to Docker; direct host file endpoints remain unavailable.
    $env:FILE_STORAGE_ROOT=''
    $env:MAIL_HOST='127.0.0.1'; $env:MAIL_PORT=[string]$smtpPort
    $env:MAIL_USERNAME=''; $env:MAIL_PASSWORD=''; $env:MAIL_AUTH='false'; $env:MAIL_STARTTLS='false'
    $env:BOOTSTRAP_ADMIN_EMAIL=''; $env:BOOTSTRAP_ADMIN_PASSWORD=''; $env:APP_DEMO_LOCAL_ENABLED='false'
    $env:APP_PUBLIC_URL='http://localhost:5173'; $env:DEBUG='false'; $env:TRACE='false'
    $env:JAVA_HOME=$java21; $env:PATH=(Join-Path $java21 'bin')+';'+$previous['PATH']
    Write-Host "Starting BE on $Port with shared MySQL Docker 127.0.0.1:$mysqlPort/utbridora. Seed/bootstrap disabled."
    # Docker BE remains the sole owner of scheduled jobs.
    & (Join-Path $PSScriptRoot 'mvnw.cmd') spring-boot:run '-Dspring-boot.run.arguments=--app.t5.placement-activation.enabled=false --app.t5.placement-delivery.enabled=false --app.t5.proposal-expiration.enabled=false --app.files.scan.enabled=false'
    if ($LASTEXITCODE -ne 0) { throw 'Backend stopped; inspect the first Caused by message above.' }
} finally {
    foreach ($name in $names) { [Environment]::SetEnvironmentVariable($name,$previous[$name],'Process') }
    Pop-Location
    $settings.Clear()
}
