@echo off
chcp 65001 >nul
setlocal EnableExtensions
cd /d "%~dp0"
title TBS - Verify Data After Update
"%~dp0runtime\node.exe" "%~dp0backup-tool.cjs" verify latest
echo.
pause
