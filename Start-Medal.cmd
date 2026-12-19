@echo off
setlocal
cd /d "%~dp0"
node -e "process.exit(+process.versions.node.split('.')[0] >= 24 ? 0 : 1)" >nul 2>&1
if errorlevel 1 (
  echo Please install Node.js 24 or later.
  pause
  exit /b 1
)
if not exist "apps\lab\node_modules\three\build\three.module.js" goto setup
if not exist "apps\lab\node_modules\@dimforge\rapier3d-compat\rapier.mjs" goto setup
goto run
:setup
call npm.cmd run setup:lab
if errorlevel 1 (
  echo Cannot install 3D packages. Check the network and retry.
  pause
  exit /b 1
)
:run
call npm.cmd start
if errorlevel 1 pause
