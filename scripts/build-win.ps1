<#
.SYNOPSIS
  Builds PulseDesk for Windows 10/11 (x64): standalone portable PulseDesk.exe and PulseDesk-Setup.exe.

.PARAMETER PortableOnly
  Build only the standalone portable PulseDesk.exe without the NSIS installer.

.PARAMETER SkipInstall
  Skip npm install / npm ci if node_modules is already up to date.

.PARAMETER NoPause
  Do not prompt to press Enter before exiting (useful for CI/automated runs).
#>

param(
  [switch]$PortableOnly,
  [switch]$SkipInstall,
  [switch]$NoPause
)

$ErrorActionPreference = "Stop"

$ProjectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $ProjectRoot

$exitCode = 0

try {
  Write-Host "==> PulseDesk Windows x64 Build" -ForegroundColor Cyan

  if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    throw "Node.js is required on PATH to build PulseDesk."
  }
  if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
    throw "npm is required on PATH to build PulseDesk."
  }

  if ($env:ELECTRON_SKIP_BINARY_DOWNLOAD -or $env:npm_config_electron_skip_binary_download) {
    Write-Host "==> Clearing ELECTRON_SKIP_BINARY_DOWNLOAD for this build..." -ForegroundColor Yellow
    Remove-Item Env:ELECTRON_SKIP_BINARY_DOWNLOAD -ErrorAction SilentlyContinue
    Remove-Item Env:npm_config_electron_skip_binary_download -ErrorAction SilentlyContinue
  }

  if (-not $SkipInstall) {
    Write-Host "==> Installing dependencies..." -ForegroundColor Yellow
    if (Test-Path (Join-Path $ProjectRoot "package-lock.json")) {
      npm ci
    } else {
      npm install
    }
    if ($LASTEXITCODE -ne 0) { throw "npm install failed." }
  }

  $electronDir = Join-Path $ProjectRoot "node_modules\electron"
  $electronDistDir = Join-Path $electronDir "dist"
  $electronPathFile = Join-Path $electronDir "path.txt"
  $electronExeFile = Join-Path $electronDistDir "electron.exe"

  if (-not (Test-Path $electronPathFile) -or -not (Test-Path $electronExeFile)) {
    $electronPkgPath = Join-Path $electronDir "package.json"
    if (Test-Path $electronPkgPath) {
      $electronPkg = Get-Content -Path $electronPkgPath -Raw | ConvertFrom-Json
      $zipName = "electron-v$($electronPkg.version)-win32-x64.zip"
      $electronCacheDir = Join-Path $env:LOCALAPPDATA "electron\Cache"

      if (-not (Test-Path $electronCacheDir) -or -not (Get-ChildItem -Path $electronCacheDir -Recurse -Filter $zipName -File -ErrorAction SilentlyContinue | Select-Object -First 1)) {
        Write-Host "==> Downloading official Electron archive..." -ForegroundColor Yellow
        node node_modules/electron/install.js
      }

      if (-not (Test-Path $electronPathFile) -or -not (Test-Path $electronExeFile)) {
        $cachedZip = $null
        if (Test-Path $electronCacheDir) {
          $cachedZip = Get-ChildItem -Path $electronCacheDir -Recurse -Filter $zipName -File -ErrorAction SilentlyContinue | Select-Object -First 1
        }
        if ($cachedZip) {
          Write-Host "==> Recovering partial Electron extraction from cached $($cachedZip.Name)..." -ForegroundColor Yellow
          if (Test-Path $electronDistDir) {
            Remove-Item -Path $electronDistDir -Recurse -Force
          }
          Add-Type -AssemblyName System.IO.Compression.FileSystem
          [System.IO.Compression.ZipFile]::ExtractToDirectory($cachedZip.FullName, $electronDistDir)

          $extractedDts = Join-Path $electronDistDir "electron.d.ts"
          $rootDts = Join-Path $electronDir "electron.d.ts"
          if (Test-Path $extractedDts) {
            Move-Item -Path $extractedDts -Destination $rootDts -Force
          }
          [System.IO.File]::WriteAllText($electronPathFile, "electron.exe", (New-Object System.Text.UTF8Encoding($false)))
        }
      }
    }
  }

  if (-not (Test-Path $electronPathFile) -or -not (Test-Path $electronExeFile)) {
    throw @"
Electron binary is missing (node_modules\electron\path.txt or dist\electron.exe was not created).
Common causes:
  1) ELECTRON_SKIP_BINARY_DOWNLOAD is set in your environment or .npmrc.
  2) npm blocked postinstall scripts (allowScripts).
  3) Electron's extract-zip aborted early on Windows.

Run these in PowerShell from the PulseDesk folder, then re-run .\scripts\build-win.ps1:
  Remove-Item Env:ELECTRON_SKIP_BINARY_DOWNLOAD -ErrorAction SilentlyContinue
  npm install-scripts approve electron esbuild electron-winstaller
  node node_modules/electron/install.js
"@
  }

  Write-Host "==> Generating application & tray icons..." -ForegroundColor Yellow
  node scripts/generate-icons.mjs
  if ($LASTEXITCODE -ne 0) { throw "Icon generation failed." }

  Write-Host "==> Running TypeScript typecheck & unit tests..." -ForegroundColor Yellow
  npm run typecheck
  if ($LASTEXITCODE -ne 0) { throw "TypeScript check failed." }

  npm test
  if ($LASTEXITCODE -ne 0) { throw "Unit tests failed." }

  Write-Host "==> Building Vite renderer & Electron main process..." -ForegroundColor Yellow
  npm run build
  if ($LASTEXITCODE -ne 0) { throw "Build failed." }

  Write-Host "==> Packaging Windows binaries via electron-builder..." -ForegroundColor Yellow
  if ($PortableOnly) {
    npx electron-builder --win portable --x64 --config electron-builder.yml --publish never
  } else {
    npx electron-builder --win portable nsis --x64 --config electron-builder.yml --publish never
  }
  if ($LASTEXITCODE -ne 0) { throw "electron-builder packaging failed." }

  $ReleaseDir = Join-Path $ProjectRoot "release"
  Write-Host ""
  Write-Host "==> Build complete! Artifacts in ${ReleaseDir}:" -ForegroundColor Green
  Get-ChildItem -Path $ReleaseDir -Filter "*.exe" | ForEach-Object {
    $sizeMb = [Math]::Round($_.Length / 1MB, 2)
    Write-Host ("  - {0} ({1} MB)" -f $_.FullName, $sizeMb)
  }
} catch {
  Write-Host ""
  Write-Host "==> Build failed: $_" -ForegroundColor Red
  $exitCode = 1
} finally {
  if (-not $NoPause) {
    Write-Host ""
    Read-Host "Press Enter to close" | Out-Null
  }
  if ($exitCode -ne 0) {
    exit $exitCode
  }
}
