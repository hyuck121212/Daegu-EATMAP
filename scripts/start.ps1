# 앱을 빌드하고 서버와 함께 http://localhost:4180/Daegu-EATMAP/ 에서 실행한다. 끝낼 때는 Ctrl+C.
$ErrorActionPreference = "Stop"
Set-Location (Split-Path $PSScriptRoot)
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw "Node.js 20.19 이상이 필요합니다. https://nodejs.org" }
if (-not (Test-Path node_modules)) { npm ci; if ($LASTEXITCODE) { throw "설치 실패" } }
npm run build; if ($LASTEXITCODE) { throw "빌드 실패" }
npm start
