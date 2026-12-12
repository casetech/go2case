# Sourced after common.sh: reboot the server (the connection drops right after).
step "Rebooting the server"
S systemd-run --on-active=3 /bin/systemctl reboot >/dev/null
echo "REBOOT_SCHEDULED"
