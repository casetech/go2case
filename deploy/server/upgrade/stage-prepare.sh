# Stage 1 (sourced after common.sh): record state, back up the sites, install all 20.04 updates.
step "Server: Ubuntu $(release) on $(hostname)"
[ "$(release)" = "20.04" ] || fail "Prepare is for Ubuntu 20.04; this server is on $(release)."

step "Sites before the upgrade"
check_sites | tee "$STATE/sites-before.txt"

step "Recording installed PHP packages and how Apache runs PHP"
dpkg -l | awk '/^ii/ && $2 ~ /^(php|libapache2-mod-php)/ {print $2}' > "$STATE/php-packages.txt"
cat "$STATE/php-packages.txt" | tr '\n' ' '; echo
if ls /etc/apache2/mods-enabled/php*.load >/dev/null 2>&1; then echo modphp > "$STATE/php-mode.txt"
elif ls /etc/apache2/conf-enabled/php*-fpm.conf >/dev/null 2>&1 || grep -rqs 'php7\.4-fpm\.sock' /etc/apache2/sites-enabled/; then echo fpm > "$STATE/php-mode.txt"
else echo modphp > "$STATE/php-mode.txt"; fi
echo "Apache runs PHP via: $(cat "$STATE/php-mode.txt")"
# PHP limits WordPress relies on (from the web server's php.ini files and overrides).
grep -hE '^\s*(upload_max_filesize|post_max_size|memory_limit|max_execution_time|max_input_vars)\s*=' \
  /etc/php/7.4/apache2/php.ini /etc/php/7.4/fpm/php.ini /etc/php/7.4/apache2/conf.d/*.ini /etc/php/7.4/fpm/conf.d/*.ini 2>/dev/null \
  | sed -E 's/^\s+//' | awk -F= '{k=$1; gsub(/ /,"",k); v[k]=$0} END {for (k in v) print v[k]}' > "$STATE/php-settings.txt" || true
cat "$STATE/php-settings.txt"

step "Backing up sites, databases, Apache config and certificates"
TS=$(date +%Y%m%d-%H%M)
B="$HOME/upgrade-backup-$TS"
mkdir -p "$B"
if S sh -c "mysqldump --all-databases --single-transaction --routines --events > '$B/mysql-all.sql'"; then
  echo "databases: ok ($(du -h "$B/mysql-all.sql" 2>/dev/null | cut -f1))"
else
  echo "WARNING: mysqldump as root failed; database backup skipped (the Linode snapshot still covers it)."
fi
S tar -czf "$B/www.tar.gz" -C / var/www
ETC=""; for d in etc/apache2 etc/nginx etc/letsencrypt etc/php etc/mysql; do [ -e "/$d" ] && ETC="$ETC $d"; done
S tar -czf "$B/etc.tar.gz" -C / $ETC
S chown -R "$(id -u):$(id -g)" "$B"
tar -cf "$HOME/upgrade-backup-$TS.tar" -C "$HOME" "upgrade-backup-$TS"
rm -rf "$B"
ls -lh "$HOME/upgrade-backup-$TS.tar"
echo "$HOME/upgrade-backup-$TS.tar" > "$STATE/backup-path.txt"

step "Installing all pending 20.04 updates"
printf 'Dpkg::Options {\n  "--force-confdef";\n  "--force-confold";\n};\n' > /tmp/90-go2case-upgrade
S cp /tmp/90-go2case-upgrade /etc/apt/apt.conf.d/90-go2case-upgrade
S sed -i 's/^Prompt=.*/Prompt=lts/' /etc/update-manager/release-upgrades
S apt-get update -qq
S env DEBIAN_FRONTEND=noninteractive apt-get -y -qq full-upgrade
S env DEBIAN_FRONTEND=noninteractive apt-get -y -qq install update-manager-core
S apt-get -y -qq autoremove
df -h / | tail -1
if [ -f /var/run/reboot-required ]; then echo "REBOOT_REQUIRED"; else echo "no reboot needed"; fi
echo "PREPARE_DONE"
