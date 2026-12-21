@echo off
setlocal EnableExtensions
cd /d "%~dp0"
title Teacher Broadcast System - LAN Server

set "NODE_EXE=%~dp0runtime\node.exe"
if not exist "%NODE_EXE%" (
  where node >nul 2>&1
  if errorlevel 1 (
    echo [ERROR] No Node.js runtime found.
    pause
    exit /b 1
  )
  set "NODE_EXE=node"
)

"%NODE_EXE%" --version >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Node runtime cannot start.
  pause
  exit /b 1
)

if not exist "%~dp0server\server.cjs" (
  echo [ERROR] server\server.cjs is missing.
  pause
  exit /b 1
)

if not exist "%~dp0web\index.html" (
  echo [ERROR] web\index.html is missing.
  pause
  exit /b 1
)

"%NODE_EXE%" "%~dp0server\server.cjs"
exit /b %ERRORLEVEL%
