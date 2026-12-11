#!/usr/bin/env bash
# Checks a deployed go2case environment from inside its Docker network.
#   smoke.sh <env>          quick checks (used by dev and prod)
#   smoke.sh <env> full     adds end-to-end checks of every public page and API (used by test)
set -euo pipefail

ENV_NAME="${1:?usage: smoke.sh <env> [full]}"
MODE="${2:-quick}"
NETWORK="go2case-${ENV_NAME}_default"

docker run --rm --network "$NETWORK" -e MODE="$MODE" --entrypoint sh curlimages/curl:8.10.1 -c '
set -eu
base=http://frontend
fails=0

check() {  # check <name> <expected-status> <path> [text-that-must-appear]
  name=$1; want=$2; path=$3; text=${4:-}
  body=$(mktemp)
  got=$(curl -s -o "$body" -w "%{http_code}" --max-time 10 "$base$path" || echo 000)
  if [ "$got" != "$want" ]; then
    echo "FAIL  $name: GET $path returned $got, expected $want"; fails=$((fails+1)); return
  fi
  if [ -n "$text" ] && ! grep -q "$text" "$body"; then
    echo "FAIL  $name: GET $path is missing \"$text\""; fails=$((fails+1)); return
  fi
  echo "ok    $name"
}

check "API health"            200 /api/health "\"status\":\"ok\""
check "Home page"             200 /           "<app-root"
check "Public jobs API"       200 /api/jobs
check "Admin API needs login" 401 /api/admin/jobs

if [ "$MODE" = full ]; then
  check "Public courses API"    200 /api/courses
  check "Public videos API"     200 /api/videos
  check "Unknown job is 404"    404 /api/jobs/999999
  check "Unknown course is 404" 404 /api/courses/999999
  check "Careers route"         200 /careers      "<app-root"
  check "Courses route"         200 /courses      "<app-root"
  check "Videos route"          200 /videos       "<app-root"
  check "Admin route"           200 /admin/login  "<app-root"
  check "Capability statement"  200 /case-technologies-capability-statement.pdf
  check "Logo"                  200 /case-logo-light.png
  status=$(curl -s -o /dev/null -w "%{http_code}" -X POST -H "Content-Type: application/json" \
    -d "{\"email\":\"nobody@example.com\",\"password\":\"wrong\"}" "$base/api/auth/login")
  if [ "$status" = 401 ]; then echo "ok    Bad login is rejected"; else echo "FAIL  Bad login returned $status"; fails=$((fails+1)); fi
fi

if [ "$fails" -gt 0 ]; then echo "$fails check(s) failed"; exit 1; fi
echo "All checks passed"
'
