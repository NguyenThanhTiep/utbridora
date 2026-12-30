Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName Microsoft.VisualBasic

$worktree = (Get-Item -LiteralPath (Join-Path $PSScriptRoot '../..')).FullName
$utf8 = [Text.UTF8Encoding]::new($false, $true)
$maxRawBytes = 2MB
$maxRecords = 200
$journalRequired = @('schemaVersion', 'journalId', 'studentRef', 'workDate', 'workRef',
    'title', 'declaredStatus', 'updatedAt', 'sourceRevision')
$journalOptional = @('description', 'evidenceRef', 'durationMinutes')
$taskRootFields = @('schemaVersion', 'sourceMode', 'taskSystemId', 'projectId', 'capturedAt', 'records')

function Assert-SafeDataFlowPath {
    param([string]$Path, [switch]$Directory, [switch]$MayBeMissing)

    $fullPath = [IO.Path]::GetFullPath($Path)
    if (-not $fullPath.StartsWith($worktree + [IO.Path]::DirectorySeparatorChar,
            [StringComparison]::OrdinalIgnoreCase)) {
        throw 'OUTSIDE_WORKTREE'
    }
    $current = $fullPath
    while ($true) {
        try {
            $attributes = [IO.File]::GetAttributes($current)
        } catch [IO.FileNotFoundException], [IO.DirectoryNotFoundException] {
            if (-not $MayBeMissing -or $current -ne $fullPath) { throw }
            $current = [IO.Path]::GetDirectoryName($current)
            continue
        }
        if ($attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'REPARSE_POINT' }
        $needsDirectory = $Directory -or $current -ne $fullPath
        if ([bool]($attributes -band [IO.FileAttributes]::Directory) -ne [bool]$needsDirectory) {
            throw 'WRONG_PATH_TYPE'
        }
        if ($current -eq $worktree) { break }
        $current = [IO.Path]::GetDirectoryName($current)
    }
    return $fullPath
}

function Get-SourceShape {
    param([ValidateSet('journal', 'tasks')][string]$Source)

    $extension = if ($Source -eq 'journal') { 'csv' } else { 'json' }
    $uuid = '[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}'
    return @{
        Extension = $extension
        ReadyPattern = "^${Source}-(?<generation>${uuid})\.ready\.${extension}\z"
    }
}

