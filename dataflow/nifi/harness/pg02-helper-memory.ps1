param([Parameter(Mandatory=$true)][int]$OwnerPid)
$ErrorActionPreference='Stop'
$taskProcesses=@(Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,Name,WorkingSetSize,PeakWorkingSetSize)
$taskIds=New-Object 'System.Collections.Generic.HashSet[int]'
[void]$taskIds.Add($OwnerPid)
do { $taskAdded=$false; foreach($taskProcess in $taskProcesses){if($taskIds.Contains([int]$taskProcess.ParentProcessId) -and $taskIds.Add([int]$taskProcess.ProcessId)){$taskAdded=$true}} } while($taskAdded)
$taskRows=@($taskProcesses | Where-Object {$taskIds.Contains([int]$_.ProcessId)} | ForEach-Object {[pscustomobject][ordered]@{pid=[int]$_.ProcessId;parent=[int]$_.ParentProcessId;name=$_.Name;workingSetBytes=[long]$_.WorkingSetSize;peakWorkingSetBytes=([long]$_.PeakWorkingSetSize*1024)}})
[ordered]@{at=(Get-Date).ToUniversalTime().ToString('o');ownerPid=$OwnerPid;processes=$taskRows;workingSetBytes=($taskRows | Measure-Object workingSetBytes -Sum).Sum;sumProcessPeakWorkingSetBytes=($taskRows | Measure-Object peakWorkingSetBytes -Sum).Sum;includesOnlyOwnerAndDescendants=$true;peakSumIsNotConcurrentPeak=$true} | ConvertTo-Json -Depth 5 -Compress
