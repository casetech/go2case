# Starts the local Jenkins for go2case with Docker Desktop.
# Jenkins: http://localhost:8090   DEV: 8081   TEST: 8082   PROD: 8083
$ErrorActionPreference = 'Continue'
Set-Location $PSScriptRoot

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    Write-Host "Docker Desktop isn't installed. Install it, start it, then run this again." -ForegroundColor Yellow
    exit 1
}
docker info *> $null
if ($LASTEXITCODE -ne 0) {
    Write-Host "Docker Desktop isn't running. Start it, wait for 'Engine running', then run this again." -ForegroundColor Yellow
    exit 1
}

# First run: create jenkins\.env with an admin password and per-environment secrets.
if (-not (Test-Path ".env")) {
    function New-Secret([int]$bytes) {
        $b = New-Object byte[] $bytes
        [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
        return ([Convert]::ToBase64String($b) -replace '[+/=]', '')
    }
    $adminPassword = New-Secret 15
    $lines = @(
        "JENKINS_PORT=8090",
        "JENKINS_ADMIN_ID=admin",
        "JENKINS_ADMIN_PASSWORD=$adminPassword",
        "GO2CASE_REPO_URL=https://github.com/casetech/go2case.git",
        "GO2CASE_BRANCH=main",
        "DEV_DB_PASSWORD=$(New-Secret 24)",
        "DEV_JWT_SECRET=$(New-Secret 48)",
        "TEST_DB_PASSWORD=$(New-Secret 24)",
        "TEST_JWT_SECRET=$(New-Secret 48)",
        "PROD_DB_PASSWORD=$(New-Secret 24)",
        "PROD_JWT_SECRET=$(New-Secret 48)"
    )
    [System.IO.File]::WriteAllText((Join-Path $PSScriptRoot ".env"), ($lines -join "`n") + "`n")
    Write-Host "Created jenkins\.env with a new admin password and secrets." -ForegroundColor Cyan
}

$envValues = @{}
Get-Content ".env" | ForEach-Object {
    if ($_ -match '^\s*([A-Z_]+)=(.*)$') { $envValues[$Matches[1]] = $Matches[2] }
}
$port = if ($envValues['JENKINS_PORT']) { $envValues['JENKINS_PORT'] } else { '8090' }

Write-Host "Building and starting Jenkins (the first run downloads plugins and takes a few minutes)..." -ForegroundColor Cyan
docker compose --env-file .env up -d --build
if ($LASTEXITCODE -ne 0) { Write-Host "docker compose failed - see the messages above." -ForegroundColor Red; exit 1 }

Write-Host "Waiting for Jenkins to start..." -ForegroundColor Cyan
$ready = $false
for ($i = 0; $i -lt 90; $i++) {
    try {
        $r = Invoke-WebRequest -Uri "http://localhost:$port/login" -UseBasicParsing -TimeoutSec 3
        if ($r.StatusCode -eq 200) { $ready = $true; break }
    } catch { }
    Start-Sleep -Seconds 2
}
if (-not $ready) {
    Write-Host "Jenkins didn't answer yet. Check the logs with: docker logs go2case-jenkins" -ForegroundColor Red
    exit 1
}

Write-Host ""
Write-Host "Jenkins is running at http://localhost:$port" -ForegroundColor Green
Write-Host "  User:     $($envValues['JENKINS_ADMIN_ID'])" -ForegroundColor Green
Write-Host "  Password: $($envValues['JENKINS_ADMIN_PASSWORD'])   (also in jenkins\.env)" -ForegroundColor Green
Write-Host "Pipelines: go2case-dev -> go2case-test -> go2case-prod" -ForegroundColor Green
Write-Host "Environments: DEV http://localhost:8081  TEST http://localhost:8082  PROD http://localhost:8083" -ForegroundColor Green
Start-Process "http://localhost:$port"
