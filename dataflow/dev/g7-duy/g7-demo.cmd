@echo off
rem Process-only RemoteSigned; never changes LocalMachine/CurrentUser or Group Policy.
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0g7-demo.ps1" %*
exit /b %errorlevel%
