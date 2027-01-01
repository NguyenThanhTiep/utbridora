[CmdletBinding()]
param([string]$BundleDirectory=$PSScriptRoot)
$ErrorActionPreference='Stop'
$bundle=(Resolve-Path -LiteralPath $BundleDirectory).Path
$manifest=Get-Content -Raw -Encoding UTF8 -LiteralPath (Join-Path $bundle 'manifest.json') | ConvertFrom-Json
if($manifest.format -ne 'g7-image-bundle-v1'){throw 'Sai dinh dang manifest.'}
$archive=Join-Path $bundle $manifest.imageTar
if((Get-FileHash -Algorithm SHA256 -LiteralPath $archive).Hash -ne $manifest.imageTarSha256){throw 'Image checksum mismatch; no load.'}
& docker image load --input $archive
if($LASTEXITCODE -ne 0){throw 'Docker image load failed.'}
Write-Output 'Images loaded. From pinned source checkout use g7-demo.cmd demo -Images <absolute manifest.json>.'
