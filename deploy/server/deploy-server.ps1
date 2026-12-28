# Deploys go2case to its own server (Ubuntu 26.04) at https://go2case.com.
# Run server-check.cmd once first: it installs the deploy key this script logs in with.
# Uses CASETECH_HOST, CASETECH_USER (and CASETECH_PORT if set) from ..\..\.env.
# sudo on the server uses CASETECH_SUDO_PASSWORD if set, otherwise CASETECH_PASSWORD.
# Run it again any time to update the site; after switching DNS, run it once more for HTTPS.
param(
    [string]$Domain = "go2case.com",
    [string]$Branch = "main"
)
$ErrorActionPreference = 'Continue'
Set-Location $PSScriptRoot
$repoRoot = (Resolve-Path "..\..").Path

docker info *> $null
if ($LASTEXITCODE -ne 0) { Write-Host "Docker Desktop isn't running. Start it and run this again." -ForegroundColor Yellow; exit 1 }

$cfg = @{}
Get-Content (Join-Path $repoRoot ".env") | ForEach-Object {
    if ($_ -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$') {
        $v = $Matches[2]
        if ($v -match '^"(.*)"$' -or $v -match "^'(.*)'$") { $v = $Matches[1] }
        $cfg[$Matches[1]] = $v
    }
}
$user = $cfg['CASETECH_USER']
$hostName = $cfg['CASETECH_HOST']
if (-not $hostName) { Write-Host "Add CASETECH_HOST=<new server IP> to .env" -ForegroundColor Red; exit 1 }
$port = if ($cfg['CASETECH_PORT']) { $cfg['CASETECH_PORT'] } else { '22' }
$sudoPass = if ($cfg['CASETECH_SUDO_PASSWORD']) { $cfg['CASETECH_SUDO_PASSWORD'] } else { $cfg['CASETECH_PASSWORD'] }
if (-not $user -or -not $sudoPass) { Write-Host "CASETECH_USER and CASETECH_PASSWORD must be set in .env" -ForegroundColor Red; exit 1 }

$sshDir = Join-Path $env:USERPROFILE ".ssh"
if (-not (Test-Path (Join-Path $sshDir "go2case_deploy"))) {
    Write-Host "No deploy key yet. Run server-check.cmd first." -ForegroundColor Yellow; exit 1
}

$work = Join-Path $env:TEMP "go2case-ssh"
New-Item -ItemType Directory -Force $work | Out-Null
foreach ($f in "ssh-helper.sh", "remote-deploy.sh") {
    $text = (Get-Content (Join-Path $PSScriptRoot $f) -Raw) -replace "`r", ""
    [System.IO.File]::WriteAllText((Join-Path $work $f), $text)
}
# Settings for the remote script go first (no secrets here).
$header = "export SITE_DOMAIN=$Domain BRANCH=$Branch`n"
[System.IO.File]::WriteAllText((Join-Path $work "deploy-job.sh"), $header + ((Get-Content (Join-Path $work "remote-deploy.sh") -Raw)))

$log = Join-Path $PSScriptRoot "deploy-log.txt"
Write-Host "Deploying branch '$Branch' to https://$Domain on $user@$hostName ..." -ForegroundColor Cyan
Write-Host "(The first run installs Docker and builds the site on the server: allow 10-15 minutes.)" -ForegroundColor Cyan

$env:SUDO_PASS = $sudoPass
docker run --rm -e SUDO_PASS -e TARGET="$user@$hostName" -e PORT=$port -v "${sshDir}:/keys" -v "${work}:/work" alpine:3.20 `
    sh -c "sh /work/ssh-helper.sh run-sudo < /work/deploy-job.sh" 2>&1 |
    ForEach-Object { $_; Add-Content -Path $log -Value $_ -Encoding utf8 }
$code = $LASTEXITCODE
Remove-Item Env:\SUDO_PASS
Remove-Item (Join-Path $work "deploy-job.sh") -ErrorAction SilentlyContinue

Write-Host ""
if ($code -eq 0) {
    Write-Host "Done. Log saved to deploy\server\deploy-log.txt" -ForegroundColor Green
    Write-Host "Site: https://$Domain   (if DNS isn't switched yet, see the DNS steps above)" -ForegroundColor Green
    Write-Host "Create an admin: see the README's 'Server' section" -ForegroundColor Green
} else {
    Write-Host "The deploy stopped with an error - see the messages above (also in deploy\server\deploy-log.txt)." -ForegroundColor Red
}
