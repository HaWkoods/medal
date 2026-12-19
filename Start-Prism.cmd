@echo off
setlocal
cd /d "%~dp0"
node -e "process.exit(+process.versions.node.split('.')[0] >= 24 ? 0 : 1)" >nul 2>&1
if errorlevel 1 (
  echo Please install Node.js 24 or later.
  pause
  exit /b 1
)
set PORT=4317
echo PRISM TIDE  http://127.0.0.1:4317/prism/
node apps/api/server.ts --fixtures
if errorlevel 1 pause
