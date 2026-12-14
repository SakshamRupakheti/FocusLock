@echo off
setlocal
title FocusLock
cd /d "%~dp0" || goto fail
where node.exe >nul 2>nul || goto missing
where npm.cmd >nul 2>nul || goto missing
node -e "const [major,minor]=process.versions.node.split('.').map(Number);process.exit(major>24||major===24&&minor>=15?0:1)" || goto missing
if not exist "node_modules\.package-lock.json" (
  echo Installing FocusLock from the locked dependency list. Internet is needed once.
  call npm.cmd ci --omit=dev --no-fund --no-audit
  if errorlevel 1 goto fail
)
node launch.mjs --open
if errorlevel 1 goto fail
exit /b 0
:missing
echo Install Node.js 24.15 or later with npm from https://nodejs.org/ first.
pause
exit /b 1
:fail
echo FocusLock could not start. Extract the complete ZIP, then try npm ci and npm start in this folder.
pause
exit /b 1
