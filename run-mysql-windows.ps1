$ErrorActionPreference = 'Stop'
$localConfiguration = Join-Path $PSScriptRoot '.env.mysql-local'
if (-not (Test-Path -LiteralPath $localConfiguration)) {
    throw 'Missing .env.mysql-local. Configure the separate MySQL Windows database first.'
}
$java21 = 'C:\Program Files\Eclipse Adoptium\jdk-21.0.11.10-hotspot'
if (-not (Test-Path -LiteralPath (Join-Path $java21 'bin\java.exe'))) {
    throw 'JDK 21 was not found. Update the java21 path in this local launcher.'
}
$names = @('SPRING_CONFIG_IMPORT', 'SPRING_FLYWAY_LOCATIONS', 'SPRING_PROFILES_ACTIVE',
    'APP_DEMO_LOCAL_ENABLED', 'SERVER_PORT', 'DB_URL', 'DB_USER', 'DB_PASSWORD', 'JAVA_HOME', 'PATH', 'DEBUG', 'TRACE')
$previous = @{}
foreach ($name in $names) { $previous[$name] = [Environment]::GetEnvironmentVariable($name, 'Process') }
Push-Location $PSScriptRoot
try {
    # Required, absolute config prevents silently falling back to the shared Docker database.
    $env:SPRING_CONFIG_IMPORT = 'file:' + $localConfiguration.Replace('\', '/') + '[.properties]'
    $env:SPRING_FLYWAY_LOCATIONS = 'classpath:db/migration'
    $env:SPRING_PROFILES_ACTIVE = 'default'
    $env:APP_DEMO_LOCAL_ENABLED = 'false'
    $env:DEBUG = 'false'
    $env:TRACE = 'false'
    $env:SERVER_PORT = '8080'
    foreach ($name in @('DB_URL', 'DB_USER', 'DB_PASSWORD')) {
        [Environment]::SetEnvironmentVariable($name, $null, 'Process')
    }
    $env:JAVA_HOME = $java21
    $env:PATH = (Join-Path $java21 'bin') + ';' + $previous['PATH']
    Write-Host 'Starting backend on 8080 with the dedicated .env.mysql-local configuration and JDK 21.'
    & (Join-Path $PSScriptRoot 'mvnw.cmd') spring-boot:run
    if ($LASTEXITCODE -ne 0) { throw 'Backend stopped with an error. Read the first Caused by message above.' }
} finally {
    foreach ($name in $names) { [Environment]::SetEnvironmentVariable($name, $previous[$name], 'Process') }
    Pop-Location
}
