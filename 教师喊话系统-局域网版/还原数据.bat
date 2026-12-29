@echo off
chcp 65001 >nul
setlocal EnableExtensions
cd /d "%~dp0"
title TBS - Restore Data (DANGEROUS)
echo.
echo   WARNING: This OVERWRITES current server/data with the latest backup.
echo   Close the server window first. Current data will be saved to the backup folder (pre-restore-*) first.
echo   Type YES (uppercase) and press Enter to continue.
echo.
set "ANS="
set /p "ANS=Confirm: "
if /i not "%ANS%"=="YES" (
  echo   Cancelled.
  pause
  exit /b 1
)
set "NODE_EXE=%~dp0runtime\node.exe"
if not exist "%NODE_EXE%" (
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
  echo [ERROR] Node runtime cannot start.
  echo         Delete runtime\node.exe and run the deployment scripts again.
  echo.
  pause
  exit /b 1
)
"%NODE_EXE%" "%~dp0backup-tool.cjs" restore latest --yes
echo.
pause
