@echo off
title Portal Web SPMB - Local Server
cd /d "%~dp0"

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-local.ps1" %*
set EXIT_CODE=%ERRORLEVEL%

if not "%EXIT_CODE%"=="0" (
    echo.
    echo Server berhenti dengan kode error %EXIT_CODE%.
    pause
)
exit /b %EXIT_CODE%
