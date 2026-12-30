param([Parameter(Mandatory)][ValidateSet('Restore')][string]$Operation)
$ErrorActionPreference='Stop'
# Only the explicitly authorized synthetic target. No alternate path, key or identity.
$dfFile='D:\HKDN-TTTV-UTH\UTBridora_SourceCode\utbridora-dataflow\dataflow\runtime\target\g3b2b-fix02a-continue-20261229T033502753Z-6716ce9a\nifi-20261229T034559382Z-5d2308\synthetic-credentials.dpapi'
if((Get-Item -LiteralPath $dfFile).Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'CREDENTIAL_REPARSE_REJECTED'}
Add-Type -AssemblyName System.Security
$dfEncrypted=[Convert]::FromBase64String([IO.File]::ReadAllText($dfFile))
$dfClear=[Security.Cryptography.ProtectedData]::Unprotect($dfEncrypted,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)
try{[Console]::Out.Write([Text.Encoding]::UTF8.GetString($dfClear))}finally{[Array]::Clear($dfClear,0,$dfClear.Length);[Array]::Clear($dfEncrypted,0,$dfEncrypted.Length)}
