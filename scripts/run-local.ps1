param(
    [ValidateSet('start','stop','logs','seed-demo','reset-demo')][string]$Action='start',
    [ValidatePattern('^[a-z0-9][a-z0-9_-]*$')][string]$ProjectName='utbridora-local',
    [ValidatePattern('^\.env\.[A-Za-z0-9][A-Za-z0-9._-]*$')][string]$EnvironmentFileName='.env.local'
)
$ErrorActionPreference='Stop'
$project=Split-Path -Parent $PSScriptRoot
if ($project -match '[^\x00-\x7F]') {
    $cleanPath = Join-Path $env:USERPROFILE 'utbridora'
    if (!(Test-Path -LiteralPath $cleanPath)) {
        & cmd /c mklink /J "$cleanPath" "$project" | Out-Null
    }
    if (Test-Path -LiteralPath $cleanPath) {
        $project = $cleanPath
        Set-Location $cleanPath
    }
}
$configuration=Join-Path $project 'compose.local.yaml'
$environmentFile=Join-Path $project $EnvironmentFileName
if (($ProjectName -ne 'utbridora-local') -xor ($EnvironmentFileName -ne '.env.local')) {
    throw 'ProjectName rieng phai di kem EnvironmentFileName rieng de tranh dung nham database.'
}

function New-LocalSecret {
    $random=[Security.Cryptography.RandomNumberGenerator]::Create()
    try {
        $bytes=New-Object byte[] 32
        $random.GetBytes($bytes)
        return [Convert]::ToBase64String($bytes).TrimEnd('=')
    } finally { $random.Dispose() }
}

function Invoke-LocalDocker([string[]]$DockerArguments) {
    # Docker build progress uses stderr on Windows PowerShell, even on success.
    $previousPreference=$ErrorActionPreference
    try {
        $ErrorActionPreference='Continue'
        & docker @DockerArguments
        if ($LASTEXITCODE -ne 0) { throw 'Lenh Docker that bai; xem thong bao o tren.' }
    } finally { $ErrorActionPreference=$previousPreference }
}

function Set-LocalEnvironmentSetting([string]$Name,[string]$Value) {
    if ($Name -notmatch '^[A-Z][A-Z0-9_]*$' -or $Value -match '[\r\n]') { throw 'Invalid local setting.' }
    $lines=@([IO.File]::ReadAllLines($environmentFile) | Where-Object { $_ -notmatch ('^'+[Regex]::Escape($Name)+'=') })
    $temporary=$environmentFile+'.'+[Guid]::NewGuid().ToString('N')+'.tmp'
    [IO.File]::WriteAllText($temporary,(($lines+($Name+'='+$Value)) -join "`n")+"`n",[Text.UTF8Encoding]::new($false))
    [IO.File]::Replace($temporary,$environmentFile,[NullString]::Value)
    $settings[$Name]=$Value
}

