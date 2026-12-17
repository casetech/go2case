@echo off
cd /d "%~dp0"
echo Adding any missing default courses (CompTIA Security+, AWS Cloud, Building Projects with Claude, Terraform, Linux)...
docker compose exec -T backend python -m app.seed_courses
pause
