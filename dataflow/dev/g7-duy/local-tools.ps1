[CmdletBinding()]
param([Parameter(Mandatory=$true)][string]$Archive,[Parameter(Mandatory=$true)][ValidatePattern('^[a-fA-F0-9]{64}$')][string]$Sha256,
 [Parameter(Mandatory=$true)][ValidateSet('python','node')][string]$Tool)
$ErrorActionPreference='Stop'
# The environment owner chooses an official portable archive and verifies its publisher checksum.
# This installs only under ignored runtime/target, never changes system PATH or ExecutionPolicy.
$repoRoot=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../..'))
$resolved=(Resolve-Path -LiteralPath $Archive).Path
if((Get-FileHash -Algorithm SHA256 -LiteralPath $resolved).Hash -ne $Sha256){throw 'Checksum khong khop; khong giai nen.'}
$destination=Join-Path $repoRoot ('dataflow/runtime/target/local-tools/'+$Tool+'-'+$Sha256.Substring(0,12))
if(Test-Path -LiteralPath $destination){throw 'Thu muc tool da ton tai; dung ban da kiem, khong ghi de.'}
Expand-Archive -LiteralPath $resolved -DestinationPath $destination
$executable=Get-ChildItem -LiteralPath $destination -Recurse -File -Filter ($Tool+'.exe') | Select-Object -First 1
if(-not $executable){throw 'Archive khong co executable dung; giu attempt de kiem tra.'}
$env:Path=$executable.DirectoryName+';'+$env:Path
& $executable.FullName --version
Write-Output ('Tool local: '+$executable.DirectoryName)
Write-Output 'Chi PATH cua tien trinh nay thay doi. Them thu muc tren vao PATH cua terminal dang dung neu can.'
