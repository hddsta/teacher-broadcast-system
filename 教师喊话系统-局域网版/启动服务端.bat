@echo off
setlocal EnableExtensions
cd /d "%~dp0"
title Teacher Broadcast System - LAN Server

echo ============================================================
echo   Teacher Broadcast System (TBS) - LAN Server
echo ============================================================
echo.

set "NODE_EXE=%~dp0runtime\node.exe"
if not exist "%NODE_EXE%" (
  echo [WARN] Bundled runtime not found, trying system Node.js...
  where node >nul 2>&1
  if errorlevel 1 (
    echo [ERROR] No Node.js runtime found.
    echo         Keep runtime\node.exe beside this file, or install Node.js 18+.
    echo.
    pause
    exit /b 1
  )
  set "NODE_EXE=node"
)

"%NODE_EXE%" --version >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Node runtime cannot start on this computer.
  echo         Delete runtime\node.exe and run the deployment scripts again.
  echo.
  pause
  exit /b 1
)

if not exist "%~dp0server\server.cjs" (
  echo [ERROR] server\server.cjs is missing.
  echo         Copy the whole project folder, not single files.
  echo.
  pause
  exit /b 1
)

if not exist "%~dp0web\index.html" (
  echo [ERROR] web\index.html is missing.
  echo         Copy the whole project folder, not single files.
  echo.
  pause
  exit /b 1
)

echo [OK] Runtime: %NODE_EXE%
echo [OK] Server program and web files found.
echo.
echo Starting server. Keep this window open.
echo.

"%NODE_EXE%" "%~dp0server\server.cjs"
set "RC=%ERRORLEVEL%"

echo.
echo [ERROR] Server stopped unexpectedly. Exit code: %RC%
echo         Run the environment check script in the deployment folder.
echo.
pause
exit /b %RC%
