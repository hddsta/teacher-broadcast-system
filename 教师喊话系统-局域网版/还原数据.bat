@echo off
chcp 65001 >nul
setlocal EnableExtensions
cd /d "%~dp0"
title TBS - Restore Data (DANGEROUS)
echo.
echo   WARNING: This OVERWRITES current server/data with the latest backup.
echo   Close the server window first. Current data will be saved to 数据备份\pre-restore-* first.
echo   Type YES (uppercase) and press Enter to continue.
echo.
set "ANS="
set /p "ANS=Confirm: "
if /i not "%ANS%"=="YES" (
  echo   Cancelled.
  pause
  exit /b 1
)
"%~dp0runtime\node.exe" "%~dp0backup-tool.cjs" restore latest --yes
echo.
pause
