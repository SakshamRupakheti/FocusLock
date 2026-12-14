@echo off
setlocal
title FocusLock Study Browser
cd /d "%~dp0" || goto fail
where node.exe >nul 2>nul || goto fail
where npm.cmd >nul 2>nul || goto fail
node -e "const [major,minor]=process.versions.node.split('.').map(Number);process.exit(major>24||major===24&&minor>=15?0:1)" || goto fail
if not exist "node_modules\.bin\playwright.cmd" (
  call npm.cmd ci --include=dev --no-audit --no-fund
  if errorlevel 1 goto fail
)
node -e "process.exit(require('node:fs').existsSync(require('playwright').chromium.executablePath())?0:1)"
if errorlevel 1 (
  call node_modules\.bin\playwright.cmd install chromium --no-shell
  if errorlevel 1 goto fail
)
node study.mjs
if errorlevel 1 goto fail
exit /b 0
:fail
echo Check Node 24.15 or higher and npm. See README.md for the manual setup.
pause
exit /b 1
