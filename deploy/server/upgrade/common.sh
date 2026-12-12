# Shared by the upgrade stages (sourced). Sets up sudo and helpers.
set -euo pipefail
SUDO_PASS="$(printf '%s' "${SUDO_PASS_B64:-}" | base64 -d)"; unset SUDO_PASS_B64
S() { printf '%s\n' "$SUDO_PASS" | sudo -S -p '' "$@"; }
step() { printf '\n==> %s\n' "$*"; }
fail() { printf '\nERROR: %s\n' "$*" >&2; exit 1; }
STATE="$HOME/upgrade-state"
mkdir -p "$STATE"
release() { . /etc/os-release; echo "$VERSION_ID"; }
SITES="go2case.com fairweatherrentals.com djlevels.net"

check_sites() {
  for d in $SITES; do
    out=$(curl -sS -k --max-time 15 -o /tmp/site.html -w '%{http_code}' --resolve "$d:443:127.0.0.1" "https://$d/" 2>&1 || true)
    note=""
    grep -qiE 'error establishing a database connection|fatal error|critical error' /tmp/site.html 2>/dev/null && note="  <-- page shows a PHP/WordPress error"
    printf '  https://%-28s %s%s\n' "$d" "$out" "$note"
  done
}
