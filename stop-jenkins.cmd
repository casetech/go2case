@echo off
cd /d "%~dp0jenkins"
docker compose --env-file .env down
echo Jenkins stopped. Its jobs and history are kept. DEV, TEST and PROD keep running; stop them with:
echo   docker compose -p go2case-dev -f ..\deploy\docker-compose.yml down
pause
