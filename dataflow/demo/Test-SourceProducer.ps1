$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
Import-Module (Join-Path $PSScriptRoot 'SourceProducer.psm1') -Force

$fixtureDir = Join-Path $PSScriptRoot 'fixtures'
$manifest = Get-Content -LiteralPath (Join-Path $fixtureDir 'manifest.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$utf8 = [Text.UTF8Encoding]::new($false, $true)
$journal = [IO.File]::ReadAllBytes((Join-Path $fixtureDir 'journal.csv'))
$tasks = [IO.File]::ReadAllBytes((Join-Path $fixtureDir 'tasks.json'))
$target = Join-Path $PSScriptRoot 'target'
if (-not (Test-Path -LiteralPath $target)) { $null = New-Item -ItemType Directory -Path $target }
if ((Get-Item -LiteralPath $target -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) {
    throw 'Unsafe test output'
}
$run = (New-Item -ItemType Directory -Path (Join-Path $target "g1b-$([guid]::NewGuid().ToString('N'))")).FullName
$inbox = (New-Item -ItemType Directory -Path (Join-Path $run 'inbox')).FullName
$cases = (New-Item -ItemType Directory -Path (Join-Path $run 'cases')).FullName
$journalDir = (New-Item -ItemType Directory -Path (Join-Path $inbox 'journal')).FullName
$taskDir = (New-Item -ItemType Directory -Path (Join-Path $inbox 'tasks')).FullName
$evidence = [Collections.Generic.List[object]]::new()
$passes = [Collections.Generic.List[string]]::new()

function Check([bool]$Condition, [string]$Case) {
    if (-not $Condition) { throw "FAIL $Case" }
    $passes.Add($Case)
    Write-Output "PASS $Case"
}

function Rejected([scriptblock]$Action, [string]$Code) {
    try { $null = & $Action } catch { return $_.Exception.Message -match [regex]::Escape($Code) }
    return $false
}

function Record-File([string]$Name, [string]$Path, $Count, [string]$Expectation) {
    $item = Get-Item -LiteralPath $Path -Force
    $evidence.Add([pscustomobject]@{
        name = $Name; relativePath = $item.FullName.Substring($run.Length + 1).Replace('\', '/')
        bytes = $item.Length; sha256 = (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash.ToLowerInvariant()
        records = $Count; expected = $Expectation; mtimeUtc = $item.LastWriteTimeUtc.ToString('o')
    })
}

function Save-Variant([string]$Name, [byte[]]$Bytes, $Count, [string]$Expectation) {
    $path = Join-Path $cases $Name
    [IO.File]::WriteAllBytes($path, $Bytes)
    Record-File $Name $path $Count $Expectation
    return $path
}

foreach ($source in $manifest.files) {
    $fixture = Join-Path $fixtureDir $source.file
    Check ((Get-Item -LiteralPath $fixture).Length -eq $source.bytes -and
        (Get-FileHash -LiteralPath $fixture -Algorithm SHA256).Hash -eq $source.sha256) "canonical $($source.file)"
}
Check ($utf8.GetString($journal) -match '[^\x00-\x7F]' -and $utf8.GetString($tasks) -match '[^\x00-\x7F]') 'Vietnamese UTF-8'

$partial = Join-Path $journalDir 'unfinished.part'
[IO.File]::WriteAllText($partial, 'incomplete', $utf8)
$wrongName = Join-Path $journalDir 'journal-not-a-uuid.ready.csv'
[IO.File]::WriteAllBytes($wrongName, $journal)
Record-File 'unfinished .part' $partial $null 'ignored as generation'
Record-File 'invalid filename' $wrongName 11 'ignored as generation'

$eventId = "G1B-$([guid]::NewGuid())"
$watch = [IO.FileSystemWatcher]::new($journalDir)
$watch.NotifyFilter = [IO.NotifyFilters]::FileName
$null = Register-ObjectEvent -InputObject $watch -EventName Renamed -SourceIdentifier $eventId
try {
    $watch.EnableRaisingEvents = $true
    $a = Publish-SyntheticSource -Source journal -Inbox $inbox -Bytes $journal
    $rename = Wait-Event -SourceIdentifier $eventId -Timeout 3
    Check ($null -ne $rename -and $rename.SourceEventArgs.OldName -like '*.part' -and
        $rename.SourceEventArgs.Name -eq [IO.Path]::GetFileName($a.File)) 'atomic .part -> .ready rename observed'
} finally {
    $watch.Dispose()
    Unregister-Event -SourceIdentifier $eventId
    foreach ($pendingEvent in @(Get-Event -SourceIdentifier $eventId -ErrorAction SilentlyContinue)) {
        Remove-Event -EventIdentifier $pendingEvent.EventIdentifier
    }
}
$b = Publish-SyntheticSource -Source tasks -Inbox $inbox -Bytes $tasks
Check ($a.Records -eq 11 -and $a.Bytes -eq 1280 -and $a.Status -eq 'PUBLISHED' -and
    $a.File.EndsWith("journal-$($a.Generation).ready.csv")) 'journal contract and ready filename'
Check ($b.Records -eq 9 -and $b.Bytes -eq 3517 -and $b.Status -eq 'PUBLISHED' -and
    $b.File.EndsWith("tasks-$($b.Generation).ready.json")) 'task contract and ready filename'
Check ((Get-Content -LiteralPath $partial -Raw) -eq 'incomplete' -and $a.File -ne $wrongName) '.part and invalid UUID filename ignored'
Record-File 'canonical journal published' $a.File 11 'published'
Record-File 'canonical task snapshot published' $b.File 9 'published'

$before = Get-Item -LiteralPath $a.File
$beforeHash = (Get-FileHash -LiteralPath $a.File -Algorithm SHA256).Hash
$reused = Publish-SyntheticSource -Source journal -Inbox $inbox -Bytes $journal
$explicit = Publish-SyntheticSource -Source journal -Inbox $inbox -Bytes $journal -Generation $a.Generation
Check ($reused.Status -eq 'REUSED' -and $explicit.Status -eq 'REUSED' -and
    $reused.Generation -eq $a.Generation -and $explicit.File -eq $a.File) 'same bytes reuse generation across calls'
$changed = $utf8.GetBytes($utf8.GetString($journal).Replace('journal:42', 'journal:42-revised'))
Check (Rejected { Publish-SyntheticSource -Source journal -Inbox $inbox -Bytes $changed -Generation $a.Generation } 'FILE_VERSION_CONFLICT') 'same generation different bytes rejected'
$newA = Publish-SyntheticSource -Source journal -Inbox $inbox -Bytes $changed
Check ($newA.Status -eq 'PUBLISHED' -and $newA.Generation -ne $a.Generation -and
    (Get-Item -LiteralPath $newA.File).LastWriteTimeUtc -gt $before.LastWriteTimeUtc) 'new bytes new generation and monotonic mtime'
Check ((Get-FileHash -LiteralPath $a.File -Algorithm SHA256).Hash -eq $beforeHash -and
    (Get-Item -LiteralPath $a.File).LastWriteTimeUtc -eq $before.LastWriteTimeUtc) 'published bytes and mtime unchanged'
Record-File 'changed bytes new generation' $newA.File 11 'published under different generation'

$snapshot = $utf8.GetString($tasks) | ConvertFrom-Json
$firstTask = $snapshot.records[0]
foreach ($count in @(0, 20, 21, 200, 201)) {
    $snapshot.records = @(for ($i = 0; $i -lt $count; $i++) {
        $record = $firstTask.PSObject.Copy()
        $record.taskKey = "T-G1B-$i"
        $record
    })
    $payload = $utf8.GetBytes(($snapshot | ConvertTo-Json -Depth 12 -Compress))
    if ($count -gt 0 -and @($snapshot.records.taskKey | Sort-Object -Unique).Count -ne $count) {
        throw 'Boundary fixture task keys must be distinct'
    }
    $expected = if ($count -eq 201) { 'RECORD_LIMIT' } else { 'source limits accepted' }
    $null = Save-Variant "tasks-$count.json" $payload $count $expected
    if ($count -eq 201) {
        Check (Rejected { Publish-SyntheticSource -Source tasks -Inbox $inbox -Bytes $payload } 'RECORD_LIMIT') '201 records rejected'
    } else {
        $result = Publish-SyntheticSource -Source tasks -Inbox $inbox -Bytes $payload
        Check ($result.Records -eq $count) "$count records accepted by producer"
    }
}
$journalHeader = $utf8.GetString($journal).Split([char]10)[0]
$headerOnly = $utf8.GetBytes($journalHeader + [char]10)
$null = Save-Variant 'journal-0.csv' $headerOnly 0 'source limits accepted'
Check ((Publish-SyntheticSource -Source journal -Inbox $inbox -Bytes $headerOnly).Records -eq 0) 'header-only CSV accepted'
$empty = [byte[]]@()
$null = Save-Variant 'empty.csv' $empty $null 'EMPTY_BYTES'
Check (Rejected { Publish-SyntheticSource -Source journal -Inbox $inbox -Bytes $empty } 'EMPTY_BYTES') 'empty file rejected'
$wrongRoot = $utf8.GetBytes('[' + $utf8.GetString($tasks).Trim() + ']')
$null = Save-Variant 'tasks-array-root.json' $wrongRoot $null 'TASK_ROOT'
Check (Rejected { Publish-SyntheticSource -Source tasks -Inbox $inbox -Bytes $wrongRoot } 'TASK_ROOT') 'JSON array root rejected'
$exactBytes = $utf8.GetBytes($utf8.GetString($tasks).PadRight(2MB - ($tasks.Length - $utf8.GetString($tasks).Length), ' '))
$overBytes = $utf8.GetBytes($utf8.GetString($exactBytes) + ' ')
$null = Save-Variant 'exact-2-mib.json' $exactBytes 9 'source limits accepted'
$null = Save-Variant 'over-2-mib.json' $overBytes 9 'RAW_LIMIT before parsing'
Check ($exactBytes.Length -eq 2MB -and
    (Publish-SyntheticSource -Source tasks -Inbox $inbox -Bytes $exactBytes).Bytes -eq 2MB) 'exact 2 MiB accepted'
Check ($overBytes.Length -eq (2MB + 1) -and
    (Rejected { Publish-SyntheticSource -Source tasks -Inbox $inbox -Bytes $overBytes } 'RAW_LIMIT')) '2 MiB plus one byte rejected'

$same1 = Save-Variant 'equal-mtime-1.csv' $journal 11 'diagnostic only'
$same2 = Save-Variant 'equal-mtime-2.csv' $changed 11 'diagnostic only'
$late = Save-Variant 'late-mtime.csv' $journal 11 'diagnostic only'
$now = [DateTime]::UtcNow.AddMinutes(-5)
[IO.File]::SetLastWriteTimeUtc($same1, $now)
[IO.File]::SetLastWriteTimeUtc($same2, $now)
[IO.File]::SetLastWriteTimeUtc($late, $now.AddDays(-1))
Check ((Get-Item -LiteralPath $same1).LastWriteTimeUtc -eq (Get-Item -LiteralPath $same2).LastWriteTimeUtc) 'equal mtime fixture'
Check ((Get-Item -LiteralPath $late).LastWriteTimeUtc -lt (Get-Item -LiteralPath $same1).LastWriteTimeUtc) 'late mtime fixture'
$evidence | Where-Object { $_.name -in @('equal-mtime-1.csv', 'equal-mtime-2.csv', 'late-mtime.csv') } |
    ForEach-Object { $_.mtimeUtc = (Get-Item -LiteralPath (Join-Path $run $_.relativePath)).LastWriteTimeUtc.ToString('o') }

Check (Rejected { Publish-SyntheticSource -Source tasks -Inbox (Join-Path $inbox '../inbox') -Bytes $tasks } 'PATH_TRAVERSAL') 'parent traversal rejected'
Check (Rejected { Publish-SyntheticSource -Source tasks -Inbox $cases -Bytes $tasks } 'OUTSIDE_OWNED_INBOX') 'non-inbox directory rejected'
$junctionCase = (New-Item -ItemType Directory -Path (Join-Path $run 'junction-case')).FullName
$junction = Join-Path $junctionCase 'inbox'
$null = New-Item -ItemType Junction -Path $junction -Target $inbox
Check (Rejected { Publish-SyntheticSource -Source tasks -Inbox $junction -Bytes $tasks } 'REPARSE_POINT') 'junction rejected'
Check (@(Get-ChildItem -LiteralPath $taskDir -Filter '*.part' -Force).Count -eq 0) 'no staging file left after successful publish'

$log = Join-Path $run 'fixture-evidence.json'
[IO.File]::WriteAllText($log, ([pscustomobject]@{ status = 'SYNTHETIC_VERIFIED'; passed = $passes.Count;
    cases = $passes; files = $evidence } | ConvertTo-Json -Depth 6), $utf8)
Write-Output "PRODUCER_CHECKS=$($passes.Count)"
Write-Output "FIXTURE_EVIDENCE=$log"
