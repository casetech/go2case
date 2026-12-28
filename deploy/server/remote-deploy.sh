#!/usr/bin/env bash
# Runs ON the go2case server (sent over SSH by deploy-server.ps1).
# The server is dedicated to this site (Ubuntu 26.04): Docker runs the app, and
# Caddy (in Docker) serves https://$SITE_DOMAIN on ports 80/443 with automatic
# Let's Encrypt certificates. Safe to run again: it updates the code and restarts.
#
# Expects SUDO_PASS_B64 (set by the caller) and optionally SITE_DOMAIN, REPO_URL, BRANCH, CERT_EMAIL.
set -euo pipefail
# The SSH wrapper uses a private umask; the code must be readable inside the containers.
umask 022

SITE_DOMAIN="${SITE_DOMAIN:-go2case.com}"
WEB_PORT="${WEB_PORT:-8085}"
REPO_URL="${REPO_URL:-https://github.com/casetech/go2case.git}"
BRANCH="${BRANCH:-main}"
CERT_EMAIL="${CERT_EMAIL:-contact@go2case.com}"
APP_DIR="$HOME/go2case"
COMPOSE="docker compose -p go2case -f deploy/server/docker-compose.yml"

SUDO_PASS="$(printf '%s' "${SUDO_PASS_B64:-}" | base64 -d)"
unset SUDO_PASS_B64
if [ "$(id -u)" = 0 ]; then S() { "$@"; }; else S() { printf '%s\n' "$SUDO_PASS" | sudo -S -p '' "$@"; }; fi

step() { printf '\n==> %s\n' "$*"; }
fail() { printf '\nERROR: %s\n' "$*" >&2; exit 1; }
APT() { S env DEBIAN_FRONTEND=noninteractive apt-get "$@"; }

. /etc/os-release
step "Server: ${PRETTY_NAME:-unknown} ($(uname -m))"
S true || fail "sudo didn't accept CASETECH_PASSWORD. If your sudo password is different, add CASETECH_SUDO_PASSWORD to .env."
echo "sudo ok"

# ---------------------------------------------------------------- Safety
# Caddy needs ports 80 and 443. On a server that already runs a web server
# (like the old go2case.com box with Apache), stop instead of breaking it.
step "Checking ports 80 and 443"
busy=$(S ss -Hltnp '( sport = :80 or sport = :443 )' 2>/dev/null | grep -v -e docker-proxy -e '"caddy"' || true)
if [ -n "$busy" ]; then
  echo "$busy"
  fail "Another program is already serving ports 80/443 on this server (above). This deploy is for a server dedicated to go2case. Nothing was changed."
fi
echo "free"

# ---------------------------------------------------------------- Packages
step "Base packages"
APT update -qq
APT install -y -qq ca-certificates curl git openssl ufw >/dev/null
echo "ok"

# ---------------------------------------------------------------- Docker
step "Docker"
if ! S docker compose version >/dev/null 2>&1; then
  arch=$(dpkg --print-architecture)
  # Docker's own packages when they exist for this release; otherwise the newest LTS
  # they support (24.04 "noble"), which runs fine on 26.04; otherwise Ubuntu's own.
  suite=""
  for c in "$VERSION_CODENAME" noble; do
    if curl -fsS --max-time 10 -o /dev/null "https://download.docker.com/linux/ubuntu/dists/$c/Release"; then suite=$c; break; fi
  done
  installed=no
  if [ -n "$suite" ]; then
    echo "Using Docker's packages for '$suite'"
    S install -m 0755 -d /etc/apt/keyrings
    S curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
    S chmod a+r /etc/apt/keyrings/docker.asc
    echo "deb [arch=$arch signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $suite stable" > /tmp/docker.list
    S cp /tmp/docker.list /etc/apt/sources.list.d/docker.list
    if APT update -qq && APT install -y -qq docker-ce docker-ce-cli containerd.io docker-compose-plugin docker-buildx-plugin; then
      installed=yes
    else
      echo "Docker's packages didn't install; removing that repo"
      S rm -f /etc/apt/sources.list.d/docker.list
      APT update -qq
    fi
  fi
  if [ "$installed" != yes ]; then
    echo "Using Ubuntu's Docker packages"
    APT install -y -qq docker.io docker-compose-v2 docker-buildx || APT install -y -qq docker.io docker-compose-v2
  fi
  S systemctl enable --now docker
  [ "$(id -u)" = 0 ] || S usermod -aG docker "$USER" || true
