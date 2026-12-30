param([Parameter(Mandatory)][string]$Run,[Parameter(Mandatory)][string]$Case,[switch]$NoStage)
$ErrorActionPreference='Stop'
$dfRoot=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../..'))
$dfRun=[IO.Path]::GetFullPath($Run)
if(-not $dfRun.StartsWith((Join-Path $dfRoot 'dataflow/runtime/target/g3b1-'))){throw 'UNOWNED_RUN'}
$dfSpecs=Get-Content -LiteralPath (Join-Path $dfRun 'fixture-spec.json') -Raw -Encoding UTF8|ConvertFrom-Json
$dfSpec=@($dfSpecs|Where-Object name -eq $Case)
if($dfSpec.Count -ne 1){throw 'CASE_NOT_FOUND'}
Import-Module (Join-Path $dfRoot 'dataflow/demo/SourceProducer.psm1') -Force
# Original producer only allows demo/target/*/inbox. Publish there, then atomically stage the exact bytes
# into this run's private runtime inbox with the producer's fresh mtime. Never touch original runtime inbox.
$dfPrivate=Join-Path $dfRoot ('dataflow/demo/target/'+[IO.Path]::GetFileName($dfRun)+'/inbox')
foreach($dfSource in @('journal','tasks')){New-Item -ItemType Directory -Path (Join-Path $dfPrivate $dfSource) -Force|Out-Null}
$dfBytes=[IO.File]::ReadAllBytes((Join-Path (Join-Path $dfRun 'raw') $dfSpec[0].file))
try{
 $dfPublished=Publish-SyntheticSource -Source $dfSpec[0].source -Inbox $dfPrivate -Bytes $dfBytes -Generation ([guid]$dfSpec[0].generation)
 $dfTarget=Join-Path (Join-Path (Join-Path $dfRun 'inbox') $dfSpec[0].source) ([IO.Path]::GetFileName($dfPublished.File))
 if($NoStage){$dfTarget=$dfPublished.File}
 if(-not $NoStage -and -not (Test-Path -LiteralPath $dfTarget)){
  $dfPending=$dfTarget+'.part'
  $dfStream=[IO.File]::Open($dfPending,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
  try{$dfStream.Write($dfBytes,0,$dfBytes.Length);$dfStream.Flush($true)}finally{$dfStream.Dispose()}
  [IO.File]::SetLastWriteTimeUtc($dfPending,[IO.File]::GetLastWriteTimeUtc($dfPublished.File))
  [IO.File]::Move($dfPending,$dfTarget)
 }
 [pscustomobject]@{case=$Case;status=$dfPublished.Status;generation=$dfPublished.Generation;bytes=$dfBytes.Length;records=$dfPublished.Records;file=$dfTarget;mtime=[IO.File]::GetLastWriteTimeUtc($dfTarget).ToString('o')}|ConvertTo-Json -Compress
}catch{[pscustomobject]@{case=$Case;status='PRODUCER_REJECTED';reason=$_.Exception.Message}|ConvertTo-Json -Compress}
