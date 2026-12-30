param([int]$Count=1,[int]$IntervalSeconds=2)
$ErrorActionPreference='Stop'
Add-Type -TypeDefinition @'
using System;using System.Runtime.InteropServices;
public static class DfFix01WinMemory {
 [StructLayout(LayoutKind.Sequential)] public struct Status {
  public uint Length,Load;
  public ulong TotalPhys,AvailablePhys,TotalPageFile,AvailablePageFile,TotalVirtual,AvailableVirtual,AvailableExtendedVirtual;
 }
 [DllImport("kernel32.dll",SetLastError=true)] static extern bool GlobalMemoryStatusEx(ref Status value);
 public static Status Read(){Status s=new Status();s.Length=(uint)Marshal.SizeOf(typeof(Status));if(!GlobalMemoryStatusEx(ref s))throw new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error());return s;}
}
'@
$dfN=0
while($Count -eq 0 -or $dfN -lt $Count){
 $dfM=[DfFix01WinMemory]::Read()
 [pscustomobject]@{utc=[DateTimeOffset]::UtcNow.ToString('o');local=[DateTimeOffset]::Now.ToString('o');monotonicTicks=[Diagnostics.Stopwatch]::GetTimestamp().ToString();monotonicFrequency=[Diagnostics.Stopwatch]::Frequency.ToString();total=[decimal]$dfM.TotalPhys;available=[decimal]$dfM.AvailablePhys;totalGiB=([decimal]$dfM.TotalPhys/1073741824);availableGiB=([decimal]$dfM.AvailablePhys/1073741824);commitLimit=[decimal]$dfM.TotalPageFile;commitAvailable=[decimal]$dfM.AvailablePageFile;load=$dfM.Load;samplerPid=$PID}|ConvertTo-Json -Compress
 $dfN++
 if($Count -ne 0 -and $dfN -ge $Count){break}
 if(Test-Path -LiteralPath (Join-Path $PSScriptRoot 'stop-memory-watch')){break}
 Start-Sleep -Seconds $IntervalSeconds
}

