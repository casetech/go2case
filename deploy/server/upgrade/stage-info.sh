# Sourced after common.sh: where the upgrade stands.
echo "RELEASE=$(release)"
[ -f "$STATE/backup-path.txt" ] && echo "BACKUP=$(cat "$STATE/backup-path.txt")"
[ -f "$STATE/post-done.txt" ] && echo "POST_DONE_BEFORE=yes"
echo "UNIT=$(systemctl show go2case-dist-upgrade -p ActiveState --value 2>/dev/null || echo none)"
[ -f /var/run/reboot-required ] && echo "REBOOT_REQUIRED" || true
{ [ -L /bin ] && [ -L /lib ]; } || echo "SPLIT_USR"
echo "UNIT_RESULT=$(systemctl show go2case-dist-upgrade -p Result --value 2>/dev/null || echo none)"
