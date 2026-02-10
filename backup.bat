@echo off
REM Simple wrapper to run the PowerShell backup script
powershell.exe -ExecutionPolicy Bypass -File "%~dp0backup-revision.ps1"
pause
