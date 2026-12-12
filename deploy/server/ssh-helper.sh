#!/bin/sh
# Runs inside a throwaway alpine container started by server-check.ps1 / deploy scripts.
#   ssh-helper.sh install-key   (uses $SSHPASS once to add the deploy key to the server)
#   ssh-helper.sh run           (runs the script on stdin on the server as bash, using the key)
#   ssh-helper.sh run-sudo      (same, and hands $SUDO_PASS to the script so it can use sudo)
# Expects: /keys = %USERPROFILE%\.ssh, env TARGET=user@host, PORT.
set -eu
apk add -q --no-cache openssh-client sshpass >/dev/null
mkdir -p /root/.ssh
cp /keys/go2case_deploy /root/.ssh/id_ed25519
chmod 600 /root/.ssh/id_ed25519
[ -f /keys/go2case_known_hosts ] && cp /keys/go2case_known_hosts /root/.ssh/known_hosts || true

OPTS="-p ${PORT:-22} -o StrictHostKeyChecking=accept-new -o UserKnownHostsFile=/root/.ssh/known_hosts -o ConnectTimeout=15"

case "$1" in
  install-key)
    KEY=$(cat /keys/go2case_deploy.pub)
    # The key travels on stdin; the remote side appends it to authorized_keys once.
    printf '%s\n' "$KEY" | sshpass -e ssh $OPTS -o PubkeyAuthentication=no \
      -o PreferredAuthentications=password,keyboard-interactive "$TARGET" \
      'umask 077; mkdir -p ~/.ssh; read -r k; touch ~/.ssh/authorized_keys; grep -qxF -- "$k" ~/.ssh/authorized_keys || printf "%s\n" "$k" >> ~/.ssh/authorized_keys; echo "Deploy key is installed."'
    cp /root/.ssh/known_hosts /keys/go2case_known_hosts
    ;;
  run)
    ssh $OPTS -o BatchMode=yes -i /root/.ssh/id_ed25519 "$TARGET" 'bash -s'
    cp /root/.ssh/known_hosts /keys/go2case_known_hosts 2>/dev/null || true
    ;;
  run-sudo)
    # The script is written to a private temp file on the server (mode 600), run, then deleted,
    # so commands inside it can't accidentally read the rest of the script from stdin.
    { printf 'export SUDO_PASS_B64=%s\n' "$(printf '%s' "$SUDO_PASS" | base64 | tr -d '\n')"; cat; } |
      ssh $OPTS -o BatchMode=yes -o ServerAliveInterval=30 -i /root/.ssh/id_ed25519 "$TARGET" \
        'umask 077; f=$(mktemp); cat > "$f"; bash "$f"; rc=$?; rm -f "$f"; exit $rc'
    ;;
  fetch)
    # Copy $REMOTE_PATH from the server into /out (a folder on the PC).
    scp -P "${PORT:-22}" -o StrictHostKeyChecking=accept-new -o UserKnownHostsFile=/root/.ssh/known_hosts \
      -o BatchMode=yes -i /root/.ssh/id_ed25519 "$TARGET:$REMOTE_PATH" /out/
    ;;
  *)
    echo "usage: ssh-helper.sh install-key|run|run-sudo|fetch" >&2; exit 2 ;;
esac