fi
S docker --version
S docker compose version

# ---------------------------------------------------------------- Memory
# The Angular build needs about 2 GB; small servers get a swap file so it doesn't run out.
mem_mb=$(awk '/MemTotal/ {print int($2/1024)}' /proc/meminfo)
swap_mb=$(awk '/SwapTotal/ {print int($2/1024)}' /proc/meminfo)
if [ $((mem_mb + swap_mb)) -lt 3500 ] && [ ! -f /swapfile ]; then
  step "Adding a 2 GB swap file (server has ${mem_mb} MB memory)"
  S fallocate -l 2G /swapfile || S dd if=/dev/zero of=/swapfile bs=1M count=2048 status=none
  S chmod 600 /swapfile
  S mkswap /swapfile >/dev/null
  S swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' | S tee -a /etc/fstab >/dev/null
  echo "ok"
fi

# ---------------------------------------------------------------- Firewall
step "Firewall (SSH, HTTP, HTTPS)"
ssh_port=$(printf '%s' "${SSH_CONNECTION:-}" | awk '{print $4}')
ssh_port=${ssh_port:-22}
S ufw allow "${ssh_port}/tcp" comment 'SSH' >/dev/null
S ufw allow 80/tcp comment 'HTTP' >/dev/null
S ufw allow 443/tcp comment 'HTTPS' >/dev/null
S ufw allow 443/udp comment 'HTTP/3' >/dev/null
S ufw --force enable >/dev/null
S ufw status | sed -n '1,12p'

# ---------------------------------------------------------------- Code
step "Getting the code ($BRANCH)"
if [ -d "$APP_DIR/.git" ]; then
  git -C "$APP_DIR" fetch --depth 1 origin "$BRANCH"
  git -C "$APP_DIR" reset --hard "origin/$BRANCH"
else
  git clone --depth 1 --branch "$BRANCH" "$REPO_URL" "$APP_DIR"
fi
git -C "$APP_DIR" log -1 --format='%h %s'
# Fix files checked out by an earlier run with the private umask.
chmod -R u+rwX,go+rX "$APP_DIR"
[ -f "$APP_DIR/deploy/server/.env" ] && chmod 600 "$APP_DIR/deploy/server/.env"

# ---------------------------------------------------------------- Secrets
ENV_FILE="$APP_DIR/deploy/server/.env"
if [ ! -f "$ENV_FILE" ]; then
  step "Creating $ENV_FILE with new random secrets"
  ( umask 077
    cat > "$ENV_FILE" <<EOF
POSTGRES_PASSWORD=$(openssl rand -hex 24)
JWT_SECRET=$(openssl rand -hex 48)
EOF
  )
fi
# Site settings (not secret) are kept current on every run.
set_env() { if grep -q "^$1=" "$ENV_FILE"; then sed -i "s|^$1=.*|$1=$2|" "$ENV_FILE"; else printf '%s=%s\n' "$1" "$2" >> "$ENV_FILE"; fi; }
set_env SITE_DOMAIN "$SITE_DOMAIN"
set_env CERT_EMAIL "$CERT_EMAIL"
set_env CORS_ORIGINS "https://${SITE_DOMAIN},https://www.${SITE_DOMAIN}"
set_env WEB_PORT "$WEB_PORT"

