param(
    [string]$OutputDirectory = (Join-Path $PSScriptRoot '..\..\deploy\trust-anchors'),
    [string]$Source = 'https://rootca.gov.vn'
)
# Downloads the Vietnam National Root CA and public CA certificates published on rootca.gov.vn and writes each CA
# certificate once as DER (<first 16 hex of SHA-256>.cer). Time-stamping / archive authorities (TSA, LTA, ERD, EMA)
# are skipped because they never issue enterprise signing certificates. Review the diff before committing.
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$pages = 'rootca','bkavca','fptca','viettelca','vnptca','ca2','safeca','smartsign','newtelca','efyca','trustca','misa-ca','nc-ca',
    'lcs-ca','cmc-ca','easyca','FastCA','I-CA','Hilo-CA','ONE-CA','WINCA','MATBAO-CA','E-CA','Mobifone_CA','VNPAY-CA','IntrustCA','MKCA'
$skip = '(?i)time.?stamp|\bTSA\b|\bLTA\b|\bERD\b|\bEMA\b'
$web = New-Object Net.WebClient
$web.Headers['User-Agent'] = 'Mozilla/5.0'
$links = foreach ($page in $pages) {
    $html = $web.DownloadString("$Source/templates/$page.html")
    [regex]::Matches($html, "$([regex]::Escape($Source))/crt/[^'""]+") | ForEach-Object { $_.Value }
}
$links = $links | Sort-Object -Unique
$sha = [Security.Cryptography.SHA256]::Create()
$found = @{}
foreach ($link in $links) {
    $bundle = New-Object Security.Cryptography.X509Certificates.X509Certificate2Collection
    $bundle.Import($web.DownloadData($link.Replace(' ', '%20')))
    foreach ($cert in $bundle) {
        $name = ([BitConverter]::ToString($sha.ComputeHash($cert.RawData)) -replace '-', '').Substring(0, 16).ToLowerInvariant()
        if (-not $found.ContainsKey($name)) { $found[$name] = $cert }
    }
}
New-Item -ItemType Directory -Force -Path $OutputDirectory | Out-Null
Get-ChildItem -LiteralPath $OutputDirectory -Filter '*.cer' | Remove-Item
$kept = 0
foreach ($entry in $found.GetEnumerator()) {
    $cert = $entry.Value
    $ca = $cert.Extensions | Where-Object { $_ -is [Security.Cryptography.X509Certificates.X509BasicConstraintsExtension] -and $_.CertificateAuthority }
    $commonName = $cert.GetNameInfo([Security.Cryptography.X509Certificates.X509NameType]::SimpleName, $false)
    if (-not $ca -or $commonName -match $skip) { Write-Host "skip  $commonName"; continue }
    [IO.File]::WriteAllBytes((Join-Path $OutputDirectory "$($entry.Key).cer"), $cert.RawData)
    $kept++
}
Write-Host "Files: $($links.Count) | distinct certificates: $($found.Count) | trust anchors written: $kept -> $OutputDirectory"
