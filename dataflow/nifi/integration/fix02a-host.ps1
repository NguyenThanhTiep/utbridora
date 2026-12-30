param([Parameter(Mandatory)][int]$OwnerPid,[Parameter(Mandatory)][string]$StopFile,[int]$IntervalMs=1000)
$ErrorActionPreference='Stop'
Add-Type -TypeDefinition @'
using System;using System.Runtime.InteropServices;
public static class DfFix02aMemory{
 [StructLayout(LayoutKind.Sequential)]public struct Status{public uint Length,Load;public ulong TotalPhys,AvailablePhys,TotalPageFile,AvailablePageFile,TotalVirtual,AvailableVirtual,Extra;}
 [DllImport("kernel32.dll",SetLastError=true)]static extern bool GlobalMemoryStatusEx(ref Status s);
 [DllImport("kernel32.dll",SetLastError=true)]public static extern bool GetSystemTimes(out long idle,out long kernel,out long user);
 public static Status Read(){Status s=new Status();s.Length=(uint)Marshal.SizeOf(typeof(Status));if(!GlobalMemoryStatusEx(ref s))throw new System.ComponentModel.Win32Exception();return s;}
}
'@
$dfPreviousCpu=$null;$dfCount=0;$dfPaging=$null
while($true){
 if(Test-Path -LiteralPath $StopFile){break}
 $dfWatch=[Diagnostics.Stopwatch]::StartNew()
 $dfAll=@(Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId)
 $dfIds=New-Object 'Collections.Generic.HashSet[int]';[void]$dfIds.Add($OwnerPid)
 do{$dfAdded=$false;foreach($dfProc in $dfAll){if($dfIds.Contains([int]$dfProc.ParentProcessId) -and $dfIds.Add([int]$dfProc.ProcessId)){$dfAdded=$true}}}while($dfAdded)
 $dfProcesses=@(foreach($dfId in $dfIds){try{$dfP=Get-Process -Id $dfId -ErrorAction Stop;[pscustomobject]@{pid=$dfId;name=$dfP.ProcessName;startUtc=$dfP.StartTime.ToUniversalTime().ToString('o');workingSet=[long]$dfP.WorkingSet64;peakWorkingSet=[long]$dfP.PeakWorkingSet64;privateBytes=[long]$dfP.PrivateMemorySize64;threads=$dfP.Threads.Count;cpuMs=$dfP.TotalProcessorTime.TotalMilliseconds}}catch{}})
 [long]$dfIdle=0;[long]$dfKernel=0;[long]$dfUser=0;if(-not [DfFix02aMemory]::GetSystemTimes([ref]$dfIdle,[ref]$dfKernel,[ref]$dfUser)){throw 'CPU_API_FAILED'}
 $dfCpu=$null;if($null -ne $dfPreviousCpu){$dfDelta=$dfKernel+$dfUser-$dfPreviousCpu.total;if($dfDelta -gt 0){$dfCpu=100*(1-($dfIdle-$dfPreviousCpu.idle)/$dfDelta)}};$dfPreviousCpu=@{total=$dfKernel+$dfUser;idle=$dfIdle}
 if($dfCount%5 -eq 0){try{$dfPg=Get-CimInstance Win32_PerfFormattedData_PerfOS_Memory;$dfPaging=[pscustomobject]@{at=[DateTimeOffset]::UtcNow.ToString('o');pagesPerSec=$dfPg.PagesPersec;pagesInputPerSec=$dfPg.PagesInputPersec;pagesOutputPerSec=$dfPg.PagesOutputPersec;pageFaultsPerSec=$dfPg.PageFaultsPersec}}catch{$dfPaging=$null}}
 $dfDisks=@(Get-PSDrive C,D | Select-Object Name,Free)
 $dfM=[DfFix02aMemory]::Read()
 [pscustomobject]@{utc=[DateTimeOffset]::UtcNow.ToString('o');local=[DateTimeOffset]::Now.ToString('o');monotonicTicks=[Diagnostics.Stopwatch]::GetTimestamp().ToString();monotonicFrequency=[Diagnostics.Stopwatch]::Frequency.ToString();total=[decimal]$dfM.TotalPhys;available=[decimal]$dfM.AvailablePhys;load=$dfM.Load;commitLimit=[decimal]$dfM.TotalPageFile;commitAvailable=[decimal]$dfM.AvailablePageFile;cpuPercent=$dfCpu;paging=$dfPaging;disks=$dfDisks;processes=$dfProcesses;samplerPid=$PID;collectionMs=$dfWatch.ElapsedMilliseconds}|ConvertTo-Json -Depth 6 -Compress
 $dfCount++;$dfDelay=[Math]::Max(0,$IntervalMs-$dfWatch.ElapsedMilliseconds);if($dfDelay){Start-Sleep -Milliseconds $dfDelay}
}
