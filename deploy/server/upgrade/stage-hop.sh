# Stage 2/3 (sourced after common.sh): start one release upgrade in the background.
REL=$(release)
case "$REL" in
  20.04|22.04) ;;
  *) fail "Nothing to do: this server is already on $REL." ;;
esac
if [ "$REL" = "22.04" ] && ! { [ -L /bin ] && [ -L /lib ]; }; then
  fail "Ubuntu 24.04 needs a merged /usr. Run upgrade-ubuntu.cmd again: it converts the server first."
fi
step "Starting the upgrade from Ubuntu $REL (runs in the background; safe if this connection drops)"
S systemctl stop go2case-dist-upgrade 2>/dev/null || true
S systemctl reset-failed go2case-dist-upgrade 2>/dev/null || true
S systemd-run --unit go2case-dist-upgrade -p RemainAfterExit=yes \
  --setenv=DEBIAN_FRONTEND=noninteractive \
  /usr/bin/do-release-upgrade -f DistUpgradeViewNonInteractive
echo "$REL" > "$STATE/hop-from.txt"
echo "HOP_STARTED from $REL"
