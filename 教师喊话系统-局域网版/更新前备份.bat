@echo off
chcp 65001 >nul
setlocal EnableExtensions
cd /d "%~dp0"
title TBS - Backup Data Before Update
echo.
echo   Please CLOSE the server window first, then press any key to back up.
echo.
pause >nul
"%~dp0runtime\node.exe" "%~dp0backup-tool.cjs" backup
echo.
pause
