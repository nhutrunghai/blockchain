[CmdletBinding()]
param(
    [switch]$Detached,
    [switch]$NoBuild,
    [switch]$Build
)

$ErrorActionPreference = 'Stop'
$scriptRoot = Split-Path -Parent $MyInvocation.MyCommand.Definition
$projectRoot = $scriptRoot
Set-Location -LiteralPath $projectRoot
$env:COMPOSE_PROJECT_NAME = 'blocktrain'

function Fail([string]$Message) {
    Write-Error $Message
    exit 1
}

function Wait-Http([string]$Url) {
    for ($attempt = 1; $attempt -le 60; $attempt++) {
        try {
            Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 2 | Out-Null
            return $true
        } catch {
            Start-Sleep -Seconds 1
        }
    }
    return $false
}

function Wait-Rpc([string]$Url) {
    for ($attempt = 1; $attempt -le 60; $attempt++) {
        try {
            $body = @{
                jsonrpc = '2.0'
                id = 1
                method = 'eth_chainId'
                params = @()
            } | ConvertTo-Json -Compress
            $response = Invoke-RestMethod -Uri $Url -Method Post -ContentType 'application/json' -Body $body -TimeoutSec 2
            if ($response.result -eq '0x7a69') { return $true }
        } catch {
            Start-Sleep -Seconds 1
        }
    }
    return $false
}

function Has-ContractCode([string]$Url, [string]$Address) {
    try {
        $body = @{
            jsonrpc = '2.0'
            id = 1
            method = 'eth_getCode'
            params = @($Address, 'latest')
        } | ConvertTo-Json -Compress
        $response = Invoke-RestMethod -Uri $Url -Method Post -ContentType 'application/json' -Body $body -TimeoutSec 2
        return $response.result -and $response.result -ne '0x' -and $response.result -ne '0x0'
    } catch {
        return $false
    }
}

function Remove-StaleContainer([string]$Name) {
    $containerId = (& docker ps -a --filter "name=^/$Name$" --format '{{.ID}}' 2>$null | Out-String).Trim()
    if (-not $containerId) {
        return
    }

    $labelsJson = (& docker inspect --format '{{json .Config.Labels}}' $Name 2>$null | Out-String).Trim()
    $labels = if ($labelsJson) { $labelsJson | ConvertFrom-Json } else { $null }
    $composeProject = if ($labels) { $labels.'com.docker.compose.project' } else { $null }
    if ($composeProject -and $composeProject -eq $env:COMPOSE_PROJECT_NAME) {
        return
    }

    Write-Host "  Removing stale container $Name from Docker project '$composeProject'..." -ForegroundColor Yellow
    & docker rm --force $Name *> $null
    if ($LASTEXITCODE -ne 0) {
        Fail "Could not remove stale container $Name."
    }
}

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    Fail 'Docker was not found. Install Docker Desktop and try again.'
}

try {
    docker info *> $null
} catch {
    Fail 'Docker Engine is not running. Start Docker Desktop and try again.'
}

foreach ($containerName in @(
    'agri-trace-hardhat',
    'agri-trace-hardhat-deploy',
    'agri-trace-mongodb',
    'agri-trace-backend',
    'agri-trace-frontend',
    'agri-trace-seed'
)) {
    Remove-StaleContainer $containerName
}

Write-Host 'Starting AgriTrace with Docker...' -ForegroundColor Cyan
Write-Host '  1/5 Starting Hardhat and MongoDB...'
$baseArgs = @('compose', 'up', '--detach')
if (-not $NoBuild -or $Build) { $baseArgs += '--build' }
$baseArgs += @('hardhat', 'mongodb')
& docker @baseArgs
if ($LASTEXITCODE -ne 0) { Fail "Could not start Hardhat/MongoDB. Exit code: $LASTEXITCODE." }

if (-not (Wait-Rpc 'http://localhost:8545')) {
    Fail 'Hardhat RPC did not become ready. Run: docker compose logs hardhat'
}

