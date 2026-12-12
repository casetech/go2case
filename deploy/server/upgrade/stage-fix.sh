# Sourced after common.sh: after a failed release upgrade, check the package system,
# repair it if needed, and convert to merged /usr (required by Ubuntu 24.04).
REL=$(release)
step "Server is on Ubuntu $REL ($(hostname))"

step "Last upgrade attempt"
S journalctl -u go2case-dist-upgrade --no-pager -o cat 2>/dev/null | grep -iE 'error|split /usr|could not|abort|restor' | tail -8 || true
S tail -5 /var/log/dist-upgrade/main.log 2>/dev/null || true

step "Package sources"
NEXT=$(grep -rhoE 'ubuntu/? +(noble|mantic|lunar|kinetic)' /etc/apt/sources.list /etc/apt/sources.list.d/*.list /etc/apt/sources.list.d/*.sources 2>/dev/null | head -1 || true)
if [ -n "$NEXT" ]; then
  echo "Package sources still point at a newer release ($NEXT) while the system is $REL."
  echo "STOPPED: not repairing automatically. Restore the Linode snapshot, or ask for help with these sources:"
  grep -rnE 'noble|mantic' /etc/apt/sources.list /etc/apt/sources.list.d/ 2>/dev/null | head -10
  exit 1
fi
echo "Sources are for $(. /etc/os-release; echo "$VERSION_CODENAME") (consistent)"

step "Repairing any half-configured packages"
S env DEBIAN_FRONTEND=noninteractive dpkg --configure -a --force-confdef --force-confold
S env DEBIAN_FRONTEND=noninteractive apt-get -y -qq -f install
S dpkg --audit && echo "dpkg: ok"
S apt-get check && echo "apt: ok"

step "Merged /usr"
if [ -L /bin ] && [ -L /lib ] && [ -L /sbin ]; then
  echo "Already merged."
else
  echo "Converting to merged /usr with Ubuntu's usrmerge package (keeps all files, makes /bin, /lib, /sbin links into /usr)..."
  S apt-get update -qq
  S env DEBIAN_FRONTEND=noninteractive apt-get -y install usrmerge
  if [ -L /bin ] && [ -L /lib ] && [ -L /sbin ]; then echo "Merged /usr: done"; else fail "usrmerge didn't complete; see the messages above."; fi
fi

step "Sites"
check_sites
echo "FIX_DONE"