# ---------------------------------------------------------------- App
step "Building and starting the site (the first build takes several minutes)"
cd "$APP_DIR"
show_app_logs() {
  echo; echo "---- container status ----"
  S $COMPOSE --env-file "$ENV_FILE" ps -a || true
  for svc in backend db frontend caddy; do
    echo; echo "---- last log lines: $svc ----"
    S $COMPOSE --env-file "$ENV_FILE" logs --no-color --tail 60 "$svc" 2>&1 || true
  done
}
if ! S $COMPOSE --env-file "$ENV_FILE" up -d --build --remove-orphans; then
  show_app_logs
  fail "The site didn't start (details above)."
fi
for i in $(seq 1 60); do
  curl -fsS "http://127.0.0.1:${WEB_PORT}/api/health" >/dev/null 2>&1 && break
  sleep 3
done
curl -fsS "http://127.0.0.1:${WEB_PORT}/api/health" >/dev/null || { show_app_logs; fail "The site didn't come up (details above)."; }
# Caddy retries certificates with growing delays; a restart makes it try right away
# (useful on the run after DNS was switched).
S $COMPOSE --env-file "$ENV_FILE" restart caddy >/dev/null
S $COMPOSE --env-file "$ENV_FILE" ps

# ---------------------------------------------------------------- DNS + HTTPS
step "DNS and HTTPS for ${SITE_DOMAIN}"
SERVER_V4=$(curl -4 -fsS --max-time 5 https://api.ipify.org 2>/dev/null || true)
SERVER_V6=$(curl -6 -fsS --max-time 5 https://api64.ipify.org 2>/dev/null || true)
echo "This server: IPv4 ${SERVER_V4:-?}   IPv6 ${SERVER_V6:-none}"
dns_ok=yes
for name in "$SITE_DOMAIN" "www.$SITE_DOMAIN"; do
  ips=$( (getent ahosts "$name" 2>/dev/null || true) | awk '{print $1}' | sort -u | tr '\n' ' ')
  here=no
  for ip in $ips; do { [ "$ip" = "$SERVER_V4" ] || [ "$ip" = "$SERVER_V6" ]; } && here=yes; done
  echo "$name -> ${ips:-no record}  $( [ $here = yes ] && echo '(this server)' || echo '(NOT this server yet)')"
  [ $here = yes ] || dns_ok=no
done

code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 --resolve "${SITE_DOMAIN}:80:127.0.0.1" "http://${SITE_DOMAIN}/" || true)
echo "Caddy is answering on port 80 (HTTP ${code})"

if [ "$dns_ok" = yes ]; then
  ok=no
  for i in $(seq 1 20); do
    if curl -fsS --max-time 10 -o /dev/null --resolve "${SITE_DOMAIN}:443:127.0.0.1" "https://${SITE_DOMAIN}/api/health" 2>/dev/null; then ok=yes; break; fi
    sleep 6
  done
  if [ $ok = yes ]; then
    echo "https://${SITE_DOMAIN} is live with a valid certificate."
  else
    echo "The certificate isn't ready yet. Caddy keeps trying; recent Caddy messages:"
    S $COMPOSE --env-file "$ENV_FILE" logs --no-color --tail 15 caddy 2>&1 | grep -iE 'error|certificate|acme|obtain' || true
  fi
else
  echo
  echo "go2case.com still points at the old server, so the certificate will come after the switch."
  echo "At your DNS provider, change ONLY these records (leave MX/TXT mail records alone):"
  echo "   A     @    -> ${SERVER_V4:-<server IPv4>}"
  echo "   A     www  -> ${SERVER_V4:-<server IPv4>}"
  [ -n "$SERVER_V6" ] && { echo "   AAAA  @    -> ${SERVER_V6}"; echo "   AAAA  www  -> ${SERVER_V6}"; }
  echo "Then run deploy-server.cmd again; it gets the certificate within a minute."
fi

echo
echo "Done. App: $APP_DIR   Secrets: $ENV_FILE"
