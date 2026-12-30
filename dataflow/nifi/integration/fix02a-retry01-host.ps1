param([Parameter(Mandatory)][int]$OwnerPid,[Parameter(Mandatory)][string]$StopFile,[int]$IntervalMs=1000,[string]$SupportDll)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Management
$dfStartId='DFRetry01Start-'+$PID;$dfStopId='DFRetry01Stop-'+$PID
$dfStart=[Management.ManagementEventWatcher]::new('SELECT * FROM Win32_ProcessStartTrace')
$dfStop=[Management.ManagementEventWatcher]::new('SELECT * FROM Win32_ProcessStopTrace')
$null=Register-ObjectEvent -InputObject $dfStart -EventName EventArrived -SourceIdentifier $dfStartId
$null=Register-ObjectEvent -InputObject $dfStop -EventName EventArrived -SourceIdentifier $dfStopId
$dfWatchStarted=$false
try {
 $dfStart.Start();$dfStop.Start();$dfWatchStarted=$true
 & (Join-Path $PSScriptRoot 'fix02a-host.ps1') -OwnerPid $OwnerPid -StopFile $StopFile -IntervalMs $IntervalMs
}finally{
 if($dfWatchStarted){Start-Sleep -Milliseconds 200}
 $dfEvents=@(foreach($dfKind in @(@{id=$dfStartId;kind='START'},@{id=$dfStopId;kind='STOP'})){foreach($dfE in @(Get-Event -SourceIdentifier $dfKind.id -ErrorAction SilentlyContinue)){$dfN=$dfE.SourceEventArgs.NewEvent;[pscustomobject]@{kind=$dfKind.kind;pid=[int]$dfN.ProcessID;parentPid=[int]$dfN.ParentProcessID;name=[string]$dfN.ProcessName;osEventUtc=[DateTime]::FromFileTimeUtc([long]$dfN.TIME_CREATED).ToString('o');exitStatus=if($dfKind.kind -eq 'STOP'){[int]$dfN.ExitStatus}else{$null}}}})
 $dfActive=@{};$dfActive[$PID]=@{start=(Get-Process -Id $PID).StartTime.ToUniversalTime().ToString('o')};$dfSelected=@()
 foreach($dfE in @($dfEvents|Sort-Object osEventUtc)){
  if($dfE.kind -eq 'START' -and $dfActive.ContainsKey($dfE.parentPid)){$dfActive[$dfE.pid]=@{start=$dfE.osEventUtc};$dfSelected+=$dfE}
  elseif($dfE.kind -eq 'STOP' -and $dfActive.ContainsKey($dfE.pid) -and $dfE.osEventUtc -ge $dfActive[$dfE.pid].start){$dfSelected+=$dfE;$dfActive.Remove($dfE.pid)}
 }
 $dfResult=[ordered]@{monitorPid=$PID;monitorCreatedUtc=(Get-Process -Id $PID).StartTime.ToUniversalTime().ToString('o');method='OS start/stop trace; only monitor descendants retained, no command line or Env';events=$dfSelected;finishedUtc=[DateTimeOffset]::UtcNow.ToString('o')}
 [IO.File]::WriteAllText(([IO.Path]::GetDirectoryName($StopFile)+'\compiler-and-descendant-audit.json'),($dfResult|ConvertTo-Json -Depth 6),[Text.UTF8Encoding]::new($false))
 try{$dfStart.Stop();$dfStop.Stop()}catch{};$dfStart.Dispose();$dfStop.Dispose()
 Unregister-Event -SourceIdentifier $dfStartId -ErrorAction SilentlyContinue;Unregister-Event -SourceIdentifier $dfStopId -ErrorAction SilentlyContinue
}
