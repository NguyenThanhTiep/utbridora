param([Parameter(Mandatory)][string]$Output)
$ErrorActionPreference='Stop'
$dfPath=[IO.Path]::GetFullPath($Output)
if($dfPath -notmatch '\\dataflow\\runtime\\target\\g3b1-[^\\]+\\synthetic-credentials\.dpapi$'){throw 'UNOWNED_CREDENTIAL_BACKUP'}
if(Test-Path -LiteralPath $dfPath){throw 'BACKUP_ALREADY_EXISTS'}
Add-Type -AssemblyName System.Security
$dfPlain=[Console]::In.ReadToEnd()
$dfBytes=[Text.Encoding]::UTF8.GetBytes($dfPlain)
try{
 $dfCipher=[Security.Cryptography.ProtectedData]::Protect($dfBytes,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)
 [IO.File]::WriteAllText($dfPath,[Convert]::ToBase64String($dfCipher),[Text.UTF8Encoding]::new($false))
}finally{[Array]::Clear($dfBytes,0,$dfBytes.Length);$dfPlain=$null}
