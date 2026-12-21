@echo off
chcp 65001 >nul
setlocal EnableExtensions
cd /d "%~dp0"
title TBS - List Backups
"%~dp0runtime\node.exe" "%~dp0backup-tool.cjs" list
echo.
pause
