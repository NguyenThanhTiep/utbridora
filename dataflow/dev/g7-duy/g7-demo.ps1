[CmdletBinding()]
param(
  [Parameter(Position=0)][ValidateSet('doctor','setup','start','status','demo','renew','stop','rehearse')][string]$Command='doctor',
  [string]$Until,[int]$ExpectedVersion=0,[switch]$Apply,[switch]$NoBrowser,[switch]$ColdBuild,[switch]$TestFixtures,[string]$Images,
  [ValidateSet('gateway','lease','anchor')][string]$Kind='gateway',[string]$Root,[string]$Purpose
)
$ErrorActionPreference='Stop'
$repoRoot=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../..'))
$pythonCommand=Get-Command python -ErrorAction SilentlyContinue
if(-not $pythonCommand){throw 'Can Python 3.11+ tren PATH hoac dung local-tools.ps1 de cai rieng trong checkout. Khong doi ExecutionPolicy toan may.'}
$arguments=@((Join-Path $PSScriptRoot 'lifecycle.py'),$Command)
if($Until){$arguments+=@('--until',$Until)}
if($ExpectedVersion){$arguments+=@('--expected-version',[string]$ExpectedVersion)}
if($Apply){$arguments+='--apply'}
if($NoBrowser){$arguments+='--no-browser'}
if($ColdBuild){$arguments+='--cold-build'}
if($TestFixtures){$arguments+='--test-fixtures'}
if($Images){$arguments+=@('--images',[IO.Path]::GetFullPath($Images))}
if($Command -eq 'renew'){$arguments+=@('--kind',$Kind);if($Root){$arguments+=@('--root',$Root)};if($Purpose){$arguments+=@('--purpose',$Purpose)}}
Push-Location -LiteralPath $repoRoot
$launcherCode="import runpy,sys;from pathlib import Path;p=Path(sys.argv[1]);sys.path.insert(0,str(p.parent));sys.argv=sys.argv[1:];runpy.run_path(str(p),run_name='__main__')"
try { & $pythonCommand.Source -u -c $launcherCode @arguments; if($LASTEXITCODE -ne 0){throw "G7 $Command failed; xem checkpoint/log local da loc."} }
finally { Pop-Location }
