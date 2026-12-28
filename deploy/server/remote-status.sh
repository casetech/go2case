#!/usr/bin/env bash
# Read-only: status and recent logs of the go2case app on the server.
set -u
SUDO_PASS="$(printf '%s' "${SUDO_PASS_B64:-}" | base64 -d)"; unset SUDO_PASS_B64
if [ "$(id -u)" = 0 ]; then S() { "$@"; }; else S() { printf '%s\n' "$SUDO_PASS" | sudo -S -p '' "$@"; }; fi
cd "$HOME/go2case" 2>/dev/null || { echo "go2case isn't deployed yet (~/go2case missing)"; exit 1; }
C="docker compose -p go2case -f deploy/server/docker-compose.yml --env-file deploy/server/.env"
echo "== Docker"; S docker --version
echo; echo "== Containers"; S $C ps -a
for svc in backend db frontend caddy; do echo; echo "== Logs: $svc (last 100 lines)"; S $C logs --no-color --tail 100 "$svc" 2>&1; done
echo; echo "== Backend health checks"
S docker inspect --format '{{range .State.Health.Log}}{{.ExitCode}} {{.Output}}{{end}}' go2case-backend-1 2>&1 | tail -20
echo; echo "== App health"; curl -sS --max-time 5 http://127.0.0.1:8085/api/health || echo "(not responding)"
