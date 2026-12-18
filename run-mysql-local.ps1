param([ValidateRange(1024,65535)][int]$Port=8080,[switch]$CheckConfiguration)
$ErrorActionPreference='Stop'
& (Join-Path $PSScriptRoot 'run-mysql-docker.ps1') -Port $Port -CheckConfiguration:$CheckConfiguration
