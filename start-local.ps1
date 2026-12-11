# Starts the Case Technologies site locally with Docker Desktop.
# Site:  http://localhost:8080      Admin: http://localhost:8080/admin
$ErrorActionPreference = 'Continue'
Set-Location $PSScriptRoot

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    Write-Host "Docker Desktop isn't installed. Install it, start it, then run this again." -ForegroundColor Yellow
    Start-Process "https://www.docker.com/products/docker-desktop/"
    exit 1
}
docker info *> $null
if ($LASTEXITCODE -ne 0) {
    Write-Host "Docker Desktop isn't running. Start it, wait for 'Engine running', then run this again." -ForegroundColor Yellow
    exit 1
}

# First run: create .env with random secrets generated on this PC.
if (-not (Test-Path ".env")) {
    function New-Secret([int]$bytes) {
        $b = New-Object byte[] $bytes
        [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
        return ([Convert]::ToBase64String($b) -replace '[+/=]', '')
    }
    $envText = @(
        "POSTGRES_USER=case",
        "POSTGRES_PASSWORD=$(New-Secret 24)",
        "JWT_SECRET=$(New-Secret 48)",
        "CORS_ORIGINS=http://localhost:8080",
        "WEB_PORT=8080"
    ) -join "`n"
    [System.IO.File]::WriteAllText((Join-Path $PSScriptRoot ".env"), $envText + "`n")
    Write-Host "Created .env with new random secrets." -ForegroundColor Cyan
}

Write-Host "Building and starting the site (the first run takes a few minutes)..." -ForegroundColor Cyan
docker compose up --build -d
if ($LASTEXITCODE -ne 0) { Write-Host "docker compose failed - see the messages above." -ForegroundColor Red; exit 1 }

Write-Host "Waiting for the API to come up..." -ForegroundColor Cyan
$ready = $false
for ($i = 0; $i -lt 60; $i++) {
    try {
        $r = Invoke-WebRequest -Uri "http://localhost:8080/api/health" -UseBasicParsing -TimeoutSec 3
        if ($r.StatusCode -eq 200) { $ready = $true; break }
    } catch { }
    Start-Sleep -Seconds 2
}
if (-not $ready) {
    Write-Host "The API didn't answer. Check the logs with: docker compose logs backend" -ForegroundColor Red
    exit 1
}

if (-not (Test-Path ".admin-created")) {
    Write-Host ""
    Write-Host "Create your admin login (password: 12+ characters, typing is hidden)." -ForegroundColor Cyan
    $email = Read-Host "Admin email"
    docker compose exec backend python -m app.create_admin $email
    if ($LASTEXITCODE -eq 0) { New-Item -ItemType File ".admin-created" | Out-Null }
}

Write-Host ""
Write-Host "Running!  Site: http://localhost:8080   Admin: http://localhost:8080/admin" -ForegroundColor Green
Write-Host "Stop it any time with stop-local.cmd" -ForegroundColor Green
Start-Process "http://localhost:8080"
