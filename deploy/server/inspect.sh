#!/usr/bin/env bash
# Read-only look at the go2case.com server. Changes nothing.
# Run over SSH by deploy/server/server-check.ps1; output is saved to server-report.txt.
set -u

section() { printf '\n=== %s ===\n' "$1"; }
have() { command -v "$1" >/dev/null 2>&1; }

section "Host"
echo "user:      $(whoami)  (uid $(id -u))"
echo "hostname:  $(hostname)"
. /etc/os-release 2>/dev/null && echo "os:        ${PRETTY_NAME:-unknown}"
echo "kernel:    $(uname -r)  arch: $(uname -m)"
echo "uptime:   $(uptime)"

section "Privileges"
if [ "$(id -u)" = 0 ]; then echo "running as root"
elif sudo -n true 2>/dev/null; then echo "passwordless sudo: yes"
else echo "passwordless sudo: no (sudo will need the password)"; fi
echo "groups: $(id -Gn)"

section "Resources"
free -h 2>/dev/null | head -2
df -h / 2>/dev/null | tail -1
nproc 2>/dev/null | sed 's/^/cpus: /'

section "Docker"
if have docker; then
  docker --version
  docker compose version 2>/dev/null || echo "compose plugin: missing"
  (docker ps --format '{{.Names}}  {{.Image}}  {{.Ports}}' 2>/dev/null || sudo -n docker ps --format '{{.Names}}  {{.Image}}  {{.Ports}}' 2>/dev/null) | sed 's/^/  /' || true
else
  echo "docker: not installed"
fi

section "Listening ports"
if have ss; then
  (sudo -n ss -tlnp 2>/dev/null || ss -tln) | sed 's/^/  /'
fi

section "Web servers"
for s in nginx apache2 httpd caddy lsws litespeed php-fpm php8.3-fpm php8.2-fpm php8.1-fpm php7.4-fpm mysql mariadb; do
  state=$(systemctl is-active "$s" 2>/dev/null || true)
  [ -n "$state" ] && [ "$state" != inactive ] && [ "$state" != unknown ] && echo "  $s: $state"
done
have nginx && nginx -v 2>&1 | sed 's/^/  /'
have apache2 && apache2 -v 2>/dev/null | head -1 | sed 's/^/  /'
for d in /etc/nginx/sites-enabled /etc/nginx/conf.d /etc/apache2/sites-enabled /etc/httpd/conf.d /etc/caddy; do
  [ -d "$d" ] && { echo "  $d:"; ls -1 "$d" 2>/dev/null | sed 's/^/    /'; }
done
for f in /etc/nginx/sites-enabled/* /etc/apache2/sites-enabled/*; do
  [ -f "$f" ] || continue
  echo "  -- $f (server names / roots / certs)"
  grep -hiE '^\s*(server_name|root|ServerName|ServerAlias|DocumentRoot|ssl_certificate |SSLCertificateFile|listen|proxy_pass)' "$f" 2>/dev/null | sed 's/^\s*/      /' | head -20
done

section "TLS certificates"
if [ -d /etc/letsencrypt/live ]; then
  sudo -n ls /etc/letsencrypt/live 2>/dev/null || ls /etc/letsencrypt/live 2>/dev/null || echo "  (needs sudo to list)"
fi
have certbot && echo "certbot: $(certbot --version 2>&1)"

section "WordPress"
for d in /var/www /var/www/html /srv /home/*/public_html /home/*/www; do
  [ -d "$d" ] || continue
  find "$d" -maxdepth 3 -name wp-config.php 2>/dev/null | sed 's/^/  found: /'
done

section "Firewall"
(sudo -n ufw status 2>/dev/null || echo "  ufw: unknown (needs sudo or not installed)") | head -15

section "Public IP and DNS"
echo "server public IP: $(curl -fsS --max-time 5 https://api.ipify.org 2>/dev/null || echo unknown)"
for name in go2case.com www.go2case.com new.go2case.com; do
  ip=$(getent hosts "$name" 2>/dev/null | awk '{print $1}' | head -1)
  echo "  $name -> ${ip:-no record}"
done

section "Git"
have git && git --version || echo "git: not installed"

echo
echo "Done. Nothing on the server was changed."