function Get-SyntheticRecordCount {
    param([ValidateSet('journal', 'tasks')][string]$Source, [byte[]]$Bytes)

    if ($Bytes.Length -gt $maxRawBytes) { throw 'RAW_LIMIT' }
    if ($Bytes.Length -eq 0) { throw 'EMPTY_BYTES' }
    $text = $utf8.GetString($Bytes).TrimStart([char]0xFEFF)

    if ($Source -eq 'tasks') {
        if (-not $text.TrimStart().StartsWith('{', [StringComparison]::Ordinal)) { throw 'TASK_ROOT' }
        $root = ConvertFrom-Json -InputObject $text -ErrorAction Stop
        if ($root -isnot [pscustomobject]) { throw 'TASK_ROOT' }
        $keys = @($root.PSObject.Properties.Name)
        if ($keys.Count -ne $taskRootFields.Count -or @($keys | Where-Object { $_ -cnotin $taskRootFields }).Count) {
            throw 'TASK_ROOT'
        }
        if ($root.schemaVersion -isnot [string] -or $root.schemaVersion -cne '1' -or
            $root.sourceMode -cne 'FULL_WEEK_SNAPSHOT' -or
            $root.taskSystemId -cne 'TASKSYS' -or $root.projectId -cne 'ABC' -or
            $root.records -isnot [array] -or @($root.records | Where-Object { $_ -isnot [pscustomobject] }).Count) {
            throw 'TASK_ROOT'
        }
        $count = $root.records.Count
    } else {
        $parser = [Microsoft.VisualBasic.FileIO.TextFieldParser]::new([IO.StringReader]::new($text))
        try {
            $parser.SetDelimiters(',')
            $parser.HasFieldsEnclosedInQuotes = $true
            $parser.TrimWhiteSpace = $false
            $header = $parser.ReadFields()
            if (-not $header) { throw 'JOURNAL_HEADER' }
            $seen = [Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
            foreach ($column in $header) {
                if ($column -cnotin ($journalRequired + $journalOptional) -or -not $seen.Add($column)) {
                    throw 'JOURNAL_HEADER'
                }
            }
            foreach ($required in $journalRequired) {
                if (-not $seen.Contains($required)) { throw 'JOURNAL_HEADER' }
            }
            $versionIndex = [array]::IndexOf($header, 'schemaVersion')
            $count = 0
            while (-not $parser.EndOfData) {
                $row = $parser.ReadFields()
                if ($row.Length -ne $header.Length -or $row[$versionIndex] -cne '1') {
                    throw 'JOURNAL_RECORD_SHAPE'
                }
                if (++$count -gt $maxRecords) { throw 'RECORD_LIMIT' }
            }
        } finally {
            $parser.Dispose()
        }
    }

    if ($count -gt $maxRecords) { throw 'RECORD_LIMIT' }
    return $count
}

function Get-ReadySources {
    param([string]$Directory, [string]$ReadyPattern)

    foreach ($item in Get-ChildItem -LiteralPath $Directory -Force) {
        if ($item.Name -cmatch $ReadyPattern) {
            $path = Assert-SafeDataFlowPath -Path $item.FullName
            [pscustomobject]@{ Path = $path; Generation = [guid]$Matches.generation; LastWriteUtc = $item.LastWriteTimeUtc }
        }
    }
}

function Get-FreshSourceMtime {
    param($Ready)

    $now = [DateTime]::UtcNow
    $tick = $now.AddTicks(-($now.Ticks % [TimeSpan]::TicksPerSecond))
    $latest = $Ready | Sort-Object LastWriteUtc -Descending | Select-Object -First 1
    if ($null -ne $latest -and $tick -le $latest.LastWriteUtc) {
        $tick = $latest.LastWriteUtc.AddSeconds(1)
        $waitMs = [Math]::Ceiling(($tick - [DateTime]::UtcNow).TotalMilliseconds)
        if ($waitMs -gt 3000) { throw 'INBOX_MTIME_AHEAD' }
        if ($waitMs -gt 0) { Start-Sleep -Milliseconds $waitMs }
    }
    return $tick
}

function Publish-SyntheticSource {
    [CmdletBinding()]
    param(
        [Parameter(Mandatory)][ValidateSet('journal', 'tasks')][string]$Source,
        [Parameter(Mandatory)][string]$Inbox,
        [Parameter(Mandatory)][AllowEmptyCollection()][byte[]]$Bytes,
        [guid]$Generation = [guid]::Empty
    )

    $Source = $Source.ToLowerInvariant()
    if ($Inbox -match '(?:^|[\\/])\.\.(?:[\\/]|$)') { throw 'PATH_TRAVERSAL' }
    $count = Get-SyntheticRecordCount -Source $Source -Bytes $Bytes
    $inboxPath = Assert-SafeDataFlowPath -Path $Inbox -Directory
    $normalInbox = [IO.Path]::GetFullPath((Join-Path $worktree 'dataflow/runtime/inbox'))
    $testRoot = [IO.Path]::GetFullPath((Join-Path $worktree 'dataflow/demo/target'))
    if ($inboxPath -ne $normalInbox -and
        (-not $inboxPath.StartsWith($testRoot + [IO.Path]::DirectorySeparatorChar,
            [StringComparison]::OrdinalIgnoreCase) -or [IO.Path]::GetFileName($inboxPath) -ne 'inbox')) {
        throw 'OUTSIDE_OWNED_INBOX'
    }
    $directory = Assert-SafeDataFlowPath -Path (Join-Path $inboxPath $Source) -Directory
    $lockPath = Assert-SafeDataFlowPath -Path (Join-Path $directory '.producer.lock') -MayBeMissing
    $lock = [IO.File]::Open($lockPath, [IO.FileMode]::OpenOrCreate, [IO.FileAccess]::ReadWrite, [IO.FileShare]::None)
    try {
        $shape = Get-SourceShape -Source $Source
        $ready = @(Get-ReadySources -Directory $directory -ReadyPattern $shape.ReadyPattern)
        $payload = [Convert]::ToBase64String($Bytes)
        foreach ($published in $ready) {
            if ($Generation -ne [guid]::Empty -and $published.Generation -ne $Generation) { continue }
            if ((Get-Item -LiteralPath $published.Path).Length -eq $Bytes.Length -and
                [Convert]::ToBase64String([IO.File]::ReadAllBytes($published.Path)) -ceq $payload) {
                return [pscustomobject]@{ Status = 'REUSED'; Generation = $published.Generation;
                    File = $published.Path; Records = $count; Bytes = $Bytes.Length }
            }
            if ($Generation -eq $published.Generation) { throw 'FILE_VERSION_CONFLICT' }
        }

        if ($Generation -eq [guid]::Empty) { $Generation = [guid]::NewGuid() }
        $stem = "$Source-$($Generation.ToString('D'))"
        $final = Assert-SafeDataFlowPath -Path (Join-Path $directory "$stem.ready.$($shape.Extension)") -MayBeMissing
        $pending = Join-Path $directory "$stem-$([guid]::NewGuid().ToString('N')).part"
        $file = [IO.File]::Open($pending, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write, [IO.FileShare]::None)
        try {
            $file.Write($Bytes, 0, $Bytes.Length)
            $file.Flush($true)
        } finally {
            $file.Dispose()
        }
        [IO.File]::SetLastWriteTimeUtc($pending, (Get-FreshSourceMtime -Ready $ready))
        # Both paths share a directory. The two-argument File.Move fails if the destination exists.
        [IO.File]::Move($pending, $final)
        return [pscustomobject]@{ Status = 'PUBLISHED'; Generation = $Generation;
            File = $final; Records = $count; Bytes = $Bytes.Length }
    } finally {
        $lock.Dispose()
    }
}

Export-ModuleMember -Function Publish-SyntheticSource
