param([Parameter(Mandatory)][string]$Directory,[Parameter(Mandatory)][int]$OwnerPid,[Parameter(Mandatory)][string]$Nonce,[Parameter(Mandatory)][string]$Key)
$ErrorActionPreference='Stop';$dfEncoding=[Text.UTF8Encoding]::new($false)
if($Key -notmatch '^[a-f0-9]{64}$'){throw 'INVALID_MUTEX_KEY'}
$dfMutex=[Threading.Mutex]::new($false,('Global\UTB-DF-Cycle2-'+$Key));$dfHeld=$false
$dfLease=[ordered]@{status='ACQUIRING';nonce=$Nonce;pid=$PID;createdUtc=(Get-Process -Id $PID).StartTime.ToUniversalTime().ToString('o');ownerPid=$OwnerPid;ownerCreatedUtc=(Get-Process -Id $OwnerPid).StartTime.ToUniversalTime().ToString('o');mutexKey=$Key;requestedTermination='NONE';releasedUtc=$null}
function Save-Lease { [IO.File]::WriteAllText((Join-Path $Directory 'lease.json'),($dfLease|ConvertTo-Json),$dfEncoding) }
try{
 try{$dfHeld=$dfMutex.WaitOne(0)}catch [Threading.AbandonedMutexException]{$dfHeld=$true;$dfLease.status='ABANDONED_REQUIRES_REVIEW';Save-Lease;throw 'ABANDONED_LEASE_REQUIRES_REVIEW'}
 if(-not $dfHeld){throw 'TARGET_LEASE_BUSY'}
 $dfLease.status='HELD';Save-Lease;[Console]::Out.WriteLine('LEASE_HELD');[Console]::Out.Flush()
 [void][Console]::In.ReadToEnd();$dfLease.requestedTermination='STDIN_EOF';$dfLease.status='RELEASED'
}catch{$dfLease.status='ERROR';$dfLease.error=$_.Exception.Message;throw}
finally{if($dfHeld){$dfMutex.ReleaseMutex()};$dfMutex.Dispose();$dfLease.releasedUtc=[DateTimeOffset]::UtcNow.ToString('o');Save-Lease}
