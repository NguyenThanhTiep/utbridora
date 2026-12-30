param([Parameter(Mandatory)][string]$InputFile)
$ErrorActionPreference='Stop'
$dfPath=[IO.Path]::GetFullPath($InputFile)
if($dfPath -notmatch '\\dataflow\\runtime\\target\\g3b1-[^\\]+\\synthetic-credentials\.dpapi$'){throw 'UNOWNED_BACKUP'}
Add-Type -AssemblyName System.Security
$dfCipher=[Convert]::FromBase64String([IO.File]::ReadAllText($dfPath))
$dfBytes=[Security.Cryptography.ProtectedData]::Unprotect($dfCipher,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)
try{[Console]::Out.Write([Text.Encoding]::UTF8.GetString($dfBytes))}finally{[Array]::Clear($dfBytes,0,$dfBytes.Length)}
