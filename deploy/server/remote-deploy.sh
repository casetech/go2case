#!/usr/bin/env bash
# Runs ON the go2case.com server (sent over SSH by deploy-server.ps1).
# Deploys the new site to https://$SITE_DOMAIN without touching the existing
# WordPress sites: Docker runs the app on 127.0.0.1:$WEB_PORT and a new Apache
# site proxies to it. Every Apache change is config-tested and undone on failure.
#
# Expects SUDO_PASS_B64 (set by the caller) and optionally SITE_DOMAIN, WEB_PORT, REPO_URL, BRANCH.
set -euo pipefail

SITE_DOMAIN="${SITE_DOMAIN:-new.go2case.com}"
WEB_PORT="${WEB_PORT:-8085}"
REPO_URL="${REPO_URL:-https://github.com/casetech/go2case.git}"
BRANCH="${BRANCH:-main}"
CERT_EMAIL="${CERT_EMAIL:-contact@go2case.com}"
APP_DIR="$HOME/go2case"
VHOST="/etc/apache2/sites-available/${SITE_DOMAIN}.conf"

SUDO_PASS="$(printf '%s' "${SUDO_PASS_B64:-}" | base64 -d)"
unset SUDO_PASS_B64
S() { printf '%s\n' "$SUDO_PASS" | sudo -S -p '' "$@"; }

step() { printf '\n==> %s\n' "$*"; }
fail() { printf '\nERROR: %s\n' "$*" >&2; exit 1; }

step "Checking sudo"
S true || fail "sudo didn't accept CASETECH_PASSWORD. If your sudo password is different, add CASETECH_SUDO_PASSWORD to .env."
echo "ok"

# ---------------------------------------------------------------- Docker
step "Docker"
if ! S docker compose version >/dev/null 2>&1; then
  echo "Installing Docker Engine + Compose..."
  if curl -fsSL https://get.docker.com -o /tmp/get-docker.sh && S sh /tmp/get-docker.sh; then
    echo "Installed from get.docker.com"
  else
    echo "get.docker.com failed; falling back to Ubuntu's docker.io package + Compose plugin"
    S apt-get update -y
    S apt-get install -y docker.io
    S mkdir -p /usr/local/lib/docker/cli-plugins
    S curl -fsSL "https://github.com/docker/compose/releases/download/v2.29.7/docker-compose-linux-$(uname -m)" \
      -o /usr/local/lib/docker/cli-plugins/docker-compose
    S chmod +x /usr/local/lib/docker/cli-plugins/docker-compose
  fi
  S systemctl enable --now docker
  S usermod -aG docker "$USER" || true
fi
S docker --version
S docker compose version

# ---------------------------------------------------------------- Code
step "Getting the code ($BRANCH)"
if [ -d "$APP_DIR/.git" ]; then
  git -C "$APP_DIR" fetch --depth 1 origin "$BRANCH"
  git -C "$APP_DIR" reset --hard "origin/$BRANCH"
else
  git clone --depth 1 --branch "$BRANCH" "$REPO_URL" "$APP_DIR"
fi
git -C "$APP_DIR" log -1 --format='%h %s'

# ---------------------------------------------------------------- Secrets
ENV_FILE="$APP_DIR/deploy/server/.env"
if [ ! -f "$ENV_FILE" ]; then
  step "Creating $ENV_FILE with new random secrets"
  umask 077
  cat > "$ENV_FILE" <<EOF
POSTGRES_PASSWORD=$(openssl rand -hex 24)
JWT_SECRET=$(openssl rand -hex 48)
CORS_ORIGINS=https://${SITE_DOMAIN}
WEB_PORT=${WEB_PORT}
EOF
fi

# ---------------------------------------------------------------- App
step "Building and starting the app (first build takes several minutes)"
cd "$APP_DIR"
S docker compose -p go2case -f deploy/server/docker-compose.yml --env-file "$ENV_FILE" up -d --build --remove-orphans
for i in $(seq 1 60); do
  if curl -fsS "http://127.0.0.1:${WEB_PORT}/api/health" >/dev/null 2>&1; then break; fi
  sleep 3
done
curl -fsS "http://127.0.0.1:${WEB_PORT}/api/health" || fail "The app didn't come up. See: sudo docker compose -p go2case -f ~/go2case/deploy/server/docker-compose.yml logs"
echo
S docker compose -p go2case -f deploy/server/docker-compose.yml ps

