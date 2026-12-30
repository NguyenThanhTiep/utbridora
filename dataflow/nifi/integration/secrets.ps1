param([Parameter(Mandatory=$true)][ValidateSet('Protect','Unprotect')][string]$Mode,[Parameter(Mandatory=$true)][string]$File)
$ErrorActionPreference='Stop'
$dfPath=[IO.Path]::GetFullPath($File)
if($dfPath -notmatch '\\dataflow\\runtime\\target\\g3b2b-[^\\]+\\synthetic-credentials\.dpapi$'){throw 'UNOWNED_G3B2B_CREDENTIAL_FILE'}
Add-Type -AssemblyName System.Security
if($Mode -eq 'Protect'){
 if(Test-Path -LiteralPath $dfPath){throw 'BACKUP_ALREADY_EXISTS'}
 $dfBytes=[Text.Encoding]::UTF8.GetBytes([Console]::In.ReadToEnd())
 try{[IO.File]::WriteAllText($dfPath,[Convert]::ToBase64String([Security.Cryptography.ProtectedData]::Protect($dfBytes,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)),[Text.UTF8Encoding]::new($false))}finally{[Array]::Clear($dfBytes,0,$dfBytes.Length)}
}else{
 $dfBytes=[Security.Cryptography.ProtectedData]::Unprotect([Convert]::FromBase64String([IO.File]::ReadAllText($dfPath)),$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)
 try{[Console]::Out.Write([Text.Encoding]::UTF8.GetString($dfBytes))}finally{[Array]::Clear($dfBytes,0,$dfBytes.Length)}
}
