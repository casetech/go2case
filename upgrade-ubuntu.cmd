@echo off
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0deploy\server\upgrade-ubuntu.ps1"
pause
