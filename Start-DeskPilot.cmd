@echo off
setlocal
cd /d "%~dp0" || exit /b 1
where.exe node.exe >nul 2>&1
if errorlevel 1 (
  echo Please install Node.js 22 or later from https://nodejs.org/ and reopen this file.
  pause
  exit /b 1
)
if not exist "node_modules\playwright-core\package.json" (
  echo Installing dependencies from package-lock.json ...
  call npm.cmd ci
  if errorlevel 1 (
    pause
    exit /b 1
  )
)
echo Open the full private URL below. Keep this window open while using DeskPilot.
node.exe index.js ui
if errorlevel 1 pause
