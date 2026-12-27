@echo off
title Portal Web SPMB - Terminal Updater Lokal
cd /d "%~dp0"

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0update-local.ps1" %*
set EXIT_CODE=%ERRORLEVEL%

if not "%EXIT_CODE%"=="0" (
    echo.
    echo Updater berhenti dengan kode error %EXIT_CODE%.
    pause
)
exit /b %EXIT_CODE%
