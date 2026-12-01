[CmdletBinding()]
param()

$ErrorActionPreference = 'Continue'
Set-Location -LiteralPath $PSScriptRoot

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    Write-Host 'Docker CLI not found.' -ForegroundColor Red
    exit 1
}

$dockerInfo = & docker info --format '{{.ServerVersion}}' 2>&1
$dockerInfoExit = $LASTEXITCODE
if ($dockerInfoExit -ne 0) {
    Write-Host 'Docker Desktop Linux engine is unavailable. Start Docker Desktop before stopping the Compose project.' -ForegroundColor Red
    $detail = ($dockerInfo | Out-String).Trim()
    if ($detail) { Write-Host $detail -ForegroundColor DarkGray }
    exit 1
}

Write-Host 'Stopping AI Research Notebook containers (data volumes are preserved)...' -ForegroundColor Cyan
& docker compose down
$composeExit = $LASTEXITCODE
if ($composeExit -ne 0) {
    Write-Host "Compose could not stop the project (exit code $composeExit)." -ForegroundColor Red
    exit $composeExit
}
Write-Host 'Project stopped. Database and uploaded files are preserved.' -ForegroundColor Green
