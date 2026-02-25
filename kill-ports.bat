@echo off
echo Killing processes on ports 3001 and 5173...
powershell -ExecutionPolicy Bypass -File "%~dp0killport.ps1" -Port 3001
powershell -ExecutionPolicy Bypass -File "%~dp0killport.ps1" -Port 5173
echo Done.
pause
