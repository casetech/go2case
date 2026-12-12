# Sourced after common.sh: after a failed release upgrade, check the package system,
# repair it if needed, and convert to merged /usr (required by Ubuntu 24.04).
REL=$(release)
step "Server is on Ubuntu $REL ($(hostname))"

step "Last upgrade attempt"
S journalctl -u go2case-dist-upgrade --no-pager -o cat 2>/dev/null | grep -iE 'error|split /usr|could not|abort|restor' | tail -8 || true
S tail -5 /var/log/dist-upgrade/main.log 2>/dev/null || true

step "Package sources (active lines only)"
CODENAME=$(. /etc/os-release; echo "$VERSION_CODENAME")
active() { grep -hvE '^\s*(#|$)' /etc/apt/sources.list /etc/apt/sources.list.d/*.list 2>/dev/null || true; }
active | sed 's/^/  /'
if active | grep -qE '\b(noble|mantic|lunar|kinetic)(-[a-z]+)?\b'; then
  TS=$(date +%Y%m%d-%H%M%S)
  echo "Some active sources point at a newer release than $CODENAME. Resetting them to clean $CODENAME sources."
  S cp /etc/apt/sources.list "/etc/apt/sources.list.before-fix-$TS"
  echo "  old file saved as /etc/apt/sources.list.before-fix-$TS"
  cat > /tmp/sources.list <<SRC
# Ubuntu ${CODENAME} - reset by go2case upgrade repair ($TS)
deb http://mirrors.linode.com/ubuntu/ ${CODENAME} main restricted universe multiverse
deb http://mirrors.linode.com/ubuntu/ ${CODENAME}-updates main restricted universe multiverse
deb http://mirrors.linode.com/ubuntu/ ${CODENAME}-backports main restricted universe multiverse
deb http://security.ubuntu.com/ubuntu ${CODENAME}-security main restricted universe multiverse
SRC
  S cp /tmp/sources.list /etc/apt/sources.list
  for f in /etc/apt/sources.list.d/*.list; do
    [ -f "$f" ] || continue
    if grep -qvE '^\s*(#|$)' "$f" && grep -hvE '^\s*(#|$)' "$f" | grep -qE '\b(noble|mantic)\b'; then
      S mv "$f" "$f.disabled-$TS" && echo "  disabled $f"
    fi
  done
fi
S apt-get update -qq
echo "Active sources now:"; active | sed 's/^/  /'

step "Checking for packages from the newer release"
# After the reset, anything installed whose version is NEWER than what 22.04 offers came from the
# failed upgrade. (Older leftovers from 20.04, e.g. php7.4, are normal and fine.)
FOREIGN=""
LOCAL_PKGS=$(apt list --installed 2>/dev/null | grep 'installed,local' | cut -d/ -f1 || true)
for name in $LOCAL_PKGS; do
  ver=$(dpkg-query -W -f='${Version}' "$name" 2>/dev/null || true)
  cand=$(apt-cache policy "$name" 2>/dev/null | awk '/Candidate:/ {print $2}')
  if [ -n "$ver" ] && [ -n "$cand" ] && [ "$cand" != "(none)" ] && dpkg --compare-versions "$ver" gt "$cand"; then
    FOREIGN="${FOREIGN}${name} ${ver}   (22.04 has ${cand})
"
  fi
done
LOCAL_ALL=$(printf '%s\n' $LOCAL_PKGS | grep -c . || true)
for p in base-files apt libc6 dpkg; do printf '  %-10s %s\n' "$p" "$(dpkg-query -W -f='${Version} ${db:Status-Abbrev}' "$p" 2>/dev/null)"; done
echo "  installed packages no 22.04 source offers: $LOCAL_ALL (old 20.04 leftovers are normal)"
if [ -n "$FOREIGN" ]; then
  printf '%s' "$FOREIGN" | head -40 | sed 's/^/  /'
  echo "STOPPED: $(printf '%s' "$FOREIGN" | grep -c .) package(s) from Ubuntu 24.04 are installed on this 22.04 system."
  echo "Rolling them back by hand is risky. Restoring the Linode snapshot is the safe fix."
  exit 1
fi
echo "No 24.04 packages installed: safe to repair."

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
