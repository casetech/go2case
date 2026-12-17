# Upgrades the go2case.com server from Ubuntu 20.04 to 24.04, one stage per run.
# Run upgrade-ubuntu.cmd repeatedly; each run detects where things stand and does the next stage:
#   1. Prepare   - back up sites/databases/config (downloaded to deploy\server\backups), install 20.04 updates
#   2. Hop 1     - 20.04 -> 22.04, reboot
#   3. Hop 2     - 22.04 -> 24.04, reboot
#   4. Finish    - switch the WordPress sites to the new PHP, restore the Docker repo, check every site
# Take a Linode snapshot before stage 2. All sites on the server are down during each hop.
$ErrorActionPreference = 'Continue'
Set-Location $PSScriptRoot
$repoRoot = (Resolve-Path "..\..").Path

docker info *> $null
if ($LASTEXITCODE -ne 0) { Write-Host "Docker Desktop isn't running. Start it and run this again." -ForegroundColor Yellow; exit 1 }

$cfg = @{}
Get-Content (Join-Path $repoRoot ".env") | ForEach-Object {
    if ($_ -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$') {
        $v = $Matches[2]; if ($v -match '^"(.*)"$' -or $v -match "^'(.*)'$") { $v = $Matches[1] }
        $cfg[$Matches[1]] = $v
    }
}
$user = $cfg['CASETECH_USER']
$hostName = if ($cfg['CASETECH_HOST']) { $cfg['CASETECH_HOST'] } else { 'go2case.com' }
$port = if ($cfg['CASETECH_PORT']) { $cfg['CASETECH_PORT'] } else { '22' }
$sudoPass = if ($cfg['CASETECH_SUDO_PASSWORD']) { $cfg['CASETECH_SUDO_PASSWORD'] } else { $cfg['CASETECH_PASSWORD'] }
$sshDir = Join-Path $env:USERPROFILE ".ssh"
if (-not (Test-Path (Join-Path $sshDir "go2case_deploy"))) { Write-Host "Run server-check.cmd first." -ForegroundColor Yellow; exit 1 }

$work = Join-Path $env:TEMP "go2case-ssh"
New-Item -ItemType Directory -Force $work | Out-Null
$helper = (Get-Content (Join-Path $PSScriptRoot "ssh-helper.sh") -Raw) -replace "`r", ""
[System.IO.File]::WriteAllText((Join-Path $work "ssh-helper.sh"), $helper)
$log = Join-Path $PSScriptRoot "upgrade-log.txt"

function Invoke-Stage([string]$stage, [switch]$Quiet) {
    $common = (Get-Content (Join-Path $PSScriptRoot "upgrade\common.sh") -Raw) -replace "`r", ""
    $body = (Get-Content (Join-Path $PSScriptRoot "upgrade\stage-$stage.sh") -Raw) -replace "`r", ""
    [System.IO.File]::WriteAllText((Join-Path $work "job.sh"), $common + "`n" + $body)
    $env:SUDO_PASS = $sudoPass
    $out = docker run --rm -e SUDO_PASS -e TARGET="$user@$hostName" -e PORT=$port -v "${sshDir}:/keys" -v "${work}:/work" alpine:3.20 `
        sh -c "sh /work/ssh-helper.sh run-sudo < /work/job.sh" 2>&1 | ForEach-Object {
            $line = "$_"
            if (-not $Quiet) { Write-Host $line }
            Add-Content -Path $log -Value $line -Encoding utf8
            $line
        }
    $script:stageExit = $LASTEXITCODE
    Remove-Item Env:\SUDO_PASS -ErrorAction SilentlyContinue
    return ($out -join "`n")
}

function Wait-ForServer([int]$minutes = 15) {
    Write-Host "Waiting for the server to come back..." -ForegroundColor Cyan
    Start-Sleep -Seconds 45
    $deadline = (Get-Date).AddMinutes($minutes)
    while ((Get-Date) -lt $deadline) {
        $info = Invoke-Stage "info" -Quiet
        if ($script:stageExit -eq 0 -and $info -match 'RELEASE=') { return $info }
        Start-Sleep -Seconds 20
    }
    return $null
}

