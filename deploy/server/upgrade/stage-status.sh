# Sourced after common.sh: report progress of the background release upgrade.
state=$(systemctl show go2case-dist-upgrade -p ActiveState --value 2>/dev/null || echo unknown)
sub=$(systemctl show go2case-dist-upgrade -p SubState --value 2>/dev/null || echo unknown)
code=$(systemctl show go2case-dist-upgrade -p ExecMainStatus --value 2>/dev/null || echo "")
S journalctl -u go2case-dist-upgrade --no-pager -n 6 -o cat 2>/dev/null | cut -c1-160 || true
echo "UPGRADE_STATE=$state/$sub EXIT=$code"
