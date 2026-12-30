param([Parameter(Mandatory)][string]$Run)
$ErrorActionPreference='Stop'
$dfRoot=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../..'))
$dfRun=[IO.Path]::GetFullPath($Run)
if(-not $dfRun.StartsWith((Join-Path $dfRoot 'dataflow/runtime/target/g3b1-'))){throw 'UNOWNED_RUN'}
Import-Module (Join-Path $dfRoot 'dataflow/demo/SourceProducer.psm1') -Force
$dfProbe=Join-Path $dfRoot ('dataflow/demo/target/'+[IO.Path]::GetFileName($dfRun)+'-path-probe')
$dfInbox=Join-Path $dfProbe 'inbox'
foreach($dfDir in @('inbox/tasks','inbox/journal','target-inbox/tasks','target-inbox/journal','junction')){New-Item -ItemType Directory -Path (Join-Path $dfProbe $dfDir) -Force|Out-Null}
$dfBytes=[IO.File]::ReadAllBytes((Join-Path $dfRun 'raw/s10-tasks.json'))
$dfTarget=Join-Path $dfProbe 'target.json'
[IO.File]::WriteAllBytes($dfTarget,$dfBytes)
$dfHash=(Get-FileHash -LiteralPath $dfTarget -Algorithm SHA256).Hash
$dfResults=@()
function Invoke-ExpectedRejection([string]$Name,[string]$Inbox){
 try{$dfUnexpected=Publish-SyntheticSource -Source tasks -Inbox $Inbox -Bytes $dfBytes -Generation ([guid]::NewGuid());throw 'UNEXPECTED_PUBLICATION'}
 catch{if($_.Exception.Message -eq 'UNEXPECTED_PUBLICATION'){throw};[pscustomobject]@{name=$Name;status='PASS';verification='PRODUCER_FILESYSTEM_RUNTIME';reason=$_.Exception.Message}}
}
$dfResults+=Invoke-ExpectedRejection -Name 'PATH01-traversal' -Inbox ($dfInbox+'/../inbox')
if($dfResults[-1].reason -notmatch 'PATH_TRAVERSAL'){throw 'WRONG_TRAVERSAL_GUARD'}
$dfJunction=Join-Path $dfProbe 'junction/inbox'
New-Item -ItemType Junction -Path $dfJunction -Target (Join-Path $dfProbe 'target-inbox')|Out-Null
try{
 $dfResults+=Invoke-ExpectedRejection -Name 'PATH02-junction-inbox' -Inbox $dfJunction
 if($dfResults[-1].reason -notmatch 'REPARSE'){throw 'WRONG_JUNCTION_GUARD'}
}finally{
 $dfItem=Get-Item -LiteralPath $dfJunction -Force
 if(($dfItem.Attributes -band [IO.FileAttributes]::ReparsePoint)-eq 0){throw 'REFUSE_NONLINK_DELETE'}
 [IO.Directory]::Delete($dfJunction,$false)
}
$dfSym=Join-Path $dfInbox ('tasks/tasks-'+[guid]::NewGuid().ToString('D')+'.ready.json')
try{
 try{New-Item -ItemType SymbolicLink -Path $dfSym -Target $dfTarget -ErrorAction Stop|Out-Null}
 catch{$dfResults+=[pscustomobject]@{name='PATH03-symlink-ready';status='NOT_RUN_PRIVILEGE';reason='Link creation denied; no privilege or ACL change'}; $dfSym=$null}
 if($dfSym){$dfResults+=Invoke-ExpectedRejection -Name 'PATH03-symlink-ready' -Inbox $dfInbox;if($dfResults[-1].reason -notmatch 'REPARSE'){throw 'WRONG_SYMLINK_GUARD'}}
}finally{
 if($dfSym -and (Test-Path -LiteralPath $dfSym)){
  $dfItem=Get-Item -LiteralPath $dfSym -Force
  if(($dfItem.Attributes -band [IO.FileAttributes]::ReparsePoint)-eq 0){throw 'REFUSE_NONLINK_DELETE'}
  [IO.File]::Delete($dfSym)
 }
}
if((Get-FileHash -LiteralPath $dfTarget -Algorithm SHA256).Hash -ne $dfHash){throw 'LINK_TARGET_CHANGED'}
[pscustomobject]@{cases=$dfResults;targetPreserved=$true;windowsPrivilegeChanges=0;niFiRuntime='NOT_RUN_FOR_PATH_NEGATIVES'}|ConvertTo-Json -Depth 6 -Compress
