# 데이터 검사, 단위 테스트, 빌드를 차례로 실행한다. -E2E 를 붙이면 모바일 브라우저 테스트까지 한다.
param([switch]$E2E)
Set-Location (Split-Path $PSScriptRoot)
$steps = @("data:check", "locales:check", "test", "build", "server:check"); if ($E2E) { $steps += "test:e2e" }
foreach ($s in $steps) { Write-Host "== npm run $s"; npm run -s $s; if ($LASTEXITCODE) { Write-Host "실패: $s"; exit 1 } }
Write-Host "모두 통과"