function Confirm-Yes([string]$question) {
    Write-Host ""
    $a = Read-Host "$question Type YES to continue"
    return ($a -ceq 'YES')
}

Add-Content -Path $log -Value "`n===== $(Get-Date -Format s) =====" -Encoding utf8
Write-Host "Checking the server..." -ForegroundColor Cyan
$info = Invoke-Stage "info" -Quiet
if ($script:stageExit -ne 0 -or $info -notmatch 'RELEASE=([\d.]+)') { Write-Host "Couldn't reach the server:`n$info" -ForegroundColor Red; exit 1 }
$release = $Matches[1]
Write-Host "Server is on Ubuntu $release" -ForegroundColor Green

# A release upgrade still running from an earlier run?
if ($info -match 'UNIT=(active|activating)') {
    Write-Host "An upgrade is already running on the server; watching it." -ForegroundColor Cyan
    $hopRunning = $true
} else { $hopRunning = $false }

if (-not $hopRunning -and $release -eq '20.04' -and $info -notmatch 'BACKUP=') {
    # ---------------- Stage 1: prepare
    Write-Host "`nSTAGE 1 of 4: back up the sites and install all Ubuntu 20.04 updates." -ForegroundColor Cyan
    Write-Host "The sites stay up during this stage." -ForegroundColor Cyan
    if (-not (Confirm-Yes "Start the backup and updates?")) { exit 0 }
    $out = Invoke-Stage "prepare"
    if ($script:stageExit -ne 0 -or $out -notmatch 'PREPARE_DONE') { Write-Host "Stage 1 stopped - see above." -ForegroundColor Red; exit 1 }

    $info2 = Invoke-Stage "info" -Quiet
    if ($info2 -match 'BACKUP=(\S+)') {
        $remote = $Matches[1]
        $backups = Join-Path $PSScriptRoot "backups"
        New-Item -ItemType Directory -Force $backups | Out-Null
        Write-Host "Downloading the backup to deploy\server\backups ..." -ForegroundColor Cyan
        docker run --rm -e TARGET="$user@$hostName" -e PORT=$port -e REMOTE_PATH=$remote -v "${sshDir}:/keys" -v "${work}:/work" -v "${backups}:/out" alpine:3.20 sh /work/ssh-helper.sh fetch
        if ($LASTEXITCODE -eq 0) { Write-Host "Backup saved in deploy\server\backups" -ForegroundColor Green }
        else { Write-Host "Download failed; the backup is still on the server at $remote" -ForegroundColor Yellow }
    }
    if ($out -match 'REBOOT_REQUIRED') {
        Write-Host "The updates need a reboot." -ForegroundColor Cyan
        Invoke-Stage "reboot" | Out-Null
        if (-not (Wait-ForServer)) { Write-Host "The server hasn't come back yet. Check the Linode dashboard / Lish console." -ForegroundColor Red; exit 1 }
    }
    Write-Host "`nStage 1 done. NEXT: take a snapshot in the Linode dashboard (Backups > Take a Snapshot), then run upgrade-ubuntu.cmd again." -ForegroundColor Green
    exit 0
}

$needsFix = ($release -eq '22.04' -and $info -match 'SPLIT_USR') -or ($info -match 'UNIT_RESULT=(exit-code|signal|core-dump|timeout)')
if (-not $hopRunning -and $release -in @('20.04', '22.04') -and $needsFix) {
    # ---------------- Repair after a failed hop / convert to merged /usr (needed for 24.04)
    Write-Host "`nREPAIR: the last upgrade attempt didn't finish, or the server needs a merged /usr for Ubuntu 24.04." -ForegroundColor Cyan
    Write-Host "This checks the package system, repairs it, converts to merged /usr (Ubuntu's usrmerge package) and reboots." -ForegroundColor Cyan
    if (-not (Confirm-Yes "Run the repair now?")) { exit 0 }
    $out = Invoke-Stage "fix"
    if ($script:stageExit -ne 0 -or $out -notmatch 'FIX_DONE') { Write-Host "The repair stopped - see above. Paste it to Claude, or restore the Linode snapshot." -ForegroundColor Red; exit 1 }
    Invoke-Stage "reboot" | Out-Null
    $after = Wait-ForServer 15
    if (-not $after) { Write-Host "The server hasn't come back yet. Check it in the Linode dashboard (Lish console)." -ForegroundColor Red; exit 1 }
    Write-Host "Repair done and the server is back. Run upgrade-ubuntu.cmd again to continue the upgrade." -ForegroundColor Green
    exit 0
}

