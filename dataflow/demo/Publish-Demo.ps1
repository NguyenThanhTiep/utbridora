[CmdletBinding()]
param(
    [Parameter(Mandatory)][ValidateSet('journal', 'tasks')][string]$Source,
    [guid]$Generation = [guid]::Empty
)

$ErrorActionPreference = 'Stop'
Import-Module (Join-Path $PSScriptRoot 'SourceProducer.psm1') -Force
$extension = if ($Source -eq 'journal') { 'csv' } else { 'json' }
$fixture = Join-Path $PSScriptRoot "fixtures/$Source.$extension"
$fixtureDirectory = Get-Item -LiteralPath (Join-Path $PSScriptRoot 'fixtures') -Force
$fixtureItem = Get-Item -LiteralPath $fixture -Force
foreach ($item in @($fixtureItem, $fixtureDirectory, $fixtureDirectory.Parent, $fixtureDirectory.Parent.Parent)) {
    if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'REPARSE_POINT' }
}
Publish-SyntheticSource -Source $Source -Generation $Generation `
    -Inbox (Join-Path $fixtureDirectory.Parent.Parent.FullName 'runtime/inbox') `
    -Bytes ([IO.File]::ReadAllBytes($fixture))
