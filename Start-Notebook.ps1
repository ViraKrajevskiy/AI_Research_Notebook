[CmdletBinding()]
param(
    [switch]$FollowLogs
)

# Keep native Docker stderr non-terminating so the exit code can be handled below.
$ErrorActionPreference = 'Continue'
Set-Location -LiteralPath $PSScriptRoot

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    Write-Host 'Docker CLI not found. Install Docker Desktop, then run this script again.' -ForegroundColor Red
    exit 1
}

Write-Host 'Checking Docker Desktop...' -ForegroundColor Cyan
$dockerInfo = & docker info --format '{{.ServerVersion}}' 2>&1
$dockerInfoExit = $LASTEXITCODE
if ($dockerInfoExit -ne 0) {
    Write-Host 'Docker Desktop Linux engine is unavailable.' -ForegroundColor Red
    Write-Host 'Start Docker Desktop, wait until its engine is running, then retry this script.' -ForegroundColor Yellow
    $detail = ($dockerInfo | Out-String).Trim()
    if ($detail) { Write-Host $detail -ForegroundColor DarkGray }
    exit 1
}
Write-Host "Docker engine: $dockerInfo" -ForegroundColor Green

Write-Host 'Building and starting AI Research Notebook...' -ForegroundColor Cyan
& docker compose up --build -d
$composeExit = $LASTEXITCODE
if ($composeExit -ne 0) {
    Write-Host "Compose failed with exit code $composeExit. Inspect the error above." -ForegroundColor Red
    Write-Host 'For backend startup details run: docker compose logs --tail=120 backend' -ForegroundColor Yellow
    exit $composeExit
}

Write-Host "`nService status:" -ForegroundColor Cyan
& docker compose ps
$statusExit = $LASTEXITCODE
if ($statusExit -ne 0) {
    Write-Host 'Could not read Compose service status.' -ForegroundColor Red
    exit $statusExit
}

Write-Host "`nWeb app: http://localhost:8080" -ForegroundColor Green
Write-Host 'Health:   http://localhost:8080/health'
Write-Host 'Logs:     docker compose logs -f backend worker'
Write-Host 'Stop:     .\Stop-Notebook.ps1'

if ($FollowLogs) {
    & docker compose logs -f backend worker frontend nginx
    exit $LASTEXITCODE
}
