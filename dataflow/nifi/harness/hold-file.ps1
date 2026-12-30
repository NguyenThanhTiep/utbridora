param([Parameter(Mandatory)][string]$File,[Parameter(Mandatory)][string]$Marker)
$ErrorActionPreference='Stop'
$dfPath=[IO.Path]::GetFullPath($File)
if($dfPath -notmatch '\\dataflow\\runtime\\target\\g3b1-[^\\]+\\inbox\\tasks\\tasks-[0-9a-f-]+\.ready\.json$'){throw 'UNOWNED_FILE'}
$dfStream=[IO.File]::Open($dfPath,[IO.FileMode]::Open,[IO.FileAccess]::Read,[IO.FileShare]::None)
try{
 [IO.File]::WriteAllText($Marker,'LOCKED')
 $dfUntil=[DateTime]::UtcNow.AddSeconds(30)
 while([DateTime]::UtcNow -lt $dfUntil -and -not (Test-Path -LiteralPath ($Marker+'.stop'))){Start-Sleep -Milliseconds 100}
}finally{$dfStream.Dispose()}
