# Step 1 of deploying to the go2case server (CASETECH_HOST in .env).
#  1. Creates an SSH key for deploys (%USERPROFILE%\.ssh\go2case_deploy) if you don't have one.
#  2. Logs in ONCE with CASETECH_USER / CASETECH_PASSWORD from ..\..\.env and adds that key
#     to the server, so later deploys (and Jenkins) use the key instead of the password.
#  3. Runs a read-only check of the server and saves it to deploy\server\server-report.txt.
# Nothing on the website is changed. SSH runs inside a small Docker container, so it works
# the same on any Windows PC with Docker Desktop.
$ErrorActionPreference = 'Continue'
Set-Location $PSScriptRoot
$repoRoot = (Resolve-Path "..\..").Path

docker info *> $null
if ($LASTEXITCODE -ne 0) { Write-Host "Docker Desktop isn't running. Start it and run this again." -ForegroundColor Yellow; exit 1 }

# Read settings from the project's .env (never printed).
$envFile = Join-Path $repoRoot ".env"
if (-not (Test-Path $envFile)) { Write-Host "No .env found at $envFile" -ForegroundColor Red; exit 1 }
$cfg = @{}
Get-Content $envFile | ForEach-Object {
    if ($_ -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$') {
        $v = $Matches[2]
        if ($v -match '^"(.*)"$' -or $v -match "^'(.*)'$") { $v = $Matches[1] }
        $cfg[$Matches[1]] = $v
    }
}
$user = $cfg['CASETECH_USER']; $pass = $cfg['CASETECH_PASSWORD']
$hostName = $cfg['CASETECH_HOST']
if (-not $hostName) { Write-Host "Add CASETECH_HOST=<new server IP> to .env" -ForegroundColor Red; exit 1 }
$port = if ($cfg['CASETECH_PORT']) { $cfg['CASETECH_PORT'] } else { '22' }
if (-not $user -or -not $pass) { Write-Host "CASETECH_USER and CASETECH_PASSWORD must be set in .env" -ForegroundColor Red; exit 1 }

$sshDir = Join-Path $env:USERPROFILE ".ssh"
if (-not (Test-Path $sshDir)) { New-Item -ItemType Directory $sshDir | Out-Null }
$keyName = "go2case_deploy"
$target = "$user@$hostName"
# The helper script (LF line endings) goes into a temp folder mounted at /work.
$work = Join-Path $env:TEMP "go2case-ssh"
New-Item -ItemType Directory -Force $work | Out-Null
$helperText = (Get-Content (Join-Path $PSScriptRoot "ssh-helper.sh") -Raw) -replace "`r", ""
[System.IO.File]::WriteAllText((Join-Path $work "ssh-helper.sh"), $helperText)

# 1. Key
if (-not (Test-Path (Join-Path $sshDir $keyName))) {
    Write-Host "Creating a deploy key at $sshDir\$keyName ..." -ForegroundColor Cyan
    docker run --rm -v "${sshDir}:/keys" alpine:3.20 sh -c "apk add -q --no-cache openssh-keygen >/dev/null && ssh-keygen -q -t ed25519 -N '' -C go2case-deploy -f /keys/$keyName"
    if ($LASTEXITCODE -ne 0) { Write-Host "Couldn't create the key." -ForegroundColor Red; exit 1 }
}

# 2. Install the key on the server using the password. The password is handed to the
#    container as an environment variable (never on a command line, never printed).
Write-Host "Adding the deploy key to $target (one-time password login)..." -ForegroundColor Cyan
$env:SSHPASS = $pass
docker run --rm -e SSHPASS -e TARGET=$target -e PORT=$port -v "${sshDir}:/keys" -v "${work}:/work" alpine:3.20 sh /work/ssh-helper.sh install-key
$code = $LASTEXITCODE
Remove-Item Env:\SSHPASS
if ($code -ne 0) {
    Write-Host "Couldn't log in to $hostName as $user. Check CASETECH_HOST, CASETECH_USER and CASETECH_PASSWORD in .env, and that the server allows password logins over SSH." -ForegroundColor Red
    exit 1
}

# 3. Read-only server check, now using the key.
Write-Host "Checking the server (read-only)..." -ForegroundColor Cyan
$report = Join-Path $PSScriptRoot "server-report.txt"
Remove-Item $report -ErrorAction SilentlyContinue
$inspect = (Get-Content (Join-Path $PSScriptRoot "inspect.sh") -Raw) -replace "`r", ""
[System.IO.File]::WriteAllText((Join-Path $work "inspect.sh"), $inspect)
docker run --rm -e TARGET=$target -e PORT=$port -v "${sshDir}:/keys" -v "${work}:/work" alpine:3.20 sh -c "sh /work/ssh-helper.sh run < /work/inspect.sh" 2>&1 | ForEach-Object { $_; Add-Content -Path $report -Value $_ -Encoding utf8 }
if ($LASTEXITCODE -ne 0) { Write-Host "The key login didn't work - see the messages above." -ForegroundColor Red; exit 1 }

Write-Host ""
Write-Host "Saved to deploy\server\server-report.txt. Nothing on the server was changed." -ForegroundColor Green
Write-Host "From now on the server accepts the deploy key; the password isn't needed for deploys." -ForegroundColor Green
