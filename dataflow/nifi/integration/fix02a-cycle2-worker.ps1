param([Parameter(Mandatory)][string]$Envelope)
$ErrorActionPreference='Stop'
Add-Type -TypeDefinition @'
using System.IO;using System.Threading.Tasks;
public static class DfCycle2Streams{
 public static async Task Pump(Stream source,Stream destination){byte[] bytes=new byte[16384];int count;while((count=await source.ReadAsync(bytes,0,bytes.Length).ConfigureAwait(false))>0){await destination.WriteAsync(bytes,0,count).ConfigureAwait(false);await destination.FlushAsync().ConfigureAwait(false);}}
}
'@
$dfSpec=Get-Content -LiteralPath $Envelope -Raw -Encoding UTF8 | ConvertFrom-Json
$dfEncoding=[Text.UTF8Encoding]::new($false)
$dfSelf=Get-Process -Id $PID
$dfAudit=[ordered]@{role=$dfSpec.role;nonce=$dfSpec.nonce;workerPid=$PID;workerCreatedUtc=$dfSelf.StartTime.ToUniversalTime().ToString('o');requestedAt=$dfSpec.requestedAt;childPid=$null;childCreatedUtc=$null;requestedTermination='NONE';observedExitCode=$null;observedSignal=$null;closedUtc=$null;timeout=$false;error=$null}
function Save-Audit { [IO.File]::WriteAllText($dfSpec.audit,($dfAudit|ConvertTo-Json -Depth 8),$dfEncoding) }
function Quote-Argument([string]$Value) {
 if($Value.Length -gt 0 -and $Value -notmatch '[\s"]'){return $Value}
 $dfOut='"';$dfSlashes=0
 foreach($dfChar in $Value.ToCharArray()){
  if($dfChar -eq '\'){$dfSlashes++;continue}
  if($dfChar -eq '"'){$dfOut+=(''+('\'*(2*$dfSlashes+1)))+'"'}else{$dfOut+=(''+('\'*$dfSlashes))+$dfChar}
  $dfSlashes=0
 }
 return $dfOut+(''+('\'*(2*$dfSlashes)))+'"'
}
Save-Audit
try {
 if($dfSpec.bin -notmatch '(?i)(?:^|\\)(?:docker|git|wsl|netstat|powershell|node)(?:\.exe)?$'){throw 'WORKER_BINARY_NOT_ALLOWED'}
 $dfInfo=[Diagnostics.ProcessStartInfo]::new();$dfInfo.FileName=$dfSpec.bin
 $dfInfo.Arguments=(@($dfSpec.args|ForEach-Object {Quote-Argument ([string]$_)}) -join ' ')
 $dfInfo.WorkingDirectory=$dfSpec.cwd;$dfInfo.UseShellExecute=$false;$dfInfo.CreateNoWindow=$true;$dfInfo.WindowStyle=[Diagnostics.ProcessWindowStyle]::Hidden
 $dfInfo.RedirectStandardInput=$true;$dfInfo.RedirectStandardOutput=$true;$dfInfo.RedirectStandardError=$true
 $dfChild=[Diagnostics.Process]::new();$dfChild.StartInfo=$dfInfo
 if(-not $dfChild.Start()){throw 'HELPER_START_FAILED'}
 $dfAudit.childPid=$dfChild.Id;$dfAudit.childCreatedUtc=$dfChild.StartTime.ToUniversalTime().ToString('o');Save-Audit
 $dfInput=[DfCycle2Streams]::Pump([Console]::OpenStandardInput(),$dfChild.StandardInput.BaseStream)
 $dfOutput=[DfCycle2Streams]::Pump($dfChild.StandardOutput.BaseStream,[Console]::OpenStandardOutput())
 $dfError=[DfCycle2Streams]::Pump($dfChild.StandardError.BaseStream,[Console]::OpenStandardError())
 $dfClock=[Diagnostics.Stopwatch]::StartNew();$dfInputClosed=$false
 while(-not $dfChild.WaitForExit(25)){
  if(-not $dfInputClosed -and $dfInput.IsCompleted){
   $dfChild.StandardInput.Close();$dfInputClosed=$true;$dfAudit.requestedTermination='STDIN_EOF_NO_SIGNAL';Save-Audit
  }
  if($dfClock.ElapsedMilliseconds -ge [long]$dfSpec.timeoutMs){
   $dfAudit.timeout=$true
   if(-not $dfInputClosed){$dfChild.StandardInput.Close();$dfInputClosed=$true}
   $dfAudit.requestedTermination='DEADLINE_STDIN_CLOSE_NO_KILL';Save-Audit
   if(-not $dfChild.WaitForExit(5000)){throw 'HELPER_STILL_RUNNING_NO_FORCED_KILL'}
  }
 }
 $dfChild.WaitForExit()
 if($dfAudit.requestedTermination -eq 'NONE'){$dfAudit.requestedTermination='NATURAL_EXIT_NO_SIGNAL'}
 $dfAudit.observedExitCode=$dfChild.ExitCode
 if(-not $dfOutput.Wait(5000) -or -not $dfError.Wait(5000)){throw 'HELPER_OUTPUT_DRAIN_TIMEOUT'}
 $dfAudit.closedUtc=[DateTimeOffset]::UtcNow.ToString('o');Save-Audit
 exit $dfChild.ExitCode
}catch{
 $dfAudit.error=$_.Exception.Message;$dfAudit.closedUtc=[DateTimeOffset]::UtcNow.ToString('o');Save-Audit
 [Console]::Error.WriteLine('AUDITED_HELPER_FAILED: '+$dfAudit.error);exit 91
}
