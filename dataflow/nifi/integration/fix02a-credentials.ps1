param([Parameter(Mandatory)][string]$File)
$ErrorActionPreference='Stop'
$dfFull=[IO.Path]::GetFullPath($File)
if($dfFull -notmatch '\\dataflow\\runtime\\target\\g3b2b-fix02a-continue-[A-Za-z0-9-]+\\(?:mysql-baseline|mysql-candidate|nifi)-[A-Za-z0-9-]+\\synthetic-credentials\.dpapi$'){throw 'NOT_NEW_FIX02A_TRIAL'}
if(Test-Path -LiteralPath $dfFull){throw 'BACKUP_EXISTS_NO_OVERWRITE'}
Add-Type -AssemblyName System.Security
$dfBytes=[Text.Encoding]::UTF8.GetBytes([Console]::In.ReadToEnd())
try{[IO.File]::WriteAllText($dfFull,[Convert]::ToBase64String([Security.Cryptography.ProtectedData]::Protect($dfBytes,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)),[Text.UTF8Encoding]::new($false))}finally{[Array]::Clear($dfBytes,0,$dfBytes.Length)}
