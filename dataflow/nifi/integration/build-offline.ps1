param([Parameter(Mandatory=$true)][string]$RunDirectory,[ValidatePattern('^[0-9]{2}$')][string]$Attempt='02')
$ErrorActionPreference='Stop'
$dfRoot=(Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../../..')).Path
$dfRun=(Resolve-Path -LiteralPath $RunDirectory).Path
if(-not $dfRun.StartsWith((Join-Path $dfRoot 'dataflow/runtime/target/g3b2b-'),[StringComparison]::OrdinalIgnoreCase)){throw 'Run outside owned scope'}
$dfModule=Join-Path $dfRun "offline-module-$Attempt"
if(Test-Path -LiteralPath $dfModule){throw 'Fresh snapshot already exists; inspect results before retry'}
New-Item -ItemType Directory -Path $dfModule|Out-Null
Copy-Item -LiteralPath (Join-Path $dfRoot 'dataflow/backend/pom.xml') -Destination $dfModule
Copy-Item -LiteralPath (Join-Path $dfRoot 'dataflow/backend/src') -Destination $dfModule -Recurse
$dfMaven='C:\Users\Admin\.m2\wrapper\dists\apache-maven-3.9.15\0226a00282e400185496f3b60ec5a3f029cbdc6893912937d4876d57695224e1\bin\mvn.cmd'
$dfCache=Join-Path $dfRoot 'dataflow/backend/target/g1a-fix01-maven'
$dfSettings=Join-Path $dfCache 'settings.xml'
$dfRepo=Join-Path $dfCache 'repository'
$env:JAVA_HOME='C:\Program Files\Eclipse Adoptium\jdk-21.0.11.10-hotspot'
$env:Path="$env:JAVA_HOME\bin;$env:Path"
$env:MAVEN_OPTS="-Xms32m -Xmx208m -XX:MaxMetaspaceSize=176m -XX:ReservedCodeCacheSize=40m -XX:ActiveProcessorCount=2 -XX:+UseSerialGC -Xss512k -Duser.dir=$dfModule"
$env:DATAFLOW_DATABASE_ENABLED='false'
$env:DATAFLOW_INGESTION_ENABLED='false'
$env:DF_G2B_MYSQL_IT='false'
$env:DF_G2C_MYSQL_IT='false'
$env:DF_G3A_MYSQL_IT='false'
$dfLog=Join-Path $dfRun "offline-maven-$Attempt.log"
$dfScreen=Get-Content -LiteralPath (Join-Path $dfRun "screen-01-offline-$Attempt.json") -Raw|ConvertFrom-Json
if($dfScreen.status -ne 'PASS_FRESH_FOUR_SAMPLES'){throw 'Offline memory screening prerequisite missing'}
$dfMemory=(& (Join-Path $PSScriptRoot '../harness/windows-memory.ps1') -Count 1)|ConvertFrom-Json
$dfRequired=[Math]::Ceiling(0.20*$dfMemory.total+1073741824+805306368)
if($dfMemory.available -lt $dfRequired){throw 'Physical RAM fell below offline budget before build'}
[IO.File]::WriteAllText((Join-Path $dfRun "screen-01-offline-immediate-build-$Attempt.json"),($dfMemory|ConvertTo-Json),(New-Object Text.UTF8Encoding($false)))
$dfArgs=@('-B','-ntp','-o','-s',$dfSettings,'-gs',$dfSettings,"-Dmaven.repo.local=$dfRepo",'-Dstyle.color=never','-DforkCount=0','-f',(Join-Path $dfModule 'pom.xml'),'verify')
$dfProcess=Start-Process -FilePath $dfMaven -ArgumentList $dfArgs -WorkingDirectory $dfModule -RedirectStandardOutput $dfLog -RedirectStandardError (Join-Path $dfRun "offline-maven-$Attempt.stderr.log") -PassThru -Wait -WindowStyle Hidden
$dfExit=$dfProcess.ExitCode
$dfResult=[pscustomobject]@{at=[DateTimeOffset]::Now.ToString('o');exit=$dfExit;mode='OFFLINE_FRESH_SOURCE_SNAPSHOT_ONE_JVM';log="offline-maven-$Attempt.log";module=$dfModule;oldRuntimeFixturesUsed=$false}
[IO.File]::WriteAllText((Join-Path $dfRun "offline-build-$Attempt.json"),($dfResult|ConvertTo-Json),(New-Object Text.UTF8Encoding($false)))
if($dfExit -ne 0){throw "Offline Maven failed, exit $dfExit; inspect owned log"}
[IO.File]::WriteAllText((Join-Path $dfRun 'active-build.json'),($dfResult|ConvertTo-Json),(New-Object Text.UTF8Encoding($false)))
Write-Output 'OFFLINE_BUILD_PASS; inspect fresh XML for actual counts'
