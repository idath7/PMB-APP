@echo off
title Portal Web SPMB - LAN Server
cd /d "%~dp0"

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-local.ps1" -Lan %*
set EXIT_CODE=%ERRORLEVEL%

if not "%EXIT_CODE%"=="0" (
    echo.
    echo Server berhenti dengan kode error %EXIT_CODE%.
    pause
)
exit /b %EXIT_CODE%
