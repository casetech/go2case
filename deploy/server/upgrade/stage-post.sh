# Stage 4 (sourced after common.sh): restore PHP for the WordPress sites on the new release and check them.
REL=$(release)
step "Server is now on Ubuntu $REL"
[ "$REL" = "24.04" ] || echo "Note: expected 24.04; continuing anyway."
case "$REL" in 22.04) PHPV=8.1;; 24.04) PHPV=8.3;; *) fail "Unexpected Ubuntu release $REL";; esac
echo "Target PHP version: $PHPV"

step "Installing PHP $PHPV with the same extensions as before"
PKGS=""
for p in $(cat "$STATE/php-packages.txt" 2>/dev/null); do
  n=$(echo "$p" | sed -E "s/php7\.4/php${PHPV}/; s/libapache2-mod-php7\.4/libapache2-mod-php${PHPV}/")
  if apt-cache show "$n" >/dev/null 2>&1; then PKGS="$PKGS $n"; fi
done
for base in cli common mysql curl gd mbstring xml zip intl; do
  apt-cache show "php${PHPV}-$base" >/dev/null 2>&1 && PKGS="$PKGS php${PHPV}-$base"
done
USES_FPM=no; [ "$(cat "$STATE/php-mode.txt" 2>/dev/null)" = fpm ] && USES_FPM=yes
if [ "$USES_FPM" = yes ]; then PKGS="$PKGS php${PHPV}-fpm"; else PKGS="$PKGS libapache2-mod-php${PHPV}"; fi
PKGS=$(echo $PKGS | tr ' ' '\n' | sort -u | tr '\n' ' ')
echo "Installing: $PKGS"
S apt-get update -qq
S env DEBIAN_FRONTEND=noninteractive apt-get -y -qq install $PKGS

step "Pointing Apache at PHP $PHPV ($([ $USES_FPM = yes ] && echo PHP-FPM || echo mod_php))"
for c in /etc/apache2/conf-enabled/php*-fpm.conf; do
  [ -e "$c" ] && S a2disconf "$(basename "$c" .conf)" >/dev/null || true
done
for m in /etc/apache2/mods-enabled/php*.load; do
  [ -e "$m" ] && S a2dismod "$(basename "$m" .load)" >/dev/null || true
done
if [ "$USES_FPM" = yes ]; then
  S a2enmod proxy_fcgi setenvif >/dev/null
  S a2enconf "php${PHPV}-fpm" >/dev/null
  S systemctl enable --now "php${PHPV}-fpm"
else
  S a2dismod mpm_event >/dev/null 2>&1 || true
  S a2enmod mpm_prefork >/dev/null 2>&1 || true
  S a2enmod "php${PHPV}" >/dev/null
fi
# Sites that point at the old PHP-FPM socket in their own config
for f in $(grep -rls 'php7\.4-fpm\.sock' /etc/apache2/sites-available/ 2>/dev/null); do
  S sed -i "s#php7\.4-fpm\.sock#php${PHPV}-fpm.sock#g" "$f" && echo "updated PHP socket in $f"
done
S apache2ctl configtest || fail "Apache config test failed after switching PHP. Sites may be down; see the message above."
S systemctl restart apache2

step "Carrying over PHP limits (upload size, memory, ...)"
if [ -s "$STATE/php-settings.txt" ]; then
  INI=/tmp/90-go2case.ini
  cp "$STATE/php-settings.txt" "$INI"
  cat "$INI"
  for d in /etc/php/$PHPV/apache2/conf.d /etc/php/$PHPV/fpm/conf.d; do [ -d "$d" ] && S cp "$INI" "$d/90-go2case.ini"; done
  [ "$USES_FPM" = yes ] && S systemctl restart "php${PHPV}-fpm" || S systemctl restart apache2
fi

step "Docker package source for Ubuntu $REL"
. /etc/os-release
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu ${VERSION_CODENAME} stable" > /tmp/docker.list
[ -f /etc/apt/keyrings/docker.asc ] && S cp /tmp/docker.list /etc/apt/sources.list.d/docker.list && echo "Docker repo set to ${VERSION_CODENAME}"

S rm -f /etc/apt/apt.conf.d/90-go2case-upgrade

step "Sites after the upgrade (before: $(tr -s ' ' < "$STATE/sites-before.txt" | awk '{print $1, $2}' | tr '\n' ';'))"
check_sites | tee "$STATE/sites-after.txt"
S certbot renew --dry-run --quiet && echo "certbot renewal: ok" || echo "certbot renewal dry-run reported a problem"
date > "$STATE/post-done.txt"
echo "POST_DONE"
