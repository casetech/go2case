@echo off
cd /d "%~dp0"
docker compose down
echo Stopped. Your jobs and videos are kept for next time.
pause
