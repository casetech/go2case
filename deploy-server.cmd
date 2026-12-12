@echo off
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0deploy\server\deploy-server.ps1"
pause