try {
    if (!(Get-Command docker -ErrorAction SilentlyContinue)) {
        throw 'Can cai Docker Desktop truoc khi chay. Khong can cai rieng Java, Maven hoac Node.'
    }
    try { $engine=& docker info --format '{{.OSType}}' 2>$null }
    catch { throw 'Hay mo Docker Desktop, doi Linux engine san sang, roi chay lai.' }
    if ($LASTEXITCODE -ne 0 -or $engine -ne 'linux') {
        throw 'Hay mo Docker Desktop va chon Linux containers, roi chay lai.'
    }

    if (!(Test-Path -LiteralPath $environmentFile)) {
        if ($Action -ne 'start') { throw 'Chua co cau hinh local. Chay run-local.cmd start truoc.' }
        $existingVolumes=@(& docker volume ls --filter "label=com.docker.compose.project=$projectName" --format '{{.Name}}')
        if ($LASTEXITCODE -ne 0) { throw 'Khong kiem tra duoc Docker volume.' }
        if ($existingVolumes.Count -gt 0) {
            throw 'Con database local nhung thieu .env.local. Hay khoi phuc file cau hinh cu; script khong xoa database hoac tu doi mat khau.'
        }
        $lines=@(
            '# Local demo only. Generated secrets: do not commit or share this file.',
            'LOCAL_HTTP_PORT=8088',
            'MAILPIT_HTTP_PORT=8026',
            'LOCAL_MYSQL_PORT=3307',
            'LOCAL_DEMO_ENABLED=false',
            'LOCAL_PORTABLE_DEMO_ENABLED=false',
            'LOCAL_DATASET_DEMO_ENABLED=true',
            'DATASET_EMAIL_MODE=test',
            "DEMO_PASSWORD=$(New-LocalSecret)",
            "DB_PASSWORD=$(New-LocalSecret)",
            "DB_ROOT_PASSWORD=$(New-LocalSecret)",
            'BOOTSTRAP_ADMIN_EMAIL=admin@example.test',
            "BOOTSTRAP_ADMIN_PASSWORD=$(New-LocalSecret)"
        )
        # CreateNew preserves another launch's configuration rather than overwriting secrets.
        $stream=[IO.File]::Open($environmentFile,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
        try {
            $bytes=[Text.UTF8Encoding]::new($false).GetBytes(($lines -join "`n")+"`n")
            $stream.Write($bytes,0,$bytes.Length)
        } finally { $stream.Dispose() }
        Write-Host 'Da tao .env.local voi mat khau ngau nhien. File .env cu duoc giu nguyen.'
    }

    $settings=@{}
    Get-Content -LiteralPath $environmentFile | ForEach-Object {
        if ($_ -match '^([A-Z][A-Z0-9_]*)=(.*)$') { $settings[$matches[1]]=$matches[2] }
    }
    $requiredKeys=@('LOCAL_HTTP_PORT','MAILPIT_HTTP_PORT','DB_PASSWORD','DB_ROOT_PASSWORD','BOOTSTRAP_ADMIN_EMAIL','BOOTSTRAP_ADMIN_PASSWORD')
    $managedKeys=$requiredKeys+@('LOCAL_MYSQL_PORT','LOCAL_DEMO_ENABLED','LOCAL_PORTABLE_DEMO_ENABLED','DEMO_PASSWORD','SPRING_FLYWAY_LOCATIONS','LOCAL_SMTP_PORT','LOCAL_DEMO_ALLOW_EXISTING_ADMIN','LOCAL_DATASET_DEMO_ENABLED','DATASET_EMAIL_MODE','DATASET_GMAIL_BASE','LOCAL_FILES_VOLUME_NAME')
    foreach ($key in $requiredKeys) {
        if ([string]::IsNullOrWhiteSpace($settings[$key])) { throw "Thieu gia tri $key trong .env.local." }
    }
    if (!$settings.ContainsKey('LOCAL_MYSQL_PORT')) { $settings['LOCAL_MYSQL_PORT']='3307' }
    if (!$settings.ContainsKey('LOCAL_DEMO_ENABLED')) { $settings['LOCAL_DEMO_ENABLED']='false' }
    if ($settings['LOCAL_DEMO_ENABLED'] -notin @('true','false')) { throw 'LOCAL_DEMO_ENABLED phai la true hoac false.' }
    if ($settings['LOCAL_DEMO_ENABLED'] -eq 'true' -and [string]::IsNullOrWhiteSpace($settings['DEMO_PASSWORD'])) {
        throw 'Thieu DEMO_PASSWORD trong .env.local; khong tu doi mat khau database cu.'
    }
    foreach ($key in @('LOCAL_HTTP_PORT','MAILPIT_HTTP_PORT','LOCAL_MYSQL_PORT')) {
        $port=0
        if (![int]::TryParse($settings[$key],[ref]$port) -or $port -lt 1024 -or $port -gt 65535) {
            throw "Cong $key trong .env.local khong hop le."
        }
    }
    if (@($settings['LOCAL_HTTP_PORT'],$settings['MAILPIT_HTTP_PORT'],$settings['LOCAL_MYSQL_PORT'] | Select-Object -Unique).Count -ne 3) {
        throw 'LOCAL_HTTP_PORT, MAILPIT_HTTP_PORT va LOCAL_MYSQL_PORT phai khac nhau.'
    }

    # Shell variables override --env-file in Compose. Isolate this local stack from
    # credentials loaded into the shell for manual development or staging.
    $previous=@{}
    try {
        foreach ($key in $managedKeys) {
            $previous[$key]=[Environment]::GetEnvironmentVariable($key,'Process')
            [Environment]::SetEnvironmentVariable($key,$null,'Process')
        }
        $compose=@('compose','--project-name',$projectName,'--env-file',$environmentFile,'-f',$configuration)
        Invoke-LocalDocker ($compose+@('config','--quiet'))
        switch ($Action) {
            'reset-demo' {
                # Explicit developer-only replacement; normal start never resets an existing database.
                $originalEnvironment=[IO.File]::ReadAllBytes($environmentFile)
                $resetStarted=$false
                try {
                if ([string]::IsNullOrWhiteSpace($settings['DEMO_PASSWORD'])) {
                    $settings['DEMO_PASSWORD']=New-LocalSecret
                    [IO.File]::AppendAllText($environmentFile,("`nDEMO_PASSWORD="+$settings['DEMO_PASSWORD']+"`n"),[Text.UTF8Encoding]::new($false))
                }
                [Environment]::SetEnvironmentVariable('DEMO_PASSWORD',$settings['DEMO_PASSWORD'],'Process')
                [Environment]::SetEnvironmentVariable('LOCAL_PORTABLE_DEMO_ENABLED','false','Process')
                [Environment]::SetEnvironmentVariable('LOCAL_DATASET_DEMO_ENABLED','true','Process')
                # Finish the build before touching running services or developer data.
                Invoke-LocalDocker ($compose+@('build','backend','frontend'))
                Invoke-LocalDocker ($compose+@('run','--rm','--no-deps','--entrypoint','java','backend',
                    '-Dloader.main=vn.utbridora.auth.bootstrap.DatasetImportCli','-cp','/app/app.jar',
                    'org.springframework.boot.loader.launch.PropertiesLauncher','--preflight'))
                Invoke-LocalDocker ($compose+@('stop','backend','frontend'))
                Invoke-LocalDocker ($compose+@('up','-d','--wait','mysql','mailpit'))
                $backupDirectory=Join-Path $project '.local-demo-backups'
                New-Item -ItemType Directory -Path $backupDirectory -Force | Out-Null
                $resetId=[Guid]::NewGuid().ToString('N')
                $backupName='before-dataset-reset-'+[DateTime]::UtcNow.ToString('yyyyMMdd-HHmmss')+'-'+$resetId+'.sql'
                $backupPath=Join-Path $backupDirectory $backupName
                [IO.File]::WriteAllBytes(($backupPath+'.env-before.private'),$originalEnvironment)
                Invoke-LocalDocker ($compose+@('cp',(Join-Path $PSScriptRoot 'backup-local-db.sh'),'mysql:/tmp/bridora-backup-local-db.sh'))
                Invoke-LocalDocker ($compose+@('exec','-T','mysql','sh','/tmp/bridora-backup-local-db.sh',('/tmp/'+$backupName)))
                Invoke-LocalDocker ($compose+@('cp',('mysql:/tmp/'+$backupName),$backupPath))
                if ((Get-Item -LiteralPath $backupPath).Length -le 0) { throw 'Backup rong; khong reset database.' }
                $backupHash=(Get-FileHash -Algorithm SHA256 -LiteralPath $backupPath).Hash
                [IO.File]::WriteAllText(($backupPath+'.sha256'),($backupHash+'  '+$backupName+"`n"),[Text.UTF8Encoding]::new($false))
                Invoke-LocalDocker ($compose+@('cp',(Join-Path $PSScriptRoot 'verify-local-backup.sh'),'mysql:/tmp/bridora-verify-local-backup.sh'))
                Invoke-LocalDocker ($compose+@('exec','-T','mysql','sh','/tmp/bridora-verify-local-backup.sh',('/tmp/'+$backupName),('bridora_backup_verify_'+$resetId)))
                Invoke-LocalDocker ($compose+@('cp',('mysql:/tmp/'+$backupName+'.restore-verified.txt'),($backupPath+'.restore-verified.txt')))
                # Keep the old files offline for rollback; mount a new, empty private volume.
                $oldFileVolume=$settings['LOCAL_FILES_VOLUME_NAME']
                if ([string]::IsNullOrWhiteSpace($oldFileVolume)) { $oldFileVolume=$ProjectName+'_local_files' }
                [IO.File]::WriteAllText(($backupPath+'.previous-files-volume.txt'),$oldFileVolume+"`n",[Text.UTF8Encoding]::new($false))
                $newFileVolume=$ProjectName+'-dataset-files-'+$resetId
                [Environment]::SetEnvironmentVariable('LOCAL_FILES_VOLUME_NAME',$newFileVolume,'Process')
                Invoke-LocalDocker ($compose+@('config','--quiet'))
                Write-Host 'Backup SQL/SHA256 va kiem tra restore da xong. Dang thay bang bo moi 2000 sinh vien.'
                Invoke-LocalDocker ($compose+@('cp',(Join-Path $PSScriptRoot 'reset-dataset-demo.sh'),'mysql:/tmp/bridora-reset-dataset-demo.sh'))
                $resetStarted=$true
                Invoke-LocalDocker ($compose+@('exec','-T','-e','UTBRIDORA_DEV_RESET=REPLACE_WITH_DATASET_20261128','-e',('UTBRIDORA_VERIFIED_BACKUP=/tmp/'+$backupName+'.restore-verified.txt'),'mysql','sh','/tmp/bridora-reset-dataset-demo.sh'))
                # Finish the import before the web container's readiness clock starts.
                # Use the same database and Flyway locations as backend.
                Write-Host 'Dang nap bo moi bang job rieng; backend web se khoi dong sau khi import xong.'
                Invoke-LocalDocker ($compose+@('run','--rm','--no-deps','--entrypoint','java',
                    '-e','DATASET_IMPORT_APPROVAL=EMPTY_SCHEMA_ONLY_20261128','backend',
                    '-Dloader.main=vn.utbridora.auth.bootstrap.DatasetImportCli','-cp','/app/app.jar',
                    'org.springframework.boot.loader.launch.PropertiesLauncher'))
                Set-LocalEnvironmentSetting 'LOCAL_FILES_VOLUME_NAME' $newFileVolume
                Set-LocalEnvironmentSetting 'LOCAL_PORTABLE_DEMO_ENABLED' 'false'
                Set-LocalEnvironmentSetting 'LOCAL_DATASET_DEMO_ENABLED' 'true'
                Invoke-LocalDocker ($compose+@('up','-d','--wait','--wait-timeout','300'))
                Invoke-LocalDocker ($compose+@('cp',(Join-Path $PSScriptRoot 'check-new-dataset.sh'),'mysql:/tmp/bridora-check-new-dataset.sh'))
                Invoke-LocalDocker ($compose+@('exec','-T','mysql','sh','/tmp/bridora-check-new-dataset.sh'))
                Write-Host 'Da nap va kiem tra bo moi: 2080 tai khoan demo / 2000 sinh vien; khong con bo nghiep vu cu.'
                Write-Host 'Mat khau: DEMO_PASSWORD trong file env rieng; Admin bootstrap dung BOOTSTRAP_ADMIN_PASSWORD.'
                Write-Host 'Backup SQL va volume file cu duoc giu offline de rollback. Phap nhan that van PENDING, chua gia lap VERIFIED.'
                } catch {
                    $resetFailure=$_.Exception.Message
                    if ($resetStarted) {
                        # Preserve the failed startup before rollback recreates the container.
                        try {
                            Invoke-LocalDocker ($compose+@('logs','--no-color','--tail=300','backend')) |
                                Out-File -LiteralPath ($backupPath+'.backend-failure.private.log') -Encoding utf8
                            Write-Host ('Log backend truoc rollback: '+$backupPath+'.backend-failure.private.log')
                        } catch {
                            Write-Host 'Khong luu duoc log backend; van tiep tuc khoi phuc database.'
                        }
                        Write-Host 'Reset chua dat kiem tra cuoi; dang khoi phuc SQL, cau hinh va volume file truoc reset.'
                        try {
                            Invoke-LocalDocker ($compose+@('stop','backend','frontend'))
                            Invoke-LocalDocker ($compose+@('cp',(Join-Path $PSScriptRoot 'restore-dataset-backup.sh'),'mysql:/tmp/bridora-restore-dataset-backup.sh'))
                            Invoke-LocalDocker ($compose+@('exec','-T','-e','UTBRIDORA_DEV_RESTORE=RESTORE_PRE_DATASET_LOCAL','mysql','sh','/tmp/bridora-restore-dataset-backup.sh',('/tmp/'+$backupName)))
                            [IO.File]::WriteAllBytes($environmentFile,$originalEnvironment)
                            foreach ($key in @('DEMO_PASSWORD','LOCAL_FILES_VOLUME_NAME','LOCAL_PORTABLE_DEMO_ENABLED','LOCAL_DATASET_DEMO_ENABLED')) {
                                [Environment]::SetEnvironmentVariable($key,$null,'Process')
                            }
                            Invoke-LocalDocker ($compose+@('up','-d','--wait','--wait-timeout','300'))
                            Write-Host 'Da khoi phuc du lieu truoc reset. Bo moi CHUA duoc ap dung.'
                        } catch {
                            Write-Host ('Khoi phuc tu dong chua xong. Giu backend/frontend dung; dung backup tai '+$backupPath+' va docs/guides/DATASET_20261128.md.') -ForegroundColor Red
                            throw ('Reset that bai: '+$resetFailure+'; rollback that bai: '+$_.Exception.Message)
                        }
                    } else {
                        # A preflight/backup failure never selects the new data or files volume.
                        [IO.File]::WriteAllBytes($environmentFile,$originalEnvironment)
                    }
                    throw $resetFailure
                }
            }
            'seed-demo' {
                throw 'seed-demo cu khong duoc nap them vao bo moi. Dung run-local.cmd reset-demo de backup, kiem tra restore va thay toan bo database dev.'
            }
            'start' {
                Write-Host 'Dang build va khoi dong MySQL, Mailpit, backend, frontend. Lan dau can tai image/dependencies.'
                Invoke-LocalDocker ($compose+@('up','-d','--build','--wait','--wait-timeout','300'))
                Write-Host ''
                Write-Host "Ung dung: http://localhost:$($settings['LOCAL_HTTP_PORT'])"
                Write-Host "Email thu nghiem: http://localhost:$($settings['MAILPIT_HTTP_PORT'])"
                Write-Host "Tai khoan admin: $($settings['BOOTSTRAP_ADMIN_EMAIL'])"
                Write-Host 'Mat khau: xem BOOTSTRAP_ADMIN_PASSWORD trong .env.local (khong in secret ra log).'
                Write-Host 'Bo moi 2000 sinh vien: docs/guides/DATASET_20261128.md; mat khau DEMO_PASSWORD trong .env.local.'
                Write-Host 'Database cu duoc giu nguyen. Muon thay bang bo demo moi: run-local.cmd reset-demo (co backup).'
                Write-Host 'Dung ung dung: run-local.cmd stop. Du lieu database van duoc giu lai.'
            }
            'stop' {
                Invoke-LocalDocker ($compose+@('stop'))
                Write-Host 'Da dung cac container local; giu nguyen database va cau hinh.'
            }
            'logs' {
                Invoke-LocalDocker ($compose+@('logs','--tail=100','--follow'))
            }
        }
    } finally {
        foreach ($key in $previous.Keys) { [Environment]::SetEnvironmentVariable($key,$previous[$key],'Process') }
    }
} catch {
    Write-Host ("Loi: "+$_.Exception.Message) -ForegroundColor Red
    exit 1
}
exit 0