# ---------------------------------------------------------------- Apache
step "Apache site for ${SITE_DOMAIN}"
S a2enmod proxy proxy_http headers >/dev/null
if [ ! -f "$VHOST" ]; then
  TMP=$(mktemp)
  cat > "$TMP" <<EOF
# go2case (new site) - proxies to the Docker app on 127.0.0.1:${WEB_PORT}
<VirtualHost *:80>
    ServerName ${SITE_DOMAIN}
    ProxyPreserveHost On
    ProxyPass / http://127.0.0.1:${WEB_PORT}/
    ProxyPassReverse / http://127.0.0.1:${WEB_PORT}/
    RequestHeader set X-Forwarded-Proto expr=%{REQUEST_SCHEME}
    ErrorLog \${APACHE_LOG_DIR}/${SITE_DOMAIN}-error.log
    CustomLog \${APACHE_LOG_DIR}/${SITE_DOMAIN}-access.log combined
</VirtualHost>
EOF
  S cp "$TMP" "$VHOST"; rm -f "$TMP"
  S a2ensite "${SITE_DOMAIN}.conf" >/dev/null
  if ! S apache2ctl configtest; then
    S a2dissite "${SITE_DOMAIN}.conf" >/dev/null || true
    S rm -f "$VHOST"
    fail "Apache config test failed; the change was undone and Apache was not reloaded."
  fi
  S systemctl reload apache2
  echo "Added and enabled $VHOST"
else
  echo "$VHOST already exists; left as is"
fi

# ---------------------------------------------------------------- HTTPS
step "HTTPS certificate for ${SITE_DOMAIN}"
SERVER_V4=$(curl -4 -fsS --max-time 5 https://api.ipify.org 2>/dev/null || true)
SERVER_V6=$(curl -6 -fsS --max-time 5 https://api64.ipify.org 2>/dev/null || true)
DNS_IPS=$( (getent ahosts "$SITE_DOMAIN" 2>/dev/null || true) | awk '{print $1}' | sort -u | tr '\n' ' ')
echo "server: ${SERVER_V4:-?} ${SERVER_V6:-}   ${SITE_DOMAIN} -> ${DNS_IPS:-no record}"
dns_ok=no
for ip in $DNS_IPS; do
  [ "$ip" = "$SERVER_V4" ] || [ "$ip" = "$SERVER_V6" ] && dns_ok=yes
done
if [ "$dns_ok" != yes ]; then
  echo "SKIPPED: ${SITE_DOMAIN} doesn't point to this server yet."
  echo "Add DNS records: A ${SITE_DOMAIN%%.*} -> ${SERVER_V4:-<server IPv4>}  and  AAAA ${SITE_DOMAIN%%.*} -> ${SERVER_V6:-<server IPv6>}"
  echo "Then run deploy-server.cmd again to get the certificate."
else
  if S test -d "/etc/letsencrypt/live/${SITE_DOMAIN}"; then
    echo "Certificate already exists"
    S certbot --apache -d "$SITE_DOMAIN" --non-interactive --redirect --keep-until-expiring || true
  else
    S certbot --apache -d "$SITE_DOMAIN" --non-interactive --agree-tos -m "$CERT_EMAIL" --redirect
  fi
  S apache2ctl configtest
  S systemctl reload apache2
fi

# ---------------------------------------------------------------- Check
step "Final check"
curl -fsS --max-time 10 -o /dev/null -w "http://${SITE_DOMAIN} -> %{http_code}\n" --resolve "${SITE_DOMAIN}:80:127.0.0.1" "http://${SITE_DOMAIN}/" || true
if [ "$dns_ok" = yes ]; then
  curl -fsS --max-time 10 -o /dev/null -w "https://${SITE_DOMAIN}/api/health -> %{http_code}\n" --resolve "${SITE_DOMAIN}:443:127.0.0.1" "https://${SITE_DOMAIN}/api/health" || true
fi
for d in go2case.com fairweatherrentals.com; do
  curl -sS --max-time 10 -o /dev/null -w "existing site https://$d -> %{http_code}\n" --resolve "$d:443:127.0.0.1" "https://$d/" || true
done

echo
echo "Deployed. App: $APP_DIR   Secrets: $ENV_FILE   Apache site: $VHOST"
