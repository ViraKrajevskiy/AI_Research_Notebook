[CmdletBinding()]
param(
    [ValidateRange(1, 65535)]
    [int]$Port = 8080,
    [string]$ProjectName
)

$ErrorActionPreference = "Stop"
$script:Passed = 0
$script:Failed = 0
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$requiredServices = @("db", "redis", "minio", "backend", "worker", "frontend", "nginx")

function Write-Check([string]$Name, [bool]$Ok, [string]$Detail) {
    if ($Ok) {
        $script:Passed++
        Write-Host "[OK]   $Name - $Detail" -ForegroundColor Green
    } else {
        $script:Failed++
        Write-Host "[FAIL] $Name - $Detail" -ForegroundColor Red
    }
}

function Invoke-DockerExec([string]$ContainerId, [string[]]$Arguments) {
    $result = & docker exec $ContainerId @Arguments 2>&1
    if ($LASTEXITCODE -ne 0) {
        throw (($result | Out-String).Trim())
    }
    return (($result | Out-String).Trim())
}

Write-Host "AI Research Notebook: stack check" -ForegroundColor Cyan
Write-Host "Project: $projectRoot"

$dockerVersion = & docker version --format "{{.Server.Version}}" 2>$null
if ($LASTEXITCODE -ne 0) {
    Write-Check "Docker Engine" $false "Docker is not running or unavailable"
    exit 1
}
Write-Check "Docker Engine" $true "server $dockerVersion"

# Read only container identity and state. No Compose command is used here, so
# this diagnostic does not parse Compose configuration or load env files.
$format = '{{.ID}}|{{.Label "com.docker.compose.service"}}|{{.Label "com.docker.compose.project"}}|{{.Label "com.docker.compose.project.working_dir"}}|{{.Status}}'
$rows = & docker ps -a --format $format 2>$null
if ($LASTEXITCODE -ne 0) {
    Write-Check "Docker containers" $false "Could not list container status"
    exit 1
}
$containers = @(
    foreach ($row in $rows) {
        $parts = $row -split '\|', 5
        if ($parts.Count -eq 5 -and $parts[1]) {
            [pscustomobject]@{ Id=$parts[0]; Service=$parts[1]; Project=$parts[2]; WorkingDir=$parts[3]; Status=$parts[4] }
        }
    }
)

$backendCandidates = @($containers | Where-Object Service -eq "backend")
$selectedBackend = $null
if ($ProjectName) {
    $selectedBackend = $backendCandidates | Where-Object Project -eq $ProjectName | Select-Object -First 1
} else {
    $rootNormalized = [IO.Path]::GetFullPath($projectRoot).TrimEnd('\').ToLowerInvariant()
    $selectedBackend = $backendCandidates | Where-Object {
        $_.WorkingDir -and ([IO.Path]::GetFullPath($_.WorkingDir).TrimEnd('\').ToLowerInvariant() -eq $rootNormalized)
    } | Select-Object -First 1
    if (-not $selectedBackend -and $backendCandidates.Count -eq 1) {
        $selectedBackend = $backendCandidates[0]
    }
}

if (-not $selectedBackend) {
    $detail = if ($backendCandidates.Count -gt 1) {
        "Multiple projects found; rerun with -ProjectName <compose-project-name>"
    } else {
        "No backend container found. Start the app stack first."
    }
    Write-Check "Project containers" $false $detail
    exit 1
}

$project = $selectedBackend.Project
$projectContainers = @($containers | Where-Object Project -eq $project)
$byService = @{}
foreach ($service in $requiredServices) {
    $candidate = $projectContainers | Where-Object Service -eq $service | Select-Object -First 1
    if (-not $candidate) {
        Write-Check "Container $service" $false "container is missing"
        continue
    }
    $running = $candidate.Status -match '^Up '
    $healthy = $candidate.Status -notmatch '\(unhealthy\)'
    Write-Check "Container $service" ($running -and $healthy) $candidate.Status
    $byService[$service] = $candidate.Id
}

if ($byService.ContainsKey("backend")) {
    try {
        $health = Invoke-DockerExec $byService.backend @("python", "-c", "import urllib.request; print(urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=5).status)")
        Write-Check "Backend + database" ($health -eq "200") "internal health endpoint returned $health"
    } catch {
        Write-Check "Backend + database" $false $_.Exception.Message
    }
}

if ($byService.ContainsKey("worker")) {
    try {
        $ping = Invoke-DockerExec $byService.worker @("python", "-c", "import socket; s=socket.create_connection(('redis',6379),3); s.sendall(b'*1\r\n$4\r\nPING\r\n'); print(s.recv(64).decode().strip()); s.close()")
        Write-Check "Worker network to Redis" ($ping -eq "+PONG") "Redis replied $ping from worker container"
    } catch {
        Write-Check "Worker network to Redis" $false $_.Exception.Message
    }
}

try {
    $web = Invoke-WebRequest -Uri "http://127.0.0.1:$Port/" -TimeoutSec 8 -UseBasicParsing
    Write-Check "Frontend through nginx" ($web.StatusCode -eq 200) "HTTP $($web.StatusCode) on port $Port"
} catch {
    Write-Check "Frontend through nginx" $false "Cannot open http://127.0.0.1:$Port/"
}

try {
    $ai = Invoke-RestMethod -Uri "http://127.0.0.1:$Port/api/ai/providers" -TimeoutSec 8
    $mock = @($ai.providers | Where-Object { $_.id -eq "mock" -and $_.configured }).Count -gt 0
    Write-Check "AI provider endpoint" $true "provider list returned; keys are never printed"
    Write-Check "Mock provider" $mock "local no-key mode is available"
    $configured = @($ai.providers | Where-Object { $_.id -ne "mock" -and $_.configured }).Count
    Write-Host "Real providers reporting a configured key: $configured (this checks presence only, not whether a provider accepts it)."
} catch {
    Write-Check "AI provider endpoint" $false "Could not fetch /api/ai/providers"
}

# A deliberately invalid one-use ticket checks the live WebSocket route without
# needing a user session or a real provider key. Only the resulting error detail
# is inspected; the diagnostic ticket is synthetic and contains no credential.
$ws = $null
$cts = $null
try {
    $ws = [System.Net.WebSockets.ClientWebSocket]::new()
    $cts = [System.Threading.CancellationTokenSource]::new([TimeSpan]::FromSeconds(8))
    $uri = [Uri]("ws://127.0.0.1:$Port/ws/voice?ticket=health-check-invalid-ticket&notebook_id=1")
    $ws.ConnectAsync($uri, $cts.Token).GetAwaiter().GetResult()
    $buffer = New-Object byte[] 2048
    $received = $ws.ReceiveAsync([ArraySegment[byte]]::new($buffer), $cts.Token).GetAwaiter().GetResult()
    $payload = [Text.Encoding]::UTF8.GetString($buffer, 0, $received.Count) | ConvertFrom-Json
    $isExpectedTicketError = $payload.type -eq "error" -and $payload.detail -match "билет|ticket"
    Write-Check "Voice WebSocket route" $isExpectedTicketError "handshake accepted; endpoint returned a ticket diagnostic"
} catch {
    Write-Check "Voice WebSocket route" $false "Handshake failed; confirm /ws/voice is in the running backend image"
} finally {
    if ($ws) { $ws.Dispose() }
    if ($cts) { $cts.Dispose() }
}

Write-Host ""
Write-Host "Passed: $script:Passed   Failed: $script:Failed"
Write-Host "This check does not send paid AI requests. A configured flag does not validate a key or account quota."
if ($script:Failed -gt 0) { exit 1 }
exit 0