if ($hopRunning -or $release -in @('20.04', '22.04')) {
    # ---------------- Stage 2/3: one release hop
    $next = if ($release -eq '20.04') { '22.04' } else { '24.04' }
    $n = if ($release -eq '20.04') { 2 } else { 3 }
    if (-not $hopRunning) {
        Write-Host "`nSTAGE $n of 4: upgrade Ubuntu $release -> $next." -ForegroundColor Cyan
        Write-Host "ALL sites on this server (go2case.com, fairweatherrentals.com, djlevels) will be down for roughly 20-45 minutes." -ForegroundColor Yellow
        if (-not (Confirm-Yes "Have you taken a Linode snapshot, and is now a good time for downtime?")) { exit 0 }
        $out = Invoke-Stage "hop"
        if ($script:stageExit -ne 0 -or $out -notmatch 'HOP_STARTED') { Write-Host "Couldn't start the upgrade - see above." -ForegroundColor Red; exit 1 }
    }
    Write-Host "Upgrading... progress below updates every minute (it's fine if this takes a while)." -ForegroundColor Cyan
    $deadline = (Get-Date).AddHours(3)
    $result = $null
    while ((Get-Date) -lt $deadline) {
        Start-Sleep -Seconds 60
        $st = Invoke-Stage "status" -Quiet
        $lastLines = ($st -split "`n" | Where-Object { $_ -notmatch '^UPGRADE_STATE=' } | Select-Object -Last 2) -join ' | '
        Write-Host ("[{0}] {1}" -f (Get-Date -Format 'HH:mm'), $lastLines)
        if ($st -match 'UPGRADE_STATE=(\w+)/(\w+) EXIT=(\d*)') {
            $state = $Matches[1]; $code = $Matches[3]
            if ($state -ne 'active' -and $state -ne 'activating') { $result = $code; break }
            if ($Matches[2] -eq 'exited') { $result = $code; break }
        }
    }
    if ($null -eq $result) { Write-Host "Still running after 3 hours - check the server (journalctl -u go2case-dist-upgrade)." -ForegroundColor Red; exit 1 }
    if ($result -ne '0') {
        Write-Host "The upgrade reported an error (exit $result). Details: on the server run 'sudo journalctl -u go2case-dist-upgrade' or see /var/log/dist-upgrade/. If sites are broken, restore the Linode snapshot." -ForegroundColor Red
        exit 1
    }
    Write-Host "Upgrade finished; rebooting into Ubuntu $next." -ForegroundColor Cyan
    Invoke-Stage "reboot" | Out-Null
    $after = Wait-ForServer 20
    if (-not $after) { Write-Host "The server hasn't come back after 20 minutes. Check it in the Linode dashboard (Lish console)." -ForegroundColor Red; exit 1 }
    if ($after -match 'RELEASE=([\d.]+)') { Write-Host "Server is now on Ubuntu $($Matches[1])." -ForegroundColor Green }
    Write-Host "Run upgrade-ubuntu.cmd again for the next stage." -ForegroundColor Green
    exit 0
}

if ($release -eq '24.04' -and $info -notmatch 'POST_DONE_BEFORE') {
    # ---------------- Stage 4: finish
    Write-Host "`nSTAGE 4 of 4: move the WordPress sites to PHP 8.3 and check every site." -ForegroundColor Cyan
    $out = Invoke-Stage "post"
    if ($script:stageExit -ne 0 -or $out -notmatch 'POST_DONE') { Write-Host "Stage 4 stopped - see above. Sites may be down; fix or restore the snapshot." -ForegroundColor Red; exit 1 }
    Write-Host "`nUbuntu 24.04 upgrade complete. Check the sites above (200 = OK), then run deploy-server.cmd to finish new.go2case.com." -ForegroundColor Green
    exit 0
}

Write-Host "Nothing to do: the server is on Ubuntu $release and the upgrade is complete." -ForegroundColor Green