Write-Host '  2/5 Deploying Smart Contract...'
$contractAddress = '0x5FbDB2315678afecb367f032d93F642f64180aa3'
$contractReady = Has-ContractCode 'http://localhost:8545' $contractAddress
$deployStatus = (& docker ps -a --filter 'name=^/agri-trace-hardhat-deploy$' --format '{{.Status}}' 2>$null | Out-String).Trim()
if (-not $contractReady) {
    Write-Host '  Contract bytecode was not found at the configured address; resetting the local Hardhat chain...' -ForegroundColor Yellow
    & docker rm --force agri-trace-hardhat agri-trace-hardhat-deploy *> $null
    if ($LASTEXITCODE -ne 0 -and $LASTEXITCODE -ne 1) {
        Fail 'Could not reset the local Hardhat chain.'
    }

    $hardhatArgs = @('compose', 'up', '--detach')
    if (-not $NoBuild -or $Build) { $hardhatArgs += '--build' }
    $hardhatArgs += 'hardhat'
    & docker @hardhatArgs
    if ($LASTEXITCODE -ne 0) {
        Fail "Could not restart Hardhat. Exit code: $LASTEXITCODE."
    }
    if (-not (Wait-Rpc 'http://localhost:8545')) {
        Fail 'Hardhat RPC did not become ready after reset. Run: docker compose logs hardhat'
    }

    $deployStatus = ''
}

if ($deployStatus -notmatch '^Exited \(0\)' -or -not $contractReady) {
    & docker compose up --detach hardhat-deploy
    if ($LASTEXITCODE -ne 0) {
        Fail "Could not start Smart Contract deployment. Run: docker compose logs hardhat-deploy"
    }

    $deploymentFinished = $false
    for ($attempt = 1; $attempt -le 120; $attempt++) {
        $deployStatus = (& docker ps -a --filter 'name=^/agri-trace-hardhat-deploy$' --format '{{.Status}}' 2>$null | Out-String).Trim()
        if ($deployStatus -match '^Exited \(') {
            $deploymentFinished = $true
            break
        }
        Start-Sleep -Seconds 1
    }

    if (-not $deploymentFinished -or $deployStatus -notmatch '^Exited \(0\)') {
        Fail "Smart Contract deployment failed. Run: docker compose logs hardhat-deploy"
    }
} else {
    Write-Host '  Smart Contract deployment already completed; keeping the existing local chain.'
}

Write-Host '  3/5 Starting backend and frontend...'
$appArgs = @('compose', 'up', '--detach')
if (-not $NoBuild -or $Build) { $appArgs += '--build' }
$appArgs += @('backend', 'frontend')
& docker @appArgs
if ($LASTEXITCODE -ne 0) { Fail "Could not start backend/frontend. Exit code: $LASTEXITCODE." }

Write-Host '  4/5 Seeding demo accounts and assignments...'
& docker compose run --rm --no-deps --build seed
if ($LASTEXITCODE -ne 0) {
    Fail "Seed failed. Run: docker compose logs seed"
}

Write-Host '  5/5 Waiting for the application...'
if (-not (Wait-Http 'http://localhost:4000/api/health')) {
    Fail 'Backend did not become ready. Run: docker compose logs backend'
}
if (-not (Wait-Http 'http://localhost:5173')) {
    Write-Host 'Frontend is still starting; open http://localhost:5173 manually.' -ForegroundColor Yellow
}

Write-Host ''
Write-Host 'AgriTrace is running:' -ForegroundColor Green
Write-Host '  Frontend: http://localhost:5173'
Write-Host '  API:      http://localhost:4000/api/health'
Write-Host '  Hardhat:  http://127.0.0.1:8545'

if ($Detached) {
    if (Wait-Http 'http://localhost:5173') {
        Start-Process 'http://localhost:5173'
        Write-Host 'Frontend opened at http://localhost:5173' -ForegroundColor Green
    } else {
        Write-Host 'Frontend is still starting. Open http://localhost:5173 manually.' -ForegroundColor Yellow
    }

    Write-Host ''
    Write-Host 'Useful commands:' -ForegroundColor Yellow
    Write-Host '  docker compose ps'
    Write-Host '  docker compose logs -f backend'
    Write-Host '  docker compose logs -f hardhat'
    Write-Host '  docker compose down'
}
