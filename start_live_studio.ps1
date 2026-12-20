param(
  [string]$ApiKey = $env:CLOTHSY_API_KEY,
  [int]$Port = 3088
)

if (-not $ApiKey) {
  $ApiKey = Read-Host "Paste your free Clothsy AI API Key (starts with clothsy_live_)"
}
if (-not $ApiKey) {
  Write-Host "No key entered. Starting in Showcase Demo Mode..." -ForegroundColor Yellow
} else {
  $env:CLOTHSY_API_KEY = $ApiKey.Trim()
}
$env:PORT = "$Port"

$dir = Split-Path -Parent $MyInvocation.MyCommand.Path
Write-Host "Starting AtelierVTON live proxy on http://127.0.0.1:$Port ..." -ForegroundColor Green
Start-Process "http://127.0.0.1:$Port"
node (Join-Path $dir "server.mjs")
