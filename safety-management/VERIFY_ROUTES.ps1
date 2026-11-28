# Run in C:\laragon\www\buildora-safety after extracting.
$ErrorActionPreference = 'Stop'
$expected = "import auth from './auth.js';"
$actual = Get-Content '.\routes\index.js' -Raw
if (-not $actual.Contains($expected)) { throw 'WRONG routes/index.js: old Safety router was not replaced. Re-extract and overwrite files.' }
if (-not (Test-Path '.\routes\safety\index.js')) { throw 'Missing routes/safety/index.js' }
node --check '.\routes\index.js'
node --check '.\routes\safety\index.js'
Write-Host 'Route structure OK. Run npm run xian.' -ForegroundColor Green
