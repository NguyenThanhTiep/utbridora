param([Parameter(Mandatory)][string]$Session,[Parameter(Mandatory)][string]$CaseId,[Parameter(Mandatory)][ValidateSet('journal','tasks')][string]$Source,[Parameter(Mandatory)][guid]$Generation,[switch]$IsolatedFileTest)
$ErrorActionPreference='Stop'
$dfRoot=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../..'))
$dfSession=[IO.Path]::GetFullPath($Session)
if([IO.Path]::GetDirectoryName($dfSession) -ne (Join-Path $dfRoot 'dataflow/runtime/target') -or [IO.Path]::GetFileName($dfSession) -notmatch '^g3b2b-fix02-[A-Za-z0-9-]+$'){throw 'UNOWNED_SESSION'}
if($CaseId -cnotmatch '^[a-f0-9-]{36}$'){throw 'INVALID_CASE_ID'}
Import-Module (Join-Path $dfRoot 'dataflow/demo/SourceProducer.psm1') -Force
$dfPrivate=Join-Path $dfRoot ('dataflow/demo/target/'+[IO.Path]::GetFileName($dfSession)+'/'+$CaseId+'/inbox')
$dfTargetRoot=Join-Path $dfRoot ('dataflow/runtime/target/g3b2b-20261228T085848196Z-b181fea9/nifi/inbox/fix02/'+[IO.Path]::GetFileName($dfSession)+'/'+$CaseId)
if($IsolatedFileTest){if([IO.Path]::GetFileName($dfSession) -notmatch '^g3b2b-fix02-unit-'){throw 'UNIT_NAMESPACE_REQUIRED'};$dfTargetRoot=Join-Path $dfSession ('isolated-file-test/'+$CaseId)}
foreach($dfBase in @($dfPrivate,$dfTargetRoot)){foreach($dfKind in @('journal','tasks')){$dfCurrent=Join-Path $dfBase $dfKind;while($dfCurrent.Length -gt $dfRoot.Length){if((Test-Path -LiteralPath $dfCurrent) -and ([IO.File]::GetAttributes($dfCurrent) -band [IO.FileAttributes]::ReparsePoint) -ne 0){throw 'REPARSE_POINT'};$dfCurrent=[IO.Path]::GetDirectoryName($dfCurrent)}}}
foreach($dfPath in @($dfPrivate,$dfTargetRoot)){foreach($dfKind in @('journal','tasks')){[IO.Directory]::CreateDirectory((Join-Path $dfPath $dfKind))|Out-Null}}
$dfBytes=[Convert]::FromBase64String([Console]::In.ReadToEnd())
try{
 $dfPublished=Publish-SyntheticSource -Source $Source -Inbox $dfPrivate -Bytes $dfBytes -Generation $Generation
 $dfTarget=Join-Path (Join-Path $dfTargetRoot $Source) ([IO.Path]::GetFileName($dfPublished.File))
 if(Test-Path -LiteralPath $dfTarget){if(([IO.File]::GetAttributes($dfTarget) -band [IO.FileAttributes]::ReparsePoint) -ne 0){throw 'REPARSE_POINT'};if([Convert]::ToBase64String([IO.File]::ReadAllBytes($dfTarget)) -cne [Convert]::ToBase64String($dfBytes)){throw 'IMMUTABLE_TARGET_CONFLICT'}}else{
  $dfPart=$dfTarget+'.'+[guid]::NewGuid().ToString('N')+'.part'
  $dfStream=[IO.File]::Open($dfPart,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
  try{$dfStream.Write($dfBytes,0,$dfBytes.Length);$dfStream.Flush($true)}finally{$dfStream.Dispose()}
  [IO.File]::SetLastWriteTimeUtc($dfPart,[IO.File]::GetLastWriteTimeUtc($dfPublished.File));[IO.File]::Move($dfPart,$dfTarget)
 }
 [pscustomobject]@{status=$dfPublished.Status;source=$Source;generation=$Generation.ToString('D');file=$dfTarget;records=$dfPublished.Records;bytes=$dfBytes.Length}|ConvertTo-Json -Compress
}catch{
 if($_.Exception.Message -in @('RAW_LIMIT','EMPTY_BYTES','TASK_ROOT','RECORD_LIMIT','JOURNAL_HEADER','JOURNAL_RECORD_SHAPE','FILE_VERSION_CONFLICT')){[pscustomobject]@{status='PRODUCER_REJECTED';reason=$_.Exception.Message}|ConvertTo-Json -Compress}else{throw}
}
